import { User } from "@modules/auth/models/User.model";
import { Resume } from "@modules/resume/models/Resume.model";
import { InterviewSession } from "@modules/interview/models/InterviewSession.model";
import { RagChat } from "@modules/rag/models/RagChat.model";
import { AuditLog } from "../models/AuditLog.model";
import { aiClientService } from "@modules/ai/aiClient.service";
import { NotFoundError } from "@utils/AppError";

export const adminService = {
  async getUsers(page = 1, limit = 10) {
    const safePage = Math.max(page, 1);
    const safeLimit = Math.min(Math.max(limit, 1), 100);
    const skip = (safePage - 1) * safeLimit;
    const [users, total] = await Promise.all([
      User.find().sort({ createdAt: -1 }).skip(skip).limit(safeLimit),
      User.countDocuments(),
    ]);

    return {
      users: users.map((u) => ({
        id: u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
        isEmailVerified: u.isEmailVerified,
        onboardingCompleted: u.onboarding.completed,
        targetRole: u.onboarding.targetRole || "N/A",
        createdAt: u.createdAt,
      })),
      total,
      page: safePage,
      totalPages: Math.ceil(total / safeLimit),
    };
  },

  async getSystemMetrics(adminId = "system_admin") {
    const [totalUsers, totalResumes, totalInterviews, activeSessions, recentLogs, activeChatsCount] =
      await Promise.all([
        User.countDocuments(),
        Resume.countDocuments(),
        InterviewSession.countDocuments(),
        InterviewSession.countDocuments({ status: "in_progress" }),
        AuditLog.find().sort({ timestamp: -1 }).limit(20),
        RagChat.countDocuments(),
      ]);

    const totalAiSessions = activeSessions + activeChatsCount;

    const auditLogs = recentLogs.map((l) => ({
      id: l._id.toString(),
      action: l.action,
      actor: l.actor,
      target: l.target || "system",
      timestamp: l.timestamp.toISOString(),
    }));

    let llmCosts: any = null;
    let aiHealthy = false;
    try {
      const [healthy, costs] = await Promise.all([
        aiClientService.isHealthy(),
        aiClientService.getDailyLlmCosts(7, adminId).catch(() => null),
      ]);
      aiHealthy = healthy;
      llmCosts = costs;
    } catch {
      aiHealthy = false;
    }

    return {
      overview: {
        totalUsers,
        totalResumes,
        totalInterviews,
        activeAiSessions: totalAiSessions,
        systemHealth: aiHealthy ? "Operational" : "Gateway Only (AI Service Unreachable)",
      },
      aiPerformance: llmCosts
        ? {
            totalSpentUsd7d: llmCosts.total_spent_usd ?? 0,
            daysTracked: llmCosts.days_tracked ?? 0,
            dailyBreakdown: llmCosts.daily_breakdown ?? [],
          }
        : null,
      auditLogs,
    };
  },

  async updateUserRole(targetUserId: string, role: "user" | "admin", actor = "admin") {
    const user = await User.findById(targetUserId);
    if (!user) throw new NotFoundError("User not found");
    user.role = role;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    await AuditLog.create({
      action: "USER_ROLE_UPDATED",
      actor,
      target: user.email,
      details: { newRole: role },
    });

    return user;
  },
};
