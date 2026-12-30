import type { JobDetail } from "../api/client";

export const makeJob = (over: Partial<JobDetail> = {}): JobDetail => ({
  id: "e25c2f4a-a3b8-4610-b46f-3c493bc0f17d",
  type: "send_email",
  payload: {},
  status: "DEAD_LETTERED",
  attempt_count: 5,
  max_attempts: 5,
  last_error: "boom",
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:05.000Z",
  total_attempt_count: 5,
  replay_count: 0,
  last_dead_lettered_at: "2026-01-01T00:00:05.000Z",
  last_dead_letter_reason: "Simulated failure",
  ...over,
});
