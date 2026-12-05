import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

/**
 * Fail fast: the process should not boot with a broken/missing config.
 * Every value the app depends on is validated once, here, at startup.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),

  MONGO_URI: z.string().min(1, "MONGO_URI is required"),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("30d"),

  COOKIE_DOMAIN: z.string().optional(),
  CLIENT_URL: z.string().url().default("http://localhost:3000"),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().url().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().default("Career Copilot <no-reply@careercopilot.ai>"),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().default(100),

  // Local disk storage for uploaded files (resumes, etc). Swappable for an
  // S3StorageService later — nothing outside modules/profile/storage knows
  // or cares which implementation is active.
  UPLOAD_DIR: z.string().default("uploads"),
  MAX_RESUME_SIZE_MB: z.coerce.number().default(5),
  AI_SERVICE_URL: z.string().default("http://localhost:8000"),

  // Shared secret for authenticating calls to the AI service.
  INTERNAL_API_SECRET: z.string().min(32, "INTERNAL_API_SECRET must be at least 32 chars"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  GITHUB_TOKEN: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error("❌ Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
