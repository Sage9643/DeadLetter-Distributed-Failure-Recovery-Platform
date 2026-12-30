import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { env } from "../config/env";
import { logger } from "../logger";
import { createJob, getJobById, claimReplay } from "../services/jobService";
import { createRateLimiter } from "../middleware/rateLimiter";
import { backpressure } from "../middleware/backpressure";
import { jobIdParamSchema } from "../validation/jobSchema";

// Public demo endpoints, OFF unless DEMO_MODE=true.
//
// They let a visitor watch the real pipeline without the operator key.
// The exposure is deliberately small: a caller picks one of three fixed
// scenarios and never supplies a job type or payload, and replay works
// only on jobs these endpoints created. POST /api/jobs and
// POST /api/jobs/:id/replay still require the API key.
export const DEMO_TYPE_PREFIX = "demo.";

const SCENARIOS = {
  success: { type: "demo.send-receipt", payload: { workMs: 1500 } },
  retry: { type: "demo.sync-inventory", payload: { workMs: 1000, succeedOnAttempt: 3 } },
  dead_letter: { type: "demo.charge-card", payload: { workMs: 1000, succeedAfterReplay: true } },
} as const;

const createDemoJobSchema = z.object({
  scenario: z.enum(["success", "retry", "dead_letter"]),
});

// Two budgets: one per client, and one shared by everybody so that many
// clients together still cannot flood a small free-tier deployment.
const perClientLimiter = createRateLimiter({ capacity: 10, windowSeconds: 60 });
const globalLimiter = createRateLimiter({ capacity: 40, windowSeconds: 60, identify: () => "all" });

// On hosts that put idle services to sleep, the worker only wakes on an
// HTTP request. Best effort: jobs stay safely queued if this fails.
export function wakeWorker(): void {
  if (!env.DEMO_MODE || !env.WORKER_WAKE_URL) return;
  fetch(env.WORKER_WAKE_URL, { signal: AbortSignal.timeout(90_000) })
    .then((res) => {
      if (!res.ok) logger.warn({ status: res.status }, "The host refused to wake the demo worker");
    })
    .catch((err: unknown) => {
      logger.warn({ err }, "Could not wake the demo worker");
    });
}

const requireDemoMode: RequestHandler = (_req, res, next) => {
  if (!env.DEMO_MODE) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  next();
};

export const demoRouter = Router();
demoRouter.use(requireDemoMode);

demoRouter.get("/", (_req, res) => {
  res.json({ enabled: true });
});

demoRouter.post("/jobs", perClientLimiter, globalLimiter, backpressure, async (req, res) => {
  const parsed = createDemoJobSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Unknown demo scenario" });
  }

  const job = await createJob(SCENARIOS[parsed.data.scenario]);
  wakeWorker();
  req.log.info({ jobId: job.id, scenario: parsed.data.scenario }, "Demo job created");
  res.status(201).json({ jobId: job.id, status: job.status });
});

demoRouter.post("/jobs/:id/replay", perClientLimiter, globalLimiter, async (req, res) => {
  const parsedId = jobIdParamSchema.safeParse(req.params.id);
  if (!parsedId.success) {
    return res.status(400).json({ error: "Invalid job id format" });
  }

  const current = await getJobById(parsedId.data);
  // Same answer for "missing" and "not a demo job": nothing to learn here.
  if (!current || !current.type.startsWith(DEMO_TYPE_PREFIX)) {
    return res.status(404).json({ error: "Demo job not found" });
  }

  const job = await claimReplay(parsedId.data);
  if (!job) {
    return res.status(409).json({ error: "Job is not in a replayable state" });
  }

  wakeWorker();
  req.log.info({ jobId: job.id, replayCount: job.replay_count }, "Demo job replayed");
  res.status(200).json({ jobId: job.id, status: job.status, replayCount: job.replay_count });
});
