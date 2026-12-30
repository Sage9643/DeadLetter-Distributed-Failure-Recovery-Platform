import { useCallback, useEffect, useRef, useState } from "react";
import {
  getJob,
  getReadiness,
  getRecentJobs,
  getStats,
  isDemoEnabled,
  type JobDetail,
  type Readiness,
  type RecentJob,
  type Stats,
} from "./api/client";
import { wakeServices } from "./api/origin";
import Board from "./components/Board";
import Failures from "./components/Failures";
import JobDrawer from "./components/JobDrawer";
import JobTable, { type Filter } from "./components/JobTable";
import SendPanel from "./components/SendPanel";
import { describe, isActive, isDemoJob, jobName, recordSightings, type SightingLog } from "./lib/jobs";
import { useNow } from "./lib/useNow";
import { useReplay } from "./lib/useReplay";
import { useJobEvents } from "./ws/useJobEvents";

const IDLE_REFRESH_MS = 15000;
const RETRY_MS = 10000;
const WAKE_MS = 30000;
// WebSocket notices arrive every 2 s at most, so short steps would be missed.
// While a job is moving, the page also asks for itself.
const ACTIVE_REFRESH_MS = 700;
const REPO_URL = "https://github.com/Sage9643/DeadLetter-Distributed-Failure-Recovery-Platform";

const plural = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export default function App() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [jobs, setJobs] = useState<RecentJob[]>([]);
  const [unreachable, setUnreachable] = useState(false);
  const [readiness, setReadiness] = useState<Readiness | null>(null);
  const [demo, setDemo] = useState<boolean | null>(null); // null until the API has answered
  const demoEnabled = demo === true;
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobDetail | null>(null);
  const [latest, setLatest] = useState<RecentJob | null>(null);
  const [log, setLog] = useState<SightingLog>({});
  const logRef = useRef<SightingLog | null>(null);
  const inFlight = useRef(false);
  const awake = useRef(false);
  const openedAt = useRef(Date.now());
  const tableRef = useRef<HTMLElement>(null);

  const reachable = stats !== null && !unreachable;
  const { lastEvent, connectionState } = useJobEvents(reachable);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      // One request at a time while asleep; both together once it answers.
      const statsRequest = getStats();
      if (!awake.current) await statsRequest;
      const [nextStats, { jobs: nextJobs }] = await Promise.all([statsRequest, getRecentJobs()]);
      awake.current = true;
      const first = logRef.current === null;
      const result = recordSightings(logRef.current ?? {}, nextJobs);
      logRef.current = result.log;
      setLog(result.log);
      setStats(nextStats);
      setJobs(nextJobs);
      setUnreachable(false);
      if (!first && result.changed[0]) setLatest(result.changed[0]);
    } catch {
      awake.current = false;
      setUnreachable(true);
    } finally {
      inFlight.current = false;
    }
  }, []);

  const moving = jobs.some((job) => isActive(job.status));
  const interval = unreachable ? RETRY_MS : moving ? ACTIVE_REFRESH_MS : IDLE_REFRESH_MS;

  useEffect(() => {
    void refresh();
  }, [refresh, lastEvent]);

  useEffect(() => {
    const id = setInterval(refresh, interval);
    return () => clearInterval(id);
  }, [refresh, interval]);

  // The worker sleeps separately, so wake it even if the API answers at once.
  useEffect(() => {
    wakeServices();
  }, []);

  useEffect(() => {
    if (reachable) return;
    const id = setInterval(wakeServices, WAKE_MS);
    return () => clearInterval(id);
  }, [reachable]);

  useEffect(() => {
    if (!reachable) {
      setReadiness(null);
      return;
    }
    void isDemoEnabled().then(setDemo);
    void getReadiness().then(setReadiness);
  }, [reachable]);

  // Refetch the open job whenever its row changes.
  const selectedStamp = jobs.find((job) => job.id === selectedId)?.updated_at;
  useEffect(() => {
    if (!selectedId) {
      setSelectedJob(null);
      return;
    }
    let current = true;
    getJob(selectedId)
      .then((job) => current && setSelectedJob(job))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [selectedId, selectedStamp]);

  const closeDrawer = useCallback(() => setSelectedId(null), []);
  const { replay, busy: replaying, error: replayError } = useReplay(demoEnabled, refresh);

  function showAll(lane: Filter) {
    setFilter(lane);
    tableRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }

  const waited = Math.round((useNow(!reachable, 1000) - openedAt.current) / 1000);
  const canReplayLatest = latest?.status === "DEAD_LETTERED" && demoEnabled && isDemoJob(latest.type);

  return (
    <>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="/">
            DeadLetter
          </a>
          <span className={`live live-${reachable ? connectionState : "closed"}`} role="status">
            {!reachable ? "Connecting" : connectionState === "open" ? "Live updates on" : "Refreshing every few seconds"}
          </span>
          <a href={REPO_URL}>Source on GitHub</a>
        </div>
      </header>

      <main className="wrap">
        <section className="intro">
          <h1>
            <span>Send a job.</span> <span>Break it.</span> <span>Watch it recover.</span>
          </h1>
          <p>
            DeadLetter runs background jobs and keeps them safe through crashes, outages and bad data. The jobs you send
            here go through a real API, database, message queue and worker.
          </p>
        </section>

        {demo !== false && <SendPanel ready={reachable && demoEnabled} onSent={() => void refresh()} />}

        <Board jobs={jobs} counts={stats?.byStatus ?? {}} onSelect={setSelectedId} onShowAll={showAll}>
          {!reachable ? (
            <>
              <strong>{stats ? "Reconnecting to the server" : "Waking up the server"}</strong>
              <p>
                {stats
                  ? "This page keeps trying and will continue by itself."
                  : `It sleeps when nobody is visiting and needs about a minute. ${waited} seconds so far.`}
              </p>
            </>
          ) : latest ? (
            <>
              <strong>{jobName(latest.type)}</strong>
              <p>{describe(latest.status, latest.attempt_count, latest.max_attempts)}</p>
              {canReplayLatest && (
                <button className="primary" disabled={replaying} onClick={() => replay(latest)}>
                  {replaying ? "Replaying" : "Replay job"}
                </button>
              )}
              {replayError && (
                <p className="error" role="alert">
                  {replayError}
                </p>
              )}
            </>
          ) : (
            <>
              <strong>Nothing is moving</strong>
              <p>{demoEnabled ? "Send a job to set the line in motion." : "New jobs will appear here."}</p>
            </>
          )}
        </Board>

        <section className="jobs" ref={tableRef} aria-labelledby="jobs-title">
          <div className="section-head">
            <h2 id="jobs-title">Latest jobs</h2>
            {stats && (
              <p>
                {plural(stats.totalJobs, "job")} so far, {plural(stats.totalAttempts, "attempt")}, {stats.totalReplays}{" "}
                replayed
              </p>
            )}
          </div>
          <JobTable jobs={jobs} filter={filter} onFilter={setFilter} onSelect={setSelectedId} />
        </section>

        <Failures readiness={readiness} />
      </main>

      <footer>
        <div className="wrap">
          <p>Built by Lishika Marwah with Node.js, TypeScript, PostgreSQL, RabbitMQ and React.</p>
          <a href={`${REPO_URL}#readme`}>Read how it works</a>
        </div>
      </footer>

      {selectedId && (
        <JobDrawer
          key={selectedId}
          job={selectedJob?.id === selectedId ? selectedJob : null}
          history={log[selectedId] ?? []}
          demoEnabled={demoEnabled}
          onClose={closeDrawer}
          onReplayed={refresh}
        />
      )}
    </>
  );
}
