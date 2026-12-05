import { Router } from "express";
import { careerController } from "./career.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/score", careerController.getScore);
router.get("/skill-gap", careerController.getSkillGap);
router.get("/roadmap", careerController.getRoadmap);
router.patch("/roadmap/milestone", careerController.toggleMilestone);
router.get("/salary-insights", careerController.getSalaryInsights);

export default router;
