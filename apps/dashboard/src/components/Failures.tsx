import { useState } from "react";
import type { Readiness } from "../api/client";

type Part = "api" | "database" | "queue" | "worker";

const PARTS: { id: Part; name: string; role: string }[] = [
  { id: "api", name: "API", role: "Accepts jobs" },
  { id: "database", name: "PostgreSQL", role: "Holds the truth about every job" },
  { id: "queue", name: "RabbitMQ", role: "Hands jobs to the worker" },
  { id: "worker", name: "Worker", role: "Does the work" },
];

const FAILURES: { id: string; title: string; hits: Part; answer: string; how: string }[] = [
  {
    id: "worker",
    title: "The worker crashes halfway through a job",
    hits: "worker",
    answer: "Another delivery picks the job up again.",
    how: "The worker confirms a message only after the result is saved. A crash means RabbitMQ delivers it again, and a job stuck in processing for 60 seconds can be claimed by the next delivery.",
  },
  {
    id: "queue",
    title: "The message queue goes down",
    hits: "queue",
    answer: "New jobs are still accepted and wait in the database.",
    how: "Each job is saved together with a note that it still has to be sent, in one transaction. A dispatcher sends those notes once RabbitMQ is back, so no job is saved and then forgotten.",
  },
  {
    id: "database",
    title: "The database goes down",
    hits: "database",
    answer: "The worker puts its message back and slows down.",
    how: "Nothing is marked as done unless it was recorded. The worker returns the message to the queue and waits 1 second, then 2, then 4, up to 30, before it tries again.",
  },
  {
    id: "duplicate",
    title: "The same message arrives twice",
    hits: "queue",
    answer: "Only one delivery gets to run the job.",
    how: "Claiming a job is a single conditional update in PostgreSQL. The first delivery changes the row; the second finds nothing left to claim and is discarded.",
  },
  {
    id: "stubborn",
    title: "A job keeps failing",
    hits: "worker",
    answer: "It gets five attempts, then it is set aside.",
    how: "The wait between attempts doubles from 2 seconds up to 20. After the fifth failure the job becomes a dead letter with its reason, and a person can replay it once the cause is fixed.",
  },
];

export default function Failures({ readiness }: { readiness: Readiness | null }) {
  const [selected, setSelected] = useState(FAILURES[0]!);

  const state = (part: Part): "ok" | "down" | null => {
    if (part === "worker") return null; // the API has no view of the worker's health
    if (!readiness) return "down";
    if (part === "api") return "ok";
    return readiness[part === "database" ? "postgres" : "rabbitmq"] === "ok" ? "ok" : "down";
  };

  return (
    <section className="failures" aria-labelledby="failures-title">
      <h2 id="failures-title">What happens when something breaks</h2>
      <p className="lead">Pick a failure to see which part it hits and how the system recovers.</p>

      <div className="failure-grid">
        <div className="failure-list" role="group" aria-label="Failures">
          {FAILURES.map((failure) => (
            <button key={failure.id} aria-pressed={failure === selected} onClick={() => setSelected(failure)}>
              {failure.title}
            </button>
          ))}
        </div>

        <div className="failure-detail">
          <ol className="parts">
            {PARTS.map((part) => {
              const health = state(part.id);
              return (
                <li key={part.id} className={selected.hits === part.id ? "hit" : undefined}>
                  <strong>{part.name}</strong>
                  <span>{part.role}</span>
                  {health && <em className={health}>{health === "ok" ? "Running now" : "Not reachable now"}</em>}
                </li>
              );
            })}
          </ol>
          <div aria-live="polite">
            <h3>{selected.answer}</h3>
            <p>{selected.how}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
