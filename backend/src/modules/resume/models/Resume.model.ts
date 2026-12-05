import { Schema, model, Document, Types } from "mongoose";

export interface IResumeSection {
  contactInfo: {
    name?: string;
    email?: string;
    phone?: string;
    location?: string;
    linkedin?: string;
    github?: string;
    website?: string;
  };
  summary?: string;
  skills: string[];
  experience: Array<{
    title: string;
    company: string;
    location?: string;
    startDate?: string;
    endDate?: string;
    description: string[];
  }>;
  education: Array<{
    degree: string;
    institution: string;
    graduationYear?: string;
    gpa?: string;
  }>;
  projects: Array<{
    name: string;
    description: string;
    technologies: string[];
    link?: string;
  }>;
  certifications: string[];
}

export interface IResume extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  title: string;
  version: number;
  isPrimary: boolean;
  fileMeta: {
    key: string;
    originalName: string;
    mimeType: string;
    size: number;
    uploadedAt: Date;
  };
  rawText: string;
  parsedSections: IResumeSection;
  status: "pending" | "parsed" | "ocr_required" | "failed";
  isScanned: boolean;
  warnings: string[];
  createdAt: Date;
  updatedAt: Date;
}

const resumeSchema = new Schema<IResume>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, default: "Primary Resume" },
    version: { type: Number, required: true, default: 1 },
    isPrimary: { type: Boolean, default: true, index: true },
    fileMeta: {
      key: { type: String, required: true },
      originalName: { type: String, required: true },
      mimeType: { type: String, required: true },
      size: { type: Number, required: true },
      uploadedAt: { type: Date, default: Date.now },
    },
    rawText: { type: String, default: "" },
    parsedSections: {
      contactInfo: {
        name: String,
        email: String,
        phone: String,
        location: String,
        linkedin: String,
        github: String,
        website: String,
      },
      summary: String,
      skills: { type: [String], default: [] },
      experience: [
        {
          title: String,
          company: String,
          location: String,
          startDate: String,
          endDate: String,
          description: [String],
        },
      ],
      education: [
        {
          degree: String,
          institution: String,
          graduationYear: String,
          gpa: String,
        },
      ],
      projects: [
        {
          name: String,
          description: String,
          technologies: [String],
          link: String,
        },
      ],
      certifications: { type: [String], default: [] },
    },
    status: { type: String, enum: ["pending", "parsed", "ocr_required", "failed"], default: "parsed" },
    isScanned: { type: Boolean, default: false },
    warnings: { type: [String], default: [] },
  },
  { timestamps: true }
);

resumeSchema.index({ userId: 1, version: -1 });

export const Resume = model<IResume>("Resume", resumeSchema);
