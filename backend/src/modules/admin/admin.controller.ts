import { Request, Response } from "express";
import { adminService } from "./services/admin.service";

export const adminController = {
  async getUsers(req: Request, res: Response) {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const data = await adminService.getUsers(page, limit);
    res.status(200).json({ success: true, data });
  },

  async getMetrics(_req: Request, res: Response) {
    const data = await adminService.getSystemMetrics();
    res.status(200).json({ success: true, data });
  },

  async updateUserRole(req: Request, res: Response) {
    const { userId } = req.params;
    const { role } = req.body;
    if (!role || !["user", "admin"].includes(role)) {
      return res.status(400).json({ success: false, error: { code: "INVALID_ROLE", message: "Role must be user or admin" } });
    }
    const updated = await adminService.updateUserRole(userId, role);
    res.status(200).json({ success: true, data: { user: updated }, message: "User role updated" });
  },
};
