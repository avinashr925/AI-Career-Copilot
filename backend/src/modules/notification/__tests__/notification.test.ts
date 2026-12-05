import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Notification Module", () => {
  let authHeader: string;

  beforeEach(async () => {
    const creds = await registerTestUserAndGetToken(app, "notif_user");
    authHeader = creds.authHeader;
  });

  it("fetches user notifications list", async () => {
    const res = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.notifications)).toBe(true);
  });

  it("marks all notifications as read", async () => {
    const res = await request(app)
      .patch("/api/v1/notifications/read-all")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
