import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Career Intelligence Module", () => {
  let authHeader: string;

  beforeAll(async () => {
    const creds = await registerTestUserAndGetToken(app);
    authHeader = creds.authHeader;
  });

  it("returns overall career score and score breakdown", async () => {
    const res = await request(app)
      .get("/api/v1/career/score")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.overallCareerScore).toBeDefined();
    expect(res.body.data.scoreBreakdown).toBeDefined();
  });

  it("returns skill gap matrix for target companies", async () => {
    const res = await request(app)
      .get("/api/v1/career/skill-gap")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.targetCompanies)).toBe(true);
  });

  it("returns career roadmap phases", async () => {
    const res = await request(app)
      .get("/api/v1/career/roadmap")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.phases)).toBe(true);
  });

  it("returns salary insights for specified role", async () => {
    const res = await request(app)
      .get("/api/v1/career/salary-insights?role=Backend%20Engineer")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.bands).toBeDefined();
  });
});
