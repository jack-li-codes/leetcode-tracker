"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { startReviews, undoLastReview } from "@/lib/fsrs";
import {
  createProblem as insertProblem,
  difficulties,
  findProblem,
  type Difficulty,
  type ProblemInput,
  type ProblemStatus,
  statuses,
  updateProblem as saveProblem,
  updateProblemStatus,
} from "@/lib/problems";

function value(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

function errorRedirect(message: string, editId?: number): never {
  const params = new URLSearchParams({ error: message });
  if (editId) params.set("edit", String(editId));
  redirect(`/problems?${params.toString()}`);
}

function parseProblem(formData: FormData, editId?: number): ProblemInput {
  const leetcodeNumber = Number(value(formData, "leetcode_number"));
  const title = value(formData, "title");
  const difficulty = value(formData, "difficulty");
  const leetcodeUrl = value(formData, "leetcode_url");
  const status = value(formData, "status");
  const notes = value(formData, "notes");

  if (!Number.isInteger(leetcodeNumber) || leetcodeNumber <= 0) {
    errorRedirect("Problem number must be a positive integer.", editId);
  }
  if (!title) errorRedirect("Title is required.", editId);
  if (!difficulties.includes(difficulty as Difficulty)) {
    errorRedirect("Choose a valid difficulty.", editId);
  }
  if (!statuses.includes(status as ProblemStatus)) {
    errorRedirect("Choose a valid status.", editId);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(leetcodeUrl);
  } catch {
    errorRedirect("Enter a valid LeetCode URL.", editId);
  }

  const isHttp = parsedUrl.protocol === "https:" || parsedUrl.protocol === "http:";
  const isLeetCode =
    parsedUrl.hostname === "leetcode.com" ||
    parsedUrl.hostname.endsWith(".leetcode.com");
  if (!isHttp || !isLeetCode) {
    errorRedirect("Enter a valid LeetCode URL.", editId);
  }

  return {
    leetcode_number: leetcodeNumber,
    title,
    difficulty: difficulty as Difficulty,
    leetcode_url: parsedUrl.toString(),
    status: status as ProblemStatus,
    notes,
  };
}

function databaseError(error: unknown, editId?: number): never {
  if (
    error instanceof Error &&
    error.message.includes("UNIQUE constraint failed: problems.leetcode_number")
  ) {
    errorRedirect("That LeetCode problem number is already saved.", editId);
  }
  throw error;
}

export async function createProblem(formData: FormData): Promise<void> {
  const input = parseProblem(formData);
  try {
    insertProblem(input);
  } catch (error) {
    databaseError(error);
  }
  revalidatePath("/problems");
  revalidatePath("/");
  redirect("/problems");
}

export async function updateProblem(formData: FormData): Promise<void> {
  const id = Number(value(formData, "id"));
  if (!Number.isInteger(id) || !findProblem(id)) {
    errorRedirect("Problem not found.");
  }

  const input = parseProblem(formData, id);
  try {
    saveProblem(id, input);
  } catch (error) {
    databaseError(error, id);
  }
  revalidatePath("/problems");
  revalidatePath("/");
  redirect("/problems");
}

export async function changeProblemStatus(formData: FormData): Promise<void> {
  const id = Number(value(formData, "id"));
  const status = value(formData, "status");

  if (!Number.isInteger(id) || !findProblem(id)) {
    errorRedirect("Problem not found.");
  }
  if (!statuses.includes(status as ProblemStatus)) {
    errorRedirect("Choose a valid status.");
  }

  updateProblemStatus(id, status as ProblemStatus);
  revalidatePath("/problems");
  revalidatePath("/");
}

export async function startProblemReviews(formData: FormData): Promise<void> {
  const id = Number(value(formData, "id"));
  if (!Number.isInteger(id)) {
    errorRedirect("Problem not found.");
  }

  const result = startReviews(id);
  if (result === "not-found") errorRedirect("Problem not found.");
  if (result === "not-solved") {
    errorRedirect("Only solved problems can start reviews.");
  }
  if (result === "already-started") {
    errorRedirect("Reviews have already started for that problem.");
  }

  revalidatePath("/problems");
  revalidatePath("/review");
  revalidatePath("/");
  redirect("/problems");
}

export async function undoProblemReview(formData: FormData): Promise<void> {
  const id = Number(value(formData, "id"));
  if (!Number.isInteger(id)) errorRedirect("Problem not found.");

  const result = undoLastReview(id);
  if (result === "card-not-found") errorRedirect("Review card not found.");
  if (result === "history-not-found") {
    errorRedirect("No review is available to undo.");
  }
  if (result === "snapshot-unavailable") {
    errorRedirect("That older review cannot be undone exactly.");
  }

  revalidatePath("/problems");
  revalidatePath("/review");
  revalidatePath("/");
  redirect("/problems");
}
