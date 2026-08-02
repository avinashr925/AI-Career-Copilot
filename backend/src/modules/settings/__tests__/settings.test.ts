import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Settings Module", () => {
  let authHeader: string;

  beforeAll(async () => {
    const creds = await registerTestUserAndGetToken(app);
    authHeader = creds.authHeader;
  });

  it("fetches user profile settings and preferences", async () => {
    const res = await request(app)
      .get("/api/v1/settings")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.profile).toBeDefined();
    expect(res.body.data.preferences).toBeDefined();
  });
});
