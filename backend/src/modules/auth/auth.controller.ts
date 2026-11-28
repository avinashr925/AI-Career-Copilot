import { Request, Response } from "express";
import { authService } from "./auth.service";
import { toPublicUser } from "./auth.serializer";
import { env } from "@config/env";
import { UnauthorizedError } from "@utils/AppError";

const REFRESH_COOKIE_NAME = "cc_refresh_token";

function refreshCookieOptions(rememberMe: boolean) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    domain: env.COOKIE_DOMAIN || undefined,
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 1 * 24 * 60 * 60 * 1000,
    path: "/api/v1/auth",
  };
}

function deviceFromReq(req: Request) {
  return { userAgent: req.headers["user-agent"], ip: req.ip };
}

export const authController = {
  async register(req: Request, res: Response) {
    const user = await authService.register(req.body);
    res.status(201).json({
      success: true,
      data: { user: toPublicUser(user) },
      message: "Account created. Please check your email to verify your account.",
    });
  },

  async login(req: Request, res: Response) {
    const { email, password, rememberMe } = req.body;
    const { user, tokens } = await authService.login(email, password, deviceFromReq(req));

    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(rememberMe));
    res.status(200).json({
      success: true,
      data: { user: toPublicUser(user), accessToken: tokens.accessToken },
    });
  },

  async googleLogin(req: Request, res: Response) {
    const { idToken } = req.body;
    const { user, tokens } = await authService.loginWithGoogle(idToken, deviceFromReq(req));

    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(true));
    res.status(200).json({
      success: true,
      data: { user: toPublicUser(user), accessToken: tokens.accessToken },
    });
  },

  async refresh(req: Request, res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) throw new UnauthorizedError("No refresh token provided", "REFRESH_MISSING");

    const tokens = await authService.refresh(rawRefresh, deviceFromReq(req));
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(true));
    res.status(200).json({ success: true, data: { accessToken: tokens.accessToken } });
  },

  async logout(req: Request, res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh) await authService.logout(rawRefresh);
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: env.COOKIE_DOMAIN || undefined,
      path: "/api/v1/auth",
    });
    res.status(200).json({ success: true, message: "Logged out" });
  },

  async verifyEmail(req: Request, res: Response) {
    await authService.verifyEmail(req.body.token);
    res.status(200).json({ success: true, message: "Email verified successfully" });
  },

  async forgotPassword(req: Request, res: Response) {
    await authService.forgotPassword(req.body.email);
    res.status(200).json({
      success: true,
      message: "If an account exists for this email, a reset link has been sent.",
    });
  },

  async resetPassword(req: Request, res: Response) {
    await authService.resetPassword(req.body.token, req.body.newPassword);
    res.status(200).json({ success: true, message: "Password reset successfully" });
  },

  async me(req: Request, res: Response) {
    const user = await authService.getById(req.user!.sub);
    res.status(200).json({ success: true, data: { user: toPublicUser(user) } });
  },
};
