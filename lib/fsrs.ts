import {
  createEmptyCard,
  fsrs,
  Rating,
  type Card,
  type Grade,
  State,
} from "ts-fsrs";
import { db } from "@/lib/db";
import { submitReviewInDatabase } from "@/lib/fsrs-review-persistence";
import type { Difficulty } from "@/lib/problems";

const scheduler = fsrs();

type CardRow = {
  problem_id: number;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: State;
  last_review: string | null;
};

export type ScheduleMetrics = {
  dueToday: number;
  overdue: number;
  upcoming: number;
  readyNow: number;
  laterToday: number;
};

export type LearningMetrics = {
  mastered: number;
  weak: number;
};

export type RatingPreview = {
  rating: Grade;
  label: string;
  interval: string;
  due: string;
};

export type ReviewQueueItem = {
  problemId: number;
  leetcodeNumber: number;
  title: string;
  problemDifficulty: Difficulty;
  leetcodeUrl: string;
  due: string;
  reps: number;
  previews: RatingPreview[];
};

export type UpcomingScheduleItem = {
  problemId: number;
  leetcodeNumber: number;
  title: string;
  due: string;
};

export type UpcomingScheduleGroup = {
  key: string;
  label: string;
  items: UpcomingScheduleItem[];
};

type CardSnapshot = {
  version: 1;
  card: {
    due: string;
    stability: number;
    difficulty: number;
    elapsed_days: number;
    scheduled_days: number;
    learning_steps: number;
    reps: number;
    lapses: number;
    state: State;
    last_review: string | null;
  };
};

const ratingLabels: Record<Grade, string> = {
  [Rating.Again]: "Again",
  [Rating.Hard]: "Hard",
  [Rating.Good]: "Good",
  [Rating.Easy]: "Easy",
};

export const reviewRatings = [
  Rating.Again,
  Rating.Hard,
  Rating.Good,
  Rating.Easy,
] as const;

function rowToCard(row: CardRow): Card {
  return {
    due: new Date(row.due),
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: row.elapsed_days,
    scheduled_days: row.scheduled_days,
    learning_steps: row.learning_steps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    last_review: row.last_review ? new Date(row.last_review) : undefined,
  };
}

function cardValues(problemId: number, card: Card) {
  return {
    problem_id: problemId,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review?.toISOString() ?? null,
  };
}

function parseCardSnapshot(serialized: string): Card {
  const snapshot = JSON.parse(serialized) as Partial<CardSnapshot>;
  const card = snapshot.card;

  if (
    snapshot.version !== 1 ||
    !card ||
    typeof card.due !== "string" ||
    !Number.isFinite(card.stability) ||
    !Number.isFinite(card.difficulty) ||
    !Number.isInteger(card.elapsed_days) ||
    !Number.isInteger(card.scheduled_days) ||
    !Number.isInteger(card.learning_steps) ||
    !Number.isInteger(card.reps) ||
    !Number.isInteger(card.lapses) ||
    !Number.isInteger(card.state) ||
    card.state < State.New ||
    card.state > State.Relearning ||
    (card.last_review !== null && typeof card.last_review !== "string")
  ) {
    throw new Error("Invalid previous FSRS card snapshot.");
  }

  const due = new Date(card.due);
  const lastReview = card.last_review ? new Date(card.last_review) : undefined;
  if (
    Number.isNaN(due.getTime()) ||
    (lastReview && Number.isNaN(lastReview.getTime()))
  ) {
    throw new Error("Invalid date in previous FSRS card snapshot.");
  }

  return {
    due,
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: lastReview,
  };
}

function localDayBounds(now: Date) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const startOfTomorrow = new Date(startOfToday);
  startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

  return {
    now: now.toISOString(),
    startOfToday: startOfToday.toISOString(),
    startOfTomorrow: startOfTomorrow.toISOString(),
  };
}

