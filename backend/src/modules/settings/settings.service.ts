import { User } from "@modules/auth/models/User.model";
import { RefreshToken } from "@modules/auth/models/RefreshToken.model";
import { NotFoundError } from "@utils/AppError";

export const settingsService = {
  async getSettings(userId: string) {
    const user = await User.findById(userId);
    const activeSessions = await RefreshToken.find({ user: userId, revoked: false }).sort({ createdAt: -1 });

    return {
      profile: {
        name: user?.name,
        email: user?.email,
        avatarUrl: user?.avatarUrl,
        provider: user?.provider,
      },
      preferences: {
        theme: user?.preferences?.theme ?? "system",
        emailAlerts: user?.preferences?.emailAlerts ?? true,
        weeklyReport: user?.preferences?.weeklyReport ?? true,
        interviewReminders: user?.preferences?.interviewReminders ?? true,
        deadlineReminders: user?.preferences?.deadlineReminders ?? true,
        jobMatchAlerts: user?.preferences?.jobMatchAlerts ?? true,
      },
      activeSessions: activeSessions.map(s => ({
        id: s._id.toString(),
        userAgent: s.userAgent || "Browser Session",
        ip: s.ip || "Unknown IP",
        createdAt: s.createdAt,
      })),
    };
  },

  async updatePreferences(
    userId: string,
    input: Partial<{
      theme: "light" | "dark" | "system";
      emailAlerts: boolean;
      weeklyReport: boolean;
      interviewReminders: boolean;
      deadlineReminders: boolean;
      jobMatchAlerts: boolean;
    }>
  ) {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError("User not found");
    if (!user.preferences) {
      user.preferences = {
        theme: "system",
        emailAlerts: true,
        weeklyReport: true,
        interviewReminders: true,
        deadlineReminders: true,
        jobMatchAlerts: true,
      };
    }
    if (input.theme && ["light", "dark", "system"].includes(input.theme)) {
      user.preferences.theme = input.theme;
    }
    if (typeof input.emailAlerts === "boolean") user.preferences.emailAlerts = input.emailAlerts;
    if (typeof input.weeklyReport === "boolean") user.preferences.weeklyReport = input.weeklyReport;
    if (typeof input.interviewReminders === "boolean") user.preferences.interviewReminders = input.interviewReminders;
    if (typeof input.deadlineReminders === "boolean") user.preferences.deadlineReminders = input.deadlineReminders;
    if (typeof input.jobMatchAlerts === "boolean") user.preferences.jobMatchAlerts = input.jobMatchAlerts;
    await user.save();
    return user.preferences;
  },

  async revokeSession(userId: string, sessionId: string) {
    const result = await RefreshToken.updateOne({ _id: sessionId, user: userId }, { revoked: true });
    if (result.matchedCount === 0) {
      throw new NotFoundError("Session not found");
    }
  },
};
