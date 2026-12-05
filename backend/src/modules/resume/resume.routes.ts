import { Router } from "express";
import { resumeController } from "./resume.controller";
import { requireAuth } from "@middleware/auth";
import { validate } from "@middleware/validate";
import { validateObjectId } from "@middleware/objectId";
import { resumeUploadMiddleware } from "@modules/profile/upload/resume.upload";
import { updateResumeSectionsSchema } from "./resume.validation";

const router = Router();

router.use(requireAuth);

router.post("/upload", resumeUploadMiddleware, resumeController.upload);
router.get("/", resumeController.getAll);
router.get("/primary", resumeController.getPrimary);
router.get("/analytics", resumeController.getAnalytics);
router.post("/compare", resumeController.compare);
router.get("/:id", validateObjectId("id"), resumeController.getById);
router.get("/:id/download", validateObjectId("id"), resumeController.download);
router.patch("/:id/primary", validateObjectId("id"), resumeController.setPrimary);
router.patch("/:id/sections", validateObjectId("id"), validate(updateResumeSectionsSchema), resumeController.updateSections);
router.post("/:id/tailor", validateObjectId("id"), resumeController.tailor);
router.delete("/:id", validateObjectId("id"), resumeController.delete);

export default router;
