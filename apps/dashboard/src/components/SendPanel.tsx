import { useState } from "react";
import { ApiError, createDemoJob, type DemoScenario } from "../api/client";

const SCENARIOS: { id: DemoScenario; title: string; detail: string }[] = [
  { id: "success", title: "Send a job that works", detail: "Goes straight through" },
  { id: "retry", title: "Send a job that struggles", detail: "Fails twice, then works" },
  { id: "dead_letter", title: "Send a job that fails", detail: "Needs you to replay it" },
];

export default function SendPanel({
  ready,
  onSent,
}: {
  ready: boolean;
  onSent: (jobId: string) => void;
}) {
  const [sending, setSending] = useState<DemoScenario | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(id: DemoScenario) {
    setSending(id);
    setError(null);
    try {
      onSent((await createDemoJob(id)).jobId);
    } catch (err) {
      const status = err instanceof ApiError ? err.status : 0;
      setError(
        status === 429
          ? "That is a lot of jobs. Wait a minute, then send another."
          : "The job was not sent because the server could not be reached. Try again."
      );
    } finally {
      setSending(null);
    }
  }

  return (
    <div className="send">
      <div className="send-buttons">
        {SCENARIOS.map(({ id, title, detail }) => (
          <button key={id} className={`send-${id}`} disabled={!ready || sending !== null} onClick={() => send(id)}>
            <strong>{sending === id ? "Sending" : title}</strong>
            <span>{detail}</span>
          </button>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
