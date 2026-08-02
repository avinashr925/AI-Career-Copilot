import { Router } from "express";
import { githubController } from "./github.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.get("/overview", githubController.getOverview);
router.get("/analysis", githubController.getOverview);
router.post("/sync", githubController.syncUser);

export default router;
