import { Request, Response } from "express";
import { recommendationService } from "./services/recommendation.service";

export const mlController = {
  async predictFit(req: Request, res: Response) {
    const results = await recommendationService.predictRoleFit(req.user!.sub);
    res.status(200).json({ success: true, data: results });
  },

  async getMetrics(_req: Request, res: Response) {
    const metrics = await recommendationService.getEvaluationMetrics();
    res.status(200).json({ success: true, data: { metrics } });
  },
};
