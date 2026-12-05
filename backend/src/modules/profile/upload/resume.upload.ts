import { NextFunction, Request, Response } from "express";
import multer, { MulterError } from "multer";
import { env } from "@config/env";
import { BadRequestError } from "@utils/AppError";
import { ALLOWED_RESUME_MIME_TYPES } from "./fileSignature";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_RESUME_SIZE_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_RESUME_MIME_TYPES.includes(file.mimetype as (typeof ALLOWED_RESUME_MIME_TYPES)[number])) {
      return cb(new BadRequestError("Only PDF, DOCX, and TXT resumes are supported", "UNSUPPORTED_FILE_TYPE"));
    }
    cb(null, true);
  },
});

const singleResume = upload.single("resume");

/**
 * Wraps multer so its internal errors (wrong field name, file too large)
 * surface as our own AppError shape instead of an unhandled 500 — multer
 * calls next(err) with a raw MulterError, which errorHandler.ts doesn't
 * otherwise know how to translate.
 */
export function resumeUploadMiddleware(req: Request, res: Response, next: NextFunction) {
  singleResume(req, res, (err) => {
    if (err instanceof MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return next(new BadRequestError(`Resume must be under ${env.MAX_RESUME_SIZE_MB}MB`, "FILE_TOO_LARGE"));
      }
      return next(new BadRequestError(err.message, "UPLOAD_ERROR"));
    }
    if (err) return next(err);
    if (!req.file) return next(new BadRequestError("No resume file provided", "FILE_MISSING"));
    next();
  });
}
