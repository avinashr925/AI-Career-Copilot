import request from "supertest";
import { createApp } from "../../../app";
import { vectorizerService } from "../services/vectorizer.service";
import { aiClientService } from "@modules/ai/aiClient.service";

const app = createApp();

const credentials = {
  name: "ML Test User",
  email: "mltest@example.com",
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
    .attach("resume", validPdfBuffer, { filename: "ml_resume.pdf", contentType: "application/pdf" });

  return token;
}

describe("Machine Learning Pipeline Module", () => {
  it("computes TF-IDF vectors and cosine similarity correctly", () => {
    const vocab = ["typescript", "react", "python", "docker"];
    const vecA = vectorizerService.computeTfIdfVector("TypeScript React Docker", vocab);
    const vecB = vectorizerService.computeTfIdfVector("TypeScript React Python", vocab);

    expect(vecA["typescript"]).toBeGreaterThan(0);
    const similarity = vectorizerService.cosineSimilarity(vecA, vecB);
    expect(similarity).toBeGreaterThan(0);
  });

  it("predicts role fit, skill clusters, and returns evaluation metrics via REST API", async () => {
    const evalSpy = jest.spyOn(aiClientService, "runEvaluation").mockResolvedValueOnce({
      dataset_info: { num_benchmark_queries: 5 },
      models_comparison: {
        hybrid_retrieval_production: {
          precision_at_3: 0.4667,
          recall_at_3: 0.8667,
          mrr: 1.0,
          ndcg_at_3: 0.8939,
        },
      },
    });

    const token = await getAccessTokenAndUploadResume();
    const authHeader = `Bearer ${token}`;

    const fitRes = await request(app).get("/api/v1/ml/predict-fit").set("Authorization", authHeader);
    expect(fitRes.status).toBe(200);
    expect(fitRes.body.data.hasResume).toBe(true);
    expect(fitRes.body.data.candidateProfile.topMatchedRole).toBeDefined();
    expect(fitRes.body.data.clusters.length).toBeGreaterThan(0);

    const metricsRes = await request(app).get("/api/v1/ml/metrics").set("Authorization", authHeader);
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.body.data.metrics.precisionAtK).toBeCloseTo(0.4667, 4);
    expect(metricsRes.body.data.metrics.modelName).toBeDefined();

    evalSpy.mockRestore();
  });
});
