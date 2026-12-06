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
    let parsingConfidence = 0;
    let missingFields: string[] = [];
    let extractionMethod = "deterministic";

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
      parsingConfidence = aiParsed.parsingConfidence;
      missingFields = aiParsed.missingFields;
      extractionMethod = aiParsed.extractionMethod;
      if (aiParsed.ocrRequired) {
        status = "ocr_required";
      }
    } else {
      rawText = resumeParserService.extractTextFromBuffer(file.buffer, file.mimetype);
      parsedSections = resumeParserService.parseTextToSections(rawText);
      const detMeta = resumeParserService.computeConfidence(parsedSections, rawText);
      parsingConfidence = detMeta.confidence;
      missingFields = detMeta.missingFields;
      if (!rawText && file.mimetype !== "text/plain") {
        status = "failed";
        warnings = ["AI parsing service was unavailable; binary document could not be parsed."];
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
      parsingConfidence,
      missingFields,
      extractionMethod,
    });

    recommendationService.invalidateUserCache(userId);

    if (rawText.trim()) {
      await resumeQueueService.processResumeAsync(userId, resumeDoc._id.toString());
    }

    // Re-fetch updated indexingStatus if rawText existed
    const updatedResumeDoc = await Resume.findById(resumeDoc._id);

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

    return updatedResumeDoc || resumeDoc;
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
      await resumeQueueService.processResumeAsync(userId, resume._id.toString());
    }

    return (await Resume.findById(resume._id)) || resume;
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
        if (latest.rawText.trim()) {
          await resumeQueueService.processResumeAsync(userId, latest._id.toString());
        }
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

  async updateParsedSections(userId: string, resumeId: string, sections: any): Promise<IResume> {
    const resume = await this.getResumeById(userId, resumeId);
    if (sections.contactInfo !== undefined) {
      resume.parsedSections.contactInfo = {
        ...(resume.parsedSections.contactInfo || {}),
        ...sections.contactInfo,
      };
    }
    if (sections.summary !== undefined) resume.parsedSections.summary = sections.summary;
    if (sections.skills !== undefined) resume.parsedSections.skills = sections.skills;
    if (sections.experience !== undefined) resume.parsedSections.experience = sections.experience;
    if (sections.education !== undefined) {
      resume.parsedSections.education = sections.education.map((ed: any) => ({
        ...ed,
        graduationYear: ed.graduationYear ?? ed.year,
      }));
    }
    if (sections.projects !== undefined) {
      resume.parsedSections.projects = sections.projects.map((p: any) => ({
        ...p,
        link: p.link ?? p.url,
      }));
    }
    if (sections.certifications !== undefined) resume.parsedSections.certifications = sections.certifications;
    if (sections.awards !== undefined) resume.parsedSections.awards = sections.awards;
    if (sections.competitions !== undefined) resume.parsedSections.competitions = sections.competitions;
    if (sections.publications !== undefined) resume.parsedSections.publications = sections.publications;

    const meta = resumeParserService.computeConfidence(resume.parsedSections, resume.rawText || resume.parsedSections.summary || "");
    resume.parsingConfidence = meta.confidence;
    resume.missingFields = meta.missingFields;
    await resume.save();

    recommendationService.invalidateUserCache(userId);

    if (resume.isPrimary) {
      // Sync canonical skills & profile fields to User.onboarding so onboarding/profile/jobs stay aligned
      const user = await User.findById(userId);
      if (user) {
        if (sections.skills !== undefined) {
          user.onboarding.skills = Array.from(new Set(sections.skills));
        }
        if (sections.contactInfo?.linkedin) user.onboarding.linkedinUrl = sections.contactInfo.linkedin;
        if (sections.contactInfo?.website) user.onboarding.portfolioUrl = sections.contactInfo.website;
        if (sections.education?.[0]) {
          const ed = sections.education[0];
          if (ed.institution) user.onboarding.college = ed.institution;
          if (ed.degree) user.onboarding.degree = ed.degree;
          if (ed.branch) user.onboarding.branch = ed.branch;
        }
        await user.save();
      }

      const updatedText = [
        resume.rawText,
        resume.parsedSections.summary || "",
        resume.parsedSections.skills?.length ? `Skills: ${resume.parsedSections.skills.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join("\n");
      if (updatedText.trim()) {
        try {
          const idxRes = await aiClientService.indexResumeForRag(
            userId,
            resume._id.toString(),
            updatedText,
            resume.title,
            { parsedSections: resume.parsedSections }
          );
          resume.indexingStatus = Number(idxRes?.chunks_indexed ?? 0) > 0 ? "indexed" : "failed";
          resume.indexedChunksCount = Number(idxRes?.chunks_indexed ?? 0);
          resume.indexingError = resume.indexingStatus === "indexed" ? undefined : "Zero chunks indexed";
          resume.lastIndexedAt = new Date();
          await resume.save();
        } catch (err: any) {
          resume.indexingStatus = "failed";
          resume.indexingError = err?.message || "Re-indexing failed";
          await resume.save();
        }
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
