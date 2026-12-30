import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../App";
import { makeJob } from "./fixtures";

class MockWebSocket {
  static last: MockWebSocket;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    MockWebSocket.last = this;
  }
  close() {}
}

let jobs = [makeJob()];
let posts: string[] = [];
const json = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

beforeEach(() => {
  jobs = [makeJob({ type: "demo.charge-card", attempt_count: 1 })];
  posts = [];
  // @ts-expect-error test override of global WebSocket
  global.WebSocket = MockWebSocket;
  global.fetch = vi.fn((url: string, options?: RequestInit) => {
    if (options?.method === "POST") posts.push(url);
    if (url === "/api/stats")
      return json({ totalJobs: 5, byStatus: { DEAD_LETTERED: 1 }, totalReplays: 2, totalAttempts: 9, pendingOutboxEvents: 0 });
    if (url === "/api/jobs") return json({ jobs });
    if (url === "/api/demo") return json({ enabled: true });
    if (url === "/api/health/ready") return json({ postgres: "ok", rabbitmq: "ok" });
    if (url === "/api/demo/jobs") return json({ jobId: "new", status: "QUEUED" }, 201);
    return json(jobs[0]);
  }) as unknown as typeof fetch;
});

describe("App", () => {
  it("shows totals and puts each job in its lane", async () => {
    render(<App />);
    expect(await screen.findByText("5 jobs so far, 9 attempts, 2 replayed")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Dead letters" })).getByText("Charge card")).toBeInTheDocument();
  });

  it("sends a demo job", async () => {
    render(<App />);
    const button = await screen.findByRole("button", { name: /job that works/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(posts).toEqual(["/api/demo/jobs"]));
  });

  it("narrates a change after a live notice", async () => {
    render(<App />);
    await screen.findByText("Nothing is moving");
    jobs = [makeJob({ type: "demo.charge-card", status: "COMPLETED", attempt_count: 1 })];
    act(() => MockWebSocket.last.onmessage?.({ data: JSON.stringify({ type: "job.updated", jobId: "x" }) }));
    expect(await screen.findByText("Completed on the first attempt.")).toBeInTheDocument();
  });

  it("says the server is waking up instead of showing an error", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("down")) as unknown as typeof fetch;
    render(<App />);
    expect(await screen.findByText("Waking up the server")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /job that works/ })).toBeDisabled();
  });
});
