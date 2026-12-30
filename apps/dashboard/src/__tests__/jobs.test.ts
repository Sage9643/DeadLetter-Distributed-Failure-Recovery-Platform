import { describe as suite, it, expect } from "vitest";
import { jobName, laneOf, recordSightings, retryDelayMs } from "../lib/jobs";
import { makeJob } from "./fixtures";

suite("job helpers", () => {
  it("turns job types into readable names", () => {
    expect(jobName("demo.sync-inventory")).toBe("Sync inventory");
    expect(jobName("send_email")).toBe("Send email");
  });

  it("puts failed and dead-lettered jobs in the same lane", () => {
    expect(laneOf("FAILED")).toBe("dead");
    expect(laneOf("DEAD_LETTERED")).toBe("dead");
  });

  it("matches the worker's retry delays", () => {
    expect([1, 2, 3, 4, 5].map(retryDelayMs)).toEqual([2000, 4000, 8000, 16000, 20000]);
  });

  it("records a step only when the status or attempt changes", () => {
    const first = recordSightings({}, [makeJob({ status: "QUEUED", attempt_count: 0 })]);
    expect(first.changed).toHaveLength(1);
    const same = recordSightings(first.log, [makeJob({ status: "QUEUED", attempt_count: 0 })]);
    expect(same.changed).toHaveLength(0);
    const moved = recordSightings(same.log, [makeJob({ status: "PROCESSING", attempt_count: 1 })]);
    expect(moved.log[makeJob().id]!.map((s) => s.status)).toEqual(["QUEUED", "PROCESSING"]);
  });
});
