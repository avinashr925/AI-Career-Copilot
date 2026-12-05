import { Request, Response } from "express";
import { Readable, Transform } from "stream";
import { aiClientService } from "@modules/ai/aiClient.service";
import { resumeService } from "@modules/resume/resume.service";
import { User } from "@modules/auth/models/User.model";
import { JobApplication } from "@modules/job-tracker/models/JobApplication.model";
import { createCircuitBreaker } from "@utils/circuitBreaker";
import { recordTokenUsage } from "@middleware/llmQuota";
import { logger } from "@utils/logger";

const agentChatBreaker = createCircuitBreaker(
  async (message: string, profile: any, history: any[], userId: string) => {
    return aiClientService.chatWithAgent(message, profile, history, userId);
  },
  "AgentChatBreaker",
  { timeout: 45000, errorThresholdPercentage: 50, resetTimeout: 30000 }
);

const agentStreamBreaker = createCircuitBreaker(
  async (message: string, profile: any, history: any[], userId: string) => {
    return aiClientService.streamAgentChat(message, profile, history, userId);
  },
  "AgentStreamBreaker",
  { timeout: 45000, errorThresholdPercentage: 50, resetTimeout: 30000 }
);

async function loadCandidateProfile(userId: string): Promise<any | null> {
  try {
    const [user, resume] = await Promise.all([
      User.findById(userId).lean(),
      resumeService.getPrimaryResume(userId).catch(() => null),
    ]);
    const onboarding = user?.onboarding;
    const preferredRoles = onboarding?.preferredRoles?.length
      ? onboarding.preferredRoles
      : onboarding?.targetRole
        ? [onboarding.targetRole]
        : [];
    const experienceLevel =
      onboarding?.experienceLevel === "student"
        ? "internship"
        : onboarding?.experienceLevel === "professional"
          ? "mid"
          : "entry";

    if (resume && resume.parsedSections) {
      return {
        contact: resume.parsedSections.contactInfo || { name: user?.name || "Candidate", email: user?.email },
        summary: resume.parsedSections.summary || onboarding?.careerGoals || "",
        skills: (resume.parsedSections.skills || []).map((s) => ({
          raw_name: s,
          canonical_name: s,
          category: "Technical",
        })),
        experience: (resume.parsedSections.experience || []).map((e) => ({
          title: e.title,
          company: e.company,
          start_date: e.startDate,
          end_date: e.endDate,
          is_current: false,
          responsibilities: e.description,
          technologies_used: [],
          quantified_impact: [],
        })),
        education: resume.parsedSections.education || [],
        projects: resume.parsedSections.projects || [],
        preferred_roles: preferredRoles,
        experience_level: experienceLevel,
        years_of_experience: (resume.parsedSections.experience || []).length > 0
          ? Math.max(0.5, (resume.parsedSections.experience || []).length * 1.0)
          : 0.0,
      };
    }

    if (user) {
      const skills = Array.from(new Set([...(onboarding?.skills || []), ...(onboarding?.programmingLanguages || [])]));
      if (skills.length > 0 || preferredRoles.length > 0) {
        return {
          contact: { name: user.name, email: user.email },
          summary: onboarding?.careerGoals || "",
          skills: skills.map((s) => ({ raw_name: s, canonical_name: s, category: "Technical" })),
          experience: [],
          education: [],
          projects: [],
          preferred_roles: preferredRoles,
          experience_level: experienceLevel,
          years_of_experience: 0.0,
        };
      }
    }
  } catch {
    // No primary resume yet
  }
  return null;
}

