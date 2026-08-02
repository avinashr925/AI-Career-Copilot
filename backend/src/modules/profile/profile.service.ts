import { Readable } from "stream";
import { User, IUser } from "@modules/auth/models/User.model";
import { NotFoundError, BadRequestError } from "@utils/AppError";
import { storageService } from "./storage/storage.factory";
import { matchesDeclaredType } from "./upload/fileSignature";
import { RoleStepInput, CompaniesStepInput, PreferencesStepInput } from "./profile.validation";

const TOTAL_STEPS = 4;

async function loadUser(userId: string): Promise<IUser> {
  const user = await User.findById(userId);
  if (!user) throw new NotFoundError("User not found");
  return user;
}

/** Advances currentStep without ever regressing it if steps are completed out of order. */
function advanceStep(user: IUser, step: number) {
  user.onboarding.currentStep = Math.max(user.onboarding.currentStep, step);
  if (user.onboarding.currentStep >= TOTAL_STEPS) {
    user.onboarding.completed = true;
  }
}

export const profileService = {
  async getProfile(userId: string): Promise<IUser> {
    return loadUser(userId);
  },

  async updateBasicProfile(userId: string, input: any): Promise<IUser> {
    const user = await loadUser(userId);
    if (input.name) user.name = input.name;
    if (input.college !== undefined) user.onboarding.college = input.college;
    if (input.degree !== undefined) user.onboarding.degree = input.degree;
    if (input.graduationYear !== undefined) user.onboarding.graduationYear = input.graduationYear;
    if (input.currentSemester !== undefined) user.onboarding.currentSemester = input.currentSemester;
    if (input.cgpa !== undefined) user.onboarding.cgpa = input.cgpa;
    if (input.skills !== undefined) user.onboarding.skills = input.skills;
    if (input.programmingLanguages !== undefined) user.onboarding.programmingLanguages = input.programmingLanguages;
    if (input.interests !== undefined) user.onboarding.interests = input.interests;
    if (input.preferredRoles !== undefined) user.onboarding.preferredRoles = input.preferredRoles;
    if (input.leetcodeUsername !== undefined) user.onboarding.leetcodeUsername = input.leetcodeUsername;
    if (input.codeforcesUsername !== undefined) user.onboarding.codeforcesUsername = input.codeforcesUsername;
    if (input.hackerrankUsername !== undefined) user.onboarding.hackerrankUsername = input.hackerrankUsername;
    if (input.shortTermGoal !== undefined) user.onboarding.shortTermGoal = input.shortTermGoal;
    if (input.longTermGoal !== undefined) user.onboarding.longTermGoal = input.longTermGoal;
    if (input.githubUsername !== undefined) user.onboarding.githubUsername = input.githubUsername;
    if (input.linkedinUrl !== undefined) user.onboarding.linkedinUrl = input.linkedinUrl;
    if (input.portfolioUrl !== undefined) user.onboarding.portfolioUrl = input.portfolioUrl;
    if (input.targetRole !== undefined) user.onboarding.targetRole = input.targetRole;
    if (input.experienceLevel !== undefined) user.onboarding.experienceLevel = input.experienceLevel;
    if (input.targetCompanies !== undefined) user.onboarding.targetCompanies = input.targetCompanies;
    await user.save();
    return user;
  },

  async uploadResume(
    userId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string }
  ): Promise<IUser> {
    if (!matchesDeclaredType(file.buffer, file.mimetype)) {
      throw new BadRequestError(
        "File content does not match its declared type (possible corrupt or disguised file)",
        "FILE_SIGNATURE_MISMATCH"
      );
    }

    const user = await loadUser(userId);

    // Replace any previously uploaded resume so we don't accumulate orphaned files.
    const previousKey = user.onboarding.resumeFile?.key;

    const stored = await storageService.save({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      ownerId: userId,
    });

    user.onboarding.resumeFile = {
      key: stored.key,
      originalName: stored.originalName,
      mimeType: stored.mimeType,
      size: stored.size,
      uploadedAt: new Date(),
    };
    advanceStep(user, 1);
    await user.save();

    if (previousKey) {
      await storageService.delete(previousKey).catch(() => {
        // Best-effort cleanup — a stray orphaned file is not worth failing the request over.
      });
    }

    return user;
  },

  async getResumeStream(userId: string): Promise<{ stream: Readable; meta: NonNullable<IUser["onboarding"]["resumeFile"]> }> {
    const user = await loadUser(userId);
    const meta = user.onboarding.resumeFile;
    if (!meta || !meta.key) throw new NotFoundError("No resume has been uploaded yet");

    const exists = await storageService.exists(meta.key);
    if (!exists) throw new NotFoundError("Resume file is missing from storage");

    return { stream: storageService.readStream(meta.key), meta };
  },

  async setRoleStep(userId: string, input: RoleStepInput): Promise<IUser> {
    const user = await loadUser(userId);
    user.onboarding.targetRole = input.targetRole;
    user.onboarding.experienceLevel = input.experienceLevel;
    if (input.careerGoals !== undefined) user.onboarding.careerGoals = input.careerGoals;
    if (input.preferredRoles !== undefined) user.onboarding.preferredRoles = input.preferredRoles;
    if (input.shortTermGoal !== undefined) user.onboarding.shortTermGoal = input.shortTermGoal;
    if (input.longTermGoal !== undefined) user.onboarding.longTermGoal = input.longTermGoal;
    advanceStep(user, 2);
    await user.save();
    return user;
  },

  async setCompaniesStep(userId: string, input: CompaniesStepInput): Promise<IUser> {
    const user = await loadUser(userId);
    user.onboarding.targetCompanies = input.targetCompanies;
    if (input.githubUsername !== undefined) user.onboarding.githubUsername = input.githubUsername;
    if (input.linkedinUrl !== undefined) user.onboarding.linkedinUrl = input.linkedinUrl;
    if (input.portfolioUrl !== undefined) user.onboarding.portfolioUrl = input.portfolioUrl;
    if (input.leetcodeUsername !== undefined) user.onboarding.leetcodeUsername = input.leetcodeUsername;
    if (input.codeforcesUsername !== undefined) user.onboarding.codeforcesUsername = input.codeforcesUsername;
    if (input.hackerrankUsername !== undefined) user.onboarding.hackerrankUsername = input.hackerrankUsername;
    if (input.college !== undefined) user.onboarding.college = input.college;
    if (input.degree !== undefined) user.onboarding.degree = input.degree;
    if (input.graduationYear !== undefined) user.onboarding.graduationYear = input.graduationYear;
    if (input.currentSemester !== undefined) user.onboarding.currentSemester = input.currentSemester;
    if (input.cgpa !== undefined) user.onboarding.cgpa = input.cgpa;
    advanceStep(user, 3);
    await user.save();
    return user;
  },

  async setPreferencesStep(userId: string, input: PreferencesStepInput): Promise<IUser> {
    const user = await loadUser(userId);
    user.onboarding.learningPreferences = input.learningPreferences;
    if (input.skills !== undefined) user.onboarding.skills = input.skills;
    if (input.programmingLanguages !== undefined) user.onboarding.programmingLanguages = input.programmingLanguages;
    if (input.interests !== undefined) user.onboarding.interests = input.interests;
    advanceStep(user, 4);
    await user.save();
    return user;
  },

  async deleteResume(userId: string): Promise<void> {
    const user = await loadUser(userId);
    const key = user.onboarding.resumeFile?.key;
    if (!key) throw new NotFoundError("No resume to delete");

    await storageService.delete(key);
    user.onboarding.resumeFile = undefined;
    if (user.onboarding.currentStep >= 1) {
      user.onboarding.currentStep = 0;
      user.onboarding.completed = false;
    }
    await user.save();
  },
};

// Re-exported for tests/other modules that need the step count without
// duplicating the magic number.
export { TOTAL_STEPS };
