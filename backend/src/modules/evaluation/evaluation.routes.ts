import { Router } from "express";
import { requireAuth } from "@middleware/auth";
import { evaluationController } from "./evaluation.controller";

const router = Router();

router.use(requireAuth);

router.post("/run", evaluationController.run);
router.get("/latest", evaluationController.latest);
router.get("/suite", evaluationController.getSuite);
router.post("/suite/run", evaluationController.runSuite);

export default router;
