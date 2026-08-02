import request from "supertest";
import { createApp } from "../../../app";

const app = createApp();

const credentials = {
  name: "GitHub Test User",
  email: "githubtest@example.com",
  password: "StrongPass1!",
};

async function getAccessToken(): Promise<string> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  return loginRes.body.data.accessToken;
}

describe("GitHub Intelligence Module", () => {
  it("syncs profile, evaluates recruiter impact score, security scan, and lists repositories", async () => {
    const token = await getAccessToken();
    const authHeader = `Bearer ${token}`;

    const syncRes = await request(app)
      .post("/api/v1/github/sync")
      .set("Authorization", authHeader)
      .send({ githubUsername: "test-dev" });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.analysis.recruiterImpactScore).toBeGreaterThan(0);
    expect(syncRes.body.data.analysis.securityAnalysis).toBeDefined();

    const analysisRes = await request(app)
      .get("/api/v1/github/analysis")
      .set("Authorization", authHeader);
    expect(analysisRes.status).toBe(200);
    expect(analysisRes.body.data.analysis.totalRepos).toBeGreaterThan(0);
  });
});
