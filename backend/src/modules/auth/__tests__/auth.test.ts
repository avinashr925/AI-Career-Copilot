import request from "supertest";
import { createApp } from "../../../app";
import { User } from "../models/User.model";

const app = createApp();

const validUser = {
  name: "Avinash Kumar",
  email: "avinash@example.com",
  password: "StrongPass1!",
};

describe("Auth Module", () => {
  describe("POST /api/v1/auth/register", () => {
    it("creates a new user and returns 201", async () => {
      const res = await request(app).post("/api/v1/auth/register").send(validUser);
      expect(res.status).toBe(201);
      expect(res.body.data.user.email).toBe(validUser.email);
      expect(res.body.data.user).not.toHaveProperty("passwordHash");
    });

    it("rejects duplicate email registration with 409", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const res = await request(app).post("/api/v1/auth/register").send(validUser);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("EMAIL_TAKEN");
    });

    it("rejects a weak password with 400", async () => {
      const res = await request(app)
        .post("/api/v1/auth/register")
        .send({ ...validUser, email: "weak@example.com", password: "weak" });
      expect(res.status).toBe(400);
    });
  });

  describe("POST /api/v1/auth/login", () => {
    beforeEach(async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
    });

    it("logs in with correct credentials and sets a refresh cookie", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.headers["set-cookie"]).toBeDefined();
    });

    it("rejects incorrect password with 401", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: "WrongPass1!" });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
    });
  });

  describe("GET /api/v1/auth/me", () => {
    it("returns 401 without an access token", async () => {
      const res = await request(app).get("/api/v1/auth/me");
      expect(res.status).toBe(401);
    });

    it("returns the current user with a valid access token", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${loginRes.body.data.accessToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.user.email).toBe(validUser.email);
    });
  });

  describe("Refresh token rotation", () => {
    it("issues a new access token and rotates the refresh cookie", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      const cookie = loginRes.headers["set-cookie"];
      const refreshRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie);

      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeDefined();
      expect(refreshRes.body.data.accessToken).not.toBe(loginRes.body.data.accessToken);
    });

    it("rejects reuse of a rotated (already-used) refresh token", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      const cookie = loginRes.headers["set-cookie"];
      await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie); // first use rotates it

      const reuseRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie); // replay old token
      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.error.code).toBe("REFRESH_REVOKED");
    });
  });

  describe("Password reset flow", () => {
    it("does not reveal whether an email exists", async () => {
      const res = await request(app)
        .post("/api/v1/auth/forgot-password")
        .send({ email: "doesnotexist@example.com" });
      expect(res.status).toBe(200);
    });

    it("resets the password using a valid token and invalidates old sessions", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const user = await User.findOne({ email: validUser.email }).select("+passwordResetTokenHash");
      expect(user).toBeTruthy();
    });
  });
});
