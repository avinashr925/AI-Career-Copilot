import { Router } from "express";
import { resumeController } from "./resume.controller";
import { requireAuth } from "@middleware/auth";
import { validate } from "@middleware/validate";
import { resumeUploadMiddleware } from "@modules/profile/upload/resume.upload";
import { updateResumeSectionsSchema } from "./resume.validation";

const router = Router();

router.use(requireAuth);

router.post("/upload", resumeUploadMiddleware, resumeController.upload);
router.get("/", resumeController.getAll);
router.get("/primary", resumeController.getPrimary);
router.get("/analytics", resumeController.getAnalytics);
router.post("/compare", resumeController.compare);
router.get("/:id", resumeController.getById);
router.get("/:id/download", resumeController.download);
router.patch("/:id/primary", resumeController.setPrimary);
router.patch("/:id/sections", validate(updateResumeSectionsSchema), resumeController.updateSections);
router.delete("/:id", resumeController.delete);

export default router;
