import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import Database from "better-sqlite3";
import {
  getMobileSnapshot,
  isAuthorized,
  localDateKey,
} from "../lib/mobile-snapshot.js";

const require = createRequire(import.meta.url);
const { ensureReminderToken } = require("../scripts/reminder-setup.js");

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
      learning_steps INTEGER NOT NULL
    );
  `);
  return database;
}

function seedReviewCard(database, due = "2026-08-28T23:30:00.000-04:00") {
  database.prepare(
    `INSERT INTO problems
      (id, leetcode_number, title, difficulty, leetcode_url, status, notes)
     VALUES
      (1, 1, 'Two Sum', 'Easy', 'https://leetcode.com/problems/two-sum/', 'Solved', 'private notes')`,
  ).run();
  database.prepare(
    `INSERT INTO fsrs_cards
      (problem_id, due, stability, difficulty, elapsed_days, scheduled_days, learning_steps, reps, lapses, state, last_review)
     VALUES
      (1, ?, 2.5, 3.1, 1, 3, 0, 4, 0, 2, '2026-08-27T12:00:00.000-04:00')`,
  ).run(due);
}

test("valid token is authorized", () => {
  assert.equal(isAuthorized("Bearer token-123", "token-123"), true);
});

test("missing token is rejected", () => {
  assert.equal(isAuthorized(null, "token-123"), false);
});

test("wrong token is rejected", () => {
  assert.equal(isAuthorized("Bearer nope", "token-123"), false);
});

test("payload contains only expected fields", () => {
  const database = createDatabase();
  seedReviewCard(database);

  const snapshot = getMobileSnapshot(database, new Date("2026-08-28T22:45:00-04:00"));

  assert.deepEqual(Object.keys(snapshot).sort(), ["cards", "generatedAt"]);
  assert.deepEqual(Object.keys(snapshot.cards[0]).sort(), ["due", "id", "title"]);
});

test("date serialization preserves the tracker local calendar date", () => {
  assert.equal(localDateKey("2026-08-28T23:30:00.000-04:00"), "2026-08-28");
});

test("real tracker rows map into mobile snapshot", () => {
  const database = createDatabase();
  seedReviewCard(database);

  assert.deepEqual(getMobileSnapshot(database).cards, [
    { id: "1", title: "Two Sum", due: "2026-08-28" },
  ]);
});

test("snapshot request does not mutate FSRS state", () => {
  const database = createDatabase();
  seedReviewCard(database);
  const before = database.prepare("SELECT * FROM fsrs_cards").get();

  getMobileSnapshot(database);

  assert.deepEqual(database.prepare("SELECT * FROM fsrs_cards").get(), before);
});

test("reviewed overdue card uses latest resulting due date in mobile snapshot", () => {
  const database = createDatabase();
  seedReviewCard(database, "2026-08-18T16:50:51.841Z");
  database
    .prepare(
      `INSERT INTO review_history (
         problem_id, reviewed_at, rating, previous_due, resulting_due,
         state, stability, difficulty, elapsed_days, last_elapsed_days,
         scheduled_days, learning_steps
       ) VALUES (
         1, '2026-08-28T23:49:01.000-04:00', 3,
         '2026-08-18T16:50:51.841Z', '2026-08-28T23:59:01.000-04:00',
         1, 1.3, 5.1, 10, 10, 0, 1
       )`,
    )
    .run();

  assert.deepEqual(getMobileSnapshot(database).cards, [
    { id: "1", title: "Two Sum", due: "2026-08-28" },
  ]);
});

test("stable token setup creates a token without overwriting an existing one", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "leet-reminder-"));
  const filePath = path.join(directory, ".env.local");

  const created = ensureReminderToken({ filePath });
  const reused = ensureReminderToken({ filePath });

  assert.equal(created.created, true);
  assert.equal(reused.created, false);
  assert.equal(reused.token, created.token);
  assert.match(fs.readFileSync(filePath, "utf8"), /^LEET_REMINDER_TOKEN=.+$/m);
});
