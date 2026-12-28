import Database from "better-sqlite3";
import path from "node:path";

const databasePath = path.join(process.cwd(), "data", "leet-tracker.db");

export const db = new Database(databasePath);

// Concurrent first opens can return SQLITE_BUSY before the busy timeout applies.
for (let attempt = 0; ; attempt++) {
  try {
    db.pragma("journal_mode = WAL");
    break;
  } catch (error) {
    if (!(error instanceof Database.SqliteError) || error.code !== "SQLITE_BUSY" || attempt >= 6) {
      throw error;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10 * 2 ** attempt);
  }
}
db.pragma("foreign_keys = ON");

// Serialize schema checks and updates across parallel Next.js workers.
db.transaction(() => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS problems (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      leetcode_number INTEGER NOT NULL UNIQUE
        CHECK (leetcode_number > 0),
      title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),
      difficulty TEXT NOT NULL
        CHECK (difficulty IN ('Easy', 'Medium', 'Hard')),
      leetcode_url TEXT NOT NULL
        CHECK (length(trim(leetcode_url)) > 0),
      status TEXT NOT NULL DEFAULT 'Unsolved'
        CHECK (status IN ('Unsolved', 'Solved')),
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const problemColumns = db.prepare("PRAGMA table_info(problems)").all() as Array<{
    name: string;
  }>;

  if (!problemColumns.some((column) => column.name === "pareto_order")) {
    db.exec(
      "ALTER TABLE problems ADD COLUMN pareto_order INTEGER CHECK (pareto_order > 0)",
    );
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_problems_pareto_order
      ON problems(pareto_order)
      WHERE pareto_order IS NOT NULL;
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS fsrs_cards (
      problem_id INTEGER PRIMARY KEY,
      due TEXT NOT NULL,
      stability REAL NOT NULL,
      difficulty REAL NOT NULL,
      elapsed_days INTEGER NOT NULL,
      scheduled_days INTEGER NOT NULL,
      learning_steps INTEGER NOT NULL,
      reps INTEGER NOT NULL,
      lapses INTEGER NOT NULL,
      state INTEGER NOT NULL CHECK (state BETWEEN 0 AND 3),
      last_review TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (problem_id) REFERENCES problems(id)
    );

    CREATE INDEX IF NOT EXISTS idx_fsrs_cards_due
      ON fsrs_cards(due);

    CREATE TABLE IF NOT EXISTS review_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      problem_id INTEGER NOT NULL,
      reviewed_at TEXT NOT NULL,
      rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
      previous_due TEXT NOT NULL,
      resulting_due TEXT NOT NULL,
      state INTEGER NOT NULL CHECK (state BETWEEN 0 AND 3),
      stability REAL NOT NULL,
      difficulty REAL NOT NULL,
      elapsed_days INTEGER NOT NULL,
      last_elapsed_days INTEGER NOT NULL,
      scheduled_days INTEGER NOT NULL,
      learning_steps INTEGER NOT NULL,
      previous_card_json TEXT,
      FOREIGN KEY (problem_id) REFERENCES problems(id)
    );

    CREATE INDEX IF NOT EXISTS idx_review_history_problem
      ON review_history(problem_id, reviewed_at);
  `);

  const reviewHistoryColumns = db
    .prepare("PRAGMA table_info(review_history)")
    .all() as Array<{ name: string }>;

  if (!reviewHistoryColumns.some((column) => column.name === "previous_card_json")) {
    db.exec("ALTER TABLE review_history ADD COLUMN previous_card_json TEXT");
  }

  if (!reviewHistoryColumns.some((column) => column.name === "solve_seconds")) {
    db.exec("ALTER TABLE review_history ADD COLUMN solve_seconds INTEGER");
  }
}).immediate();
