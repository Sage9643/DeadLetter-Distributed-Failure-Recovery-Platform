import { processJob } from "../../processors/jobProcessor";
import { NonRetryableError } from "../../processors/errors";

const job = (payload: Record<string, unknown>, extra = {}) => ({
  type: "t",
  payload: { workMs: 0, ...payload },
  attempt_count: 1,
  replay_count: 0,
  ...extra,
});

describe("processJob simulated outcomes", () => {
  it("succeeds with no failure hook", async () => {
    await expect(processJob(job({}))).resolves.toBeUndefined();
  });

  it("succeedOnAttempt fails retryably before the target attempt, then succeeds", async () => {
    const early = processJob(job({ succeedOnAttempt: 3 }, { attempt_count: 2 }));
    await expect(early).rejects.toThrow("temporary failure");
    await expect(early).rejects.not.toBeInstanceOf(NonRetryableError);
    await expect(processJob(job({ succeedOnAttempt: 3 }, { attempt_count: 3 }))).resolves.toBeUndefined();
  });

  it("succeedAfterReplay fails permanently until the job has been replayed", async () => {
    await expect(processJob(job({ succeedAfterReplay: true }))).rejects.toBeInstanceOf(NonRetryableError);
    await expect(processJob(job({ succeedAfterReplay: true }, { replay_count: 1 }))).resolves.toBeUndefined();
  });

  it("keeps the original always-failing hooks", async () => {
    await expect(processJob(job({ shouldFail: true }))).rejects.toThrow("Simulated failure");
    await expect(processJob(job({ shouldFailPermanently: true }))).rejects.toBeInstanceOf(NonRetryableError);
  });
});
