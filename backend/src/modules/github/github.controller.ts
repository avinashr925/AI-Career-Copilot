import { Request, Response } from "express";
import { githubParserService } from "./services/githubParser.service";

export const githubController = {
  async getOverview(req: Request, res: Response) {
    const data = await githubParserService.getOverview(req.user!.sub);
    res.status(200).json({ success: true, data });
  },

  async syncUser(req: Request, res: Response) {
    const { githubUsername } = req.body;
    if (!githubUsername) {
      return res.status(400).json({ success: false, error: { code: "INVALID_USERNAME", message: "GitHub username is required" } });
    }
    const data = await githubParserService.syncGithubUser(req.user!.sub, githubUsername);
    res.status(200).json({ success: true, data, message: "GitHub profile synced successfully" });
  },
};
