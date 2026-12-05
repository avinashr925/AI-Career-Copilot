import { Router } from "express";
import { interviewController } from "./interview.controller";
import { requireAuth } from "@middleware/auth";
import { llmQuotaMiddleware } from "@middleware/llmQuota";
import { validateObjectId } from "@middleware/objectId";

const router = Router();

router.use(requireAuth);

router.post("/start", interviewController.start);
router.post("/sessions/:sessionId/evaluate", validateObjectId("sessionId"), llmQuotaMiddleware(), interviewController.submitAnswer);
router.post("/:sessionId/answer", validateObjectId("sessionId"), llmQuotaMiddleware(), interviewController.submitAnswer);
router.get("/sessions", interviewController.getAll);
router.get("/sessions/:id", validateObjectId("id"), interviewController.getById);

export default router;
