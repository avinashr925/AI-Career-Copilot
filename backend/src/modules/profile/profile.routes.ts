import { Router } from "express";
import { profileController } from "./profile.controller";
import { requireAuth } from "@middleware/auth";
import { validate } from "@middleware/validate";
import { resumeUploadMiddleware } from "./upload/resume.upload";
import {
  roleStepSchema,
  companiesStepSchema,
  preferencesStepSchema,
  updateBasicProfileSchema,
} from "./profile.validation";

const router = Router();

router.use(requireAuth); // every route below requires a signed-in user

router.get("/me", profileController.getMe);
router.patch("/basic", validate(updateBasicProfileSchema), profileController.updateBasic);

router.get("/onboarding/status", profileController.getOnboardingStatus);
router.post("/onboarding/resume", resumeUploadMiddleware, profileController.uploadResume);
router.get("/onboarding/resume", profileController.downloadResume);
router.delete("/onboarding/resume", profileController.deleteResume);
router.patch("/onboarding/role", validate(roleStepSchema), profileController.setRoleStep);
router.patch("/onboarding/companies", validate(companiesStepSchema), profileController.setCompaniesStep);
router.patch("/onboarding/preferences", validate(preferencesStepSchema), profileController.setPreferencesStep);

export default router;
