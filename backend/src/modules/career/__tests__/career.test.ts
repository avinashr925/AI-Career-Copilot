import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Career Intelligence Module", () => {
  let authHeader: string;

  beforeEach(async () => {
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

  it("persists roadmap milestone completion across requests", async () => {
    const patchRes = await request(app)
      .patch("/api/v1/career/roadmap/milestone")
      .set("Authorization", authHeader)
      .send({
        targetRole: "Backend Engineer",
        milestoneId: "week_1_2_foundation",
        completed: true,
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.completedMilestones).toContain("week_1_2_foundation");
    expect(patchRes.body.data.completionPercentage).toBe(25);
  });
});
