import fs from "fs";
import { MongoMemoryServer } from "mongodb-memory-server";

export default async function globalSetup() {
  if (!process.env.MONGOMS_SYSTEM_BINARY && process.env.CI !== "true") {
    for (const candidate of ["/opt/homebrew/bin/mongod", "/usr/local/bin/mongod"]) {
      if (fs.existsSync(candidate)) {
        process.env.MONGOMS_SYSTEM_BINARY = candidate;
        break;
      }
    }
  }

  const mongod = await MongoMemoryServer.create({
    instance: {
      storageEngine: "wiredTiger",
    },
  });
  process.env.MONGO_TEST_URI = mongod.getUri();
  (globalThis as any).__MONGOD__ = mongod;
}
