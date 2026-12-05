import { Router } from "express";
import { adminController } from "./admin.controller";
import { requireAuth, requireRole } from "@middleware/auth";
import { validateObjectId } from "@middleware/objectId";

const router = Router();

router.use(requireAuth);
router.use(requireRole("admin"));

router.get("/users", adminController.getUsers);
router.get("/metrics", adminController.getMetrics);
router.patch("/users/:userId/role", validateObjectId("userId"), adminController.updateUserRole);
router.get("/crawl-health", adminController.getCrawlHealth);
router.post("/crawl-trigger", adminController.triggerCrawl);
router.get("/llm-costs", adminController.getLlmCosts);

export default router;
