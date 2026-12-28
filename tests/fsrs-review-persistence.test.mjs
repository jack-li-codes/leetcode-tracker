import assert from "node:assert/strict";
import test from "node:test";
import Database from "better-sqlite3";
import { fsrs, Rating } from "ts-fsrs";
import {
  submitReviewInDatabase,
} from "../lib/fsrs-review-persistence.js";
import {
  reviewSubmissionResult,
} from "../app/review/action-core.js";

function createDatabase() {
  const database = new Database(":memory:");
  database.exec(`
    CREATE TABLE problems (
      id INTEGER PRIMARY KEY,
      leetcode_number INTEGER NOT NULL,
      title TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      leetcode_url TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Solved',
      notes TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE fsrs_cards (
      problem_id INTEGER PRIMARY KEY,
      due TEXT NOT NULL,
      stability REAL NOT NULL,
      difficulty REAL NOT NULL,
      elapsed_days INTEGER NOT NULL,
      scheduled_days INTEGER NOT NULL,
      learning_steps INTEGER NOT NULL,
      reps INTEGER NOT NULL,
      lapses INTEGER NOT NULL,
      state INTEGER NOT NULL,
      last_review TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (problem_id) REFERENCES problems(id)
    );

    CREATE TABLE review_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      problem_id INTEGER NOT NULL,
      reviewed_at TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
      previous_due TEXT NOT NULL,
      resulting_due TEXT NOT NULL,
      state INTEGER NOT NULL,
      stability REAL NOT NULL,
      difficulty REAL NOT NULL,
      elapsed_days INTEGER NOT NULL,
      last_elapsed_days INTEGER NOT NULL,
      scheduled_days INTEGER NOT NULL,
      learning_steps INTEGER NOT NULL,
      previous_card_json TEXT,
      solve_seconds INTEGER
    );
  `);
  return database;
}

function seedOverdueCard(database) {
  database.prepare(
    `INSERT INTO problems
      (id, leetcode_number, title, difficulty, leetcode_url, status, notes)
     VALUES
      (24, 15, '3Sum', 'Medium', 'https://leetcode.com/problems/3sum/', 'Solved', '')`,
  ).run();
  database.prepare(
    `INSERT INTO fsrs_cards (
       problem_id, due, stability, difficulty, elapsed_days, scheduled_days,
       learning_steps, reps, lapses, state, last_review
     ) VALUES (
       24, '2026-08-18T16:50:51.841Z', 1.33589976, 5.10228691,
       0, 0, 1, 2, 0, 1, '2026-08-18T16:40:51.841Z'
     )`,
  ).run();
}

function seedOverdueCards(database) {
  const insertProblem = database.prepare(
    `INSERT INTO problems
      (id, leetcode_number, title, difficulty, leetcode_url, status, notes)
     VALUES
      (@id, @leetcode_number, @title, @difficulty, @leetcode_url, 'Solved', '')`,
  );
  const insertCard = database.prepare(
    `INSERT INTO fsrs_cards (
       problem_id, due, stability, difficulty, elapsed_days, scheduled_days,
       learning_steps, reps, lapses, state, last_review
     ) VALUES (
       @problem_id, @due, 1.33589976, 5.10228691,
       0, 0, 1, @reps, 0, 1, @last_review
     )`,
  );

  [
    [11, 217, "Contains Duplicate", "2026-08-18T16:50:51.841Z"],
    [12, 242, "Valid Anagram", "2026-08-19T16:50:51.841Z"],
    [13, 1, "Two Sum", "2026-08-20T16:50:51.841Z"],
  ].forEach(([id, leetcodeNumber, title, due], index) => {
    insertProblem.run({
      id,
      leetcode_number: leetcodeNumber,
      title,
      difficulty: "Easy",
      leetcode_url: `https://leetcode.com/problems/${String(title).toLowerCase().replaceAll(" ", "-")}/`,
    });
    insertCard.run({
      problem_id: id,
      due,
      reps: index + 1,
      last_review: "2026-08-17T16:40:51.841Z",
    });
  });
}

function reviewFormData(problemId, rating, solveSeconds = null) {
  const formData = new FormData();
  formData.set("problem_id", String(problemId));
  formData.set("rating", String(rating));
  if (solveSeconds !== null) {
    formData.set("solve_seconds", String(solveSeconds));
  }
  return formData;
}

