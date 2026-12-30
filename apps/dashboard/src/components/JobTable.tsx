import type { RecentJob } from "../api/client";
import { jobName, LANES, laneOf, statusLabel, type LaneId } from "../lib/jobs";

export type Filter = LaneId | "all";

const time = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

export default function JobTable({
  jobs,
  filter,
  onFilter,
  onSelect,
}: {
  jobs: RecentJob[];
  filter: Filter;
  onFilter: (filter: Filter) => void;
  onSelect: (id: string) => void;
}) {
  const shown = filter === "all" ? jobs : jobs.filter((job) => laneOf(job.status) === filter);

  return (
    <>
      <div className="filters" role="group" aria-label="Filter jobs">
        {[{ id: "all" as Filter, title: "All" }, ...LANES].map((option) => (
          <button key={option.id} aria-pressed={filter === option.id} onClick={() => onFilter(option.id)}>
            {option.title}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="empty">
          {jobs.length === 0 ? "No jobs yet. Send one above to see it here." : "None of the latest jobs are in this state."}
        </p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Job</th>
                <th>Status</th>
                <th className="num">Attempts</th>
                <th>Created</th>
                <th>Last change</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((job) => (
                <tr key={job.id} onClick={() => onSelect(job.id)}>
                  <td>
                    <button className="link" onClick={(event) => { event.stopPropagation(); onSelect(job.id); }}>
                      {jobName(job.type)}
                    </button>
                    <small>{job.id.slice(0, 8)}</small>
                  </td>
                  <td>
                    <span className={`status status-${laneOf(job.status)}`}>{statusLabel(job.status)}</span>
                  </td>
                  <td className="num">
                    {job.attempt_count} of {job.max_attempts}
                  </td>
                  <td>{time(job.created_at)}</td>
                  <td>{time(job.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
