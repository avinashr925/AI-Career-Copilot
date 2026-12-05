import { Router } from "express";
import { notificationController } from "./notification.controller";
import { requireAuth } from "@middleware/auth";
import { validateObjectId } from "@middleware/objectId";

const router = Router();

router.use(requireAuth);

router.get("/", notificationController.getAll);
router.get("/unread-count", notificationController.getUnreadCount);
router.patch("/read-all", notificationController.markAllRead);
router.patch("/:id/read", validateObjectId("id"), notificationController.markRead);

export default router;
