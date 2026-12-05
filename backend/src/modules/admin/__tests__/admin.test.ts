import request from "supertest";
import { createApp } from "../../../app";
import { User } from "../../auth/models/User.model";

const app = createApp();

describe("Admin Module", () => {
  let authHeader: string;

  beforeEach(async () => {
    const credentials = {
      name: "Admin User",
      email: "admin_test@example.com",
      password: "AdminPassword123!",
    };

    const regRes = await request(app).post("/api/v1/auth/register").send(credentials);
    const userId = regRes.body.data.user.id;

    // Promote user to admin role in database before login
    await User.findByIdAndUpdate(userId, { role: "admin" });

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: credentials.email, password: credentials.password });

    const token = loginRes.body.data.accessToken;
    authHeader = `Bearer ${token}`;
  });

  it("fetches list of users for admin dashboard", async () => {
    const res = await request(app)
      .get("/api/v1/admin/users")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.users)).toBe(true);
  });

  it("fetches system telemetry metrics and audit logs", async () => {
    const res = await request(app)
      .get("/api/v1/admin/metrics")
      .set("Authorization", authHeader);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.overview).toBeDefined();
    expect(Array.isArray(res.body.data.auditLogs)).toBe(true);
  });
});
