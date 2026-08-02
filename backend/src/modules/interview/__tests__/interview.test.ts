import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Interview AI Module", () => {
  let authHeader: string;

  beforeAll(async () => {
    const creds = await registerTestUserAndGetToken(app, "interview_user");
    authHeader = creds.authHeader;
  });

  it("starts a session, evaluates an answer, and retrieves session history", async () => {
    // 1. Start session
    const startRes = await request(app)
      .post("/api/v1/interview/start")
      .set("Authorization", authHeader)
      .send({ category: "backend" });

    expect(startRes.status).toBe(201);
    expect(startRes.body.success).toBe(true);
    expect(startRes.body.data.session._id).toBeDefined();

    const sessionId = startRes.body.data.session._id;
    const questionId = startRes.body.data.session.questions[0].questionId;

    // 2. Evaluate answer
    const evalRes = await request(app)
      .post(`/api/v1/interview/sessions/${sessionId}/evaluate`)
      .set("Authorization", authHeader)
      .send({
        questionId,
        userAnswer: "Database isolation levels include Read Committed and Serializable. Read Committed prevents dirty reads using row locks or MVCC, whereas Serializable provides complete isolation.",
      });

    expect(evalRes.status).toBe(200);
    expect(evalRes.body.success).toBe(true);
    expect(evalRes.body.data.session.questions[0].score).toBeDefined();
    expect(evalRes.body.data.session.questions[0].feedback).toBeDefined();

    // 3. Get all sessions
    const getRes = await request(app)
      .get("/api/v1/interview/sessions")
      .set("Authorization", authHeader);

    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);
    expect(Array.isArray(getRes.body.data.sessions)).toBe(true);
  });
});
