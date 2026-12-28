import { getAnalytics, type AnalyticsReview } from "@/lib/analytics";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function formatDuration(seconds: number | null) {
  if (seconds === null) return "—";
  const rounded = Math.round(seconds);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}

function formatInterval(days: number) {
  if (days === 0) return "< 1 day";
  return `${days} day${days === 1 ? "" : "s"}`;
}

export default function AnalyticsPage() {
  const { summary, problems } = getAnalytics();
  const totalRatings = Object.values(summary.ratingCounts)
    .reduce((sum, count) => sum + count, 0);

  return (
    <main className="analytics-page">
      <h1>Review analytics</h1>
      <p className="page-intro">
        Solve time is analysis metadata and never changes FSRS scheduling.
      </p>

      <section className="analytics-summary" aria-label="Analytics summary">
        <div><strong>{summary.totalTimedReviews}</strong><span>Timed reviews</span></div>
        <div><strong>{formatDuration(summary.medianSolveSeconds)}</strong><span>Median solve time</span></div>
        <div><strong>{formatDuration(summary.recentMedianSolveSeconds)}</strong><span>Recent 30 median</span></div>
        <div><strong>{summary.problemsWithMultipleTimedReviews}</strong><span>Problems with 2+ timed</span></div>
        <div><strong>{formatDuration(summary.fastestSolveSeconds)}</strong><span>Fastest</span></div>
        <div><strong>{formatDuration(summary.slowestSolveSeconds)}</strong><span>Slowest</span></div>
      </section>

      <section>
        <h2>Ratings</h2>
        <div className="rating-summary">
          {Object.entries(summary.ratingCounts).map(([rating, count]) => (
            <div key={rating}>
              <strong>{count}</strong>
              <span>
                {rating}
                {totalRatings ? ` · ${Math.round(count / totalRatings * 100)}%` : ""}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>Problem history</h2>
        {problems.length === 0 ? (
          <p>No review history yet.</p>
        ) : (
          <div className="problem-history-list">
            {problems.map((problem) => {
              const timedChronological = [...problem.reviews]
                .reverse()
                .filter((review) => review.solve_seconds !== null);

              return (
                <article className="problem-history" key={problem.problemId}>
                  <div className="history-heading">
                    <h3>#{problem.leetcodeNumber} {problem.title}</h3>
                    <span>Timed median: {formatDuration(problem.timedMedianSeconds)}</span>
                  </div>
                  <div className="time-trend" aria-label="Timed attempts oldest to newest">
                    {timedChronological.length
                      ? timedChronological
                          .map((review) => formatDuration(review.solve_seconds))
                          .join(" → ")
                      : "No timed attempts"}
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr><th>Date</th><th>Rating</th><th>Solve time</th><th>Next interval</th><th>Change</th></tr>
                      </thead>
                      <tbody>
                        {problem.reviews.map((review, index) => {
                          const olderTimed = problem.reviews
                            .slice(index + 1)
                            .find((item: AnalyticsReview) => item.solve_seconds !== null);
                          const change = review.solve_seconds !== null && olderTimed
                            ? olderTimed.solve_seconds! - review.solve_seconds
                            : null;

                          return (
                            <tr key={review.id}>
                              <td>{dateFormatter.format(new Date(review.reviewed_at))}</td>
                              <td>{review.ratingLabel}</td>
                              <td>{formatDuration(review.solve_seconds)}</td>
                              <td>→ {formatInterval(review.scheduled_days)}</td>
                              <td>
                                {change === null
                                  ? "—"
                                  : `${change >= 0 ? "−" : "+"}${formatDuration(Math.abs(change))}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