export function getScheduleMetrics(now = new Date()): ScheduleMetrics {
  const bounds = localDayBounds(now);
  return db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN due >= @startOfToday AND due < @startOfTomorrow THEN 1 ELSE 0 END), 0) AS dueToday,
         COALESCE(SUM(CASE WHEN due < @startOfToday THEN 1 ELSE 0 END), 0) AS overdue,
         COALESCE(SUM(CASE WHEN due >= @startOfTomorrow THEN 1 ELSE 0 END), 0) AS upcoming,
         COALESCE(SUM(CASE WHEN due <= @now THEN 1 ELSE 0 END), 0) AS readyNow,
         COALESCE(SUM(CASE WHEN due > @now AND due < @startOfTomorrow THEN 1 ELSE 0 END), 0) AS laterToday
       FROM fsrs_cards`,
    )
    .get(bounds) as ScheduleMetrics;
}

export function getLearningMetrics(): LearningMetrics {
  return db
    .prepare(
      `WITH ranked_history AS (
         SELECT
           problem_id,
           rating,
           ROW_NUMBER() OVER (
             PARTITION BY problem_id
             ORDER BY reviewed_at DESC, id DESC
           ) AS review_rank
         FROM review_history
       ), recent_again AS (
         SELECT
           problem_id,
           SUM(CASE WHEN rating = 1 THEN 1 ELSE 0 END) AS again_count
         FROM ranked_history
         WHERE review_rank <= 3
         GROUP BY problem_id
       )
       SELECT
         COALESCE(SUM(
           CASE WHEN c.state = 2 AND c.scheduled_days >= 30 THEN 1 ELSE 0 END
         ), 0) AS mastered,
         COALESCE(SUM(
           CASE
             WHEN c.scheduled_days < 30
              AND c.reps >= 3
              AND (c.lapses >= 2 OR COALESCE(r.again_count, 0) >= 2)
             THEN 1 ELSE 0
           END
         ), 0) AS weak
       FROM fsrs_cards c
       LEFT JOIN recent_again r ON r.problem_id = c.problem_id`,
    )
    .get() as LearningMetrics;
}

function formatInterval(now: Date, due: Date): string {
  const milliseconds = Math.max(0, due.getTime() - now.getTime());
  const minutes = Math.max(1, Math.round(milliseconds / 60_000));

  if (minutes < 60) return `${minutes} min`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr`;

  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

function getPreviews(card: Card, now: Date): RatingPreview[] {
  const preview = scheduler.repeat(card, now);
  return reviewRatings.map((rating) => ({
    rating,
    label: ratingLabels[rating],
    interval: formatInterval(now, preview[rating].card.due),
    due: preview[rating].card.due.toISOString(),
  }));
}

export function getReadyReviewQueue(now = new Date()): ReviewQueueItem[] {
  const rows = db
    .prepare(
      `SELECT
         c.*,
         p.leetcode_number,
         p.title,
         p.difficulty AS problem_difficulty,
         p.leetcode_url
       FROM fsrs_cards c
       JOIN problems p ON p.id = c.problem_id
       WHERE c.due <= ?
       ORDER BY c.due ASC, p.leetcode_number ASC`,
    )
    .all(now.toISOString()) as Array<
    CardRow & {
      leetcode_number: number;
      title: string;
      problem_difficulty: Difficulty;
      leetcode_url: string;
    }
  >;

  return rows.map((row) => ({
    problemId: row.problem_id,
    leetcodeNumber: row.leetcode_number,
    title: row.title,
    problemDifficulty: row.problem_difficulty,
    leetcodeUrl: row.leetcode_url,
    due: row.due,
    reps: row.reps,
    previews: getPreviews(rowToCard(row), now),
  }));
}

function localDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function getUpcomingSchedule(
  now = new Date(),
): UpcomingScheduleGroup[] {
  const rows = db
    .prepare(
      `SELECT
         c.problem_id,
         c.due,
         p.leetcode_number,
         p.title
       FROM fsrs_cards c
       JOIN problems p ON p.id = c.problem_id
       WHERE c.due > ?
       ORDER BY c.due ASC, p.leetcode_number ASC`,
    )
    .all(now.toISOString()) as Array<{
    problem_id: number;
    due: string;
    leetcode_number: number;
    title: string;
  }>;

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const todayKey = localDateKey(today);
  const tomorrowKey = localDateKey(tomorrow);
  const dateFormatter = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  });

  const groups = new Map<string, UpcomingScheduleGroup>();
  for (const row of rows) {
    const due = new Date(row.due);
    const key = localDateKey(due);
    const label =
      key === todayKey
        ? "Later today"
        : key === tomorrowKey
          ? "Tomorrow"
          : dateFormatter.format(due);

    if (!groups.has(key)) groups.set(key, { key, label, items: [] });
    groups.get(key)?.items.push({
      problemId: row.problem_id,
      leetcodeNumber: row.leetcode_number,
      title: row.title,
      due: row.due,
    });
  }

  return Array.from(groups.values());
}

const insertCard = db.prepare(
  `INSERT INTO fsrs_cards (
     problem_id, due, stability, difficulty, elapsed_days, scheduled_days,
     learning_steps, reps, lapses, state, last_review
   ) VALUES (
     @problem_id, @due, @stability, @difficulty, @elapsed_days, @scheduled_days,
     @learning_steps, @reps, @lapses, @state, @last_review
   )`,
);

export type StartReviewsResult =
  | "started"
  | "not-found"
  | "not-solved"
  | "already-started";

export function startReviews(
  problemId: number,
  now = new Date(),
): StartReviewsResult {
  return db.transaction(() => {
    const problem = db
      .prepare("SELECT status FROM problems WHERE id = ?")
      .get(problemId) as { status: string } | undefined;

    if (!problem) return "not-found";
    if (problem.status !== "Solved") return "not-solved";

    const existing = db
      .prepare("SELECT 1 FROM fsrs_cards WHERE problem_id = ?")
      .get(problemId);
    if (existing) return "already-started";

    insertCard.run(cardValues(problemId, createEmptyCard(now)));
    return "started";
  })();
}

const updateCard = db.prepare(
  `UPDATE fsrs_cards
   SET due = @due,
       stability = @stability,
       difficulty = @difficulty,
       elapsed_days = @elapsed_days,
       scheduled_days = @scheduled_days,
       learning_steps = @learning_steps,
       reps = @reps,
       lapses = @lapses,
       state = @state,
       last_review = @last_review,
       updated_at = CURRENT_TIMESTAMP
   WHERE problem_id = @problem_id`,
);

export type SubmitReviewResult = "reviewed" | "not-found" | "not-due";

export function submitReview(
  problemId: number,
  rating: Grade,
  solveSeconds: number | null = null,
  now = new Date(),
): SubmitReviewResult {
  return submitReviewInDatabase(
    db,
    problemId,
    rating,
    now,
    scheduler,
    solveSeconds,
  );
}

export type UndoReviewResult =
  | "undone"
  | "card-not-found"
  | "history-not-found"
  | "snapshot-unavailable";

export function undoLastReview(problemId: number): UndoReviewResult {
  return db.transaction(() => {
    const current = db
      .prepare("SELECT 1 FROM fsrs_cards WHERE problem_id = ?")
      .get(problemId);
    if (!current) return "card-not-found";

    const latest = db
      .prepare(
        `SELECT id, previous_card_json
         FROM review_history
         WHERE problem_id = ?
         ORDER BY reviewed_at DESC, id DESC
         LIMIT 1`,
      )
      .get(problemId) as
      | { id: number; previous_card_json: string | null }
      | undefined;

    if (!latest) return "history-not-found";
    if (!latest.previous_card_json) return "snapshot-unavailable";

    const previousCard = parseCardSnapshot(latest.previous_card_json);
    updateCard.run(cardValues(problemId, previousCard));
    db.prepare("DELETE FROM review_history WHERE id = ?").run(latest.id);
    return "undone";
  })();
}
