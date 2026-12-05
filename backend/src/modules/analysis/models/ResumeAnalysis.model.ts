import { Schema, model, Document, Types } from "mongoose";

export interface IResumeAnalysis extends Document {
  _id: Types.ObjectId;
  resumeId: Types.ObjectId;
  userId: Types.ObjectId;
  targetRole: string;
  atsScore: number;
  scoreBreakdown: {
    formatScore: number;
    keywordScore: number;
    impactScore: number;
    readabilityScore: number;
    completenessScore: number;
  };
  keywordAnalysis: {
    matched: string[];
    missing: string[];
    keywordDensity: Array<{ keyword: string; count: number }>;
  };
  recruiterImpact: {
    quantifiedBulletRatio: number;
    strongVerbsCount: number;
    passiveVoiceCount: number;
    leadershipSignals: string[];
  };
  extractedEntities: {
    skillsCount: number;
    experienceYearsEstimated: number;
    educationDegree: string;
    certificationsCount: number;
  };
  recruiterSummary?: string;
  scoringMethodology?: string;
  suggestions: Array<{
    type: "critical" | "warning" | "tip";
    category: string;
    title: string;
    description: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const resumeAnalysisSchema = new Schema<IResumeAnalysis>(
  {
    resumeId: { type: Schema.Types.ObjectId, ref: "Resume", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    targetRole: { type: String, default: "Software Engineer" },
    atsScore: { type: Number, required: true, min: 0, max: 100 },
    scoreBreakdown: {
      formatScore: { type: Number, required: true },
      keywordScore: { type: Number, required: true },
      impactScore: { type: Number, required: true },
      readabilityScore: { type: Number, required: true },
      completenessScore: { type: Number, required: true },
    },
    keywordAnalysis: {
      matched: [String],
      missing: [String],
      keywordDensity: [{ keyword: String, count: Number }],
    },
    recruiterImpact: {
      quantifiedBulletRatio: { type: Number, required: true },
      strongVerbsCount: { type: Number, required: true },
      passiveVoiceCount: { type: Number, required: true },
      leadershipSignals: [String],
    },
    extractedEntities: {
      skillsCount: Number,
      experienceYearsEstimated: Number,
      educationDegree: String,
      certificationsCount: Number,
    },
    recruiterSummary: { type: String },
    scoringMethodology: { type: String },
    suggestions: [
      {
        type: { type: String, enum: ["critical", "warning", "tip"], required: true },
        category: String,
        title: String,
        description: String,
      },
    ],
  },
  { timestamps: true }
);

resumeAnalysisSchema.index({ resumeId: 1, userId: 1 }, { unique: true });

export const ResumeAnalysis = model<IResumeAnalysis>("ResumeAnalysis", resumeAnalysisSchema);
