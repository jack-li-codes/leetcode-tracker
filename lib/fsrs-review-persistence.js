/* eslint-disable @typescript-eslint/no-require-imports */
const { createEmptyCard, fsrs, State } = require("ts-fsrs");

function rowToCard(row) {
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

function cardValues(problemId, card) {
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

function serializeCard(card) {
  return JSON.stringify({
    version: 1,
    card: {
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
    },
  });
}

function reviewLogValues(
  problemId,
  previousDue,
  resultingDue,
  log,
  previousCard,
  solveSeconds,
) {
  return {
    problem_id: problemId,
    reviewed_at: log.review.toISOString(),
    rating: log.rating,
    previous_due: previousDue.toISOString(),
    resulting_due: resultingDue.toISOString(),
    state: log.state,
    stability: log.stability,
    difficulty: log.difficulty,
    elapsed_days: log.elapsed_days,
    last_elapsed_days: log.last_elapsed_days,
    scheduled_days: log.scheduled_days,
    learning_steps: log.learning_steps,
    previous_card_json: serializeCard(previousCard),
    solve_seconds: solveSeconds,
  };
}

function validateStoredReview(database, problemId, expectedDue, reviewID) {
  const card = database
    .prepare("SELECT due FROM fsrs_cards WHERE problem_id = ?")
    .get(problemId);
  if (!card || card.due !== expectedDue) {
    throw new Error("FSRS review was not persisted to fsrs_cards.");
  }

  const review = database
    .prepare("SELECT resulting_due FROM review_history WHERE id = ?")
    .get(reviewID);
  if (!review || review.resulting_due !== expectedDue) {
    throw new Error("FSRS review was not persisted to review_history.");
  }
}

/**
 * @param {import("better-sqlite3").Database} database
 * @param {number} problemId
 * @param {number} rating
 * @param {Date} [now]
 * @param {ReturnType<typeof fsrs>} [scheduler]
 * @param {number | null} [solveSeconds]
 */
function submitReviewInDatabase(
  database,
  problemId,
  rating,
  now = new Date(),
  scheduler = fsrs(),
  solveSeconds = null,
) {
  return database.transaction(() => {
    const row = database
      .prepare("SELECT * FROM fsrs_cards WHERE problem_id = ?")
      .get(problemId);
    if (!row) return "not-found";

    const currentCard = rowToCard(row);
    if (currentCard.due.getTime() > now.getTime()) return "not-due";

    const result = scheduler.next(currentCard, now, rating);
    const values = cardValues(problemId, result.card);
    const update = database.prepare(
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
    ).run(values);
    if (update.changes !== 1) {
      throw new Error("FSRS review did not update exactly one card.");
    }

    const insert = database.prepare(
      `INSERT INTO review_history (
         problem_id, reviewed_at, rating, previous_due, resulting_due,
         state, stability, difficulty, elapsed_days, last_elapsed_days,
         scheduled_days, learning_steps, previous_card_json, solve_seconds
       ) VALUES (
         @problem_id, @reviewed_at, @rating, @previous_due, @resulting_due,
         @state, @stability, @difficulty, @elapsed_days, @last_elapsed_days,
         @scheduled_days, @learning_steps, @previous_card_json, @solve_seconds
       )`,
    ).run(
      reviewLogValues(
        problemId,
        currentCard.due,
        result.card.due,
        result.log,
        currentCard,
        solveSeconds,
      ),
    );
    if (insert.changes !== 1) {
      throw new Error("FSRS review history was not inserted.");
    }

    validateStoredReview(database, problemId, values.due, insert.lastInsertRowid);
    return "reviewed";
  })();
}

module.exports = {
  cardValues,
  createEmptyCard,
  rowToCard,
  serializeCard,
  submitReviewInDatabase,
  validateStoredReview,
  State,
};
