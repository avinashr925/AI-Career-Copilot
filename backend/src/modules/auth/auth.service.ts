import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import { OAuth2Client } from "google-auth-library";
import { User, IUser } from "./models/User.model";
import { RefreshToken } from "./models/RefreshToken.model";
import { hashPassword, comparePassword } from "@utils/password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "@utils/jwt";
import { sendMail, verificationEmailTemplate, resetPasswordEmailTemplate } from "@utils/mailer";
import { BadRequestError, ConflictError, NotFoundError, UnauthorizedError } from "@utils/AppError";
import { env } from "@config/env";

function getGoogleCallbackUrl(): string {
  return env.GOOGLE_CALLBACK_URL || `http://localhost:${env.PORT}/api/v1/auth/google/callback`;
}

let cachedGoogleClient: { key: string; client: OAuth2Client } | null = null;

function getGoogleOAuthClient(): OAuth2Client | null {
  if (!env.GOOGLE_CLIENT_ID) return null;
  const cb = getGoogleCallbackUrl();
  const key = `${env.GOOGLE_CLIENT_ID}:${env.GOOGLE_CLIENT_SECRET || ""}:${cb}`;
  if (!cachedGoogleClient || cachedGoogleClient.key !== key) {
    cachedGoogleClient = {
      key,
      client: new OAuth2Client(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET || undefined, cb),
    };
  }
  return cachedGoogleClient.client;
}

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

async function issueTokenPair(user: IUser, device: DeviceInfo, familyId?: string): Promise<TokenPair> {
  const family = familyId || uuidv4();
  const accessToken = signAccessToken({
    sub: user._id.toString(),
    role: user.role,
    emailVerified: user.isEmailVerified,
    tokenVersion: user.tokenVersion ?? 0,
  });

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const doc = await RefreshToken.create({
    user: user._id,
    family,
    tokenHash: `pending_${uuidv4()}`,
    userAgent: device.userAgent,
    ip: device.ip,
    expiresAt,
  });

  const refreshToken = signRefreshToken({ sub: user._id.toString(), tokenId: doc._id.toString(), family });
  doc.tokenHash = hashToken(refreshToken);
  await doc.save();

  return { accessToken, refreshToken };
}

