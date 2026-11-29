import { Request, Response } from "express";
import { aiClientService } from "@modules/ai/aiClient.service";
import { resumeService } from "@modules/resume/resume.service";
import { logger } from "@utils/logger";

export const jobsDiscoveryController = {
  async search(req: Request, res: Response) {
    const { query, is_internship, workplace_type, experience_level, limit } = req.body;
    try {
      const results = await aiClientService.searchJobs(
        query || "",
        { is_internship, workplace_type, experience_level },
        limit || 20
      );
      return res.status(200).json({ success: true, data: results });
    } catch (err: any) {
      logger.error({ msg: "Job discovery search failed", err });
      return res.status(500).json({ success: false, error: { message: err.message || "Failed to search jobs" } });
    }
  },

  async recommend(req: Request, res: Response) {
    const userId = req.user!.sub;
    try {
      let candidateProfile: any = null;
      try {
        const resume = await resumeService.getPrimaryResume(userId);
        if (resume && resume.parsedSections) {
          candidateProfile = {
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
            education: resume.parsedSections.education.map(ed => ({
              degree: ed.degree,
              institution: ed.institution,
            })),
            projects: resume.parsedSections.projects || [],
            preferred_roles: ["Backend Engineer", "Software Engineer"],
            experience_level: "entry",
            years_of_experience: 1.5,
          };
        }
      } catch {
        // Candidate has no resume yet
      }

      if (!candidateProfile) {
        candidateProfile = {
          contact: { name: "Candidate" },
          summary: "Software Engineer aspiring candidate.",
          skills: [{ raw_name: "Python", canonical_name: "Python", category: "Languages" }],
          experience: [],
          education: [],
          projects: [],
          preferred_roles: ["Software Engineer"],
          experience_level: "entry",
          years_of_experience: 1.0,
        };
      }

      const limit = parseInt(req.query.limit as string, 10) || 10;
      const recommendations = await aiClientService.recommendJobs(candidateProfile, limit);

      return res.status(200).json({
        success: true,
        data: {
          total: recommendations.length,
          recommendations,
        },
      });
    } catch (err: any) {
      logger.error({ msg: "Recommendation generation failed", err });
      return res.status(500).json({ success: false, error: { message: err.message || "Failed to generate recommendations" } });
    }
  },

  async ingest(req: Request, res: Response) {
    const source = (req.query.source as string) || "curated";
    try {
      const resData = await fetch(`${aiClientService.baseUrl}/api/v1/jobs/ingest?source=${source}`, {
        method: "POST",
      });
      const data = await resData.json();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },

  async preview(req: Request, res: Response) {
    try {
      const results = await aiClientService.searchJobs("", {}, 3);
      return res.status(200).json({ success: true, data: results });
    } catch (err: any) {
      logger.warn({ msg: "Job discovery preview fallback", err: err.message });
      return res.status(200).json({ success: true, data: { jobs: [], total_matches: 0 } });
    }
  },
};
