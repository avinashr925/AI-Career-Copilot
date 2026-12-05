import { NextFunction, Request, Response } from "express";
import { verifyAccessToken, AccessTokenPayload } from "@utils/jwt";
import { UnauthorizedError, ForbiddenError } from "@utils/AppError";
import { User } from "@modules/auth/models/User.model";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AccessTokenPayload;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;

  if (!token) {
    return next(new UnauthorizedError("Missing access token"));
  }

  let payload: AccessTokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    return next(new UnauthorizedError("Invalid or expired access token", "TOKEN_EXPIRED"));
  }

  // Verify user still exists and tokenVersion has not been invalidated (password reset / logout / role change / deletion)
  const user = await User.findById(payload.sub).select("role isEmailVerified tokenVersion").lean();
  if (!user) {
    return next(new UnauthorizedError("Account no longer exists", "TOKEN_REVOKED"));
  }
  const currentVersion = user.tokenVersion ?? 0;
  if (payload.tokenVersion !== undefined && payload.tokenVersion !== currentVersion) {
    return next(new UnauthorizedError("Session has been invalidated", "TOKEN_REVOKED"));
  }

  req.user = {
    sub: payload.sub,
    role: user.role,
    emailVerified: user.isEmailVerified,
    tokenVersion: currentVersion,
  };
  next();
}

export function requireVerifiedEmail(req: Request, _res: Response, next: NextFunction) {
  if (!req.user?.emailVerified) {
    return next(new ForbiddenError("Please verify your email to continue", "EMAIL_NOT_VERIFIED"));
  }
  next();
}

export function requireRole(...roles: Array<"user" | "admin">) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ForbiddenError("You do not have permission to perform this action"));
    }
    next();
  };
}
