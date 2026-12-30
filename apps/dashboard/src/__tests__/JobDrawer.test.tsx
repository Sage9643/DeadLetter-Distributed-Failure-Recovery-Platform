import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import JobDrawer from "../components/JobDrawer";
import * as client from "../api/client";
import { getStoredApiKey } from "../api/apiKey";
import { makeJob } from "./fixtures";

const open = (job = makeJob(), props = {}) => {
  const handlers = { onClose: vi.fn(), onReplayed: vi.fn() };
  render(<JobDrawer job={job} history={[]} demoEnabled={false} {...handlers} {...props} />);
  return handlers;
};
const replayWithKey = () => {
  fireEvent.change(screen.getByLabelText("Operator key"), { target: { value: "operator-key" } });
  fireEvent.click(screen.getByRole("button", { name: "Replay job" }));
};

describe("JobDrawer", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
  });

  it("asks for the operator key before replaying an ordinary job", async () => {
    const spy = vi.spyOn(client, "replayJob").mockResolvedValue({ jobId: "1", status: "QUEUED", replayCount: 1 });
    const { onReplayed } = open();
    replayWithKey();
    await waitFor(() => expect(onReplayed).toHaveBeenCalled());
    expect(spy).toHaveBeenCalledWith(makeJob().id);
  });

  it("replays a demo job without a key", async () => {
    const spy = vi.spyOn(client, "replayDemoJob").mockResolvedValue({ jobId: "1", status: "QUEUED", replayCount: 1 });
    open(makeJob({ type: "demo.charge-card" }), { demoEnabled: true });
    expect(screen.queryByLabelText("Operator key")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Replay job" }));
    await waitFor(() => expect(spy).toHaveBeenCalled());
  });

  it("forgets a rejected key and asks again", async () => {
    vi.spyOn(client, "replayJob").mockRejectedValue(new client.ApiError(401, null));
    open();
    replayWithKey();
    expect(await screen.findByText(/not accepted/)).toBeInTheDocument();
    expect(getStoredApiKey()).toBeNull();
    expect(screen.getByLabelText("Operator key")).toBeInTheDocument();
  });

  it.each([
    [409, /already been replayed/],
    [404, /no longer exists/],
    [429, /Too many requests/],
  ])("explains a %i response", async (status, message) => {
    vi.spyOn(client, "replayJob").mockRejectedValue(new client.ApiError(status, null));
    open();
    replayWithKey();
    expect(await screen.findByText(message)).toBeInTheDocument();
  });

  it("offers no replay for a completed job, and closes on Escape", () => {
    const { onClose } = open(makeJob({ status: "COMPLETED" }));
    expect(screen.queryByRole("button", { name: "Replay job" })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});
