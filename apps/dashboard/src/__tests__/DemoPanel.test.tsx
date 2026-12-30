import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import DemoPanel from "../components/DemoPanel";

const respond = (status: number, body: unknown) =>
  vi.fn(() => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response));

describe("DemoPanel", () => {
  it("starts the chosen scenario and refreshes the overview", async () => {
    const fetchMock = respond(201, { jobId: "1", status: "QUEUED" });
    global.fetch = fetchMock as unknown as typeof fetch;
    const onCreated = vi.fn();
    render(<DemoPanel onCreated={onCreated} />);

    fireEvent.click(screen.getByRole("button", { name: /needs retries/i }));

    expect(await screen.findByText(/retry twice/i)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/demo/jobs",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ scenario: "retry" }) })
    );
    expect(onCreated).toHaveBeenCalledOnce();
  });

  it("explains when the rate limit is reached", async () => {
    global.fetch = respond(429, { reason: "rate_limited" }) as unknown as typeof fetch;
    render(<DemoPanel onCreated={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /job that succeeds/i }));
    expect(await screen.findByText(/please wait a minute/i)).toBeTruthy();
  });
});
