import { Request, Response } from "express";
import { profileService } from "./profile.service";
import { toProfile, toOnboardingStatus } from "./profile.serializer";

export const profileController = {
  async getMe(req: Request, res: Response) {
    const user = await profileService.getProfile(req.user!.sub);
    res.status(200).json({ success: true, data: { profile: toProfile(user) } });
  },

  async updateBasic(req: Request, res: Response) {
    const user = await profileService.updateBasicProfile(req.user!.sub, req.body);
    res.status(200).json({ success: true, data: { profile: toProfile(user) } });
  },

  async getOnboardingStatus(req: Request, res: Response) {
    const user = await profileService.getProfile(req.user!.sub);
    res.status(200).json({ success: true, data: { onboarding: toOnboardingStatus(user) } });
  },

  async uploadResume(req: Request, res: Response) {
    const user = await profileService.uploadResume(req.user!.sub, req.file!);
    res.status(200).json({
      success: true,
      data: { onboarding: toOnboardingStatus(user) },
      message: "Resume uploaded successfully",
    });
  },

  async downloadResume(req: Request, res: Response) {
    const { stream, meta } = await profileService.getResumeStream(req.user!.sub);
    res.setHeader("Content-Type", meta.mimeType);
    res.setHeader("Content-Disposition", `attachment; filename="${meta.originalName}"`);
    stream.pipe(res);
  },

  async deleteResume(req: Request, res: Response) {
    await profileService.deleteResume(req.user!.sub);
    res.status(200).json({ success: true, message: "Resume removed" });
  },

  async setRoleStep(req: Request, res: Response) {
    const user = await profileService.setRoleStep(req.user!.sub, req.body);
    res.status(200).json({ success: true, data: { onboarding: toOnboardingStatus(user) } });
  },

  async setCompaniesStep(req: Request, res: Response) {
    const user = await profileService.setCompaniesStep(req.user!.sub, req.body);
    res.status(200).json({ success: true, data: { onboarding: toOnboardingStatus(user) } });
  },

  async setPreferencesStep(req: Request, res: Response) {
    const user = await profileService.setPreferencesStep(req.user!.sub, req.body);
    res.status(200).json({
      success: true,
      data: { onboarding: toOnboardingStatus(user) },
      message: user.onboarding.completed ? "Onboarding complete!" : undefined,
    });
  },
};
