import { Request, Response } from "express";
import { analysisService } from "./analysis.service";

export const analysisController = {
  async runAnalysis(req: Request, res: Response) {
    const { resumeId } = req.params;
    const { targetRole } = req.body;
    const analysis = await analysisService.runAnalysis(req.user!.sub, resumeId, targetRole);
    res.status(200).json({ success: true, data: { analysis }, message: "Resume analysis completed successfully" });
  },

  async getAnalysis(req: Request, res: Response) {
    const { resumeId } = req.params;
    const targetRole = typeof req.query.targetRole === "string" ? req.query.targetRole : undefined;
    const analysis = await analysisService.getAnalysisByResumeId(req.user!.sub, resumeId, targetRole);
    res.status(200).json({ success: true, data: { analysis } });
  },

  async getReport(req: Request, res: Response) {
    const { resumeId } = req.params;
    const report = await analysisService.generateReportSummary(req.user!.sub, resumeId);
    res.status(200).json({ success: true, data: { report } });
  },
};
