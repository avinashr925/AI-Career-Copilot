import { Router } from "express";
import { settingsController } from "./settings.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/", settingsController.get);
router.get("/usage", settingsController.getUsage);
router.delete("/sessions/:sessionId", settingsController.revokeSession);
router.delete("/account", settingsController.deleteAccount);

export default router;
