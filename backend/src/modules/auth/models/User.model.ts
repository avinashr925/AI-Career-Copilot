import { Schema, model, Document, Types } from "mongoose";

export type UserRole = "user" | "admin";
export type AuthProvider = "local" | "google";
export type LearningPreference = "video" | "reading" | "hands_on" | "mentorship" | "bootcamp";

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash?: string; // absent for OAuth-only accounts
  provider: AuthProvider;
  googleId?: string;
  role: UserRole;
  isEmailVerified: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpires?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpires?: Date;
  onboarding: {
    completed: boolean;
    currentStep: number; // 0 = not started, 1-5 = in progress, 5 = last step done (completed flips true)
    targetRole?: string;
    targetCompanies: string[];
    experienceLevel?: "student" | "fresher" | "professional";
    careerGoals?: string;
    githubUsername?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    learningPreferences: LearningPreference[];
    resumeFile?: {
      key: string;
      originalName: string;
      mimeType: string;
      size: number;
      uploadedAt: Date;
    };
    college?: string;
    degree?: string;
    graduationYear?: number;
    currentSemester?: number;
    cgpa?: number;
    skills: string[];
    programmingLanguages: string[];
    interests: string[];
    preferredRoles: string[];
    leetcodeUsername?: string;
    codeforcesUsername?: string;
    hackerrankUsername?: string;
    shortTermGoal?: string;
    longTermGoal?: string;
  };
  avatarUrl?: string;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    passwordHash: { type: String, select: false },
    provider: { type: String, enum: ["local", "google"], default: "local" },
    googleId: { type: String, index: true, sparse: true },
    role: { type: String, enum: ["user", "admin"], default: "user" },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, select: false },
    emailVerificationExpires: { type: Date, select: false },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpires: { type: Date, select: false },
    onboarding: {
      completed: { type: Boolean, default: false },
      currentStep: { type: Number, default: 0, min: 0, max: 5 },
      targetRole: { type: String, trim: true, maxlength: 150 },
      targetCompanies: { type: [String], default: [] },
      experienceLevel: { type: String, enum: ["student", "fresher", "professional"] },
      careerGoals: { type: String, trim: true, maxlength: 1000 },
      githubUsername: { type: String, trim: true, maxlength: 100 },
      linkedinUrl: { type: String, trim: true, maxlength: 300 },
      portfolioUrl: { type: String, trim: true, maxlength: 300 },
      learningPreferences: {
        type: [String],
        enum: ["video", "reading", "hands_on", "mentorship", "bootcamp"],
        default: [],
      },
      resumeFile: {
        key: { type: String },
        originalName: { type: String },
        mimeType: { type: String },
        size: { type: Number },
        uploadedAt: { type: Date },
      },
      college: { type: String, trim: true, maxlength: 200 },
      degree: { type: String, trim: true, maxlength: 150 },
      graduationYear: { type: Number },
      currentSemester: { type: Number },
      cgpa: { type: Number },
      skills: { type: [String], default: [] },
      programmingLanguages: { type: [String], default: [] },
      interests: { type: [String], default: [] },
      preferredRoles: { type: [String], default: [] },
      leetcodeUsername: { type: String, trim: true, maxlength: 100 },
      codeforcesUsername: { type: String, trim: true, maxlength: 100 },
      hackerrankUsername: { type: String, trim: true, maxlength: 100 },
      shortTermGoal: { type: String, trim: true, maxlength: 500 },
      longTermGoal: { type: String, trim: true, maxlength: 500 },
    },
    avatarUrl: { type: String },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

export const User = model<IUser>("User", userSchema);
