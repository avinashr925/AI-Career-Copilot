import { Schema, model, Document, Types } from "mongoose";

export interface ICareerRoadmapProgress extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  targetRole: string;
  completedMilestones: string[];
  updatedAt: Date;
}

const careerRoadmapSchema = new Schema<ICareerRoadmapProgress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    targetRole: { type: String, required: true, trim: true },
    completedMilestones: { type: [String], default: [] },
  },
  { timestamps: true }
);

careerRoadmapSchema.index({ userId: 1, targetRole: 1 }, { unique: true });

export const CareerRoadmapProgress = model<ICareerRoadmapProgress>("CareerRoadmapProgress", careerRoadmapSchema);