async function completeGoogleLogin(
  payload: { sub: string; email: string; name?: string; picture?: string },
  device: DeviceInfo
) {
  let user = await User.findOne({ email: payload.email.toLowerCase() });

  if (!user) {
    user = await User.create({
      name: payload.name ?? payload.email.split("@")[0],
      email: payload.email.toLowerCase(),
      provider: "google",
      googleId: payload.sub,
      isEmailVerified: true,
      avatarUrl: payload.picture,
    });
  } else if (!user.googleId) {
    user.googleId = payload.sub;
    user.isEmailVerified = true;
    await user.save();
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueTokenPair(user, device);
  return { user, tokens };
}

export const authService = {
  async register(input: { name: string; email: string; password: string }): Promise<{ user: IUser; emailDispatched: boolean }> {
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
    const { sent } = await sendMail({
      to: user.email,
      subject: "Verify your Career Copilot account",
      html: verificationEmailTemplate(user.name, verifyUrl),
    });

    return { user, emailDispatched: sent };
  },

  async resendVerification(email: string): Promise<{ emailDispatched: boolean }> {
    const user = await User.findOne({ email });
    if (!user || user.isEmailVerified) {
      return { emailDispatched: false };
    }
    const rawVerifyToken = generateRawToken();
    user.emailVerificationTokenHash = hashToken(rawVerifyToken);
    user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    const verifyUrl = `${env.CLIENT_URL}/verify-email?token=${rawVerifyToken}`;
    const { sent } = await sendMail({
      to: user.email,
      subject: "Verify your Career Copilot account",
      html: verificationEmailTemplate(user.name, verifyUrl),
    });
    return { emailDispatched: sent };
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
    const googleClient = getGoogleOAuthClient();
    if (!googleClient || !env.GOOGLE_CLIENT_ID) {
      throw new BadRequestError("Google sign-in is not configured", "GOOGLE_NOT_CONFIGURED");
    }

    const ticket = await googleClient.verifyIdToken({ idToken, audience: env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedError("Google account email must be verified", "GOOGLE_EMAIL_UNVERIFIED");
    }

    return completeGoogleLogin(
      {
        sub: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
      },
      device
    );
  },

  getGoogleAuthorizationUrl(state: string): string {
    const googleClient = getGoogleOAuthClient();
    if (!googleClient || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new BadRequestError("Google OAuth web flow is not configured", "GOOGLE_NOT_CONFIGURED");
    }

    return googleClient.generateAuthUrl({
      access_type: "online",
      scope: ["openid", "email", "profile"],
      state,
      prompt: "select_account",
      redirect_uri: getGoogleCallbackUrl(),
    });
  },

  async loginWithGoogleCode(code: string, device: DeviceInfo) {
    const googleClient = getGoogleOAuthClient();
    if (!googleClient || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new BadRequestError("Google OAuth web flow is not configured", "GOOGLE_NOT_CONFIGURED");
    }

    const { tokens: googleTokens } = await googleClient.getToken({
      code,
      redirect_uri: getGoogleCallbackUrl(),
    });
    if (!googleTokens.id_token) {
      throw new UnauthorizedError("Google did not return a valid ID token", "GOOGLE_TOKEN_MISSING");
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: googleTokens.id_token,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) {
      throw new UnauthorizedError("Google account email must be verified", "GOOGLE_EMAIL_UNVERIFIED");
    }

    return completeGoogleLogin(
      {
        sub: payload.sub,
        email: payload.email,
        name: payload.name,
        picture: payload.picture,
      },
      device
    );
  },

  async refresh(rawRefreshToken: string, device: DeviceInfo): Promise<TokenPair> {
    let payload;
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      throw new UnauthorizedError("Invalid or expired refresh token", "REFRESH_INVALID");
    }

    const stored = await RefreshToken.findById(payload.tokenId);
    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedError("Refresh token has expired or is invalid", "REFRESH_REVOKED");
    }

    const incomingHash = hashToken(rawRefreshToken);

    // Real reuse detection: if a rotated token (already revoked with replacedByTokenHash) is replayed,
    // revoke the entire token family immediately!
    if (stored.revoked && stored.replacedByTokenHash) {
      await RefreshToken.updateMany({ user: stored.user, family: stored.family }, { revoked: true });
      throw new UnauthorizedError("Token reuse detected — session family revoked", "TOKEN_REUSE_DETECTED");
    }

    if (stored.revoked) {
      throw new UnauthorizedError("Refresh token has been revoked", "REFRESH_REVOKED");
    }

    if (stored.tokenHash !== incomingHash) {
      await RefreshToken.updateMany({ user: stored.user, family: stored.family }, { revoked: true });
      throw new UnauthorizedError("Token reuse detected — session family revoked", "TOKEN_REUSE_DETECTED");
    }

    const user = await User.findById(stored.user);
    if (!user) {
      throw new UnauthorizedError("User no longer exists");
    }

    const nextPair = await issueTokenPair(user, device, stored.family);
    stored.revoked = true;
    stored.replacedByTokenHash = hashToken(nextPair.refreshToken);
    await stored.save();

    return nextPair;
  },

  async logout(rawRefreshToken: string): Promise<void> {
    try {
      const payload = verifyRefreshToken(rawRefreshToken);
      await RefreshToken.findByIdAndUpdate(payload.tokenId, { revoked: true });
    } catch {
      // Already invalid/expired — logout is idempotent.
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
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    await user.save();

    await RefreshToken.updateMany({ user: user._id }, { revoked: true });
  },

  async getById(userId: string): Promise<IUser> {
    const user = await User.findById(userId);
    if (!user) throw new NotFoundError("User not found");
    return user;
  },
};
