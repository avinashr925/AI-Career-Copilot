import { NextFunction, Request, Response } from "express";
import { AppError } from "@utils/AppError";
import { env } from "@config/env";
import { logger } from "@utils/logger";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, "ROUTE_NOT_FOUND"));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: Error, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    if (!err.isOperational) {
      logger.error({ msg: "Non-operational AppError", err });
    }
    return res.status(err.statusCode).json({
      success: false,
      error: { code: err.code, message: err.message },
    });
  }

  // Mongoose duplicate key
  if ((err as any).code === 11000) {
    return res.status(409).json({
      success: false,
      error: { code: "DUPLICATE_KEY", message: "A record with this value already exists" },
    });
  }

  logger.error({ msg: "Unhandled error", err, path: req.originalUrl });

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: env.NODE_ENV === "production" ? "Something went wrong" : err.message,
      stack: env.NODE_ENV === "production" ? undefined : err.stack,
    },
  });
}
