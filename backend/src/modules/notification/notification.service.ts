import { Notification, INotification } from "./models/Notification.model";

export const notificationService = {
  async getUserNotifications(userId: string): Promise<INotification[]> {
    let list = await Notification.find({ userId }).sort({ createdAt: -1 }).limit(20);
    if (list.length === 0) {
      // Seed default welcome notifications
      list = await Notification.create([
        {
          userId,
          title: "Welcome to AI Career Copilot",
          message: "Your AI Career Copilot profile is fully configured. Explore your ATS score and RAG Copilot chat.",
          type: "success",
          read: false,
          actionUrl: "/dashboard",
        },
        {
          userId,
          title: "Skill Gap Matrix Available",
          message: "See how your technical skills match against requirements at Google, Microsoft, and OpenAI.",
          type: "info",
          read: false,
          actionUrl: "/career",
        },
      ]);
    }
    return list;
  },

  async markAsRead(userId: string, notificationId: string): Promise<void> {
    await Notification.updateOne({ _id: notificationId, userId }, { read: true });
  },

  async markAllAsRead(userId: string): Promise<void> {
    await Notification.updateMany({ userId }, { read: true });
  },
};
