import { Request, Response } from "express";
import { aiClientService } from "@modules/ai/aiClient.service";
import { resumeService } from "@modules/resume/resume.service";
import { User } from "@modules/auth/models/User.model";
import { computeExperienceYears } from "@utils/experienceDuration";
import { logger } from "@utils/logger";

function mapExperienceLevel(level?: string): string {
  if (level === "student") return "internship";
  if (level === "fresher") return "entry";
  if (level === "professional") return "mid";
  return "entry";
}

async function buildCandidateProfile(userId: string): Promise<any> {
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

  if (resume && resume.parsedSections) {
    const mergedSkills = Array.from(
      new Set([
        ...(resume.parsedSections.skills || []),
        ...(onboarding?.skills || []),
        ...(onboarding?.programmingLanguages || []),
      ])
    );
    return {
      contact: resume.parsedSections.contactInfo || { name: user?.name || undefined, email: user?.email },
      summary: resume.parsedSections.summary || onboarding?.careerGoals || "",
      skills: mergedSkills.map((s) => ({ raw_name: s, canonical_name: s, category: "Technical" })),
      experience: (resume.parsedSections.experience || []).map((e: any) => ({
        title: e.title,
        company: e.company,
        location: e.location,
        start_date: e.startDate,
        end_date: e.endDate,
        is_current: /present|current/i.test(e.endDate || ""),
        responsibilities: e.description || [],
        achievements: e.achievements || [],
        technologies_used: [],
        quantified_impact: [],
      })),
      education: (resume.parsedSections.education || []).map((ed: any) => ({
        degree: ed.degree,
        institution: ed.institution,
        branch: ed.branch,
        start_year: ed.startYear,
        graduation_year: ed.graduationYear || ed.year,
        gpa: ed.gpa,
        relevant_coursework: ed.relevantCoursework || [],
      })),
      projects: resume.parsedSections.projects || [],
      preferred_roles: preferredRoles,
      experience_level: mapExperienceLevel(onboarding?.experienceLevel),
      years_of_experience: computeExperienceYears(resume.parsedSections.experience || []),
      preferred_locations: onboarding?.preferredLocations || [],
      workplace_preference: onboarding?.workModePreference || "any",
      job_type_preference: onboarding?.jobTypePreference || "both",
    };
  }

  const profileSkills = Array.from(
    new Set([...(onboarding?.skills || []), ...(onboarding?.programmingLanguages || [])])
  );

  return {
    contact: { name: user?.name || "Candidate", email: user?.email },
    summary: onboarding?.careerGoals || "",
    skills: profileSkills.map((s) => ({ raw_name: s, canonical_name: s, category: "Technical" })),
    experience: [],
    education: onboarding?.degree && onboarding?.college
      ? [{ degree: onboarding.degree, institution: onboarding.college, graduation_year: onboarding.graduationYear ? String(onboarding.graduationYear) : undefined }]
      : [],
    projects: [],
    preferred_roles: preferredRoles,
    experience_level: mapExperienceLevel(onboarding?.experienceLevel),
    years_of_experience: 0.0,
    preferred_locations: onboarding?.preferredLocations || [],
    workplace_preference: onboarding?.workModePreference || "any",
    job_type_preference: onboarding?.jobTypePreference || "both",
  };
}

export const jobsDiscoveryController = {
  async search(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { query, is_internship, workplace_type, experience_level, location, skills, min_salary, limit, offset } = req.body;
    try {
      const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
      const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);
      const candidateProfile = await buildCandidateProfile(userId);
      const results = await aiClientService.searchJobs(
        query || "",
        { is_internship, workplace_type, experience_level, location, skills, min_salary },
        safeLimit,
        safeOffset,
        candidateProfile,
        userId
      );
      return res.status(200).json({ success: true, data: results });
    } catch (err: any) {
      logger.error({ msg: "Job discovery search failed", err });
      return res.status(503).json({ success: false, error: { code: "JOB_SEARCH_UNAVAILABLE", message: "Failed to search jobs" } });
    }
  },

  async recommend(req: Request, res: Response) {
    const userId = req.user!.sub;
    try {
      const candidateProfile = await buildCandidateProfile(userId);
      const rawLimit = parseInt(req.query.limit as string, 10) || 10;
      const limit = Math.min(Math.max(rawLimit, 1), 50);
      const recommendations = await aiClientService.recommendJobs(candidateProfile, limit, userId);

      return res.status(200).json({
        success: true,
        data: {
          total: recommendations.length,
          recommendations,
        },
      });
    } catch (err: any) {
      logger.error({ msg: "Recommendation generation failed", err });
      return res.status(503).json({ success: false, error: { code: "RECOMMENDATION_UNAVAILABLE", message: "Failed to generate recommendations" } });
    }
  },

  async getJob(req: Request, res: Response) {
    try {
      const job = await aiClientService.getJobById(req.params.jobId);
      return res.status(200).json({ success: true, data: { job } });
    } catch {
      return res.status(404).json({ success: false, error: { code: "JOB_NOT_FOUND", message: "Job not found" } });
    }
  },

  async coverNote(req: Request, res: Response) {
    const tone = ["concise", "technical", "enthusiastic"].includes(req.body?.tone) ? req.body.tone : "concise";
    try {
      const data = await aiClientService.draftCoverNote(req.user!.sub, req.params.jobId, tone);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Cover note drafting failed", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Failed to draft cover note" } });
    }
  },

  async feedback(req: Request, res: Response) {
    const userId = req.user!.sub;
    const { job_id, signal } = req.body;
    const allowedSignals = new Set(["save", "dismiss", "apply", "thumbs_up", "thumbs_down"]);
    if (!job_id || !allowedSignals.has(signal)) {
      return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "Valid job_id and signal are required" } });
    }
    try {
      const data = await aiClientService.recordJobFeedback(userId, job_id, signal);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Failed to record job feedback", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Failed to record feedback" } });
    }
  },

  async ingest(req: Request, res: Response) {
    const rawSource = (req.query.source as string) || "curated";
    const source = rawSource === "arbeitnow" ? "arbeitnow" : "curated";
    try {
      const data = await aiClientService.triggerJobIngestion(source, req.user!.sub);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Job ingestion failed", err });
      return res.status(503).json({ success: false, error: { code: "INGESTION_FAILED", message: "Failed to ingest jobs" } });
    }
  },

  async preview(_req: Request, res: Response) {
    try {
      const results = await aiClientService.searchJobs("", {}, 3);
      return res.status(200).json({ success: true, data: results });
    } catch (err: any) {
      logger.warn({ msg: "Job discovery preview fallback", err: err.message });
      return res.status(200).json({ success: true, data: { jobs: [], total_matches: 0 } });
    }
  },
};
