import { Router } from "express";
import { analyticsController } from "./analytics.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/overview", analyticsController.getOverview);

export default router;
