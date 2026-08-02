import jwt, { SignOptions } from "jsonwebtoken";
import { env } from "@config/env";

export interface AccessTokenPayload {
  sub: string; // user id
  role: "user" | "admin";
  emailVerified: boolean;
}

export interface RefreshTokenPayload {
  sub: string;
  tokenId: string; // maps to a stored RefreshToken doc for revocation
}

import { v4 as uuidv4 } from "uuid";

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign({ ...payload, jti: uuidv4() }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  } as SignOptions);
}

export function signRefreshToken(payload: RefreshTokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN,
  } as SignOptions);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
}
