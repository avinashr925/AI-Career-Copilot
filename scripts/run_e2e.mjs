import { spawn } from "child_process";
import crypto from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PY_SERVER = path.join(__dirname, "e2e_ai_server.py");
const PYTHON_BIN = process.env.PYTHON_BIN || path.join(ROOT, "ai-service/venv/bin/python");

const require = createRequire(path.join(ROOT, "backend/package.json"));

async function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return;
    } catch {
      // keep polling
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const procs = [];
let mongod = null;

async function cleanup() {
  for (const p of procs) {
    try {
      p.kill("SIGTERM");
    } catch {
      // ignore
    }
  }
  if (mongod) {
    try {
      await mongod.stop();
    } catch {
      // ignore
    }
  }
}

try {
  let mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    const { MongoMemoryServer } = require("mongodb-memory-server");
    console.log("Starting MongoMemoryServer for E2E...");
    mongod = await MongoMemoryServer.create();
    mongoUri = mongod.getUri();
  }
  console.log("Using MongoDB at", mongoUri);

  const internalSecret = process.env.INTERNAL_API_SECRET || crypto.randomBytes(24).toString("hex");
  const accessSecret = process.env.JWT_ACCESS_SECRET || crypto.randomBytes(24).toString("hex");
  const refreshSecret = process.env.JWT_REFRESH_SECRET || crypto.randomBytes(24).toString("hex");

  const aiProc = spawn(PYTHON_BIN, [PY_SERVER], {
    env: {
      ...process.env,
      INTERNAL_API_SECRET: internalSecret,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  procs.push(aiProc);
  aiProc.stdout.on("data", (d) => process.stdout.write(`[ai] ${d}`));
  aiProc.stderr.on("data", (d) => process.stderr.write(`[ai] ${d}`));

  await waitForUrl("http://127.0.0.1:8000/health", 60000);
  console.log("AI harness ready on :8000");

  const backendProc = spawn("node", ["dist/server.js"], {
    cwd: path.join(ROOT, "backend"),
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: "4000",
      MONGO_URI: mongoUri,
      CLIENT_URL: "http://localhost:3000",
      AI_SERVICE_URL: "http://127.0.0.1:8000",
      INTERNAL_API_SECRET: internalSecret,
      JWT_ACCESS_SECRET: accessSecret,
      JWT_REFRESH_SECRET: refreshSecret,
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "test-google-client-id.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET || "test-google-client-secret",
      GOOGLE_CALLBACK_URL: process.env.GOOGLE_CALLBACK_URL || "http://localhost:4000/api/v1/auth/google/callback",
      SMTP_HOST: "",
      SMTP_PORT: "0",
      SMTP_USER: "",
      SMTP_PASS: "",
      REDIS_URL: process.env.REDIS_URL || "redis://127.0.0.1:6379",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  procs.push(backendProc);
  backendProc.stdout.on("data", (d) => process.stdout.write(`[backend] ${d}`));
  backendProc.stderr.on("data", (d) => process.stderr.write(`[backend] ${d}`));

  await waitForUrl("http://127.0.0.1:4000/health", 30000);
  console.log("Backend ready on :4000");

  const frontendProc = spawn("npx", ["next", "start", "-p", "3000"], {
    cwd: path.join(ROOT, "frontend"),
    env: {
      ...process.env,
      BACKEND_URL: "http://127.0.0.1:4000",
      NEXT_PUBLIC_API_URL: "/api/v1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  procs.push(frontendProc);
  frontendProc.stderr.on("data", (d) => process.stderr.write(`[frontend] ${d}`));

  await waitForUrl("http://127.0.0.1:3000/", 30000);
  console.log("Frontend ready on :3000");

  const exitCode = await new Promise((resolve) => {
    const pw = spawn("npx", ["playwright", "test"], {
      cwd: path.join(ROOT, "frontend"),
      env: { ...process.env, E2E_BASE_URL: "http://localhost:3000" },
      stdio: "inherit",
    });
    pw.on("close", resolve);
  });

  await cleanup();
  process.exit(exitCode || 0);
} catch (err) {
  console.error("E2E Harness failed:", err);
  await cleanup();
  process.exit(1);
}
