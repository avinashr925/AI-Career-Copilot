import { Request, Response } from "express";
import { careerIntelligenceService } from "./services/careerIntelligence.service";

export const careerController = {
  async getScore(req: Request, res: Response) {
    const scoreData = await careerIntelligenceService.getCareerScore(req.user!.sub);
    res.status(200).json({ success: true, data: scoreData });
  },

  async getSkillGap(req: Request, res: Response) {
    const matrix = await careerIntelligenceService.getSkillGapMatrix(req.user!.sub);
    res.status(200).json({ success: true, data: matrix });
  },

  async getRoadmap(req: Request, res: Response) {
    const roadmap = await careerIntelligenceService.getCareerRoadmap(req.user!.sub);
    res.status(200).json({ success: true, data: roadmap });
  },

  async getSalaryInsights(req: Request, res: Response) {
    const role = (req.query.role as string) || "Backend Engineer";
    const insights = careerIntelligenceService.getSalaryInsights(role);
    res.status(200).json({ success: true, data: insights });
  },
};
