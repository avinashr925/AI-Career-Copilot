import { Schema, model, Document, Types } from "mongoose";

export interface IJobApplication extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  company: string;
  role: string;
  salary?: string;
  location?: string;
  status: "wishlist" | "applied" | "oa" | "interview" | "rejected" | "offer" | "accepted" | "archived";
  applicationUrl?: string;
  interviewDate?: Date;
  notes?: string;
  timeline: Array<{
    status: string;
    date: Date;
    notes?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const jobApplicationSchema = new Schema<IJobApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    company: { type: String, required: true, trim: true, maxlength: 150 },
    role: { type: String, required: true, trim: true, maxlength: 150 },
    salary: { type: String, trim: true, maxlength: 80 },
    location: { type: String, trim: true, maxlength: 150 },
    status: {
      type: String,
      enum: ["wishlist", "applied", "oa", "interview", "rejected", "offer", "accepted", "archived"],
      default: "wishlist",
      index: true,
    },
    applicationUrl: { type: String, trim: true, maxlength: 500 },
    interviewDate: { type: Date },
    notes: { type: String, trim: true, maxlength: 2000 },
    timeline: [
      {
        status: { type: String, required: true },
        date: { type: Date, default: Date.now },
        notes: { type: String, trim: true },
      },
    ],
  },
  { timestamps: true }
);

jobApplicationSchema.index({ userId: 1, status: 1, createdAt: -1 });

export const JobApplication = model<IJobApplication>("JobApplication", jobApplicationSchema);
