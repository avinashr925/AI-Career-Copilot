import request from "supertest";
import { createApp } from "../../../app";

const app = createApp();

const credentials = {
  name: "Analysis Test User",
  email: "analysistest@example.com",
  password: "StrongPass1!",
};

const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

async function getAccessTokenAndResumeId(): Promise<{ token: string; resumeId: string }> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  const token = loginRes.body.data.accessToken;

  const uploadRes = await request(app)
    .post("/api/v1/resumes/upload")
    .set("Authorization", `Bearer ${token}`)
    .attach("resume", validPdfBuffer, { filename: "test_resume.pdf", contentType: "application/pdf" });

  return { token, resumeId: uploadRes.body.data.resume._id };
}

describe("Analysis Module Extensions", () => {
  it("runs ATS analysis, gets recruiter summary, and fetches report summary", async () => {
    const { token, resumeId } = await getAccessTokenAndResumeId();
    const authHeader = `Bearer ${token}`;

    // Run analysis
    const runRes = await request(app)
      .post(`/api/v1/analysis/run/${resumeId}`)
      .set("Authorization", authHeader)
      .send({ targetRole: "Backend Engineer" });

    expect(runRes.status).toBe(200);
    expect(runRes.body.data.analysis.atsScore).toBeGreaterThanOrEqual(0);
    expect(runRes.body.data.analysis.recruiterSummary).toBeDefined();

    // Get analysis
    const getRes = await request(app)
      .get(`/api/v1/analysis/${resumeId}`)
      .set("Authorization", authHeader);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.analysis.scoreBreakdown).toBeDefined();

    // Get report summary
    const reportRes = await request(app)
      .get(`/api/v1/analysis/${resumeId}/report`)
      .set("Authorization", authHeader);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.report.reportId).toBeDefined();
  });
});
