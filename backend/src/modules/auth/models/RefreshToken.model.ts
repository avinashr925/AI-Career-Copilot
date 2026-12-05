import { Schema, model, Document, Types } from "mongoose";

/**
 * We store a hash of each refresh token (never the raw token) so that a DB leak
 * doesn't hand out valid sessions. Rotation: every refresh issues a new token
 * in the same family and revokes the old one, so replayed tokens revoke the whole family.
 */
export interface IRefreshToken extends Document {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  family: string;
  tokenHash: string;
  userAgent?: string;
  ip?: string;
  revoked: boolean;
  replacedByTokenHash?: string;
  expiresAt: Date;
  createdAt: Date;
}

const refreshTokenSchema = new Schema<IRefreshToken>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    family: { type: String, required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    userAgent: { type: String },
    ip: { type: String },
    revoked: { type: Boolean, default: false },
    replacedByTokenHash: { type: String },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

// TTL index: MongoDB automatically purges expired sessions.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = model<IRefreshToken>("RefreshToken", refreshTokenSchema);
