import { Router } from "express";
import { requireAuth, requireRole } from "@middleware/auth";
import { jobsDiscoveryController } from "./jobsDiscovery.controller";

const router = Router();

// Public endpoint for live preview on landing page
router.get("/preview", jobsDiscoveryController.preview);

router.use(requireAuth);

router.post("/search", jobsDiscoveryController.search);
router.get("/recommend", jobsDiscoveryController.recommend);
router.post("/feedback", jobsDiscoveryController.feedback);
router.post("/:jobId/cover-note", jobsDiscoveryController.coverNote);
router.get("/:jobId", jobsDiscoveryController.getJob);
router.post("/ingest", requireRole("admin"), jobsDiscoveryController.ingest);

export default router;
