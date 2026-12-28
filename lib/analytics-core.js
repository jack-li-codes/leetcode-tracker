const ratingLabels = { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" };

function median(values) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function summarizeAnalytics(rows, recentLimit = 30) {
  const timedRows = rows.filter((row) => row.solve_seconds !== null);
  const recentTimedRows = [...timedRows]
    .sort((a, b) => b.reviewed_at.localeCompare(a.reviewed_at) || b.id - a.id)
    .slice(0, recentLimit);
  const ratingCounts = { Again: 0, Hard: 0, Good: 0, Easy: 0 };
  for (const row of rows) ratingCounts[ratingLabels[row.rating]] += 1;

  const timedCountsByProblem = new Map();
  for (const row of timedRows) {
    timedCountsByProblem.set(
      row.problem_id,
      (timedCountsByProblem.get(row.problem_id) ?? 0) + 1,
    );
  }

  return {
    totalTimedReviews: timedRows.length,
    medianSolveSeconds: median(timedRows.map((row) => row.solve_seconds)),
    recentMedianSolveSeconds: median(
      recentTimedRows.map((row) => row.solve_seconds),
    ),
    ratingCounts,
    problemsWithMultipleTimedReviews: [...timedCountsByProblem.values()]
      .filter((count) => count > 1).length,
    fastestSolveSeconds: timedRows.length
      ? Math.min(...timedRows.map((row) => row.solve_seconds))
      : null,
    slowestSolveSeconds: timedRows.length
      ? Math.max(...timedRows.map((row) => row.solve_seconds))
      : null,
  };
}

function groupProblemHistory(rows) {
  const problems = new Map();
  const chronological = [...rows].sort(
    (a, b) => a.reviewed_at.localeCompare(b.reviewed_at) || a.id - b.id,
  );

  for (const row of chronological) {
    if (!problems.has(row.problem_id)) {
      problems.set(row.problem_id, {
        problemId: row.problem_id,
        leetcodeNumber: row.leetcode_number,
        title: row.title,
        reviews: [],
      });
    }
    problems.get(row.problem_id).reviews.push({
      ...row,
      ratingLabel: ratingLabels[row.rating],
    });
  }

  return [...problems.values()].map((problem) => ({
    ...problem,
    timedMedianSeconds: median(
      problem.reviews
        .filter((review) => review.solve_seconds !== null)
        .map((review) => review.solve_seconds),
    ),
    reviews: problem.reviews.reverse(),
  }));
}

module.exports = { groupProblemHistory, median, summarizeAnalytics };
