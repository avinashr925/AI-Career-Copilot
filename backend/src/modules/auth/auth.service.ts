import crypto from "crypto";
import { OAuth2Client } from "google-auth-library";
import { User, IUser } from "./models/User.model";
import { RefreshToken } from "./models/RefreshToken.model";
import { hashPassword, comparePassword } from "@utils/password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "@utils/jwt";
import { sendMail, verificationEmailTemplate, resetPasswordEmailTemplate } from "@utils/mailer";
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from "@utils/AppError";
import { env } from "@config/env";

const googleClient = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

function generateRawToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

interface DeviceInfo {
  userAgent?: string;
  ip?: string;
}

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

async function issueTokenPair(user: IUser, device: DeviceInfo): Promise<TokenPair> {
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    emailVerified: user.isEmailVerified,
  });

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30d ceiling; JWT exp still governs validity

  const doc = await RefreshToken.create({
    user: user._id,
    tokenHash: "pending",
    userAgent: device.userAgent,
    ip: device.ip,
    expiresAt,
  });

  const refreshToken = signRefreshToken({ sub: user._id.toString(), tokenId: doc._id.toString() });
  doc.tokenHash = hashToken(refreshToken);
  await doc.save();

  return { accessToken, refreshToken };
}

export const authService = {
  async register(input: { name: string; email: string; password: string }): Promise<IUser> {
    const existing = await User.findOne({ email: input.email });
    if (existing) {
      throw new ConflictError("An account with this email already exists", "EMAIL_TAKEN");
    }

    const passwordHash = await hashPassword(input.password);
    const rawVerifyToken = generateRawToken();

    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      provider: "local",
      emailVerificationTokenHash: hashToken(rawVerifyToken),
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${rawVerifyToken}`;
    await sendMail({
      to: user.email,
      subject: "Verify your Career Copilot account",
      html: verificationEmailTemplate(user.name, verifyUrl),
    });

    return user;
  },

  async login(email: string, password: string, device: DeviceInfo) {
    const user = await User.findOne({ email }).select("+passwordHash");
    if (!user || !user.passwordHash) {
      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    const valid = await comparePassword(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError("Invalid email or password", "INVALID_CREDENTIALS");
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(user, device);
    return { user, tokens };
  },

  async loginWithGoogle(idToken: string, device: DeviceInfo) {
    if (!googleClient) {
      throw new BadRequestError("Google sign-in is not configured", "GOOGLE_NOT_CONFIGURED");
    }

    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.email) {
      throw new UnauthorizedError("Invalid Google token");
    }

    let user = await User.findOne({ email: payload.email.toLowerCase() });

    if (!user) {
      user = await User.create({
        name: payload.name ?? payload.email.split("@")[0],
        email: payload.email.toLowerCase(),
        provider: "google",
        googleId: payload.sub,
        isEmailVerified: true, // Google has already verified this address
        avatarUrl: payload.picture,
      });
    } else if (!user.googleId) {
      // Existing local account signing in with Google for the first time — link it.
      user.googleId = payload.sub;
      user.isEmailVerified = true;
      await user.save();
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await issueTokenPair(user, device);
    return { user, tokens };
  },

  async refresh(rawRefreshToken: string, device: DeviceInfo): Promise<TokenPair> {
    let payload;
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      throw new UnauthorizedError("Invalid or expired refresh token", "REFRESH_INVALID");
    }

    const stored = await RefreshToken.findById(payload.tokenId);
    if (!stored || stored.revoked || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Refresh token has been revoked", "REFRESH_REVOKED");
    }

    const incomingHash = hashToken(rawRefreshToken);
    if (stored.tokenHash !== incomingHash) {
      // Token reuse detected — someone is replaying an old token. Revoke the whole chain.
      await RefreshToken.updateMany({ user: stored.user }, { revoked: true });
      throw new UnauthorizedError("Token reuse detected — all sessions revoked", "TOKEN_REUSE_DETECTED");
    }

    const user = await User.findById(stored.user);
    if (!user) {
      throw new UnauthorizedError("User no longer exists");
    }

    stored.revoked = true;
    await stored.save();

    return issueTokenPair(user, device);
  },

  async logout(rawRefreshToken: string): Promise<void> {
    try {
      const payload = verifyRefreshToken(rawRefreshToken);
      await RefreshToken.findByIdAndUpdate(payload.tokenId, { revoked: true });
    } catch {
      // Already invalid/expired — logout is idempotent, nothing further to do.
    }
  },

  async verifyEmail(rawToken: string): Promise<void> {
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpires: { $gt: new Date() },
    }).select("+emailVerificationTokenHash +emailVerificationExpires");

    if (!user) {
      throw new BadRequestError("Verification link is invalid or has expired", "TOKEN_INVALID");
    }

    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpires = undefined;
    await user.save();
  },

  async forgotPassword(email: string): Promise<void> {
    const user = await User.findOne({ email });
    if (!user) {
      // Do not reveal whether an account exists.
      return;
    }

    const rawToken = generateRawToken();
    user.passwordResetTokenHash = hashToken(rawToken);
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = `${env.CLIENT_URL}/reset-password?token=${rawToken}`;
    await sendMail({
      to: user.email,
      subject: "Reset your Career Copilot password",
      html: resetPasswordEmailTemplate(user.name, resetUrl),
    });
  },

  async resetPassword(rawToken: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(rawToken);
    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpires: { $gt: new Date() },
    }).select("+passwordResetTokenHash +passwordResetExpires");

    if (!user) {
      throw new BadRequestError("Reset link is invalid or has expired", "TOKEN_INVALID");
    }

    user.passwordHash = await hashPassword(newPassword);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    // Invalidate all existing sessions on password change.
    await RefreshToken.updateMany({ user: user._id }, { revoked: true });
  },

  async getById(userId: string): Promise<IUser> {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError("User not found");
    return user;
  },
};
