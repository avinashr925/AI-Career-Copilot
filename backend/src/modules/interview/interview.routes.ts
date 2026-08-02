import { Router } from "express";
import { interviewController } from "./interview.controller";
import { requireAuth } from "@middleware/auth";

const router = Router();

router.use(requireAuth);

router.post("/start", interviewController.start);
router.post("/sessions/:sessionId/evaluate", interviewController.submitAnswer);
router.post("/:sessionId/answer", interviewController.submitAnswer);
router.get("/sessions", interviewController.getAll);
router.get("/sessions/:id", interviewController.getById);

export default router;
