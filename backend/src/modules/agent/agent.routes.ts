import { Router } from "express";
import { requireAuth } from "@middleware/auth";
import { llmQuotaMiddleware } from "@middleware/llmQuota";
import { agentController } from "./agent.controller";

const router = Router();

router.use(requireAuth);

router.post("/chat", llmQuotaMiddleware(), agentController.chat);
router.post("/chat/stream", llmQuotaMiddleware(), agentController.streamChat);
router.post("/confirm", agentController.confirmAction);
router.get("/status", agentController.getStatus);
router.get("/sessions", agentController.listSessions);
router.post("/sessions", agentController.createSession);
router.get("/sessions/:sessionId", agentController.getSession);
router.delete("/sessions/:sessionId", agentController.deleteSession);
router.get("/tools", agentController.getTools);
router.get("/memories", agentController.listMemories);
router.delete("/memories/:memoryId", agentController.deleteMemory);

export default router;
