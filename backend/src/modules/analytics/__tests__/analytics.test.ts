import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Analytics Module", () => {
  let authHeader: string;

  beforeAll(async () => {
    const creds = await registerTestUserAndGetToken(app);
    authHeader = creds.authHeader;
  });

  it("returns executive overview metrics, skills radar, and progress timeline", async () => {
    const res = await request(app)
      .get("/api/v1/analytics/overview")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.scores).toBeDefined();
    expect(Array.isArray(res.body.data.skillsRadar)).toBe(true);
    expect(Array.isArray(res.body.data.progressTimeline)).toBe(true);
  });
});
