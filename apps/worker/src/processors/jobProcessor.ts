import { NonRetryableError } from "./errors";

export interface ProcessableJob {
  type: string;
  payload: Record<string, unknown>;
  attempt_count?: number;
  replay_count?: number;
}

const DEFAULT_WORK_MS = 200;
const MAX_WORK_MS = 5000;

function workDurationMs(payload: Record<string, unknown> | undefined): number {
  const requested = payload?.workMs;
  if (typeof requested !== "number" || !Number.isFinite(requested) || requested < 0) {
    return DEFAULT_WORK_MS;
  }
  return Math.min(requested, MAX_WORK_MS);
}

// Stub processor. Real job-type-specific logic will replace this later.
// Deterministic failure hooks for testing and for the public demo:
//   payload.shouldFail === true            -> retryable failure, every attempt
//   payload.shouldFailPermanently === true -> non-retryable, straight to DLQ
//   payload.succeedOnAttempt === n         -> retryable failure until the nth
//                                             attempt of the current cycle
//   payload.succeedAfterReplay === true    -> non-retryable failure until an
//                                             operator has replayed the job
//   payload.workMs                         -> simulated work time (capped)
export async function processJob(job: ProcessableJob): Promise<void> {
  const { payload } = job;

  if (payload?.shouldFailPermanently === true) {
    throw new NonRetryableError(`Simulated non-retryable failure for job type "${job.type}"`);
  }
  if (payload?.shouldFail === true) {
    throw new Error(`Simulated failure for job type "${job.type}"`);
  }

  await new Promise((resolve) => setTimeout(resolve, workDurationMs(payload)));

  if (payload?.succeedAfterReplay === true && (job.replay_count ?? 0) === 0) {
    throw new NonRetryableError(`Simulated failure for job type "${job.type}": succeeds once replayed`);
  }
  if (typeof payload?.succeedOnAttempt === "number" && (job.attempt_count ?? 1) < payload.succeedOnAttempt) {
    throw new Error(
      `Simulated temporary failure for job type "${job.type}" (attempt ${job.attempt_count ?? 1})`
    );
  }
}
