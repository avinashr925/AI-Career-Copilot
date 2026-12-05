import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { BadRequestError } from "@utils/AppError";

/**
 * Validates that specified route params are valid 24-char MongoDB ObjectIds
 * so invalid IDs fail with 400 BAD_REQUEST instead of an unhandled Mongoose CastError (500).
 */
export function validateObjectId(...paramNames: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    for (const param of paramNames) {
      const value = req.params[param];
      if (!value || !mongoose.Types.ObjectId.isValid(value)) {
        return next(new BadRequestError(`Invalid identifier for '${param}'`, "INVALID_ID"));
      }
    }
    next();
  };
}
