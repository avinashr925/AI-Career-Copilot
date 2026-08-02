import request from "supertest";
import { createApp } from "../../../app";
import { registerTestUserAndGetToken } from "../../auth/__tests__/setup";

const app = createApp();

describe("Job Tracker Module", () => {
  it("runs the full job tracker CRUD flow", async () => {
    const creds = await registerTestUserAndGetToken(app);
    const authHeader = creds.authHeader;

    // 1. Create Job
    const createRes = await request(app)
      .post("/api/v1/jobs")
      .set("Authorization", authHeader)
      .send({
        company: "Stripe",
        role: "Software Engineer",
        salary: "$150,000",
        location: "San Francisco, CA",
        status: "wishlist",
        applicationUrl: "https://stripe.com/jobs",
        notes: "Dream SDE role",
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.job.company).toBe("Stripe");
    expect(createRes.body.data.job.timeline.length).toBe(1);
    expect(createRes.body.data.job.timeline[0].status).toBe("wishlist");

    const createdJobId = createRes.body.data.job._id;

    // 2. List Jobs
    const listRes = await request(app)
      .get("/api/v1/jobs")
      .set("Authorization", authHeader);

    expect(listRes.status).toBe(200);
    expect(listRes.body.success).toBe(true);
    expect(listRes.body.data.jobs.length).toBe(1);

    // 3. Get Details
    const getRes = await request(app)
      .get(`/api/v1/jobs/${createdJobId}`)
      .set("Authorization", authHeader);

    expect(getRes.status).toBe(200);
    expect(getRes.body.success).toBe(true);
    expect(getRes.body.data.job._id).toBe(createdJobId);

    // 4. Update status & notes
    const updateRes = await request(app)
      .patch(`/api/v1/jobs/${createdJobId}`)
      .set("Authorization", authHeader)
      .send({
        status: "applied",
        notes: "Submitted application online",
      });

    expect(updateRes.status).toBe(200);
    expect(updateRes.body.success).toBe(true);
    expect(updateRes.body.data.job.status).toBe("applied");
    expect(updateRes.body.data.job.timeline.length).toBe(2);
    expect(updateRes.body.data.job.timeline[1].status).toBe("applied");

    // 5. Delete Job
    const deleteRes = await request(app)
      .delete(`/api/v1/jobs/${createdJobId}`)
      .set("Authorization", authHeader);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    // 6. Verify NotFound
    const verifyGetRes = await request(app)
      .get(`/api/v1/jobs/${createdJobId}`)
      .set("Authorization", authHeader);

    expect(verifyGetRes.status).toBe(404);
  });

  it("fails to create job when required fields are missing", async () => {
    const creds = await registerTestUserAndGetToken(app);
    const authHeader = creds.authHeader;

    const res = await request(app)
      .post("/api/v1/jobs")
      .set("Authorization", authHeader)
      .send({
        role: "Software Engineer",
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

