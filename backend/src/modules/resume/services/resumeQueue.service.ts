import { Resume } from "../models/Resume.model";
import { aiClientService } from "@modules/ai/aiClient.service";
import { logger } from "@utils/logger";

export interface ResumeIndexResult {
  status: "indexed" | "failed";
  chunks_indexed: number;
  error?: string;
}

export const resumeQueueService = {
  /**
   * Synchronously indexes a resume version into the AI service vector store so
   * uploaded or updated resumes are immediately available to RAG queries, and
   * accurately records indexingStatus (never marking indexed on failure).
   */
  async processResumeAsync(userId: string, resumeId: string): Promise<ResumeIndexResult> {
    const resume = await Resume.findOne({ _id: resumeId, userId });
    if (!resume || !resume.rawText?.trim()) {
      await Resume.updateOne(
        { _id: resumeId, userId },
        { indexingStatus: "failed", indexedChunksCount: 0, indexingError: "No extracted text to index." }
      ).catch(() => {});
      return { status: "failed", chunks_indexed: 0, error: "No extracted text to index." };
    }

    try {
      logger.info({ msg: "Indexing resume for RAG vector search", userId, resumeId });
      const res = await aiClientService.indexResumeForRag(
        userId,
        resume._id.toString(),
        resume.rawText,
        resume.title,
        resume.parsedSections ? { parsedSections: resume.parsedSections } : undefined
      );
      const chunksIndexed = Number(res?.chunks_indexed ?? 0);
      if (chunksIndexed <= 0) {
        const msg = "Vector indexing returned zero chunks.";
        await Resume.updateOne(
          { _id: resumeId, userId },
          { indexingStatus: "failed", indexedChunksCount: 0, indexingError: msg }
        );
        return { status: "failed", chunks_indexed: 0, error: msg };
      }

      await Resume.updateOne(
        { _id: resumeId, userId },
        {
          indexingStatus: "indexed",
          indexedChunksCount: chunksIndexed,
          indexingError: null,
          lastIndexedAt: new Date(),
        }
      );
      logger.info({ msg: "Resume RAG indexing completed", userId, resumeId, chunksIndexed });
      return { status: "indexed", chunks_indexed: chunksIndexed };
    } catch (err: any) {
      const errorMsg = err?.message || "RAG indexing failed";
      logger.warn({ msg: "Resume RAG indexing failed", err: errorMsg, userId, resumeId });
      await Resume.updateOne(
        { _id: resumeId, userId },
        {
          indexingStatus: "failed",
          indexedChunksCount: 0,
          indexingError: errorMsg,
        }
      ).catch(() => {});
      return { status: "failed", chunks_indexed: 0, error: errorMsg };
    }
  },
};
