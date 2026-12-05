import { z } from "zod";

export const roleStepSchema = z.object({
  body: z.object({
    targetRole: z.string().trim().min(2, "Target role is required").max(150),
    experienceLevel: z.enum(["student", "fresher", "professional"]),
    careerGoals: z.string().trim().max(1000).optional(),
    preferredRoles: z.array(z.string().trim()).optional().default([]),
    preferredLocations: z.array(z.string().trim()).optional().default([]),
    workModePreference: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
    jobTypePreference: z.enum(["internship", "full-time", "both"]).optional(),
    shortTermGoal: z.string().trim().max(500).optional(),
    longTermGoal: z.string().trim().max(500).optional(),
  }),
});

export const companiesStepSchema = z.object({
  body: z.object({
    targetCompanies: z
      .array(z.string().trim().min(1).max(80))
      .max(10, "List up to 10 target companies")
      .default([]),
    githubUsername: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9-]{1,39}$/, "Not a valid GitHub username")
      .optional()
      .or(z.literal("")),
    linkedinUrl: z.string().trim().url("Not a valid URL").optional().or(z.literal("")),
    portfolioUrl: z.string().trim().url("Not a valid URL").optional().or(z.literal("")),
    leetcodeUsername: z.string().trim().max(100).optional().or(z.literal("")),
    codeforcesUsername: z.string().trim().max(100).optional().or(z.literal("")),
    hackerrankUsername: z.string().trim().max(100).optional().or(z.literal("")),
    college: z.string().trim().max(200).optional().or(z.literal("")),
    degree: z.string().trim().max(150).optional().or(z.literal("")),
    branch: z.string().trim().max(150).optional().or(z.literal("")),
    graduationYear: z.number().int().min(1970).max(2040).optional(),
    currentSemester: z.number().int().min(1).max(16).optional(),
    cgpa: z.number().min(0).max(10).optional(),
  }),
});

export const preferencesStepSchema = z.object({
  body: z.object({
    learningPreferences: z
      .array(z.enum(["video", "reading", "hands_on", "mentorship", "bootcamp"]))
      .min(1, "Pick at least one learning preference"),
    skills: z.array(z.string().trim()).optional().default([]),
    programmingLanguages: z.array(z.string().trim()).optional().default([]),
    interests: z.array(z.string().trim()).optional().default([]),
    preferredLocations: z.array(z.string().trim()).optional(),
    workModePreference: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
    jobTypePreference: z.enum(["internship", "full-time", "both"]).optional(),
  }),
});

export const updateBasicProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120).optional(),
    college: z.string().trim().max(200).optional().or(z.literal("")),
    degree: z.string().trim().max(150).optional().or(z.literal("")),
    branch: z.string().trim().max(150).optional().or(z.literal("")),
    graduationYear: z.number().int().min(1970).max(2040).optional(),
    currentSemester: z.number().int().min(1).max(16).optional(),
    cgpa: z.number().min(0).max(10).optional(),
    skills: z.array(z.string().trim()).optional(),
    programmingLanguages: z.array(z.string().trim()).optional(),
    interests: z.array(z.string().trim()).optional(),
    preferredRoles: z.array(z.string().trim()).optional(),
    preferredLocations: z.array(z.string().trim()).optional(),
    workModePreference: z.enum(["remote", "hybrid", "onsite", "any"]).optional(),
    jobTypePreference: z.enum(["internship", "full-time", "both"]).optional(),
    targetRole: z.string().trim().max(150).optional().or(z.literal("")),
    experienceLevel: z.enum(["student", "fresher", "professional"]).optional(),
    careerGoals: z.string().trim().max(1000).optional().or(z.literal("")),
    targetCompanies: z.array(z.string().trim().min(1).max(80)).max(10).optional(),
    githubUsername: z
      .string()
      .trim()
      .regex(/^[a-zA-Z0-9-]{1,39}$/, "Not a valid GitHub username")
      .optional()
      .or(z.literal("")),
    linkedinUrl: z.string().trim().url("Not a valid URL").optional().or(z.literal("")),
    portfolioUrl: z.string().trim().url("Not a valid URL").optional().or(z.literal("")),
    leetcodeUsername: z.string().trim().max(100).optional().or(z.literal("")),
    codeforcesUsername: z.string().trim().max(100).optional().or(z.literal("")),
    hackerrankUsername: z.string().trim().max(100).optional().or(z.literal("")),
    shortTermGoal: z.string().trim().max(500).optional().or(z.literal("")),
    longTermGoal: z.string().trim().max(500).optional().or(z.literal("")),
  }),
});

export type RoleStepInput = z.infer<typeof roleStepSchema>["body"];
export type CompaniesStepInput = z.infer<typeof companiesStepSchema>["body"];
export type PreferencesStepInput = z.infer<typeof preferencesStepSchema>["body"];
