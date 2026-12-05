import crypto from "crypto";
import { Request, Response } from "express";
import { authService } from "./auth.service";
import { toPublicUser } from "./auth.serializer";
import { env } from "@config/env";
import { UnauthorizedError } from "@utils/AppError";
import { CSRF_COOKIE_NAME } from "@middleware/csrf";

const REFRESH_COOKIE_NAME = "cc_refresh_token";
const OAUTH_STATE_COOKIE_NAME = "cc_oauth_state";

function resolvedCookieDomain(): string | undefined {
  return env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== "localhost" ? env.COOKIE_DOMAIN : undefined;
}

function refreshCookieOptions(rememberMe: boolean) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    domain: resolvedCookieDomain(),
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 1 * 24 * 60 * 60 * 1000,
    path: "/api/v1/auth",
  };
}

function oauthStateCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    domain: resolvedCookieDomain(),
    maxAge: 10 * 60 * 1000,
    path: "/api/v1/auth",
  };
}

function setCsrfCookie(res: Response) {
  const csrfToken = crypto.randomBytes(24).toString("hex");
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    domain: resolvedCookieDomain(),
    maxAge: 30 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

function deviceFromReq(req: Request) {
  return { userAgent: req.headers["user-agent"], ip: req.ip };
}

export const authController = {
  async register(req: Request, res: Response) {
    const { user, emailDispatched } = await authService.register(req.body);
    res.status(201).json({
      success: true,
      data: { user: toPublicUser(user), emailDispatched },
      message: emailDispatched
        ? "Account created. Please check your email to verify your account."
        : "Account created. Email delivery is not configured on this server; contact support or use verification token if provided.",
    });
  },

  async resendVerification(req: Request, res: Response) {
    const { emailDispatched } = await authService.resendVerification(req.body.email);
    res.status(200).json({
      success: true,
      data: { emailDispatched },
      message: "If an unverified account exists for this email, a verification link has been sent.",
    });
  },

  async login(req: Request, res: Response) {
    const { email, password, rememberMe } = req.body;
    const { user, tokens } = await authService.login(email, password, deviceFromReq(req));

    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(rememberMe));
    setCsrfCookie(res);
    res.status(200).json({
      success: true,
      data: { user: toPublicUser(user), accessToken: tokens.accessToken },
    });
  },

  async googleLogin(req: Request, res: Response) {
    const { idToken } = req.body;
    const { user, tokens } = await authService.loginWithGoogle(idToken, deviceFromReq(req));

    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(true));
    setCsrfCookie(res);
    res.status(200).json({
      success: true,
      data: { user: toPublicUser(user), accessToken: tokens.accessToken },
    });
  },

  async googleAuthorize(_req: Request, res: Response) {
    const state = crypto.randomBytes(24).toString("hex");
    const url = authService.getGoogleAuthorizationUrl(state);
    res.cookie(OAUTH_STATE_COOKIE_NAME, state, oauthStateCookieOptions());
    res.redirect(302, url);
  },

  async googleCallback(req: Request, res: Response) {
    const clientUrl = env.CLIENT_URL.replace(/\/$/, "");
    const storedState = req.cookies?.[OAUTH_STATE_COOKIE_NAME];
    res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: resolvedCookieDomain(),
      path: "/api/v1/auth",
    });

    const errorParam = typeof req.query.error === "string" ? req.query.error : null;
    const code = typeof req.query.code === "string" ? req.query.code : null;
    const returnedState = typeof req.query.state === "string" ? req.query.state : null;

    if (errorParam || !code || !returnedState || !storedState) {
      return res.redirect(
        302,
        `${clientUrl}/login?oauthError=${encodeURIComponent(errorParam === "access_denied" ? "Google sign-in was cancelled." : "Google authentication failed.")}`
      );
    }

    const expectedBuf = Buffer.from(storedState, "utf8");
    const actualBuf = Buffer.from(returnedState, "utf8");
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return res.redirect(302, `${clientUrl}/login?oauthError=${encodeURIComponent("Invalid OAuth state parameter. Please try again.")}`);
    }

    try {
      const { tokens } = await authService.loginWithGoogleCode(code, deviceFromReq(req));
      res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(true));
      setCsrfCookie(res);
      return res.redirect(302, `${clientUrl}/auth/callback`);
    } catch {
      return res.redirect(
        302,
        `${clientUrl}/login?oauthError=${encodeURIComponent("Unable to complete Google sign-in. Please verify your Google account email or try again.")}`
      );
    }
  },

  async refresh(req: Request, res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (!rawRefresh) throw new UnauthorizedError("No refresh token provided", "REFRESH_MISSING");

    const tokens = await authService.refresh(rawRefresh, deviceFromReq(req));
    res.cookie(REFRESH_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions(true));
    setCsrfCookie(res);
    res.status(200).json({ success: true, data: { accessToken: tokens.accessToken } });
  },

  async logout(req: Request, res: Response) {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawRefresh) await authService.logout(rawRefresh);
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: resolvedCookieDomain(),
      path: "/api/v1/auth",
    });
    res.clearCookie(CSRF_COOKIE_NAME, {
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
      domain: resolvedCookieDomain(),
      path: "/",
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

  async providers(_req: Request, res: Response) {
    res.status(200).json({
      success: true,
      data: {
        googleEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        googleIdTokenEnabled: Boolean(env.GOOGLE_CLIENT_ID),
        emailEnabled: Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS),
      },
    });
  },
};
