import { Notification, INotification } from "./models/Notification.model";
import { JobApplication } from "@modules/job-tracker/models/JobApplication.model";

export const notificationService = {
  /**
   * Syncs genuine upcoming interview reminders (within next 48 hours) into Notification collection
   * without duplicating existing alerts.
   */
  async syncUpcomingReminders(userId: string): Promise<void> {
    const now = new Date();
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const upcomingApps = await JobApplication.find({
      userId,
      interviewDate: { $gte: now, $lte: in48Hours },
      status: { $in: ["applied", "oa", "interview"] },
    }).lean();

    for (const app of upcomingApps) {
      const title = `Upcoming Interview: ${app.company}`;
      const exists = await Notification.exists({ userId, title });
      if (!exists) {
        await Notification.create({
          userId,
          title,
          message: `Your ${app.role} interview at ${app.company} is scheduled for ${new Date(app.interviewDate!).toLocaleDateString()}.`,
          type: "warning",
          read: false,
          actionUrl: "/jobs",
        });
      }
    }
  },

  async getUserNotifications(userId: string): Promise<INotification[]> {
    await this.syncUpcomingReminders(userId).catch(() => {});
    return Notification.find({ userId }).sort({ createdAt: -1 }).limit(30);
  },

  async getUnreadCount(userId: string): Promise<number> {
    return Notification.countDocuments({ userId, read: false });
  },

  async createNotification(input: {
    userId: string;
    title: string;
    message: string;
    type?: "info" | "success" | "warning";
    actionUrl?: string;
  }): Promise<INotification> {
    return Notification.create({
      userId: input.userId,
      title: input.title,
      message: input.message,
      type: input.type || "info",
      read: false,
      actionUrl: input.actionUrl,
    });
  },

  async markAsRead(userId: string, notificationId: string): Promise<void> {
    await Notification.updateOne({ _id: notificationId, userId }, { read: true });
  },

  async markAllAsRead(userId: string): Promise<void> {
    await Notification.updateMany({ userId, read: false }, { read: true });
  },
};
