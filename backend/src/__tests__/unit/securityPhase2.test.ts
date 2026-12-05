import fs from "fs";
import path from "path";
import request from "supertest";
import { createApp } from "../../app";
import { registerTestUserAndGetToken } from "../../modules/auth/__tests__/setup";
import { User } from "../../modules/auth/models/User.model";
import { Resume } from "../../modules/resume/models/Resume.model";
import { ResumeAnalysis } from "../../modules/analysis/models/ResumeAnalysis.model";
import { InterviewSession } from "../../modules/interview/models/InterviewSession.model";
import { Notification } from "../../modules/notification/models/Notification.model";
import { RefreshToken } from "../../modules/auth/models/RefreshToken.model";
import { JobApplication } from "../../modules/job-tracker/models/JobApplication.model";
import { RagChat } from "../../modules/rag/models/RagChat.model";

const app = createApp();
const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

describe("Phase 2 Security & Isolation Regression Suite", () => {
  it("exposes /api/v1/jobs/discovery/preview publicly without Auth shadowing", async () => {
    const res = await request(app).get("/api/v1/jobs/discovery/preview");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("blocks regular users from admin-only evaluation and ingestion mutations (RBAC)", async () => {
    const { authHeader } = await registerTestUserAndGetToken(app, "nonadmin");

    const evalRes = await request(app)
      .post("/api/v1/evaluation/suite/run?fast=true")
      .set("Authorization", authHeader);
    expect(evalRes.status).toBe(403);

    const runEvalRes = await request(app)
      .post("/api/v1/evaluation/run")
      .set("Authorization", authHeader);
    expect(runEvalRes.status).toBe(403);

    const ingestRes = await request(app)
      .post("/api/v1/jobs/discovery/ingest")
      .set("Authorization", authHeader);
    expect(ingestRes.status).toBe(403);
  });

  it("rejects invalid ObjectId params with 400 INVALID_ID instead of 500 CastError", async () => {
    const { authHeader } = await registerTestUserAndGetToken(app, "objid");

    const r1 = await request(app).get("/api/v1/resumes/not-a-valid-id").set("Authorization", authHeader);
    expect(r1.status).toBe(400);
    expect(r1.body.error.code).toBe("INVALID_ID");

    const r2 = await request(app).get("/api/v1/jobs/not-an-id").set("Authorization", authHeader);
    expect(r2.status).toBe(400);
    expect(r2.body.error.code).toBe("INVALID_ID");

    const r3 = await request(app).get("/api/v1/analysis/bad-id").set("Authorization", authHeader);
    expect(r3.status).toBe(400);
    expect(r3.body.error.code).toBe("INVALID_ID");
  });

  it("enforces strict validation on PATCH /resumes/:id/sections (no mass assignment)", async () => {
    const { authHeader } = await registerTestUserAndGetToken(app, "sec_patch");
    const up = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", authHeader)
      .attach("resume", validPdfBuffer, { filename: "cv.pdf", contentType: "application/pdf" });
    const resumeId = up.body.data.resume._id;

    const badPatch = await request(app)
      .patch(`/api/v1/resumes/${resumeId}/sections`)
      .set("Authorization", authHeader)
      .send({ unknownInjectedField: "hack", summary: "ok" });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe("VALIDATION_ERROR");

    const okPatch = await request(app)
      .patch(`/api/v1/resumes/${resumeId}/sections`)
      .set("Authorization", authHeader)
      .send({ summary: "Updated summary", skills: ["TypeScript", "PostgreSQL"] });
    expect(okPatch.status).toBe(200);
    expect(okPatch.body.data.resume.parsedSections.summary).toBe("Updated summary");
  });

  it("rejects renamed ZIP/JAR disguised as DOCX without OOXML structure", async () => {
    const { authHeader } = await registerTestUserAndGetToken(app, "zip_spoof");
    const fakeZipDocx = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00, 0x6d, 0x61, 0x6c]);
    const res = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", authHeader)
      .attach("resume", fakeZipDocx, {
        filename: "evil.docx",
        contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("FILE_SIGNATURE_MISMATCH");
  });

  it("handles regex metacharacters safely in job-tracker search (no ReDoS / error)", async () => {
    const { authHeader } = await registerTestUserAndGetToken(app, "redos");
    await request(app)
      .post("/api/v1/jobs")
      .set("Authorization", authHeader)
      .send({ company: "Acme (Corp)", role: "Backend Engineer", status: "wishlist" });

    const res = await request(app)
      .get("/api/v1/jobs?search=(([a-z]+)+)$&page=-5&limit=999")
      .set("Authorization", authHeader);
    expect(res.status).toBe(200);
    expect(res.body.data.jobs).toEqual([]);
  });

  it("performs complete user deletion across all Mongo collections, refresh tokens, and disk files", async () => {
    const { authHeader, user } = await registerTestUserAndGetToken(app, "gdpr_del");
    const userId = user.id;

    // Create resume + file on disk + analysis + interview + notification + job app + rag chat
    const up = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", authHeader)
      .attach("resume", validPdfBuffer, { filename: "gdpr.pdf", contentType: "application/pdf" });
    const resumeId = up.body.data.resume._id;
    const fileKey = up.body.data.resume.fileMeta.key;
    const diskPath = path.resolve(process.cwd(), process.env.UPLOAD_DIR!, fileKey);
    expect(fs.existsSync(diskPath)).toBe(true);

    await request(app).post(`/api/v1/analysis/run/${resumeId}`).set("Authorization", authHeader).send({});
    await request(app).post("/api/v1/interview/start").set("Authorization", authHeader).send({ category: "backend" });
    await request(app).post("/api/v1/jobs").set("Authorization", authHeader).send({ company: "Stripe", role: "SWE" });
    await Notification.create({ userId, title: "Test", message: "Alert", type: "info" });
    await RagChat.create({ userId, messages: [] });

    const delRes = await request(app).delete("/api/v1/settings/account").set("Authorization", authHeader);
    expect(delRes.status).toBe(200);

    // Every store and disk file must be cleaned
    expect(await User.findById(userId)).toBeNull();
    expect(await Resume.countDocuments({ userId })).toBe(0);
    expect(await ResumeAnalysis.countDocuments({ userId })).toBe(0);
    expect(await InterviewSession.countDocuments({ userId })).toBe(0);
    expect(await Notification.countDocuments({ userId })).toBe(0);
    expect(await JobApplication.countDocuments({ userId })).toBe(0);
    expect(await RagChat.countDocuments({ userId })).toBe(0);
    expect(await RefreshToken.countDocuments({ user: userId })).toBe(0);
    expect(fs.existsSync(diskPath)).toBe(false);

    // Existing access token must be immediately rejected
    const meAfter = await request(app).get("/api/v1/auth/me").set("Authorization", authHeader);
    expect(meAfter.status).toBe(401);
  });
});
