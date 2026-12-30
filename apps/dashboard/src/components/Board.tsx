import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { RecentJob } from "../api/client";
import { isActive, jobName, LANES, laneOf, retryDelayMs, statusLabel, type LaneId } from "../lib/jobs";
import { useNow } from "../lib/useNow";

const TILES_PER_LANE = 3;

function Attempts({ job }: { job: RecentJob }) {
  return (
    <span className="pips" role="img" aria-label={`Attempt ${job.attempt_count} of ${job.max_attempts}`}>
      {Array.from({ length: job.max_attempts }, (_, i) => (
        <i key={i} className={i < job.attempt_count ? "used" : undefined} />
      ))}
    </span>
  );
}

// Slides each tile from where it was to where it is now, so a status change
// reads as movement between lanes.
function useTileMotion(jobs: RecentJob[]) {
  const board = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<string, { x: number; y: number }>());

  useLayoutEffect(() => {
    if (!board.current) return;
    const origin = board.current.getBoundingClientRect();
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, { x: number; y: number }>();

    board.current.querySelectorAll<HTMLElement>("[data-job]").forEach((tile) => {
      const box = tile.getBoundingClientRect();
      const here = { x: box.left - origin.left, y: box.top - origin.top };
      const before = seen.current.get(tile.dataset.job!);
      next.set(tile.dataset.job!, here);
      if (calm || !before || !tile.animate) return;
      const [dx, dy] = [before.x - here.x, before.y - here.y];
      if (Math.abs(dx) + Math.abs(dy) < 2) return;
      tile.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: 550,
        easing: "cubic-bezier(.3,.8,.3,1)",
      });
    });
    seen.current = next;
  }, [jobs]);

  return board;
}

export default function Board({
  jobs,
  counts,
  onSelect,
  onShowAll,
  children,
}: {
  jobs: RecentJob[];
  counts: Record<string, number>;
  onSelect: (id: string) => void;
  onShowAll: (lane: LaneId) => void;
  /** Shown in the middle of the board: what just happened. */
  children: ReactNode;
}) {
  const board = useTileMotion(jobs);
  const now = useNow(jobs.some((job) => job.status === "RETRYING"));

  return (
    <div className="board" ref={board}>
      <svg className="routes" aria-hidden="true">
        <defs>
          <marker id="tip" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0 0 8 4 0 8Z" />
          </marker>
        </defs>
        <line x1="29.6%" y1="105" x2="35%" y2="105" markerEnd="url(#tip)" />
        <line x1="65%" y1="105" x2="70.4%" y2="105" markerEnd="url(#tip)" />
        <line x1="37%" y1="212" x2="28%" y2="260" markerEnd="url(#tip)" />
        <line x1="63%" y1="212" x2="72%" y2="260" markerEnd="url(#tip)" />
        <line x1="14.6%" y1="262" x2="14.6%" y2="213" markerEnd="url(#tip)" />
      </svg>

      {LANES.map((lane) => {
        const inLane = jobs.filter((job) => laneOf(job.status) === lane.id);
        const total = lane.statuses.reduce((sum, status) => sum + (counts[status] ?? 0), 0);
        const hidden = Math.max(total, inLane.length) - Math.min(inLane.length, TILES_PER_LANE);
        return (
          <section key={lane.id} className={`lane lane-${lane.id}`} aria-label={lane.title}>
            <header>
              <h3>{lane.title}</h3>
              <span className="lane-count">{Math.max(total, inLane.length)}</span>
            </header>
            {inLane.length === 0 && <p className="lane-hint">{lane.hint}</p>}
            <ul>
              {inLane.slice(0, TILES_PER_LANE).map((job) => {
                const wait = new Date(job.updated_at).getTime() + retryDelayMs(job.attempt_count) - now;
                return (
                  <li key={job.id}>
                    <button
                      data-job={job.id}
                      className={`tile${isActive(job.status) ? " tile-active" : ""}`}
                      onClick={() => onSelect(job.id)}
                      aria-label={`${jobName(job.type)}, ${statusLabel(job.status)}. Open details`}
                    >
                      <span className="tile-name">{jobName(job.type)}</span>
                      {job.status === "RETRYING" && wait > 0 ? (
                        <span className="tile-wait">{Math.ceil(wait / 1000)} s</span>
                      ) : (
                        <Attempts job={job} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            {hidden > 0 && inLane.length > 0 && (
              <button className="link lane-more" onClick={() => onShowAll(lane.id)}>
                {hidden} more
              </button>
            )}
          </section>
        );
      })}

      <div className="narration" aria-live="polite">
        {children}
      </div>
    </div>
  );
}
