import { useCallback, useEffect, useState } from "react";
import { getStats, getRecentJobs, getJob, isDemoEnabled, Stats, RecentJob, JobDetail as JobDetailType, ApiError } from "./api/client";
import Overview from "./components/Overview";
import JobList from "./components/JobList";
import JobDetail from "./components/JobDetail";
import DemoPanel from "./components/DemoPanel";
import { useJobEvents } from "./ws/useJobEvents";

const REFRESH_INTERVAL_MS = 15000;
const RETRY_INTERVAL_MS = 5000;

export default function App() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [jobs, setJobs] = useState<RecentJob[]>([]);
  const [selectedJob, setSelectedJob] = useState<JobDetailType | null>(null);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoEnabled, setDemoEnabled] = useState(false);

  const { lastEvent, connectionState } = useJobEvents();

  const refreshOverview = useCallback(async () => {
    try {
      const [statsResult, jobsResult] = await Promise.all([getStats(), getRecentJobs()]);
      setStats(statsResult);
      setJobs(jobsResult.jobs);
      setError(null);
    } catch {
      setError("Waking up the server. This can take about a minute; the page will load by itself.");
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSelectedJob = useCallback(async (id: string) => {
    try {
      const job = await getJob(id);
      setSelectedJob(job);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setSelectedJob(null);
        setSelectedJobId(null);
      }
    }
  }, []);

  useEffect(() => {
    refreshOverview();
  }, [refreshOverview]);

  // Poll faster while the API is unreachable, so a sleeping demo server
  // appears soon after it wakes.
  useEffect(() => {
    const interval = setInterval(refreshOverview, error ? RETRY_INTERVAL_MS : REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [refreshOverview, error]);

  const apiReachable = stats !== null;
  useEffect(() => {
    if (apiReachable) isDemoEnabled().then(setDemoEnabled);
  }, [apiReachable]);

  useEffect(() => {
    if (selectedJobId) refreshSelectedJob(selectedJobId);
  }, [selectedJobId, refreshSelectedJob]);

  // WebSocket events are notifications only -- on any job.updated event,
  // refetch the authoritative REST data rather than trusting the event
  // payload itself.
  useEffect(() => {
    if (!lastEvent) return;
    refreshOverview();
    if (selectedJobId && lastEvent.jobId === selectedJobId) {
      refreshSelectedJob(selectedJobId);
    }
  }, [lastEvent, refreshOverview, refreshSelectedJob, selectedJobId]);

  function handleSelect(id: string) {
    setSelectedJobId(id);
  }

  function handleBack() {
    setSelectedJobId(null);
    setSelectedJob(null);
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>DeadLetter Operational Dashboard</h1>
        <span className={`connection-indicator connection-${connectionState}`}>
          {connectionState === "open" ? "Live" : connectionState === "connecting" ? "Connecting..." : "Offline (REST fallback active)"}
        </span>
      </header>

      {error && <p className="global-error">{error}</p>}
      {loading && <p className="loading-state">Loading...</p>}

      {!loading && !selectedJobId && stats && (
        <>
          {demoEnabled && <DemoPanel onCreated={refreshOverview} />}
          <Overview stats={stats} />
          <h2>Recent Jobs</h2>
          <JobList jobs={jobs} onSelect={handleSelect} />
        </>
      )}

      {selectedJobId && selectedJob && (
        <JobDetail job={selectedJob} onBack={handleBack} onReplayed={() => refreshSelectedJob(selectedJobId)} demoEnabled={demoEnabled} />
      )}

      {selectedJobId && !selectedJob && <p className="loading-state">Loading job...</p>}
    </div>
  );
}