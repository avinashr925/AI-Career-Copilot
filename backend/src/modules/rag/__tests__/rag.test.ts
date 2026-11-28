import request from "supertest";
import { createApp } from "../../../app";
import { aiClientService } from "@modules/ai/aiClient.service";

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

describe("RAG Gateway Proxy Module", () => {
  it("delegates RAG queries to Python AI service and persists chat history", async () => {
    const spy = jest.spyOn(aiClientService, "queryRag").mockResolvedValueOnce({
      question: "What are my main technical skills?",
      answer: "Retrieved relevant resume excerpts:\n\n[1] (rag_resume.pdf — Skills):\nTypeScript, Python",
      citations: [
        {
          source_name: "rag_resume.pdf",
          section: "Skills",
          chunk_index: 0,
          snippet: "TypeScript, Python",
          similarity_score: 0.91,
        },
      ],
      groundedness_score: 0.0,
      retrieval_confidence: 0.91,
      indexed_chunk_count: 1,
    });

    const token = await getAccessTokenAndUploadResume();
    const authHeader = `Bearer ${token}`;

    const queryRes = await request(app)
      .post("/api/v1/rag/query")
      .set("Authorization", authHeader)
      .send({ question: "What are my main technical skills?" });

    expect(queryRes.status).toBe(200);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(queryRes.body.data.sources).toHaveLength(1);
    expect(queryRes.body.data.sources[0].sourceName).toBe("rag_resume.pdf");

    const historyRes = await request(app).get("/api/v1/rag/history").set("Authorization", authHeader);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.messages.length).toBe(2);

    spy.mockRestore();
  });
});
