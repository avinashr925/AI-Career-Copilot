import { User } from "@modules/auth/models/User.model";
import { RefreshToken } from "@modules/auth/models/RefreshToken.model";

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
        theme: "dark",
        emailAlerts: true,
        weeklyReport: true,
      },
      activeSessions: activeSessions.map(s => ({
        id: s._id.toString(),
        userAgent: s.userAgent || "Browser Session",
        ip: s.ip || "Unknown IP",
        createdAt: s.createdAt,
      })),
    };
  },

  async revokeSession(userId: string, sessionId: string) {
    await RefreshToken.updateOne({ _id: sessionId, user: userId }, { revoked: true });
  },
};
