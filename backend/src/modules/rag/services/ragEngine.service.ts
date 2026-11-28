import { resumeService } from "@modules/resume/resume.service";
import { RagChat, IRagMessage } from "../models/RagChat.model";
import { aiClientService } from "@modules/ai/aiClient.service";
import { logger } from "@utils/logger";
import { BadRequestError } from "@utils/AppError";
import { v4 as uuidv4 } from "uuid";

/**
 * Gateway RAG service: delegates all indexing and retrieval to the Python AI
 * service (single source of truth) and persists chat history in MongoDB.
 */
export const ragEngineService = {
  async indexUserResume(userId: string) {
    const primaryResume = await resumeService.getPrimaryResume(userId);
    if (!primaryResume || !primaryResume.rawText) {
      throw new BadRequestError("Upload a primary resume before indexing.", "NO_PRIMARY_RESUME");
    }

    return aiClientService.indexResumeForRag(
      userId,
      primaryResume._id.toString(),
      primaryResume.rawText,
      primaryResume.title
    );
  },

  async queryRag(userId: string, question: string) {
    const aiRagResult = await aiClientService.queryRag(question, userId);

    const answerWithCitation: string = aiRagResult.answer;
    const sources = (aiRagResult.citations || []).map((c: any) => ({
      sourceName: c.source_name || "Resume Document",
      chunkIndex: c.chunk_index ?? 0,
      relevanceScore: Math.round((c.similarity_score ?? 0) * 100),
      snippet: c.snippet || "",
    }));

    let chat = await RagChat.findOne({ userId });
    if (!chat) {
      chat = await RagChat.create({ userId, messages: [] });
    }

    const userMsg: IRagMessage = {
      id: uuidv4(),
      sender: "user",
      text: question,
      createdAt: new Date(),
    };

    const copilotMsg: IRagMessage = {
      id: uuidv4(),
      sender: "copilot",
      text: answerWithCitation,
      sources,
      createdAt: new Date(),
    };

    chat.messages.push(userMsg, copilotMsg);
    await chat.save();

    return {
      question,
      answer: answerWithCitation,
      sources,
      citations: aiRagResult.citations || [],
      groundedness_score: aiRagResult.groundedness_score ?? 0,
      retrieval_confidence: aiRagResult.retrieval_confidence ?? 0,
      timestamp: new Date().toISOString(),
    };
  },

  async getChatHistory(userId: string) {
    const chat = await RagChat.findOne({ userId });
    return chat ? chat.messages : [];
  },

  async clearChatHistory(userId: string) {
    await RagChat.deleteOne({ userId });
  },
};
