import { Resume } from "../models/Resume.model";
import { ragEngineService } from "@modules/rag/services/ragEngine.service";
import { logger } from "@utils/logger";

export const resumeQueueService = {
  /**
   * Enqueues an asynchronous processing job for a resume version.
   */
  async processResumeAsync(userId: string, resumeId: string): Promise<void> {
    // Background execution without blocking HTTP response
    setImmediate(async () => {
      try {
        logger.info({ msg: "Starting async background processing for resume", userId, resumeId });

        // Sync vector search index for RAG copilot
        await ragEngineService.indexUserResume(userId);

        await Resume.updateOne({ _id: resumeId }, { status: "parsed" });
        logger.info({ msg: "Async background processing completed successfully", userId, resumeId });
      } catch (err) {
        logger.error({ msg: "Async background processing failed for resume", err, userId, resumeId });
        await Resume.updateOne({ _id: resumeId }, { status: "failed" }).catch(() => {});
      }
    });
  },
};
