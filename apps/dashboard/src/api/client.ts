import { getStoredApiKey } from "./apiKey";
import { API_ORIGIN } from "./origin";

export interface Stats {
  totalJobs: number;
  byStatus: Record<string, number>;
  totalReplays: number;
  totalAttempts: number;
  pendingOutboxEvents: number;
}

export interface RecentJob {
  id: string;
  type: string;
  status: string;
  attempt_count: number;
  max_attempts: number;
  created_at: string;
  updated_at: string;
}

export interface JobDetail {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  status: string;
  attempt_count: number;
  max_attempts: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  total_attempt_count: number;
  replay_count: number;
  last_dead_lettered_at: string | null;
  last_dead_letter_reason: string | null;
}

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(`API error: ${status}`);
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(API_ORIGIN + path, options);
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      // no JSON body -- leave as null
    }
    throw new ApiError(res.status, body);
  }
  return res.json() as Promise<T>;
}

export function getStats(): Promise<Stats> {
  return request<Stats>("/api/stats");
}

export function getRecentJobs(): Promise<{ jobs: RecentJob[] }> {
  return request<{ jobs: RecentJob[] }>("/api/jobs");
}

export function getJob(id: string): Promise<JobDetail> {
  return request<JobDetail>(`/api/jobs/${id}`);
}

export interface Readiness {
  postgres: "ok" | "error";
  rabbitmq: "ok" | "error";
}

// The endpoint answers 503 with the same body when a dependency is down.
export async function getReadiness(): Promise<Readiness | null> {
  try {
    return await request<Readiness>("/api/health/ready");
  } catch (err) {
    return err instanceof ApiError && err.body ? (err.body as Readiness) : null;
  }
}

export type DemoScenario = "success" | "retry" | "dead_letter";

export async function isDemoEnabled(): Promise<boolean> {
  try {
    return (await request<{ enabled: boolean }>("/api/demo")).enabled === true;
  } catch {
    return false;
  }
}

export function createDemoJob(scenario: DemoScenario): Promise<{ jobId: string; status: string }> {
  return request("/api/demo/jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ scenario }),
  });
}

export function replayDemoJob(id: string): Promise<{ jobId: string; status: string; replayCount: number }> {
  return request(`/api/demo/jobs/${id}/replay`, { method: "POST" });
}

// Phase 16: replay is a state-changing, operator-only action and
// requires the same "x-api-key" header the API's requireApiKey
// middleware checks. The key is never embedded in this bundle -- it
// comes from sessionStorage, entered by the operator at runtime (see
// components/JobDrawer.tsx and api/apiKey.ts).
export function replayJob(id: string): Promise<{ jobId: string; status: string; replayCount: number }> {
  const apiKey = getStoredApiKey();
  return request(`/api/jobs/${id}/replay`, {
    method: "POST",
    headers: apiKey ? { "x-api-key": apiKey } : undefined,
  });
}