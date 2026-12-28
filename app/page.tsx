import Link from "next/link";
import { getLearningMetrics, getScheduleMetrics } from "@/lib/fsrs";

export const dynamic = "force-dynamic";

function ScheduleIcon() {
  return (
    <svg className="tile-icon" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="1" />
      <path d="M8 3v4M16 3v4M4 9h16M8 13h3M13 13h3M8 17h3" />
    </svg>
  );
}

function TrackerIcon() {
  return (
    <svg className="tile-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3h10l3 3v15H6z" />
      <path d="M16 3v4h4M9 11h7M9 15h7" />
    </svg>
  );
}

export default function DashboardPage() {
  const metrics = getScheduleMetrics();
  const learningMetrics = getLearningMetrics();

  return (
    <main className="dashboard">
      <div className="page-heading">
        <h1>LeetCode Review</h1>
        <p>Choose a workspace</p>
      </div>

      <div className="tile-grid">
        <Link className="dashboard-tile primary-tile" href="/review">
          <span className="tile-label">FSRS Schedule</span>
          <ScheduleIcon />
          <dl className="tile-metrics">
            <div><dt>Due today</dt><dd>{metrics.dueToday}</dd></div>
            <div><dt>Overdue</dt><dd>{metrics.overdue}</dd></div>
            <div><dt>Upcoming</dt><dd>{metrics.upcoming}</dd></div>
          </dl>
        </Link>

        <Link className="dashboard-tile primary-tile" href="/problems">
          <span className="tile-label">Solution Tracker</span>
          <TrackerIcon />
          <dl className="tile-metrics">
            <div><dt>Mastered</dt><dd>{learningMetrics.mastered}</dd></div>
            <div><dt>Weak problems</dt><dd>{learningMetrics.weak}</dd></div>
          </dl>
        </Link>
      </div>
    </main>
  );
}
