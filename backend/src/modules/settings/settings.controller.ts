import fs from "fs/promises";
import path from "path";
import { Request, Response } from "express";
import { settingsService } from "./settings.service";
import { User } from "@modules/auth/models/User.model";
import { RefreshToken } from "@modules/auth/models/RefreshToken.model";
import { Resume } from "@modules/resume/models/Resume.model";
import { ResumeAnalysis } from "@modules/analysis/models/ResumeAnalysis.model";
import { InterviewSession } from "@modules/interview/models/InterviewSession.model";
import { Notification } from "@modules/notification/models/Notification.model";
import { JobApplication } from "@modules/job-tracker/models/JobApplication.model";
import { RagChat } from "@modules/rag/models/RagChat.model";
import { AuditLog } from "@modules/admin/models/AuditLog.model";
import { storageService } from "@modules/profile/storage/storage.factory";
import { aiClientService } from "@modules/ai/aiClient.service";
import { getUserQuotaUsage } from "@middleware/llmQuota";
import { CSRF_COOKIE_NAME } from "@middleware/csrf";
import { redisService } from "@utils/redis";
import { env } from "@config/env";
import { logger } from "@utils/logger";

export const settingsController = {
  async get(req: Request, res: Response) {
    const data = await settingsService.getSettings(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async updatePreferences(req: Request, res: Response) {
    const prefs = await settingsService.updatePreferences(req.user!.sub, req.body);
    res.status(200).json({ success: true, data: { preferences: prefs }, message: "Preferences updated" });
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
    const failures: string[] = [];

    // 1. Delete pgvector resume chunks, embeddings, memories, sessions, feedback
    let aiCleanupStatus: "deleted" | "pending_retry" = "deleted";
    try {
      await aiClientService.deleteCandidateData(userId);
    } catch (err: any) {
      aiCleanupStatus = "pending_retry";
      failures.push(`ai_service:${err?.message || "unavailable"}`);
      logger.error({ msg: "AI service candidate deletion failed during account deletion", err: err?.message, userId });
    }

    // 2. Delete physical resume files owned by the user (both Resume docs and onboarding file)
    const [resumes, user] = await Promise.all([
      Resume.find({ userId }).select("fileMeta.key").lean(),
      User.findById(userId).select("onboarding.resumeFile.key email").lean(),
    ]);
    const fileKeys = new Set<string>();
    for (const r of resumes) {
      if (r.fileMeta?.key) fileKeys.add(r.fileMeta.key);
    }
    if (user?.onboarding?.resumeFile?.key) {
      fileKeys.add(user.onboarding.resumeFile.key);
    }
    await Promise.all(
      Array.from(fileKeys).map((key) =>
        storageService.delete(key).catch((err) => {
          failures.push(`storage:${key}:${err?.message || "err"}`);
        })
      )
    );
    // Clean empty user upload directory
    const userUploadDir = path.resolve(process.cwd(), env.UPLOAD_DIR, "resumes", userId);
    await fs.rm(userUploadDir, { recursive: true, force: true }).catch(() => {});

    // 3. Delete Redis quota keys (best effort)
    try {
      const redis = redisService.getClient();
      const today = new Date().toISOString().split("T")[0];
      const currentMinute = Math.floor(Date.now() / 60000);
      await redis.del(`llm_quota:tokens:${userId}:${today}`, `llm_quota:req:${userId}:${currentMinute}`);
    } catch {
      // Redis unavailable in test/dev is non-fatal
    }

    // 4. Delete all MongoDB user records (note RefreshToken uses `user`, not `userId`)
    await Promise.all([
      Resume.deleteMany({ userId }),
      ResumeAnalysis.deleteMany({ userId }),
      InterviewSession.deleteMany({ userId }),
      Notification.deleteMany({ userId }),
      JobApplication.deleteMany({ userId }),
      RagChat.deleteMany({ userId }),
      RefreshToken.deleteMany({ user: userId }),
      User.deleteOne({ _id: userId }),
    ]);

    // 5. Write auditable deletion record (without PII)
    await AuditLog.create({
      action: aiCleanupStatus === "deleted" ? "USER_ACCOUNT_DELETED" : "USER_ACCOUNT_DELETED_AI_RETRY_NEEDED",
      actor: userId,
      target: userId,
      details: failures.length > 0 ? `Cleanup warnings: ${failures.join("; ")}` : "All stores cleaned",
    }).catch(() => {});

    res.clearCookie("cc_refresh_token", {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: env.COOKIE_DOMAIN || undefined,
      path: "/api/v1/auth",
    });
    res.clearCookie(CSRF_COOKIE_NAME, {
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: env.COOKIE_DOMAIN || undefined,
      path: "/",
    });

    res.status(200).json({
      success: true,
      data: { aiCleanupStatus },
      message: "Account, resumes, analyses, interviews, embeddings, and agent memories permanently deleted.",
    });
  },
};
