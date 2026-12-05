import { Router } from "express";
import { authController } from "./auth.controller";
import { validate } from "@middleware/validate";
import { requireAuth } from "@middleware/auth";
import { authLimiter } from "@middleware/rateLimit";
import { verifyCsrfOrigin } from "@middleware/csrf";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  googleAuthSchema,
} from "./auth.validation";

const router = Router();

router.get("/providers", authController.providers);
router.post("/register", authLimiter, validate(registerSchema), authController.register);
router.post("/resend-verification", authLimiter, validate(forgotPasswordSchema), authController.resendVerification);
router.post("/login", authLimiter, validate(loginSchema), authController.login);
router.get("/google", authLimiter, authController.googleAuthorize);
router.get("/google/callback", authLimiter, authController.googleCallback);
router.post("/google", authLimiter, validate(googleAuthSchema), authController.googleLogin);
router.post("/refresh", authLimiter, verifyCsrfOrigin, authController.refresh);
router.post("/logout", verifyCsrfOrigin, authController.logout);
router.post("/verify-email", authLimiter, validate(verifyEmailSchema), authController.verifyEmail);
router.post("/forgot-password", authLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", authLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.get("/me", requireAuth, authController.me);

export default router;
