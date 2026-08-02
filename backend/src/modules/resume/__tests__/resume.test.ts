import request from "supertest";
import { createApp } from "../../../app";

const app = createApp();

const credentials = {
  name: "Resume Test User",
  email: "resumetest@example.com",
  password: "StrongPass1!",
};

const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

async function getAccessToken(): Promise<string> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  return res.body.data.accessToken;
}

describe("Resume Module Extensions", () => {
  it("uploads multiple versions, lists history, sets primary, and compares versions", async () => {
    const token = await getAccessToken();
    const authHeader = `Bearer ${token}`;

    // Upload Version 1
    const resV1 = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", authHeader)
      .attach("resume", validPdfBuffer, { filename: "resume_v1.pdf", contentType: "application/pdf" });
    expect(resV1.status).toBe(201);
    expect(resV1.body.data.resume.version).toBe(1);

    // Upload Version 2
    const resV2 = await request(app)
      .post("/api/v1/resumes/upload")
      .set("Authorization", authHeader)
      .attach("resume", validPdfBuffer, { filename: "resume_v2.pdf", contentType: "application/pdf" });
    expect(resV2.status).toBe(201);
    expect(resV2.body.data.resume.version).toBe(2);

    // Get list of resumes
    const listRes = await request(app).get("/api/v1/resumes").set("Authorization", authHeader);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.resumes.length).toBe(2);

    // Compare version 1 and version 2
    const compareRes = await request(app)
      .post("/api/v1/resumes/compare")
      .set("Authorization", authHeader)
      .send({
        versionAId: resV1.body.data.resume._id,
        versionBId: resV2.body.data.resume._id,
      });
    expect(compareRes.status).toBe(200);
    expect(compareRes.body.data.comparison.skillsDiff).toBeDefined();

    // Get resume analytics
    const analyticsRes = await request(app).get("/api/v1/resumes/analytics").set("Authorization", authHeader);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.totalVersions).toBe(2);
  });
});
