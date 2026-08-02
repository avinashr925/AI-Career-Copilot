import { Router } from "express";
import { adminController } from "./admin.controller";
import { requireAuth, requireRole } from "@middleware/auth";

const router = Router();

router.use(requireAuth);
router.use(requireRole("admin"));

router.get("/users", adminController.getUsers);
router.get("/metrics", adminController.getMetrics);
router.patch("/users/:userId/role", adminController.updateUserRole);

export default router;
