/* eslint-disable @typescript-eslint/no-require-imports */
const { Rating } = require("ts-fsrs");

const allowedRatings = [
  Rating.Again,
  Rating.Hard,
  Rating.Good,
  Rating.Easy,
];

/**
 * @typedef {{ status: "reviewed", problemId: number, rating: number }} ReviewedResult
 * @typedef {{ status: "error", message: string }} ErrorResult
 * @typedef {ReviewedResult | ErrorResult} ReviewSubmissionResult
 */

/**
 * @param {FormData} formData
 * @param {(problemId: number, rating: number, solveSeconds: number | null) => "reviewed" | "not-found" | "not-due" | Promise<"reviewed" | "not-found" | "not-due">} submitReview
 * @returns {Promise<ReviewSubmissionResult>}
 */
async function reviewSubmissionResult(formData, submitReview) {
  const problemId = Number(formData.get("problem_id"));
  const rating = Number(formData.get("rating"));
  const rawSolveSeconds = formData.get("solve_seconds");
  const solveSeconds = rawSolveSeconds === null || rawSolveSeconds === ""
    ? null
    : Number(rawSolveSeconds);

  if (!Number.isInteger(problemId)) {
    return { status: "error", message: "Problem not found." };
  }
  if (!allowedRatings.includes(rating)) {
    return { status: "error", message: "Choose a valid review rating." };
  }
  if (
    solveSeconds !== null &&
    (!Number.isInteger(solveSeconds) || solveSeconds < 1)
  ) {
    return { status: "error", message: "Solve time is invalid." };
  }

  const result = await submitReview(problemId, rating, solveSeconds);
  if (result === "not-found") {
    return { status: "error", message: "Review card not found." };
  }
  if (result === "not-due") {
    return { status: "error", message: "That problem is not ready for review yet." };
  }

  return { status: "reviewed", problemId, rating };
}

module.exports = {
  allowedRatings,
  reviewSubmissionResult,
};
