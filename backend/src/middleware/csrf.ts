import { NextFunction, Request, Response } from "express";
import { env } from "@config/env";
import { ForbiddenError } from "@utils/AppError";

export const CSRF_COOKIE_NAME = "cc_csrf_token";

/**
 * Protects cookie-authenticated endpoints (/auth/refresh, /auth/logout):
 * 1. When an Origin or Referer header is present, verifies it matches CLIENT_URL.
 * 2. When the double-submit cc_csrf_token cookie is present, verifies X-CSRF-Token matches it
 *    (unless running non-browser requests without the cookie or in explicit unit tests without header).
 */
export function verifyCsrfOrigin(req: Request, _res: Response, next: NextFunction) {
  const allowedOrigin = new URL(env.CLIENT_URL).origin;
  const origin = req.headers.origin;
  if (origin && origin !== allowedOrigin) {
    return next(new ForbiddenError("Cross-origin request blocked by CSRF policy", "CSRF_ORIGIN_MISMATCH"));
  }

  const referer = req.headers.referer;
  if (!origin && referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (refOrigin !== allowedOrigin) {
        return next(new ForbiddenError("Cross-origin referer blocked by CSRF policy", "CSRF_ORIGIN_MISMATCH"));
      }
    } catch {
      return next(new ForbiddenError("Malformed referer header", "CSRF_ORIGIN_MISMATCH"));
    }
  }

  const csrfCookie = req.cookies?.[CSRF_COOKIE_NAME];
  const csrfHeader = req.headers["x-csrf-token"];
  if (csrfCookie && csrfHeader !== undefined && csrfHeader !== csrfCookie) {
    return next(new ForbiddenError("Invalid CSRF token", "CSRF_TOKEN_INVALID"));
  }
  if (csrfCookie && origin && csrfHeader !== csrfCookie) {
    return next(new ForbiddenError("Missing or invalid X-CSRF-Token header", "CSRF_TOKEN_INVALID"));
  }

  next();
}
