import { Router } from "express";
import { requireAuth, requireRole } from "@middleware/auth";
import { evaluationController } from "./evaluation.controller";

const router = Router();

router.use(requireAuth);

router.get("/latest", evaluationController.latest);
router.get("/suite", evaluationController.getSuite);
router.post("/run", requireRole("admin"), evaluationController.run);
router.post("/suite/run", requireRole("admin"), evaluationController.runSuite);

export default router;
