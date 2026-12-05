import { createApp } from "./app";
import { connectDB, disconnectDB } from "@config/db";
import { env } from "@config/env";
import { logger } from "@utils/logger";
import { redisService } from "@utils/redis";

async function bootstrap() {
  await connectDB();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Career Copilot API listening on port ${env.PORT} [${env.NODE_ENV}]`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received. Shutting down gracefully...`);
    server.close(async () => {
      try {
        await Promise.allSettled([
          disconnectDB(),
          redisService.getClient().quit().catch(() => {}),
        ]);
      } finally {
        logger.info("Shutdown complete.");
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (reason) => {
    logger.error({ msg: "Unhandled promise rejection", reason });
  });
}

bootstrap().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Fatal error during bootstrap:", err);
  process.exit(1);
});
