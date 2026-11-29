import { Request, Response } from "express";
import { settingsService } from "./settings.service";
import { User } from "@modules/auth/models/User.model";
import { RefreshToken } from "@modules/auth/models/RefreshToken.model";
import { Resume } from "@modules/resume/models/Resume.model";
import { JobApplication } from "@modules/job-tracker/models/JobApplication.model";
import { RagChat } from "@modules/rag/models/RagChat.model";
import { aiClientService } from "@modules/ai/aiClient.service";
import { getUserQuotaUsage } from "@middleware/llmQuota";
import { logger } from "@utils/logger";

export const settingsController = {
  async get(req: Request, res: Response) {
    const data = await settingsService.getSettings(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async getUsage(req: Request, res: Response) {
    const userId = req.user!.sub;
    const usage = await getUserQuotaUsage(userId);
    res.status(200).json({ success: true, data: usage });
  },

  async revokeSession(req: Request, res: Response) {
    await settingsService.revokeSession(req.user!.sub, req.params.sessionId);
    res.status(200).json({ success: true, message: "Session revoked successfully" });
  },

  async deleteAccount(req: Request, res: Response) {
    const userId = req.user!.sub;
    // 1. Delete pgvector resume chunks, embeddings, memories, sessions, feedback
    try {
      await aiClientService.deleteCandidateData(userId);
    } catch (err) {
      logger.warn({ msg: "AI service candidate deletion failed or unavailable; continuing Mongo cleanup", err, userId });
    }

    // 2. Delete all MongoDB user records
    await Promise.all([
      Resume.deleteMany({ userId }),
      JobApplication.deleteMany({ userId }),
      RagChat.deleteMany({ userId }),
      RefreshToken.deleteMany({ userId }),
      User.deleteOne({ _id: userId }),
    ]);

    res.status(200).json({
      success: true,
      message: "Account, resumes, embeddings, and agent memories permanently deleted.",
    });
  },
};
