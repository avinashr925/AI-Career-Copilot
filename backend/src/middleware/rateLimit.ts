import rateLimit from "express-rate-limit";
import { env } from "@config/env";

export const globalLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  message: { success: false, error: { code: "RATE_LIMITED", message: "Too many requests, slow down." } },
});

// Login/register/forgot-password are brute-force targets — tighter limits.
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  message: {
    success: false,
    error: { code: "AUTH_RATE_LIMITED", message: "Too many attempts. Try again in 15 minutes." },
  },
});
