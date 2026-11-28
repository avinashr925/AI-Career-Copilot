import { Request, Response } from "express";
import { Readable } from "stream";
import { aiClientService } from "@modules/ai/aiClient.service";
import { resumeService } from "@modules/resume/resume.service";
import { logger } from "@utils/logger";

async function loadCandidateProfile(userId: string): Promise<any | null> {
  try {
    const resume = await resumeService.getPrimaryResume(userId);
    if (resume && resume.parsedSections) {
      return {
        contact: resume.parsedSections.contactInfo,
        summary: resume.parsedSections.summary || "",
        skills: resume.parsedSections.skills.map(s => ({ raw_name: s, canonical_name: s, category: "Technical" })),
        experience: resume.parsedSections.experience.map(e => ({
          title: e.title,
          company: e.company,
          start_date: e.startDate,
          end_date: e.endDate,
          is_current: false,
          responsibilities: e.description,
          technologies_used: [],
          quantified_impact: [],
        })),
        education: resume.parsedSections.education,
        projects: resume.parsedSections.projects || [],
        preferred_roles: ["Backend Engineer", "Software Engineer"],
        experience_level: "entry",
        years_of_experience: 1.0,
      };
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

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, error: { message: "Message cannot be empty" } });
    }

    try {
      const candidateProfile = await loadCandidateProfile(userId);
      const agentResponse = await aiClientService.chatWithAgent(
        message,
        candidateProfile,
        conversation_history || [],
        userId
      );
      return res.status(200).json({ success: true, data: agentResponse });
    } catch (err: any) {
      logger.error({ msg: "Agent chat failed", err });
      return res.status(500).json({ success: false, error: { message: err.message || "Failed to communicate with AI agent" } });
    }
  },

  async streamChat(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { message, conversation_history } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, error: { message: "Message cannot be empty" } });
    }

    try {
      const candidateProfile = await loadCandidateProfile(userId);
      const upstream = await aiClientService.streamAgentChat(
        message,
        candidateProfile,
        conversation_history || [],
        userId
      );

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache");
      res.setHeader("Connection", "keep-alive");

      if (!upstream.body) {
        res.end();
        return;
      }
      const nodeStream = Readable.fromWeb(upstream.body as any);
      nodeStream.pipe(res);
    } catch (err: any) {
      logger.error({ msg: "Agent stream failed", err });
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: { message: err.message || "Failed to stream agent response" } });
      } else {
        res.end();
      }
    }
  },

  async getTools(_req: Request, res: Response) {
    try {
      const resData = await fetch(`${aiClientService.baseUrl}/api/v1/agent/tools`, {
        headers: { ...aiClientService.authHeaders() },
      });
      if (!resData.ok) {
        return res.status(resData.status).json({ success: false, error: { message: `AI service returned ${resData.status}` } });
      }
      const data = await resData.json();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Failed to fetch agent tools", err });
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },

  async listMemories(req: Request, res: Response) {
    const data = await aiClientService.listMemories(req.user!.sub);
    return res.status(200).json({ success: true, data });
  },

  async deleteMemory(req: Request, res: Response) {
    const data = await aiClientService.deleteMemory(req.user!.sub, req.params.memoryId);
    return res.status(200).json({ success: true, data });
  },
};
