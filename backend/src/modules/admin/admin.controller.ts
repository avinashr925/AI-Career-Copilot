import { Request, Response } from "express";
import { adminService } from "./services/admin.service";
import { aiClientService } from "@modules/ai/aiClient.service";

export const adminController = {
  async getUsers(req: Request, res: Response) {
    const page = parseInt(req.query.page as string, 10) || 1;
    const limit = parseInt(req.query.limit as string, 10) || 10;
    const data = await adminService.getUsers(page, limit);
    res.status(200).json({ success: true, data });
  },

  async getMetrics(req: Request, res: Response) {
    const data = await adminService.getSystemMetrics(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async updateUserRole(req: Request, res: Response) {
    const { userId } = req.params;
    const { role } = req.body;
    if (!role || !["user", "admin"].includes(role)) {
      return res.status(400).json({ success: false, error: { code: "INVALID_ROLE", message: "Role must be user or admin" } });
    }
    const updated = await adminService.updateUserRole(userId, role, req.user!.sub);
    res.status(200).json({ success: true, data: { user: updated }, message: "User role updated" });
  },

  async getCrawlHealth(_req: Request, res: Response) {
    const data = await aiClientService.getCrawlHealth();
    res.status(200).json({ success: true, data });
  },

  async triggerCrawl(req: Request, res: Response) {
    const source = typeof req.query.source === "string" ? req.query.source : undefined;
    const data = await aiClientService.triggerCrawl(source, req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async getLlmCosts(req: Request, res: Response) {
    const limitDays = Math.min(Math.max(parseInt(req.query.limitDays as string, 10) || 30, 1), 365);
    const data = await aiClientService.getDailyLlmCosts(limitDays, req.user!.sub);
    res.status(200).json({ success: true, data });
  },
};
