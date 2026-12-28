import { db } from "@/lib/db";

export const difficulties = ["Easy", "Medium", "Hard"] as const;
export const statuses = ["Unsolved", "Solved"] as const;

export type Difficulty = (typeof difficulties)[number];
export type ProblemStatus = (typeof statuses)[number];

export type Problem = {
  id: number;
  leetcode_number: number;
  title: string;
  difficulty: Difficulty;
  leetcode_url: string;
  status: ProblemStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  pareto_order: number | null;
  reviews_started: number;
  can_undo_review: number;
};

export type ProblemInput = Omit<
  Problem,
  | "id"
  | "created_at"
  | "updated_at"
  | "reviews_started"
  | "can_undo_review"
  | "pareto_order"
>;

export type ProblemCounts = {
  total: number;
  solved: number;
};

export function getProblemCounts(): ProblemCounts {
  return db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         COALESCE(SUM(CASE WHEN status = 'Solved' THEN 1 ELSE 0 END), 0) AS solved
       FROM problems`,
    )
    .get() as ProblemCounts;
}

export function listProblems(): Problem[] {
  return db
    .prepare(
      `SELECT p.*,
         EXISTS(
           SELECT 1 FROM fsrs_cards c WHERE c.problem_id = p.id
         ) AS reviews_started,
         COALESCE((
           SELECT h.previous_card_json IS NOT NULL
           FROM review_history h
           WHERE h.problem_id = p.id
           ORDER BY h.reviewed_at DESC, h.id DESC
           LIMIT 1
         ), 0) AS can_undo_review
       FROM problems p
       ORDER BY
         p.pareto_order IS NULL ASC,
         p.pareto_order ASC,
         p.leetcode_number ASC`,
    )
    .all() as Problem[];
}

export function findProblem(id: number): Problem | undefined {
  return db
    .prepare(
      `SELECT p.*,
         EXISTS(
           SELECT 1 FROM fsrs_cards c WHERE c.problem_id = p.id
         ) AS reviews_started,
         COALESCE((
           SELECT h.previous_card_json IS NOT NULL
           FROM review_history h
           WHERE h.problem_id = p.id
           ORDER BY h.reviewed_at DESC, h.id DESC
           LIMIT 1
         ), 0) AS can_undo_review
       FROM problems p
       WHERE p.id = ?`,
    )
    .get(id) as
    | Problem
    | undefined;
}

export function createProblem(input: ProblemInput): void {
  db.prepare(
    `INSERT INTO problems
      (leetcode_number, title, difficulty, leetcode_url, status, notes)
     VALUES
      (@leetcode_number, @title, @difficulty, @leetcode_url, @status, @notes)`,
  ).run(input);
}

export function updateProblem(id: number, input: ProblemInput): void {
  db.prepare(
    `UPDATE problems
     SET leetcode_number = @leetcode_number,
         title = @title,
         difficulty = @difficulty,
         leetcode_url = @leetcode_url,
         status = @status,
         notes = @notes,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = @id`,
  ).run({ id, ...input });
}

export function updateProblemStatus(id: number, status: ProblemStatus): void {
  db.prepare(
    `UPDATE problems
     SET status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
  ).run(status, id);
}
