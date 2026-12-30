import { useState } from "react";
import { ApiError, createDemoJob, DemoScenario } from "../api/client";

const SCENARIOS: { id: DemoScenario; title: string; detail: string; started: string }[] = [
  {
    id: "success",
    title: "Run a job that succeeds",
    detail: "Queued, processed, completed",
    started: "Job queued. It should complete in a few seconds.",
  },
  {
    id: "retry",
    title: "Run a job that needs retries",
    detail: "Fails twice, waits longer each time, then succeeds",
    started: "Job queued. Watch it retry twice before it completes.",
  },
  {
    id: "dead_letter",
    title: "Run a job that fails",
    detail: "Goes to the dead-letter queue until you replay it",
    started: "Job queued. When it is dead-lettered, open it below and press Replay Job.",
  },
];

export default function DemoPanel({ onCreated }: { onCreated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function run(scenario: (typeof SCENARIOS)[number]) {
    setBusy(true);
    setMessage(null);
    try {
      await createDemoJob(scenario.id);
      setMessage(scenario.started);
      onCreated();
    } catch (err) {
      const limited = err instanceof ApiError && err.status === 429;
      setMessage(limited ? "Too many demo jobs. Please wait a minute." : "Could not start the job. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="demo-panel" aria-labelledby="demo-heading">
      <h2 id="demo-heading">Try it live</h2>
      <p>These sample jobs run through the real API, database, message queue and worker.</p>
      <div className="demo-actions">
        {SCENARIOS.map((scenario) => (
          <button key={scenario.id} onClick={() => run(scenario)} disabled={busy}>
            <strong>{scenario.title}</strong>
            <span>{scenario.detail}</span>
          </button>
        ))}
      </div>
      {message && (
        <p className="demo-message" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
