import mongoose from "mongoose";
import { env } from "./env";
import { logger } from "@utils/logger";

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 3000;

export async function connectDB(retryCount = 0): Promise<void> {
  try {
    mongoose.set("strictQuery", true);
    await mongoose.connect(env.MONGO_URI, {
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 10000,
    });
    logger.info({ msg: "MongoDB connected", host: mongoose.connection.host });

    mongoose.connection.on("error", (err) => {
      logger.error({ msg: "MongoDB connection error", err });
    });

    mongoose.connection.on("disconnected", () => {
      logger.warn("MongoDB disconnected");
    });
  } catch (err) {
    if (retryCount < MAX_RETRIES) {
      logger.warn(
        `MongoDB connection failed (attempt ${retryCount + 1}/${MAX_RETRIES}). Retrying in ${RETRY_DELAY_MS}ms...`
      );
      await new Promise((res) => setTimeout(res, RETRY_DELAY_MS));
      return connectDB(retryCount + 1);
    }
    logger.error({ msg: "MongoDB connection failed permanently", err });
    process.exit(1);
  }
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
