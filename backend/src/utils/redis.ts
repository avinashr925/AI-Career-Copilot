import Redis from "ioredis";
import { env } from "@config/env";
import { logger } from "./logger";

class RedisClientService {
  private client: Redis | null = null;

  getClient(): Redis {
    if (!this.client) {
      this.client = new Redis(env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        retryStrategy(times) {
          const delay = Math.min(times * 200, 2000);
          return delay;
        },
        lazyConnect: true,
      });

      this.client.on("error", (err) => {
        logger.error({ msg: "Redis connection error", err });
      });

      this.client.on("connect", () => {
        logger.info({ msg: "Redis connected successfully" });
      });
    }
    return this.client;
  }
}

export const redisService = new RedisClientService();
