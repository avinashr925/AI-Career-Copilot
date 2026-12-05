import { Request, Response } from "express";
import { aiClientService } from "@modules/ai/aiClient.service";
import { logger } from "@utils/logger";

export const evaluationController = {
  async run(req: Request, res: Response) {
    const rawK = parseInt(req.query.k as string, 10) || 3;
    const k = Math.min(Math.max(rawK, 1), 10);
    try {
      const report = await aiClientService.runEvaluation(k, req.user!.sub);
      return res.status(200).json({ success: true, data: report });
    } catch (err: any) {
      logger.error({ msg: "Evaluation run failed", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Evaluation service unavailable" } });
    }
  },

  async latest(_req: Request, res: Response) {
    try {
      const report = await aiClientService.getLatestEvaluation();
      return res.status(200).json({ success: true, data: report });
    } catch (err: any) {
      logger.error({ msg: "Failed to fetch latest evaluation", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Evaluation report unavailable" } });
    }
  },

  async getSuite(_req: Request, res: Response) {
    try {
      const data = await aiClientService.getEvalSuite();
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Failed to fetch eval suite", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Eval suite unavailable" } });
    }
  },

  async runSuite(req: Request, res: Response) {
    try {
      const fast = req.query.fast !== "false";
      const data = await aiClientService.runEvalSuite(fast, req.user!.sub);
      return res.status(200).json({ success: true, data });
    } catch (err: any) {
      logger.error({ msg: "Eval suite run failed", err });
      return res.status(503).json({ success: false, error: { code: "AI_SERVICE_ERROR", message: "Eval suite run failed" } });
    }
  },
};
