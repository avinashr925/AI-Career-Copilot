import { Router } from "express";
import { requireAuth } from "@middleware/auth";
import { jobsDiscoveryController } from "./jobsDiscovery.controller";

const router = Router();

router.use(requireAuth);

router.post("/search", jobsDiscoveryController.search);
router.get("/recommend", jobsDiscoveryController.recommend);
router.post("/ingest", jobsDiscoveryController.ingest);

export default router;
