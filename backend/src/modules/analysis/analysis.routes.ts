import { Router } from "express";
import { analysisController } from "./analysis.controller";
import { requireAuth } from "@middleware/auth";
import { validateObjectId } from "@middleware/objectId";

const router = Router();

router.use(requireAuth);

router.post("/run/:resumeId", validateObjectId("resumeId"), analysisController.runAnalysis);
router.get("/:resumeId", validateObjectId("resumeId"), analysisController.getAnalysis);
router.get("/:resumeId/report", validateObjectId("resumeId"), analysisController.getReport);

export default router;
