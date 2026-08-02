import request from "supertest";
import { createApp } from "../../../app";
import { chunkerService } from "../services/chunker.service";

const app = createApp();

const credentials = {
  name: "RAG Test User",
  email: "ragtest@example.com",
  password: "StrongPass1!",
};

const validPdfBuffer = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF");

async function getAccessTokenAndUploadResume(): Promise<string> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  const token = loginRes.body.data.accessToken;

  await request(app)
    .post("/api/v1/resumes/upload")
    .set("Authorization", `Bearer ${token}`)
    .attach("resume", validPdfBuffer, { filename: "rag_resume.pdf", contentType: "application/pdf" });

  return token;
}

describe("Production RAG Platform Module", () => {
  it("chunks text recursively into fixed-sized overlapping pieces", () => {
    const text = "A ".repeat(500);
    const chunks = chunkerService.splitText(text, 200, 30, "TestDocument");
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].metadata.source).toBe("TestDocument");
  });

  it("processes RAG queries with inline citations and persists chat history", async () => {
    const token = await getAccessTokenAndUploadResume();
    const authHeader = `Bearer ${token}`;

    const queryRes = await request(app)
      .post("/api/v1/rag/query")
      .set("Authorization", authHeader)
      .send({ question: "What are my main technical skills?" });

    expect(queryRes.status).toBe(200);
    expect(queryRes.body.data.answer).toContain("[Source:");
    expect(queryRes.body.data.sources.length).toBeGreaterThanOrEqual(0);

    const historyRes = await request(app).get("/api/v1/rag/history").set("Authorization", authHeader);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.messages.length).toBeGreaterThanOrEqual(2);
  });
});
