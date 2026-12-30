process.env.API_KEY = "integration-test-secret";
process.env.DEMO_MODE = "true";

import request from "supertest";
import { app } from "../../app";
import { env } from "../../config/env";
import { pool } from "../../db/pool";
import { truncateJobs } from "../helpers/testDb";

async function insertJob(type: string, status: string): Promise<string> {
  const { rows } = await pool.query<{ id: string }>(
    "INSERT INTO jobs (type, payload, status) VALUES ($1, '{}'::jsonb, $2) RETURNING id",
    [type, status]
  );
  return rows[0]!.id;
}

const as = (client: string) => ({ "x-test-client-id": client });

beforeEach(async () => {
  env.DEMO_MODE = true;
  await truncateJobs();
});

afterAll(async () => {
  await pool.end();
  delete process.env.API_KEY;
  delete process.env.DEMO_MODE;
});

describe("public demo endpoints", () => {
  it("are hidden when demo mode is off", async () => {
    env.DEMO_MODE = false;
    expect((await request(app).get("/api/demo")).status).toBe(404);
    expect((await request(app).post("/api/demo/jobs").send({ scenario: "success" })).status).toBe(404);
  });

  it("create a fixed job, with its outbox event, without an API key", async () => {
    const res = await request(app).post("/api/demo/jobs").set(as("a")).send({ scenario: "retry" });
    expect(res.status).toBe(201);
    const { rows } = await pool.query("SELECT type, payload FROM jobs WHERE id = $1", [res.body.jobId]);
    expect(rows[0]).toEqual({ type: "demo.sync-inventory", payload: { workMs: 1000, succeedOnAttempt: 3 } });
    const outbox = await pool.query("SELECT 1 FROM outbox_events WHERE job_id = $1", [res.body.jobId]);
    expect(outbox.rowCount).toBe(1);
  });

  it("ignore caller-supplied type and payload, and reject unknown scenarios", async () => {
    const res = await request(app)
      .post("/api/demo/jobs")
      .set(as("b"))
      .send({ scenario: "success", type: "evil", payload: { workMs: 999999 } });
    const { rows } = await pool.query("SELECT type, payload FROM jobs WHERE id = $1", [res.body.jobId]);
    expect(rows[0]).toEqual({ type: "demo.send-receipt", payload: { workMs: 1500 } });
    expect((await request(app).post("/api/demo/jobs").set(as("b")).send({ scenario: "nope" })).status).toBe(400);
  });

  it("replay only dead-lettered demo jobs", async () => {
    const demo = await insertJob("demo.charge-card", "DEAD_LETTERED");
    const real = await insertJob("payment", "DEAD_LETTERED");
    const first = await request(app).post(`/api/demo/jobs/${demo}/replay`).set(as("c"));
    expect(first.status).toBe(200);
    expect(first.body.replayCount).toBe(1);
    expect((await request(app).post(`/api/demo/jobs/${demo}/replay`).set(as("c"))).status).toBe(409);
    expect((await request(app).post(`/api/demo/jobs/${real}/replay`).set(as("c"))).status).toBe(404);
  });

  it("leave the operator endpoints locked", async () => {
    expect((await request(app).post("/api/jobs").send({ type: "t", payload: {} })).status).toBe(401);
  });

  it("limit each client to a burst of 10", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await request(app).post("/api/demo/jobs").set(as("d")).send({ scenario: "success" })).status);
    }
    expect(statuses.filter((s) => s === 201)).toHaveLength(10);
    expect(statuses[10]).toBe(429);
  });
});
