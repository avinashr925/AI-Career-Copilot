import request from "supertest";
import { createApp } from "../../../app";

const app = createApp();

const credentials = {
  name: "GitHub Test User",
  email: "githubtest@example.com",
  password: "StrongPass1!",
};

async function getAccessToken(): Promise<string> {
  await request(app).post("/api/v1/auth/register").send(credentials);
  const loginRes = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: credentials.email, password: credentials.password });
  return loginRes.body.data.accessToken;
}

describe("GitHub Intelligence Module", () => {
  it("syncs public GitHub profile using real API response without fabricating repos", async () => {
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockImplementation(async (url: any) => {
      const s = String(url);
      if (s.includes("/repos?")) {
        return new Response(
          JSON.stringify([
            {
              id: 101,
              name: "distributed-kv",
              description: "Raft-based key-value store in Go",
              html_url: "https://github.com/octocat/distributed-kv",
              stargazers_count: 14,
              forks_count: 3,
              language: "Go",
              topics: ["raft", "distributed-systems"],
              open_issues_count: 1,
              private: false,
              updated_at: new Date().toISOString(),
            },
          ]),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("", { status: 200 });
    });

    const token = await getAccessToken();
    const authHeader = `Bearer ${token}`;

    const syncRes = await request(app)
      .post("/api/v1/github/sync")
      .set("Authorization", authHeader)
      .send({ githubUsername: "octocat" });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.data.analysis.connectionStatus).toBe("connected");
    expect(syncRes.body.data.analysis.dataScope).toBe("public_repositories_only");
    expect(syncRes.body.data.analysis.totalRepos).toBe(1);
    expect(syncRes.body.data.analysis.repositories[0].name).toBe("distributed-kv");

    const analysisRes = await request(app).get("/api/v1/github/analysis").set("Authorization", authHeader);
    expect(analysisRes.status).toBe(200);
    expect(analysisRes.body.data.analysis.totalRepos).toBe(1);

    fetchSpy.mockRestore();
  });

  it("reports not_configured cleanly when user has no GitHub username", async () => {
    const token = await getAccessToken();
    const res = await request(app).get("/api/v1/github/analysis").set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.analysis.connectionStatus).toBe("not_configured");
    expect(res.body.data.analysis.repositories).toEqual([]);
  });
});
