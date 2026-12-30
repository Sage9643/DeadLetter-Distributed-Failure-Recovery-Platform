import { afterEach, describe, expect, it, vi } from "vitest";

const load = async () => (vi.resetModules(), import("../api/origin"));

afterEach(() => vi.unstubAllEnvs());

describe("API origin", () => {
  it("uses the page's own origin and sends no wake requests by default", async () => {
    global.fetch = vi.fn() as unknown as typeof fetch;
    const { socketUrl, wakeServices } = await load();
    expect(socketUrl()).toBe(`${window.location.origin.replace("http", "ws")}/ws`);
    wakeServices();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("uses the configured API and wakes both services by two routes", async () => {
    vi.stubEnv("VITE_API_ORIGIN", "https://api.test");
    vi.stubEnv("VITE_WORKER_ORIGIN", "https://worker.test");
    global.fetch = vi.fn().mockRejectedValue(new Error("asleep")) as unknown as typeof fetch;
    const { socketUrl, wakeServices } = await load();
    expect(socketUrl()).toBe("wss://api.test/ws");
    wakeServices();
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).toEqual([
      "https://api.test/api/health/live",
      "/wake/api",
      "/wake/worker",
      "https://worker.test",
    ]);
  });
});
