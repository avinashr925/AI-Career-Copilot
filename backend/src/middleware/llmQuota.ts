import { Request, Response, NextFunction } from "express";
import { redisService } from "@utils/redis";
import { logger } from "@utils/logger";
import { env } from "@config/env";

export interface QuotaConfig {
  requestsPerMinute: number;
  tokensPerDay: number;
}

const DEFAULT_QUOTA: QuotaConfig = {
  requestsPerMinute: 15,
  tokensPerDay: 100_000,
};

/**
 * Enforces per-user LLM quotas:
 * - requests per minute (sliding/fixed window via Redis)
 * - tokens per day (tracked and reset daily)
 */
export function llmQuotaMiddleware(customQuota?: Partial<QuotaConfig>) {
  const quota = { ...DEFAULT_QUOTA, ...customQuota };

  return async (req: Request, res: Response, next: NextFunction) => {
    if (env.NODE_ENV === "test") {
      return next();
    }

    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ success: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } });
    }

    try {
      const redis = redisService.getClient();
      const now = new Date();
      const currentMinute = Math.floor(now.getTime() / 60000);
      const todayDate = now.toISOString().split("T")[0]; // YYYY-MM-DD

      const reqKey = `llm_quota:req:${userId}:${currentMinute}`;
      const tokenKey = `llm_quota:tokens:${userId}:${todayDate}`;

      const [currentReqs, currentTokens] = await Promise.all([
        redis.get(reqKey),
        redis.get(tokenKey),
      ]);

      const reqCount = currentReqs ? parseInt(currentReqs, 10) : 0;
      const tokenCount = currentTokens ? parseInt(currentTokens, 10) : 0;

      if (reqCount >= quota.requestsPerMinute) {
        res.setHeader("Retry-After", "60");
        return res.status(429).json({
          success: false,
          error: {
            code: "LLM_RATE_LIMITED",
            message: `Rate limit exceeded. You can make up to ${quota.requestsPerMinute} AI requests per minute. Please wait a moment.`,
          },
        });
      }

      if (tokenCount >= quota.tokensPerDay) {
        return res.status(429).json({
          success: false,
          error: {
            code: "LLM_DAILY_QUOTA_EXCEEDED",
            message: `Daily token quota of ${quota.tokensPerDay.toLocaleString()} tokens exceeded. Quota resets at 00:00 UTC.`,
          },
        });
      }

      // Increment request counter with 65-second TTL
      const pipeline = redis.pipeline();
      pipeline.incr(reqKey);
      pipeline.expire(reqKey, 65);
      await pipeline.exec();

      // Attach quota info to response locals for controllers to update token usage after completion
      res.locals.llmQuota = {
        tokenKey,
        userId,
        currentReqCount: reqCount + 1,
        currentTokenCount: tokenCount,
        maxTokens: quota.tokensPerDay,
        maxReqs: quota.requestsPerMinute,
      };

      return next();
    } catch (err) {
      logger.error({ msg: "Redis LLM quota check failed; failing open with warning", err });
      return next();
    }
  };
}

/**
 * Record token consumption for a user on a given day.
 */
export async function recordTokenUsage(userId: string, tokensUsed: number): Promise<void> {
  if (tokensUsed <= 0) return;
  try {
    const redis = redisService.getClient();
    const todayDate = new Date().toISOString().split("T")[0];
    const tokenKey = `llm_quota:tokens:${userId}:${todayDate}`;

    const pipeline = redis.pipeline();
    pipeline.incrby(tokenKey, tokensUsed);
    pipeline.expire(tokenKey, 86400 * 2); // 48h TTL
    await pipeline.exec();
  } catch (err) {
    logger.error({ msg: "Failed to record token usage in Redis", err });
  }
}

/**
 * Get current usage stats for a user.
 */
export async function getUserQuotaUsage(userId: string): Promise<{
  requestsThisMinute: number;
  maxRequestsPerMinute: number;
  tokensToday: number;
  maxTokensPerDay: number;
}> {
  try {
    const redis = redisService.getClient();
    const now = new Date();
    const currentMinute = Math.floor(now.getTime() / 60000);
    const todayDate = now.toISOString().split("T")[0];

    const reqKey = `llm_quota:req:${userId}:${currentMinute}`;
    const tokenKey = `llm_quota:tokens:${userId}:${todayDate}`;

    const [currentReqs, currentTokens] = await Promise.all([
      redis.get(reqKey),
      redis.get(tokenKey),
    ]);

    return {
      requestsThisMinute: currentReqs ? parseInt(currentReqs, 10) : 0,
      maxRequestsPerMinute: DEFAULT_QUOTA.requestsPerMinute,
      tokensToday: currentTokens ? parseInt(currentTokens, 10) : 0,
      maxTokensPerDay: DEFAULT_QUOTA.tokensPerDay,
    };
  } catch (err) {
    logger.error({ msg: "Failed to fetch user quota from Redis", err });
    return {
      requestsThisMinute: 0,
      maxRequestsPerMinute: DEFAULT_QUOTA.requestsPerMinute,
      tokensToday: 0,
      maxTokensPerDay: DEFAULT_QUOTA.tokensPerDay,
    };
  }
}
