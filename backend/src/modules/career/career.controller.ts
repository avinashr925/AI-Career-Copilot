import { Request, Response } from "express";
import { careerIntelligenceService } from "./services/careerIntelligence.service";

export const careerController = {
  async getScore(req: Request, res: Response) {
    const role = typeof req.query.role === "string" ? req.query.role : undefined;
    const scoreData = await careerIntelligenceService.getCareerScore(req.user!.sub, role);
    res.status(200).json({ success: true, data: scoreData });
  },

  async getSkillGap(req: Request, res: Response) {
    const role = typeof req.query.role === "string" ? req.query.role : undefined;
    const matrix = await careerIntelligenceService.getSkillGapMatrix(req.user!.sub, role);
    res.status(200).json({ success: true, data: matrix });
  },

  async getRoadmap(req: Request, res: Response) {
    const role = typeof req.query.role === "string" ? req.query.role : undefined;
    const roadmap = await careerIntelligenceService.getCareerRoadmap(req.user!.sub, role);
    res.status(200).json({ success: true, data: roadmap });
  },

  async toggleMilestone(req: Request, res: Response) {
    const { targetRole, milestoneId, completed } = req.body;
    if (!milestoneId || typeof milestoneId !== "string") {
      return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "milestoneId is required" } });
    }
    const roadmap = await careerIntelligenceService.toggleRoadmapMilestone(
      req.user!.sub,
      targetRole || "Backend Engineer",
      milestoneId,
      Boolean(completed)
    );
    res.status(200).json({ success: true, data: roadmap });
  },

  async getSalaryInsights(req: Request, res: Response) {
    const role = (req.query.role as string) || "Backend Engineer";
    const insights = careerIntelligenceService.getSalaryInsights(role);
    res.status(200).json({ success: true, data: insights });
  },
};
