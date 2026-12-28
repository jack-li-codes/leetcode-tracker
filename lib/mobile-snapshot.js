function localDateKey(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid FSRS due date: ${value}`);
  }

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function localIsoString(date = new Date()) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteOffset = Math.abs(offsetMinutes);
  const hours = String(Math.floor(absoluteOffset / 60)).padStart(2, "0");
  const minutes = String(absoluteOffset % 60).padStart(2, "0");
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  const minute = String(date.getMinutes()).padStart(2, "0");
  const second = String(date.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day}T${hour}:${minute}:${second}${sign}${hours}:${minutes}`;
}

function timingSafeEqualString(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const crypto = require("node:crypto");
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function isAuthorized(authorizationHeader, expectedToken) {
  if (!expectedToken) {
    throw new Error("LEET_REMINDER_TOKEN is not configured.");
  }

  const prefix = "Bearer ";
  if (!authorizationHeader?.startsWith(prefix)) return false;
  return timingSafeEqualString(authorizationHeader.slice(prefix.length), expectedToken);
}

function getMobileSnapshot(database, now = new Date()) {
  const rows = database
    .prepare(
      `WITH latest_review AS (
         SELECT problem_id, resulting_due
         FROM (
           SELECT
             problem_id,
             resulting_due,
             ROW_NUMBER() OVER (
               PARTITION BY problem_id
               ORDER BY reviewed_at DESC, id DESC
             ) AS review_rank
           FROM review_history
         )
         WHERE review_rank = 1
       )
       SELECT
         c.problem_id,
         COALESCE(latest_review.resulting_due, c.due) AS due,
         p.title
       FROM fsrs_cards c
       JOIN problems p ON p.id = c.problem_id
       LEFT JOIN latest_review ON latest_review.problem_id = c.problem_id
       WHERE c.due IS NOT NULL
       ORDER BY due ASC, p.leetcode_number ASC`,
    )
    .all();

  return {
    generatedAt: localIsoString(now),
    cards: rows.map((row) => ({
      id: String(row.problem_id),
      title: row.title,
      due: localDateKey(row.due),
    })),
  };
}

module.exports = {
  getMobileSnapshot,
  isAuthorized,
  localDateKey,
  localIsoString,
};
