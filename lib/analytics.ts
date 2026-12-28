import { db } from "@/lib/db";
import { groupProblemHistory, summarizeAnalytics } from "@/lib/analytics-core";

export type AnalyticsRow = {
  id: number;
  problem_id: number;
  leetcode_number: number;
  title: string;
  reviewed_at: string;
  rating: number;
  resulting_due: string;
  scheduled_days: number;
  solve_seconds: number | null;
};

export type AnalyticsReview = AnalyticsRow & { ratingLabel: string };

export type ProblemHistory = {
  problemId: number;
  leetcodeNumber: number;
  title: string;
  timedMedianSeconds: number | null;
  reviews: AnalyticsReview[];
};

export type AnalyticsSummary = {
  totalTimedReviews: number;
  medianSolveSeconds: number | null;
  recentMedianSolveSeconds: number | null;
  ratingCounts: Record<string, number>;
  problemsWithMultipleTimedReviews: number;
  fastestSolveSeconds: number | null;
  slowestSolveSeconds: number | null;
};

export function getAnalytics(): {
  summary: AnalyticsSummary;
  problems: ProblemHistory[];
} {
  const rows = db.prepare(
    `SELECT h.id, h.problem_id, p.leetcode_number, p.title,
            h.reviewed_at, h.rating, h.resulting_due,
            h.scheduled_days, h.solve_seconds
     FROM review_history h
     JOIN problems p ON p.id = h.problem_id
     ORDER BY h.reviewed_at DESC, h.id DESC`,
  ).all() as AnalyticsRow[];

  return {
    summary: summarizeAnalytics(rows) as AnalyticsSummary,
    problems: groupProblemHistory(rows) as ProblemHistory[],
  };
}
