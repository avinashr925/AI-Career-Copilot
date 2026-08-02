import { Request, Response } from "express";
import { settingsService } from "./settings.service";

export const settingsController = {
  async get(req: Request, res: Response) {
    const data = await settingsService.getSettings(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async revokeSession(req: Request, res: Response) {
    await settingsService.revokeSession(req.user!.sub, req.params.sessionId);
    res.status(200).json({ success: true, message: "Session revoked successfully" });
  },
};
