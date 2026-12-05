import request from "supertest";
import { createApp } from "../../../app";

const app = createApp();

const credentials = {
  name: "Avinash Kumar",
  email: "avinash.profile@example.com",
  password: "StrongPass1!",
};

// Minimal but genuinely valid PDF — starts with the real %PDF- signature so
// it passes both multer's mimetype filter and the content-based check in
// fileSignature.ts.
const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

async function getAccessToken(): Promise<string> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  return res.body.data.accessToken;
}

describe("Profile Module", () => {
  describe("Auth guard", () => {
    it("rejects unauthenticated access to every profile route", async () => {
      const res = await request(app).get("/api/v1/profile/me");
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/profile/me", () => {
    it("returns the profile with onboarding not yet started", async () => {
      const token = await getAccessToken();
      const res = await request(app).get("/api/v1/profile/me").set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.profile.email).toBe(credentials.email);
      expect(res.body.data.profile.onboarding.completed).toBe(false);
      expect(res.body.data.profile.onboarding.currentStep).toBe(0);
    });
  });

  describe("POST /api/v1/profile/onboarding/resume", () => {
    it("uploads a valid PDF and advances step 1", async () => {
      const token = await getAccessToken();
      const res = await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .attach("resume", validPdfBuffer, { filename: "resume.pdf", contentType: "application/pdf" });

      expect(res.status).toBe(200);
      expect(res.body.data.onboarding.currentStep).toBe(1);
      expect(res.body.data.onboarding.resume.originalName).toBe("resume.pdf");
    });

    it("rejects a file whose content doesn't match its declared type", async () => {
      const token = await getAccessToken();
      const fakeBuffer = Buffer.from("this is not really a pdf");
      const res = await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .attach("resume", fakeBuffer, { filename: "resume.pdf", contentType: "application/pdf" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("FILE_SIGNATURE_MISMATCH");
    });

    it("rejects unsupported file types", async () => {
      const token = await getAccessToken();
      const res = await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .attach("resume", Buffer.from("hello"), { filename: "resume.exe", contentType: "application/x-msdownload" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
    });

    it("requires authentication", async () => {
      const res = await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .attach("resume", validPdfBuffer, { filename: "resume.pdf", contentType: "application/pdf" });
      expect(res.status).toBe(401);
    });
  });

  describe("GET /api/v1/profile/onboarding/resume", () => {
    it("streams back the previously uploaded resume", async () => {
      const token = await getAccessToken();
      await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .attach("resume", validPdfBuffer, { filename: "resume.pdf", contentType: "application/pdf" });

      const res = await request(app)
        .get("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .buffer(true)
        .parse((res, cb) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("end", () => cb(null, Buffer.concat(chunks)));
        });

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(Buffer.compare(res.body as Buffer, validPdfBuffer)).toBe(0);
    });

    it("returns 404 when no resume has been uploaded", async () => {
      const token = await getAccessToken();
      const res = await request(app)
        .get("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`);
      expect(res.status).toBe(404);
    });
  });

  describe("Full onboarding flow", () => {
    it("progresses through all four steps and marks onboarding complete", async () => {
      const token = await getAccessToken();
      const authHeader = `Bearer ${token}`;

      await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", authHeader)
        .attach("resume", validPdfBuffer, { filename: "resume.pdf", contentType: "application/pdf" });

      const roleRes = await request(app)
        .patch("/api/v1/profile/onboarding/role")
        .set("Authorization", authHeader)
        .send({
          targetRole: "Backend Engineer",
          experienceLevel: "student",
          careerGoals: "Land a strong SDE-1 role at a product company",
        });
      expect(roleRes.status).toBe(200);
      expect(roleRes.body.data.onboarding.currentStep).toBe(2);

      const companiesRes = await request(app)
        .patch("/api/v1/profile/onboarding/companies")
        .set("Authorization", authHeader)
        .send({
          targetCompanies: ["Google", "Microsoft"],
          githubUsername: "avinash-dev",
          linkedinUrl: "https://linkedin.com/in/avinash-dev",
          portfolioUrl: "https://avinash.dev",
        });
      expect(companiesRes.status).toBe(200);
      expect(companiesRes.body.data.onboarding.currentStep).toBe(3);

      const prefsRes = await request(app)
        .patch("/api/v1/profile/onboarding/preferences")
        .set("Authorization", authHeader)
        .send({ learningPreferences: ["video", "hands_on"] });
      expect(prefsRes.status).toBe(200);
      expect(prefsRes.body.data.onboarding.currentStep).toBe(4);
      expect(prefsRes.body.data.onboarding.completed).toBe(true);
    });

    it("rejects an invalid experience level", async () => {
      const token = await getAccessToken();
      const res = await request(app)
        .patch("/api/v1/profile/onboarding/role")
        .set("Authorization", `Bearer ${token}`)
        .send({ targetRole: "Backend Engineer", experienceLevel: "expert" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("DELETE /api/v1/profile/onboarding/resume", () => {
    it("removes the resume and regresses step 1", async () => {
      const token = await getAccessToken();
      await request(app)
        .post("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`)
        .attach("resume", validPdfBuffer, { filename: "resume.pdf", contentType: "application/pdf" });

      const deleteRes = await request(app)
        .delete("/api/v1/profile/onboarding/resume")
        .set("Authorization", `Bearer ${token}`);
      expect(deleteRes.status).toBe(200);

      const statusRes = await request(app)
        .get("/api/v1/profile/onboarding/status")
        .set("Authorization", `Bearer ${token}`);
      expect(statusRes.body.data.onboarding.currentStep).toBe(0);
      expect(statusRes.body.data.onboarding.resume).toBeNull();
    });
  });

  describe("PATCH /api/v1/profile/basic", () => {
    it("updates the display name and career/social fields without stripping them", async () => {
      const token = await getAccessToken();
      const res = await request(app)
        .patch("/api/v1/profile/basic")
        .set("Authorization", `Bearer ${token}`)
        .send({
          name: "Avinash K.",
          targetRole: "Backend Engineer",
          experienceLevel: "fresher",
          githubUsername: "avinash-dev",
          branch: "Computer Science",
          workModePreference: "remote",
          jobTypePreference: "internship",
        });

      expect(res.status).toBe(200);
      expect(res.body.data.profile.name).toBe("Avinash K.");
      expect(res.body.data.profile.onboarding.targetRole).toBe("Backend Engineer");
      expect(res.body.data.profile.onboarding.githubUsername).toBe("avinash-dev");
      expect(res.body.data.profile.onboarding.branch).toBe("Computer Science");
      expect(res.body.data.profile.onboarding.workModePreference).toBe("remote");
    });
  });
});
