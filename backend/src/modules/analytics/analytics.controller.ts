import { Request, Response } from "express";
import { analyticsService } from "./services/analytics.service";

export const analyticsController = {
  async getOverview(req: Request, res: Response) {
    const data = await analyticsService.getExecutiveOverview(req.user!.sub);
    res.status(200).json({ success: true, data });
  },
};
