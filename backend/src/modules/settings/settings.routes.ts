import { Router } from "express";
import { settingsController } from "./settings.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/", settingsController.get);
router.delete("/sessions/:sessionId", settingsController.revokeSession);

export default router;
