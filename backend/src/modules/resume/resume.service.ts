import { Readable } from "stream";
import { Resume, IResume, IResumeSection } from "./models/Resume.model";
import { User } from "@modules/auth/models/User.model";
import { storageService } from "@modules/profile/storage/storage.factory";
import { matchesDeclaredType } from "@modules/profile/upload/fileSignature";
import { NotFoundError, BadRequestError } from "@utils/AppError";
import { resumeParserService } from "./services/resumeParser.service";
import { resumeQueueService } from "./services/resumeQueue.service";
import { resumeComparisonService, ComparisonResult } from "./services/resumeComparison.service";
import { aiClientService } from "@modules/ai/aiClient.service";
import { recommendationService } from "@modules/ml/services/recommendation.service";
import { logger } from "@utils/logger";

export const resumeService = {
  async uploadResume(
    userId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string }
  ): Promise<IResume> {
    if (!matchesDeclaredType(file.buffer, file.mimetype)) {
      throw new BadRequestError(
        "File content does not match declared file signature",
        "FILE_SIGNATURE_MISMATCH"
      );
    }

    const user = await User.findById(userId);
    if (!user) throw new NotFoundError("User not found");

    const lastResume = await Resume.findOne({ userId }).sort({ version: -1 });
    const nextVersion = lastResume ? lastResume.version + 1 : 1;

    await Resume.updateMany({ userId }, { isPrimary: false });

    const stored = await storageService.save({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      ownerId: userId,
    });

    let rawText = "";
    let parsedSections: IResumeSection;
    let isScanned = false;
    let status: "pending" | "parsed" | "ocr_required" | "failed" = "parsed";
    let warnings: string[] = [];

    const aiParsed = await resumeParserService.parseWithAIService(
      file.buffer,
      file.originalname,
      file.mimetype,
      userId
    );

    if (aiParsed) {
      rawText = aiParsed.rawText;
      parsedSections = aiParsed.sections;
      isScanned = aiParsed.isScanned;
      warnings = aiParsed.warnings;
      if (aiParsed.ocrRequired) {
        status = "ocr_required";
      }
    } else {
      rawText = resumeParserService.extractTextFromBuffer(file.buffer, file.mimetype);
      parsedSections = resumeParserService.parseTextToSections(rawText, user.name, user.email);
      if (!rawText && file.mimetype !== "text/plain") {
        warnings = ["AI parsing service was unavailable; binary document queued for parsing retry."];
      }
    }

    const resumeDoc = await Resume.create({
      userId,
      title: `Resume v${nextVersion} (${file.originalname})`,
      version: nextVersion,
      isPrimary: true,
      fileMeta: {
        key: stored.key,
        originalName: stored.originalName,
        mimeType: stored.mimeType,
        size: stored.size,
        uploadedAt: new Date(),
      },
      rawText,
      parsedSections,
      status,
      isScanned,
      warnings,
    });

    recommendationService.invalidateUserCache(userId);

    if (rawText.trim()) {
      await resumeQueueService.processResumeAsync(userId, resumeDoc._id.toString());
    }

    user.onboarding.resumeFile = {
      key: stored.key,
      originalName: stored.originalName,
      mimeType: stored.mimeType,
      size: stored.size,
      uploadedAt: new Date(),
    };
    if (user.onboarding.currentStep < 1) {
      user.onboarding.currentStep = 1;
    }
    await user.save();

    return resumeDoc;
  },

  async getUserResumes(userId: string): Promise<IResume[]> {
    return Resume.find({ userId }).sort({ version: -1 });
  },

  async getResumeById(userId: string, resumeId: string): Promise<IResume> {
    const resume = await Resume.findOne({ _id: resumeId, userId });
    if (!resume) throw new NotFoundError("Resume not found");
    return resume;
  },

  async getPrimaryResume(userId: string): Promise<IResume> {
    let resume = await Resume.findOne({ userId, isPrimary: true });
    if (!resume) {
      resume = await Resume.findOne({ userId }).sort({ version: -1 });
    }
    if (!resume) throw new NotFoundError("No resume uploaded yet");
    return resume;
  },

  async setPrimaryResume(userId: string, resumeId: string): Promise<IResume> {
    const resume = await Resume.findOne({ _id: resumeId, userId });
    if (!resume) throw new NotFoundError("Resume not found");

    await Resume.updateMany({ userId }, { isPrimary: false });
    resume.isPrimary = true;
    await resume.save();

    recommendationService.invalidateUserCache(userId);

    const user = await User.findById(userId);
    if (user) {
      user.onboarding.resumeFile = resume.fileMeta;
      await user.save();
    }

    if (resume.rawText.trim()) {
      await aiClientService
        .indexResumeForRag(userId, resume._id.toString(), resume.rawText, resume.title)
        .catch(() => {});
    }

    return resume;
  },

  async downloadResumeStream(userId: string, resumeId: string): Promise<{ stream: Readable; meta: IResume["fileMeta"] }> {
    const resume = await this.getResumeById(userId, resumeId);
    const exists = await storageService.exists(resume.fileMeta.key);
    if (!exists) throw new NotFoundError("Resume binary file not found in storage");

    return { stream: storageService.readStream(resume.fileMeta.key), meta: resume.fileMeta };
  },

  async deleteResume(userId: string, resumeId: string): Promise<void> {
    const resume = await Resume.findOne({ _id: resumeId, userId });
    if (!resume) throw new NotFoundError("Resume not found");

    await storageService.delete(resume.fileMeta.key).catch(() => {});
    await Resume.deleteOne({ _id: resumeId });
    recommendationService.invalidateUserCache(userId);

    await aiClientService.deleteCandidateDocument(userId, resumeId).catch((err) => {
      logger.warn({ msg: "Could not delete resume vector chunks from AI service", err: err?.message, userId, resumeId });
    });

    if (resume.isPrimary) {
      const latest = await Resume.findOne({ userId }).sort({ version: -1 });
      if (latest) {
        latest.isPrimary = true;
        await latest.save();
        const user = await User.findById(userId);
        if (user) {
          user.onboarding.resumeFile = latest.fileMeta;
          await user.save();
        }
      } else {
        const user = await User.findById(userId);
        if (user) {
          user.onboarding.resumeFile = undefined;
          await user.save();
        }
      }
    }
  },

  async updateParsedSections(userId: string, resumeId: string, sections: Partial<IResume["parsedSections"]>): Promise<IResume> {
    const resume = await this.getResumeById(userId, resumeId);
    if (sections.summary !== undefined) resume.parsedSections.summary = sections.summary;
    if (sections.skills !== undefined) resume.parsedSections.skills = sections.skills;
    if (sections.experience !== undefined) resume.parsedSections.experience = sections.experience;
    if (sections.education !== undefined) resume.parsedSections.education = sections.education;
    if (sections.projects !== undefined) resume.parsedSections.projects = sections.projects;
    if (sections.certifications !== undefined) resume.parsedSections.certifications = sections.certifications;
    await resume.save();

    recommendationService.invalidateUserCache(userId);

    if (resume.isPrimary) {
      const updatedText = [
        resume.rawText,
        resume.parsedSections.summary || "",
        resume.parsedSections.skills?.length ? `Skills: ${resume.parsedSections.skills.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      if (updatedText.trim()) {
        await aiClientService
          .indexResumeForRag(userId, resume._id.toString(), updatedText, resume.title)
          .catch(() => {});
      }
    }

    return resume;
  },

  async tailorForJob(userId: string, resumeId: string, jobId: string) {
    const resume = await this.getResumeById(userId, resumeId);
    if (resume.rawText.trim()) {
      await aiClientService
        .indexResumeForRag(userId, resume._id.toString(), resume.rawText, resume.title)
        .catch(() => {});
    }
    return aiClientService.tailorResume(userId, jobId);
  },

  async compareResumes(userId: string, versionAId: string, versionBId: string): Promise<ComparisonResult> {
    return resumeComparisonService.compareVersions(userId, versionAId, versionBId);
  },

  async getResumeAnalytics(userId: string) {
    const resumes = await Resume.find({ userId }).sort({ version: 1 });
    return {
      totalVersions: resumes.length,
      latestVersion: resumes.length > 0 ? resumes[resumes.length - 1].version : 0,
      skillsGrowth: resumes.map((r) => ({
        version: r.version,
        title: r.title,
        skillsCount: r.parsedSections.skills.length,
        uploadedAt: r.createdAt,
      })),
    };
  },
};
