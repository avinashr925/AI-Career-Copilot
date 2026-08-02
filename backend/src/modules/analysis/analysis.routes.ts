import { Router } from "express";
import { analysisController } from "./analysis.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.post("/run/:resumeId", analysisController.runAnalysis);
router.get("/:resumeId", analysisController.getAnalysis);
router.get("/:resumeId/report", analysisController.getReport);

export default router;
