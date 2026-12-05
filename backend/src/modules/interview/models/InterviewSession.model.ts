import { Schema, model, Document, Types } from "mongoose";

export type InterviewCategory =
  | "dsa"
  | "system_design_hld"
  | "system_design_lld"
  | "behavioral"
  | "hr"
  | "frontend"
  | "backend"
  | "ml";

export interface IQuestionResponse {
  questionId: string;
  questionText: string;
  userAnswer?: string;
  score?: number;
  feedback?: {
    technicalAccuracy: number;
    communicationClarity: number;
    solutionEfficiency: number;
    starFrameworkScore?: number;
    strengths: string[];
    improvements: string[];
  };
}

export interface IInterviewSession extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  category: InterviewCategory;
  title: string;
  status: "in_progress" | "completed";
  questions: IQuestionResponse[];
  overallScore?: number;
  summaryFeedback?: string;
  createdAt: Date;
  updatedAt: Date;
}

const interviewSessionSchema = new Schema<IInterviewSession>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    category: {
      type: String,
      enum: ["dsa", "system_design_hld", "system_design_lld", "behavioral", "hr", "frontend", "backend", "ml"],
      required: true,
    },
    title: { type: String, required: true },
    status: { type: String, enum: ["in_progress", "completed"], default: "in_progress" },
    questions: [
      {
        questionId: String,
        questionText: String,
        userAnswer: String,
        score: Number,
        feedback: {
          technicalAccuracy: Number,
          communicationClarity: Number,
          solutionEfficiency: Number,
          starFrameworkScore: Number,
          strengths: [String],
          improvements: [String],
        },
      },
    ],
    overallScore: Number,
    summaryFeedback: String,
  },
  { timestamps: true }
);

export const InterviewSession = model<IInterviewSession>("InterviewSession", interviewSessionSchema);