export const agentController = {
  async chat(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { message, conversation_history } = req.body;

    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, error: { message: "Message cannot be empty" } });
    }

    try {
      const candidateProfile = await loadCandidateProfile(userId);
      const agentResponse = (await agentChatBreaker.fire(
        message,
        candidateProfile,
        Array.isArray(conversation_history) ? conversation_history : [],
        userId
      )) as any;
      if (agentResponse?.tokens_used) {
        await recordTokenUsage(userId, agentResponse.tokens_used);
      }
      return res.status(200).json({ success: true, data: agentResponse });
    } catch (err: any) {
      logger.error({ msg: "Agent chat failed", err });
      const isBreakerOpen = agentChatBreaker.opened;
      const clientMessage = isBreakerOpen
        ? "Chat is temporarily unavailable. Our AI services are experiencing intermittent issues; please try again shortly."
        : "Failed to communicate with AI agent";
      return res.status(503).json({
        success: false,
        error: {
          code: isBreakerOpen ? "CIRCUIT_BREAKER_OPEN" : "AGENT_UNAVAILABLE",
          message: clientMessage,
        },
      });
    }
  },

  async streamChat(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { message, conversation_history } = req.body;

    if (!message || !String(message).trim()) {
      return res.status(400).json({ success: false, error: { message: "Message cannot be empty" } });
    }

    try {
      if (agentStreamBreaker.opened) {
        return res.status(503).json({
          success: false,
          error: {
            code: "CIRCUIT_BREAKER_OPEN",
            message: "Chat is temporarily unavailable. Our AI services are experiencing intermittent issues; please try again shortly.",
          },
        });
      }

      const candidateProfile = await loadCandidateProfile(userId);
      const upstream = (await agentStreamBreaker.fire(
        message,
        candidateProfile,
        Array.isArray(conversation_history) ? conversation_history : [],
        userId
      )) as any;

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      if (!upstream.body) {
        res.end();
        return;
      }

      // Inspect SSE frames passing through to record real token consumption from the `done` event
      let sseTail = "";
      const tokenMeter = new Transform({
        transform(chunk, _encoding, callback) {
          try {
            sseTail += chunk.toString("utf-8");
            const frames = sseTail.split("\n\n");
            sseTail = frames.pop() || "";
            for (const frame of frames) {
              if (frame.includes("event: done")) {
                const match = frame.match(/data:\s*(.+)/);
                if (match) {
                  const parsed = JSON.parse(match[1]);
                  if (typeof parsed?.tokens_used === "number" && parsed.tokens_used > 0) {
                    void recordTokenUsage(userId, parsed.tokens_used);
                  }
                }
              }
            }
          } catch {
            // Never disrupt streaming on telemetry parse
          }
          callback(null, chunk);
        },
      });

      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.pipe(tokenMeter).pipe(res);
    } catch (err: any) {
      logger.error({ msg: "Agent stream failed", err });
      if (!res.headersSent) {
        const isBreakerOpen = agentStreamBreaker.opened;
        const clientMessage = isBreakerOpen
          ? "Chat is temporarily unavailable. Our AI services are experiencing intermittent issues; please try again shortly."
          : "Failed to stream agent response";
        res.status(503).json({
          success: false,
          error: {
            code: isBreakerOpen ? "CIRCUIT_BREAKER_OPEN" : "AGENT_UNAVAILABLE",
            message: clientMessage,
          },
        });
      } else {
        res.end();
      }
    }
  },

  async confirmAction(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { confirmation_token, approve = true } = req.body;
    if (!confirmation_token || typeof confirmation_token !== "string") {
      return res.status(400).json({
        success: false,
        error: { code: "INVALID_INPUT", message: "confirmation_token is required" },
      });
    }

    try {
      const result = await aiClientService.confirmAgentAction(userId, confirmation_token, Boolean(approve));

      // Mirror approved save_job / update_application_status into MongoDB JobApplication tracker
      if (approve && result?.status === "saved") {
        const d = result.details || {};
        const existing = await JobApplication.findOne({
          userId,
          company: d.company,
          role: d.title,
        });
        if (!existing && d.company && d.title) {
          await JobApplication.create({
            userId,
            company: d.company,
            role: d.title,
            location: d.location || undefined,
            applicationUrl: d.application_url || undefined,
            status: "wishlist",
            notes: `Saved via AI Copilot (Job ID: ${result.job_id})`,
            timeline: [{ status: "wishlist", date: new Date(), notes: "Saved via AI Copilot" }],
          });
        }
      } else if (approve && result?.status === "updated") {
        const d = result.details || {};
        const targetStatus = d.new_pipeline_status;
        if (d.company && d.title && targetStatus) {
          const existing = await JobApplication.findOne({ userId, company: d.company, role: d.title });
          if (existing) {
            existing.status = targetStatus;
            existing.timeline.push({ status: targetStatus, date: new Date(), notes: "Updated via AI Copilot" });
            await existing.save();
          } else {
            await JobApplication.create({
              userId,
              company: d.company,
              role: d.title,
              location: d.location || undefined,
              applicationUrl: d.application_url || undefined,
              status: targetStatus,
              notes: `Tracked via AI Copilot (Job ID: ${result.job_id})`,
              timeline: [{ status: targetStatus, date: new Date(), notes: "Created via AI Copilot" }],
            });
          }
        }
      }

      return res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      logger.warn({ msg: "Agent confirmation failed", err: err.message, userId });
      return res.status(400).json({
        success: false,
        error: { code: "CONFIRMATION_FAILED", message: err.message || "Confirmation failed" },
      });
    }
  },

  async getTools(_req: Request, res: Response) {
    try {
      const data = await aiClientService.getAgentTools();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Failed to fetch agent tools", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Unable to fetch tools" } });
    }
  },

  async listMemories(req: Request, res: Response) {
    const data = await aiClientService.listMemories(req.user!.sub);
    return res.status(200).json({ success: true, data });
  },

  async deleteMemory(req: Request, res: Response) {
    try {
      const data = await aiClientService.deleteMemory(req.user!.sub, req.params.memoryId);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(400).json({ success: false, error: { code: "DELETE_MEMORY_FAILED", message: err.message } });
    }
  },
};
