import "express-async-errors"; // must be imported before routes so thrown errors in async handlers reach errorHandler
import express, { Application } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import pinoHttp from "pino-http";
import mongoose from "mongoose";

import { env } from "@config/env";
import { logger } from "@utils/logger";
import { globalLimiter } from "@middleware/rateLimit";
import { requestIdMiddleware } from "@middleware/requestId";
import { notFoundHandler, errorHandler } from "@middleware/errorHandler";
import authRoutes from "@modules/auth/auth.routes";
import profileRoutes from "@modules/profile/profile.routes";
import resumeRoutes from "@modules/resume/resume.routes";
import analysisRoutes from "@modules/analysis/analysis.routes";
import mlRoutes from "@modules/ml/ml.routes";
import ragRoutes from "@modules/rag/rag.routes";
import careerRoutes from "@modules/career/career.routes";
import githubRoutes from "@modules/github/github.routes";
import interviewRoutes from "@modules/interview/interview.routes";
import analyticsRoutes from "@modules/analytics/analytics.routes";
import notificationRoutes from "@modules/notification/notification.routes";
import settingsRoutes from "@modules/settings/settings.routes";
import adminRoutes from "@modules/admin/admin.routes";
import jobTrackerRoutes from "@modules/job-tracker/jobTracker.routes";
import jobsDiscoveryRoutes from "@modules/jobs-discovery/jobsDiscovery.routes";
import agentRoutes from "@modules/agent/agent.routes";
import evaluationRoutes from "@modules/evaluation/evaluation.routes";

export function createApp(): Application {
  const app = express();

  app.set("trust proxy", 1); // needed for correct req.ip / rate limiting behind Render/Vercel proxies

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(pinoHttp({ logger }));
  if (env.NODE_ENV !== "production") app.use(morgan("dev"));
  app.use(globalLimiter);

  app.get("/health", (_req, res) => {
    res.status(200).json({ success: true, status: "ok", timestamp: new Date().toISOString() });
  });

  app.get("/readiness", (_req, res) => {
    const isDbConnected = mongoose.connection.readyState === 1;
    if (isDbConnected) {
      res.status(200).json({
        success: true,
        status: "ready",
        database: "connected",
        timestamp: new Date().toISOString(),
      });
    } else {
      res.status(503).json({
        success: false,
        status: "degraded",
        database: "disconnected",
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get("/api/v1/status", async (_req, res) => {
    const { aiClientService } = await import("@modules/ai/aiClient.service");
    let index: any = { status: "unavailable" };
    let llm: any = { operating_mode: "deterministic_fallback", configured: false };
    let aiReachable = false;
    try {
      const [crawlHealth, llmStatus] = await Promise.all([
        aiClientService.getCrawlHealth(),
        aiClientService.getAgentStatus().catch(() => null),
      ]);
      index = crawlHealth;
      if (llmStatus) llm = llmStatus;
      aiReachable = true;
    } catch {
      aiReachable = false;
    }
    const dbReady = mongoose.connection.readyState === 1;
    res.status(200).json({
      success: true,
      data: {
        gateway: dbReady ? "connected" : "disconnected",
        aiService: aiReachable ? "connected" : "degraded",
        vectorSearch: aiReachable && typeof index?.active_jobs === "number" ? "connected" : "degraded",
        llm,
        index,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use("/api/v1/auth", authRoutes);
  app.use("/api/v1/profile", profileRoutes);
  app.use("/api/v1/resumes", resumeRoutes);
  app.use("/api/v1/analysis", analysisRoutes);
  app.use("/api/v1/ml", mlRoutes);
  app.use("/api/v1/rag", ragRoutes);
  app.use("/api/v1/career", careerRoutes);
  app.use("/api/v1/github", githubRoutes);
  app.use("/api/v1/interview", interviewRoutes);
  app.use("/api/v1/analytics", analyticsRoutes);
  app.use("/api/v1/notifications", notificationRoutes);
  app.use("/api/v1/settings", settingsRoutes);
  app.use("/api/v1/admin", adminRoutes);
  // Mount /jobs/discovery before /jobs so public /jobs/discovery/preview isn't shadowed by jobTracker's requireAuth or /:id
  app.use("/api/v1/jobs/discovery", jobsDiscoveryRoutes);
  app.use("/api/v1/jobs", jobTrackerRoutes);
  app.use("/api/v1/agent", agentRoutes);
  app.use("/api/v1/evaluation", evaluationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
