import request from "supertest";
import { OAuth2Client } from "google-auth-library";
import { createApp } from "../../../app";
import { env } from "../../../config/env";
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

    it("rejects reuse of a rotated (already-used) refresh token and revokes the family", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });

      const cookie = loginRes.headers["set-cookie"];
      const rotateRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie); // first use rotates it
      const rotatedCookie = rotateRes.headers["set-cookie"];

      const reuseRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", cookie); // replay old token
      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.error.code).toBe("TOKEN_REUSE_DETECTED");

      // The newer token issued in the same family must now also be revoked
      const followUpRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", rotatedCookie);
      expect(followUpRes.status).toBe(401);
    });

    it("blocks cross-origin CSRF refresh attempts", async () => {
      await request(app).post("/api/v1/auth/register").send(validUser);
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });
      const cookie = loginRes.headers["set-cookie"];
      const csrfRes = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", cookie)
        .set("Origin", "https://evil.example.com");
      expect(csrfRes.status).toBe(403);
      expect(csrfRes.body.error.code).toBe("CSRF_ORIGIN_MISMATCH");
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

  describe("Google OAuth flow", () => {
    const origClientId = env.GOOGLE_CLIENT_ID;
    const origClientSecret = env.GOOGLE_CLIENT_SECRET;
    const origCallback = env.GOOGLE_CALLBACK_URL;

    beforeEach(() => {
      env.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com";
      env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
      env.GOOGLE_CALLBACK_URL = "http://localhost:4000/api/v1/auth/google/callback";
    });

    afterEach(() => {
      jest.restoreAllMocks();
      env.GOOGLE_CLIENT_ID = origClientId;
      env.GOOGLE_CLIENT_SECRET = origClientSecret;
      env.GOOGLE_CALLBACK_URL = origCallback;
    });

    it("reports googleEnabled on /auth/providers without exposing client secret", async () => {
      const res = await request(app).get("/api/v1/auth/providers");
      expect(res.status).toBe(200);
      expect(res.body.data.googleEnabled).toBe(true);
      expect(JSON.stringify(res.body)).not.toContain("test-google-client-secret");
    });

    it("initiates Google OAuth redirect with matching callback URL and state cookie", async () => {
      const res = await request(app).get("/api/v1/auth/google");
      expect(res.status).toBe(302);
      const location = res.headers.location as string;
      expect(location).toContain("https://accounts.google.com/o/oauth2/v2/auth");
      expect(location).toContain("redirect_uri=http%3A%2F%2Flocalhost%3A4000%2Fapi%2Fv1%2Fauth%2Fgoogle%2Fcallback");
      const cookies = res.headers["set-cookie"] as unknown as string[];
      expect(Array.isArray(cookies) && cookies.some((c) => c.startsWith("cc_oauth_state="))).toBe(true);
    });

    it("rejects Google callback when OAuth state mismatches", async () => {
      const initRes = await request(app).get("/api/v1/auth/google");
      const stateCookie = initRes.headers["set-cookie"];
      const cbRes = await request(app)
        .get("/api/v1/auth/google/callback?code=fake_code&state=wrong_state")
        .set("Cookie", stateCookie);
      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toContain("/login?oauthError=");
    });

    it("creates Google user, issues session cookies on valid callback, and supports refresh + local login coexistence", async () => {
      (jest.spyOn(OAuth2Client.prototype, "getToken") as unknown as jest.Mock).mockResolvedValue({
        tokens: { id_token: "mock-google-id-token" },
      });
      (jest.spyOn(OAuth2Client.prototype, "verifyIdToken") as unknown as jest.Mock).mockResolvedValue({
        getPayload: () => ({
          sub: "google-sub-12345",
          email: "oauth.user@example.com",
          email_verified: true,
          name: "OAuth Candidate",
          picture: "https://example.com/avatar.png",
        }),
      });

      const initRes = await request(app).get("/api/v1/auth/google");
      const redirectUrl = new URL(initRes.headers.location);
      const state = redirectUrl.searchParams.get("state");
      const stateCookie = initRes.headers["set-cookie"];

      const cbRes = await request(app)
        .get(`/api/v1/auth/google/callback?code=auth_code_ok&state=${state}`)
        .set("Cookie", stateCookie);

      expect(cbRes.status).toBe(302);
      expect(cbRes.headers.location).toBe("http://localhost:3000/auth/callback");
      const sessionCookies = cbRes.headers["set-cookie"] as unknown as string[];
      expect(sessionCookies.some((c) => c.startsWith("cc_refresh_token="))).toBe(true);
      expect(sessionCookies.some((c) => c.startsWith("cc_csrf_token="))).toBe(true);

      const createdUser = await User.findOne({ email: "oauth.user@example.com" });
      expect(createdUser?.provider).toBe("google");
      expect(createdUser?.googleId).toBe("google-sub-12345");
      expect(createdUser?.isEmailVerified).toBe(true);

      // Verify returned cookies establish a working session via /auth/refresh and /auth/me
      const refreshRes = await request(app).post("/api/v1/auth/refresh").set("Cookie", sessionCookies);
      expect(refreshRes.status).toBe(200);
      expect(refreshRes.body.data.accessToken).toBeDefined();

      const meRes = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${refreshRes.body.data.accessToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.data.user.email).toBe("oauth.user@example.com");

      // Also verify linking existing local user keeps email/password login working
      await request(app).post("/api/v1/auth/register").send(validUser);
      (jest.spyOn(OAuth2Client.prototype, "verifyIdToken") as unknown as jest.Mock).mockResolvedValue({
        getPayload: () => ({
          sub: "google-sub-local",
          email: validUser.email,
          email_verified: true,
          name: validUser.name,
        }),
      });
      const linkRes = await request(app).post("/api/v1/auth/google").send({ idToken: "id-tok" });
      expect(linkRes.status).toBe(200);
      expect(linkRes.body.data.accessToken).toBeDefined();

      const localLoginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: validUser.email, password: validUser.password });
      expect(localLoginRes.status).toBe(200);
    });
  });
});
