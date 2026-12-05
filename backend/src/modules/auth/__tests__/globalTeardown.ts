import { MongoMemoryServer } from "mongodb-memory-server";

export default async function globalTeardown() {
  const mongod: MongoMemoryServer | undefined = (globalThis as any).__MONGOD__;
  if (mongod) {
    await mongod.stop();
  }
}
