import { Request, Response } from "express";
import { interviewService } from "./services/interview.service";

export const interviewController = {
  async start(req: Request, res: Response) {
    const { category } = req.body;
    if (!category) {
      return res.status(400).json({ success: false, error: { code: "INVALID_CATEGORY", message: "Interview category is required" } });
    }
    const session = await interviewService.startSession(req.user!.sub, category);
    res.status(201).json({ success: true, data: { session }, message: "Mock interview session started" });
  },

  async submitAnswer(req: Request, res: Response) {
    const { sessionId } = req.params;
    const answerText = req.body.answerText || req.body.userAnswer || req.body.answer;
    const questionId = req.body.questionId;

    if (!questionId || !answerText) {
      return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "questionId and answerText are required" } });
    }
    const session = await interviewService.evaluateAnswer(req.user!.sub, sessionId, questionId, answerText);
    res.status(200).json({ success: true, data: { session }, message: "Answer evaluated" });
  },

  async getAll(req: Request, res: Response) {
    const sessions = await interviewService.getUserSessions(req.user!.sub);
    res.status(200).json({ success: true, data: { sessions } });
  },

  async getById(req: Request, res: Response) {
    const session = await interviewService.getSessionById(req.user!.sub, req.params.id);
    res.status(200).json({ success: true, data: { session } });
  },
};
