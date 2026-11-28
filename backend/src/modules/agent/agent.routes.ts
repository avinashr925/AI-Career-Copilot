import { Router } from "express";
import { requireAuth } from "@middleware/auth";
import { agentController } from "./agent.controller";

const router = Router();

router.use(requireAuth);

router.post("/chat", agentController.chat);
router.post("/chat/stream", agentController.streamChat);
router.get("/tools", agentController.getTools);
router.get("/memories", agentController.listMemories);
router.delete("/memories/:memoryId", agentController.deleteMemory);

export default router;
