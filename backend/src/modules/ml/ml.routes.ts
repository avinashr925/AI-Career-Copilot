import { Router } from "express";
import { mlController } from "./ml.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/predict-fit", mlController.predictFit);
router.get("/metrics", mlController.getMetrics);

export default router;
