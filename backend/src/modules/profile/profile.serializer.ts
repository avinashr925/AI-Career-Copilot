import { IUser } from "@modules/auth/models/User.model";
import { TOTAL_STEPS } from "./profile.service";

export function toProfile(user: IUser) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl,
    role: user.role,
    isEmailVerified: user.isEmailVerified,
    onboarding: toOnboardingStatus(user),
    createdAt: user.createdAt,
  };
}

export function toOnboardingStatus(user: IUser) {
  const { onboarding } = user;
  return {
    completed: onboarding.completed,
    currentStep: onboarding.currentStep,
    totalSteps: TOTAL_STEPS,
    targetRole: onboarding.targetRole,
    experienceLevel: onboarding.experienceLevel,
    careerGoals: onboarding.careerGoals,
    targetCompanies: onboarding.targetCompanies,
    githubUsername: onboarding.githubUsername,
    linkedinUrl: onboarding.linkedinUrl,
    portfolioUrl: onboarding.portfolioUrl,
    learningPreferences: onboarding.learningPreferences,
    college: onboarding.college,
    degree: onboarding.degree,
    branch: onboarding.branch,
    graduationYear: onboarding.graduationYear,
    currentSemester: onboarding.currentSemester,
    cgpa: onboarding.cgpa,
    skills: onboarding.skills,
    programmingLanguages: onboarding.programmingLanguages,
    interests: onboarding.interests,
    preferredRoles: onboarding.preferredRoles,
    preferredLocations: onboarding.preferredLocations || [],
    workModePreference: onboarding.workModePreference || "any",
    jobTypePreference: onboarding.jobTypePreference || "both",
    leetcodeUsername: onboarding.leetcodeUsername,
    codeforcesUsername: onboarding.codeforcesUsername,
    hackerrankUsername: onboarding.hackerrankUsername,
    shortTermGoal: onboarding.shortTermGoal,
    longTermGoal: onboarding.longTermGoal,
    resume:
      onboarding.resumeFile && onboarding.resumeFile.key
        ? {
            originalName: onboarding.resumeFile.originalName,
            mimeType: onboarding.resumeFile.mimeType,
            size: onboarding.resumeFile.size,
            uploadedAt: onboarding.resumeFile.uploadedAt,
          }
        : null,
  };
}
