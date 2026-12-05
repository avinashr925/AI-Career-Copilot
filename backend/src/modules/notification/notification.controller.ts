import { Request, Response } from "express";
import { notificationService } from "./notification.service";

export const notificationController = {
  async getAll(req: Request, res: Response) {
    const notifications = await notificationService.getUserNotifications(req.user!.sub);
    const unreadCount = notifications.filter((n) => !n.read).length;
    res.status(200).json({ success: true, data: { notifications, unreadCount } });
  },

  async getUnreadCount(req: Request, res: Response) {
    const unreadCount = await notificationService.getUnreadCount(req.user!.sub);
    res.status(200).json({ success: true, data: { unreadCount } });
  },

  async markRead(req: Request, res: Response) {
    await notificationService.markAsRead(req.user!.sub, req.params.id);
    res.status(200).json({ success: true, message: "Notification marked as read" });
  },

  async markAllRead(req: Request, res: Response) {
    await notificationService.markAllAsRead(req.user!.sub);
    res.status(200).json({ success: true, message: "All notifications marked as read" });
  },
};
