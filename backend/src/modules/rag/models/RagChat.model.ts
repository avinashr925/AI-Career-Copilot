import { Schema, model, Document, Types } from "mongoose";

export interface IRagMessage {
  id: string;
  sender: "user" | "copilot";
  text: string;
  sources?: Array<{
    sourceName: string;
    chunkIndex: number;
    relevanceScore: number;
    snippet: string;
  }>;
  createdAt: Date;
}

export interface IRagChat extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  messages: IRagMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const ragChatSchema = new Schema<IRagChat>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    messages: [
      {
        id: { type: String, required: true },
        sender: { type: String, enum: ["user", "copilot"], required: true },
        text: { type: String, required: true },
        sources: [
          {
            sourceName: String,
            chunkIndex: Number,
            relevanceScore: Number,
            snippet: String,
          },
        ],
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const RagChat = model<IRagChat>("RagChat", ragChatSchema);
