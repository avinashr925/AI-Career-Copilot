import { Router } from "express";
import { settingsController } from "./settings.controller";
import { requireAuth } from "@middleware/auth";
import { validateObjectId } from "@middleware/objectId";

const router = Router();

router.use(requireAuth);

router.get("/", settingsController.get);
router.patch("/preferences", settingsController.updatePreferences);
router.get("/usage", settingsController.getUsage);
router.delete("/sessions/:sessionId", validateObjectId("sessionId"), settingsController.revokeSession);
router.delete("/account", settingsController.deleteAccount);

export default router;
