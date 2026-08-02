import { Request, Response } from "express";
import { ragEngineService } from "./services/ragEngine.service";

export const ragController = {
  async query(req: Request, res: Response) {
    const { question } = req.body;
    if (!question || typeof question !== "string") {
      return res.status(400).json({ success: false, error: { code: "INVALID_QUESTION", message: "Question is required" } });
    }
    const result = await ragEngineService.queryRag(req.user!.sub, question);
    res.status(200).json({ success: true, data: result });
  },

  async indexUser(req: Request, res: Response) {
    await ragEngineService.indexUserResume(req.user!.sub);
    res.status(200).json({ success: true, message: "User vector index updated successfully" });
  },

  async getHistory(req: Request, res: Response) {
    const messages = await ragEngineService.getChatHistory(req.user!.sub);
    res.status(200).json({ success: true, data: { messages } });
  },

  async clearHistory(req: Request, res: Response) {
    await ragEngineService.clearChatHistory(req.user!.sub);
    res.status(200).json({ success: true, message: "Chat history cleared" });
  },
};
