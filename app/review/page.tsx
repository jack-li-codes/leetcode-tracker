import {
  getReadyReviewQueue,
  getScheduleMetrics,
  getUpcomingSchedule,
} from "@/lib/fsrs";
import { rateProblem } from "@/app/review/actions";
import { AutoRefresh } from "@/app/review/auto-refresh";
import { ReviewControls } from "@/app/review/review-controls";

export const dynamic = "force-dynamic";

type ReviewPageProps = {
  searchParams: Promise<{ error?: string }>;
};

const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  timeStyle: "short",
});

export default async function ReviewPage({ searchParams }: ReviewPageProps) {
  const params = await searchParams;
  const now = new Date();
  const metrics = getScheduleMetrics(now);
  const queue = getReadyReviewQueue(now);
  const upcoming = getUpcomingSchedule(now);

  return (
    <main className="review-page">
      <AutoRefresh />
      <h1>FSRS Schedule</h1>

      <section className="schedule-summary" aria-label="Schedule summary">
        <div><strong>{metrics.dueToday}</strong><span>Due today</span></div>
        <div><strong>{metrics.overdue}</strong><span>Overdue</span></div>
        <div><strong>{metrics.upcoming}</strong><span>Upcoming</span></div>
        <div><strong>{metrics.readyNow}</strong><span>Ready now</span></div>
        <div><strong>{metrics.laterToday}</strong><span>Later today</span></div>
      </section>

      {params.error && <p className="error">{params.error}</p>}

      <section>
        <h2>Ready for review</h2>
        {queue.length === 0 ? (
          <p>Nothing is ready right now.</p>
        ) : (
          <div className="review-queue">
            {queue.map((item) => (
              <article className="review-card" key={item.problemId}>
                <div className="review-card-heading">
                  <div>
                    <span className="problem-number">#{item.leetcodeNumber}</span>
                    <h3>{item.title}</h3>
                    <p>{item.problemDifficulty}</p>
                  </div>
                  <a
                    href={item.leetcodeUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open on LeetCode
                  </a>
                </div>

                <dl className="review-details">
                  <div>
                    <dt>Due</dt>
                    <dd>{dateTimeFormatter.format(new Date(item.due))}</dd>
                  </div>
                  <div>
                    <dt>Reviews</dt>
                    <dd>{item.reps}</dd>
                  </div>
                </dl>

                <ReviewControls
                  problemId={item.problemId}
                  title={item.title}
                  previews={item.previews}
                  action={rateProblem}
                />
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2>Upcoming schedule</h2>
        {upcoming.length === 0 ? (
          <p>No future reviews scheduled.</p>
        ) : (
          <div className="upcoming-schedule">
            {upcoming.map((group) => (
              <div className="upcoming-group" key={group.key}>
                <h3>{group.label}</h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.problemId}>
                      <span>
                        #{item.leetcodeNumber} {item.title}
                      </span>
                      <time dateTime={item.due}>
                        {timeFormatter.format(new Date(item.due))}
                      </time>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
