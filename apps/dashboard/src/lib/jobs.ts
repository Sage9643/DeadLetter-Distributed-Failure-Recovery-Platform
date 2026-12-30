import type { RecentJob } from "../api/client";

export type LaneId = "queued" | "processing" | "retrying" | "completed" | "dead";

export const LANES: { id: LaneId; title: string; hint: string; statuses: string[] }[] = [
  { id: "queued", title: "Queue", hint: "Saved and waiting for the worker", statuses: ["QUEUED"] },
  { id: "processing", title: "Worker", hint: "Takes one job at a time", statuses: ["PROCESSING"] },
  { id: "completed", title: "Completed", hint: "Finished work ends up here", statuses: ["COMPLETED"] },
  { id: "retrying", title: "Waiting to retry", hint: "Each wait is longer than the last", statuses: ["RETRYING"] },
  { id: "dead", title: "Dead letters", hint: "Jobs that need a person", statuses: ["DEAD_LETTERED", "FAILED"] },
];

export const laneOf = (status: string): LaneId =>
  LANES.find((lane) => lane.statuses.includes(status))?.id ?? "queued";

const STATUS_LABELS: Record<string, string> = {
  QUEUED: "In queue",
  PROCESSING: "Processing",
  RETRYING: "Waiting to retry",
  COMPLETED: "Completed",
  DEAD_LETTERED: "Dead letter",
  FAILED: "Failed",
};
export const statusLabel = (status: string): string => STATUS_LABELS[status] ?? status;

// "demo.sync-inventory" -> "Sync inventory"
export function jobName(type: string): string {
  const words = type.replace(/^demo\./, "").replace(/[-_.]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : type;
}

export const isDemoJob = (type: string): boolean => type.startsWith("demo.");
export const isActive = (status: string): boolean => ["QUEUED", "PROCESSING", "RETRYING"].includes(status);

// Mirrors apps/worker/src/retry/retryPolicy.ts: 2 s, doubling, 20 s at most.
export const retryDelayMs = (attempt: number): number => Math.min(2000 * 2 ** Math.max(attempt - 1, 0), 20000);

export interface Sighting {
  status: string;
  attempt: number;
  at: string;
}
export type SightingLog = Record<string, Sighting[]>;

// Adds one entry for every job whose status or attempt changed since the last
// refresh. The first refresh only sets the baseline (see App.tsx).
export function recordSightings(log: SightingLog, jobs: RecentJob[]): { log: SightingLog; changed: RecentJob[] } {
  const changed = jobs.filter((job) => {
    const last = log[job.id]?.at(-1);
    return !last || last.status !== job.status || last.attempt !== job.attempt_count;
  });
  if (changed.length === 0) return { log, changed };

  const next = { ...log };
  for (const job of changed) {
    next[job.id] = [
      ...(next[job.id] ?? []),
      { status: job.status, attempt: job.attempt_count, at: job.updated_at },
    ];
  }
  return { log: next, changed };
}

export function describe(status: string, attempt: number, max: number): string {
  switch (status) {
    case "QUEUED":
      return "Saved to the database and waiting in the queue.";
    case "PROCESSING":
      return `The worker picked it up. Attempt ${attempt} of ${max}.`;
    case "RETRYING":
      return `Attempt ${attempt} failed. The next one starts after ${retryDelayMs(attempt) / 1000} seconds.`;
    case "COMPLETED":
      return attempt > 1 ? `Completed on attempt ${attempt}.` : "Completed on the first attempt.";
    default:
      return "It could not be completed, so it was set aside instead of being lost.";
  }
}
