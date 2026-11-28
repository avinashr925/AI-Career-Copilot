import { Request, Response } from "express";
import { aiClientService } from "@modules/ai/aiClient.service";

export const evaluationController = {
  async run(req: Request, res: Response) {
    const k = parseInt(req.query.k as string, 10) || 3;
    try {
      const report = await aiClientService.runEvaluation(k);
      return res.status(200).json({ success: true, data: report });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },

  async latest(_req: Request, res: Response) {
    try {
      const report = await aiClientService.getLatestEvaluation();
      return res.status(200).json({ success: true, data: report });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },

  async getSuite(_req: Request, res: Response) {
    try {
      const data = await aiClientService.getEvalSuite();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },

  async runSuite(req: Request, res: Response) {
    try {
      const fast = req.query.fast !== "false";
      const data = await aiClientService.runEvalSuite(fast);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: { message: err.message } });
    }
  },
};
