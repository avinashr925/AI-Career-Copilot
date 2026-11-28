import { Readable } from "stream";
import { Resume, IResume, IResumeSection } from "./models/Resume.model";
import { User } from "@modules/auth/models/User.model";
import { storageService } from "@modules/profile/storage/storage.factory";
import { matchesDeclaredType } from "@modules/profile/upload/fileSignature";
import { NotFoundError, BadRequestError } from "@utils/AppError";
import { resumeParserService } from "./services/resumeParser.service";
import { resumeQueueService } from "./services/resumeQueue.service";
import { resumeComparisonService, ComparisonResult } from "./services/resumeComparison.service";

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

    // Compute next version number
    const lastResume = await Resume.findOne({ userId }).sort({ version: -1 });
    const nextVersion = lastResume ? lastResume.version + 1 : 1;

    // Unset primary flag on older versions if this is new primary
    await Resume.updateMany({ userId }, { isPrimary: false });

    // Store in storage layer
    const stored = await storageService.save({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      ownerId: userId,
    });

    // Parse raw text and extract structured sections using AI service or local parser
    let rawText = "";
    let parsedSections: IResumeSection;

    const aiParsed = await resumeParserService.parseWithAIService(file.buffer, file.originalname, file.mimetype);
    if (aiParsed && aiParsed.rawText) {
      rawText = aiParsed.rawText;
      parsedSections = aiParsed.sections;
    } else {
      rawText = resumeParserService.extractTextFromBuffer(file.buffer, file.mimetype);
      parsedSections = resumeParserService.parseTextToSections(rawText, user.name, user.email);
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
      status: "parsed",
    });

    // Enqueue async background vector indexing & background sync
    await resumeQueueService.processResumeAsync(userId, resumeDoc._id.toString());

    // Sync with User onboarding profile for backward compatibility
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

    const user = await User.findById(userId);
    if (user) {
      user.onboarding.resumeFile = resume.fileMeta;
      await user.save();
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

    // If deleted resume was primary, reassign primary to latest remaining version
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
    resume.parsedSections = { ...resume.parsedSections, ...sections };
    await resume.save();
    return resume;
  },

  async compareResumes(userId: string, versionAId: string, versionBId: string): Promise<ComparisonResult> {
    return resumeComparisonService.compareVersions(userId, versionAId, versionBId);
  },

  async getResumeAnalytics(userId: string) {
    const resumes = await Resume.find({ userId }).sort({ version: 1 });
    return {
      totalVersions: resumes.length,
      latestVersion: resumes.length > 0 ? resumes[resumes.length - 1].version : 0,
      skillsGrowth: resumes.map(r => ({
        version: r.version,
        title: r.title,
        skillsCount: r.parsedSections.skills.length,
        uploadedAt: r.createdAt,
      })),
    };
  },
};
