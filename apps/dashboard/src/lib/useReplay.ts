import { useState } from "react";
import { ApiError, replayDemoJob, replayJob } from "../api/client";
import { clearStoredApiKey } from "../api/apiKey";
import { isDemoJob } from "./jobs";

export function useReplay(demoEnabled: boolean, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function replay(job: { id: string; type: string }): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await (demoEnabled && isDemoJob(job.type) ? replayDemoJob(job.id) : replayJob(job.id));
      onDone();
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      if (status === 401) {
        clearStoredApiKey();
        setError("That operator key was not accepted. Enter it again.");
      } else if (status === 409) setError("This job has already been replayed.");
      else if (status === 404) setError("This job no longer exists.");
      else if (status === 429) setError("Too many requests. Wait a minute, then try again.");
      else setError("The server could not be reached. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return { replay, busy, error };
}
