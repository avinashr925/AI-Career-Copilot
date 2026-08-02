import { Router } from "express";
import { ragController } from "./rag.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.post("/query", ragController.query);
router.post("/index", ragController.indexUser);
router.get("/history", ragController.getHistory);
router.delete("/history", ragController.clearHistory);

export default router;
