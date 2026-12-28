import assert from "node:assert/strict";
import test from "node:test";
import {
  groupProblemHistory,
  median,
  summarizeAnalytics,
} from "../lib/analytics-core.js";

const rows = [
  { id: 4, problem_id: 2, leetcode_number: 1, title: "Two Sum", reviewed_at: "2026-08-30T12:00:00Z", rating: 4, solve_seconds: null },
  { id: 3, problem_id: 1, leetcode_number: 49, title: "Group Anagrams", reviewed_at: "2026-08-29T12:00:00Z", rating: 3, solve_seconds: 120 },
  { id: 2, problem_id: 1, leetcode_number: 49, title: "Group Anagrams", reviewed_at: "2026-08-20T12:00:00Z", rating: 2, solve_seconds: null },
  { id: 1, problem_id: 1, leetcode_number: 49, title: "Group Anagrams", reviewed_at: "2026-08-18T12:00:00Z", rating: 3, solve_seconds: 300 },
];

test("median handles odd, even, and empty samples", () => {
  assert.equal(median([9, 1, 5]), 5);
  assert.equal(median([10, 2, 8, 4]), 6);
  assert.equal(median([]), null);
});

test("analytics excludes null timing values and counts ratings", () => {
  const summary = summarizeAnalytics(rows);

  assert.equal(summary.totalTimedReviews, 2);
  assert.equal(summary.medianSolveSeconds, 210);
  assert.equal(summary.problemsWithMultipleTimedReviews, 1);
  assert.deepEqual(summary.ratingCounts, {
    Again: 0,
    Hard: 1,
    Good: 2,
    Easy: 1,
  });
});

test("multiple timed reviews are available in chronological order", () => {
  const groupAnagrams = groupProblemHistory(rows)
    .find((problem) => problem.problemId === 1);

  assert.deepEqual(
    groupAnagrams.reviews.map((review) => review.id),
    [3, 2, 1],
  );
  assert.deepEqual(
    [...groupAnagrams.reviews]
      .reverse()
      .filter((review) => review.solve_seconds !== null)
      .map((review) => review.solve_seconds),
    [300, 120],
  );
});
