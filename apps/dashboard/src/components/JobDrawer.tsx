import { useEffect, useRef, useState, type FormEvent } from "react";
import type { JobDetail } from "../api/client";
import { getStoredApiKey, setStoredApiKey } from "../api/apiKey";
import { describe, isActive, isDemoJob, jobName, laneOf, statusLabel, type Sighting } from "../lib/jobs";
import { useReplay } from "../lib/useReplay";

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" });
const full = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "medium" });

export default function JobDrawer({
  job,
  history,
  demoEnabled,
  onClose,
  onReplayed,
}: {
  job: JobDetail | null;
  history: Sighting[];
  demoEnabled: boolean;
  onClose: () => void;
  onReplayed: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const { replay, busy, error } = useReplay(demoEnabled, onReplayed);
  const [hasKey, setHasKey] = useState(() => getStoredApiKey() !== null);
  const [keyInput, setKeyInput] = useState("");

  // Move focus in on open, back out on close, and close on Escape.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
    // Only when the drawer opens and closes, not on every refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (error) setHasKey(getStoredApiKey() !== null);
  }, [error]);

  const isDead = job?.status === "DEAD_LETTERED";
  const needsKey = job !== null && !(demoEnabled && isDemoJob(job.type)) && !hasKey;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!job) return;
    if (needsKey) {
      setStoredApiKey(keyInput);
      setHasKey(true);
      setKeyInput("");
    }
    void replay(job);
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title" tabIndex={-1} ref={panel}>
        <header>
          <h2 id="drawer-title">{job ? jobName(job.type) : "Loading job"}</h2>
          <button className="close" onClick={onClose}>
            Close
          </button>
        </header>

        {job && (
          <>
            <p className="drawer-status">
              <span className={`status status-${laneOf(job.status)}`}>{statusLabel(job.status)}</span>
              {describe(job.status, job.attempt_count, job.max_attempts)}
            </p>

            {isDead && (
              <form className="replay" onSubmit={submit}>
                <p>
                  <strong>Why it stopped:</strong> {job.last_dead_letter_reason ?? "No reason was recorded."}
                </p>
                {needsKey && (
                  <label>
                    Operator key
                    <input
                      type="password"
                      autoComplete="off"
                      required
                      value={keyInput}
                      onChange={(event) => setKeyInput(event.target.value)}
                    />
                  </label>
                )}
                <button className="primary" disabled={busy}>
                  {busy ? "Replaying" : "Replay job"}
                </button>
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
              </form>
            )}

            <h3>What happened</h3>
            {history.length > 1 || isActive(job.status) ? (
              <ol className="timeline">
                {history.map((entry, i) => (
                  <li key={i} className={`at-${laneOf(entry.status)}`}>
                    <time dateTime={entry.at}>{clock(entry.at)}</time>
                    <div>
                      <strong>{statusLabel(entry.status)}</strong>
                      <span>{describe(entry.status, entry.attempt, job.max_attempts)}</span>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="note">Steps are recorded while this page is open. This job ran before you arrived.</p>
            )}

            <h3>Record</h3>
            <dl>
              <dt>Attempts this round</dt>
              <dd>
                {job.attempt_count} of {job.max_attempts}
              </dd>
              <dt>Attempts in total</dt>
              <dd>{job.total_attempt_count}</dd>
              <dt>Times replayed</dt>
              <dd>{job.replay_count}</dd>
              <dt>Created</dt>
              <dd>{full(job.created_at)}</dd>
              <dt>Last change</dt>
              <dd>{full(job.updated_at)}</dd>
              {job.last_dead_lettered_at && !isDead && (
                <>
                  <dt>Was a dead letter</dt>
                  <dd>{full(job.last_dead_lettered_at)}</dd>
                </>
              )}
              <dt>Job ID</dt>
              <dd className="id">{job.id}</dd>
            </dl>
          </>
        )}
      </aside>
    </>
  );
}