test("submitting an overdue review persists fsrs_cards and review_history", () => {
  const database = createDatabase();
  seedOverdueCard(database);
  const now = new Date("2026-08-28T23:49:01-04:00");
  const scheduler = fsrs();

  const result = submitReviewInDatabase(database, 24, Rating.Again, now, scheduler);

  assert.equal(result, "reviewed");
  const card = database.prepare("SELECT * FROM fsrs_cards WHERE problem_id = 24").get();
  const history = database
    .prepare("SELECT * FROM review_history WHERE problem_id = 24 ORDER BY id DESC LIMIT 1")
    .get();

  assert.equal(card.due, "2026-08-29T03:50:01.000Z");
  assert.equal(card.last_review, "2026-08-29T03:49:01.000Z");
  assert.equal(history.previous_due, "2026-08-18T16:50:51.841Z");
  assert.equal(history.resulting_due, card.due);
  assert.equal(history.rating, Rating.Again);
  assert.equal(history.solve_seconds, null);
});

test("timed review persists solve seconds without changing FSRS output", () => {
  const untimedDatabase = createDatabase();
  const timedDatabase = createDatabase();
  seedOverdueCard(untimedDatabase);
  seedOverdueCard(timedDatabase);
  const now = new Date("2026-08-28T23:49:01-04:00");

  submitReviewInDatabase(
    untimedDatabase,
    24,
    Rating.Good,
    now,
    fsrs(),
  );
  submitReviewInDatabase(
    timedDatabase,
    24,
    Rating.Good,
    now,
    fsrs(),
    754,
  );

  const untimedCard = untimedDatabase
    .prepare("SELECT * FROM fsrs_cards WHERE problem_id = 24")
    .get();
  const timedCard = timedDatabase
    .prepare("SELECT * FROM fsrs_cards WHERE problem_id = 24")
    .get();
  const timedHistory = timedDatabase
    .prepare("SELECT solve_seconds FROM review_history")
    .get();

  assert.deepEqual(timedCard, untimedCard);
  assert.equal(timedHistory.solve_seconds, 754);
  assert.equal(
    timedDatabase.prepare("SELECT COUNT(*) AS count FROM fsrs_cards").get().count,
    1,
  );
  assert.equal(
    timedDatabase.prepare("SELECT COUNT(*) AS count FROM review_history").get().count,
    1,
  );
});

test("review action passes completed solve seconds through the awaited path", async () => {
  let submitted;
  const result = await reviewSubmissionResult(
    reviewFormData(24, Rating.Hard, 95),
    async (problemId, rating, solveSeconds) => {
      submitted = { problemId, rating, solveSeconds };
      return "reviewed";
    },
  );

  assert.deepEqual(submitted, {
    problemId: 24,
    rating: Rating.Hard,
    solveSeconds: 95,
  });
  assert.deepEqual(result, {
    status: "reviewed",
    problemId: 24,
    rating: Rating.Hard,
  });
});

test("desktop review action core persists multiple card reviews independently", async () => {
  const database = createDatabase();
  seedOverdueCards(database);
  const now = new Date("2026-08-28T23:49:01-04:00");
  const scheduler = fsrs();
  const ratingsByProblem = new Map([
    [11, Rating.Again],
    [12, Rating.Hard],
    [13, Rating.Good],
  ]);
  const initialCards = database
    .prepare("SELECT problem_id, due, reps FROM fsrs_cards ORDER BY problem_id")
    .all();

  for (const [problemId, rating] of ratingsByProblem) {
    const result = await reviewSubmissionResult(
      reviewFormData(problemId, rating),
      async (submittedProblemId, submittedRating) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        return submitReviewInDatabase(
          database,
          submittedProblemId,
          submittedRating,
          now,
          scheduler,
        );
      },
    );

    assert.deepEqual(result, { status: "reviewed", problemId, rating });
    assert.equal(
      database
        .prepare("SELECT COUNT(*) AS count FROM review_history WHERE problem_id = ?")
        .get(problemId).count,
      1,
    );
  }

  for (const initialCard of initialCards) {
    const rating = ratingsByProblem.get(initialCard.problem_id);
    const card = database
      .prepare("SELECT * FROM fsrs_cards WHERE problem_id = ?")
      .get(initialCard.problem_id);
    const historyRows = database
      .prepare("SELECT * FROM review_history WHERE problem_id = ?")
      .all(initialCard.problem_id);

    assert.equal(historyRows.length, 1);
    assert.equal(historyRows[0].rating, rating);
    assert.equal(historyRows[0].previous_due, initialCard.due);
    assert.equal(historyRows[0].resulting_due, card.due);
    assert.equal(card.last_review, now.toISOString());
    assert.equal(card.reps, initialCard.reps + 1);
    assert.notEqual(card.due, initialCard.due);
  }
});
