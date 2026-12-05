// Must run before any other module (like @config/env) is imported/evaluated.
process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test_access_secret_that_is_at_least_32_characters_long";
process.env.JWT_REFRESH_SECRET = "test_refresh_secret_that_is_at_least_32_characters_long";
process.env.CLIENT_URL = "http://localhost:3000";
process.env.MONGO_URI = "mongodb://placeholder"; // overwritten below once connected
process.env.UPLOAD_DIR = "uploads-test"; // isolated from the real dev uploads/ dir, wiped after each suite
process.env.INTERNAL_API_SECRET = "test_internal_api_secret_at_least_32_characters_long";

import fs from "fs";
import path from "path";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";

let mongod: MongoMemoryServer | undefined;

beforeAll(async () => {
  const uri =
    process.env.MONGO_TEST_URI ||
    (
      (mongod = await MongoMemoryServer.create({
        instance: { storageEngine: "wiredTiger" },
      })),
      mongod.getUri()
    );
  await mongoose.connect(uri);
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongod) {
    await mongod.stop();
  }

  const testUploadsDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR!);
  fs.rmSync(testUploadsDir, { recursive: true, force: true });
});

export async function registerTestUserAndGetToken(app: any, emailPrefix = "user") {
  const credentials = {
    name: "Test User",
    email: `${emailPrefix}_${Date.now()}@example.com`,
    password: "Password123!",
  };

  const regRes = await request(app).post("/api/v1/auth/register").send(credentials);
  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });

  const token = loginRes.body.data?.accessToken;
  const user = loginRes.body.data?.user || regRes.body.data?.user;

  return {
    token,
    authHeader: `Bearer ${token}`,
    user,
  };
}
