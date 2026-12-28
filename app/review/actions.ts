"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { reviewSubmissionResult } from "@/app/review/action-core";
import { submitReview } from "@/lib/fsrs";

function reviewError(message: string): never {
  redirect(`/review?error=${encodeURIComponent(message)}`);
}

export async function rateProblem(formData: FormData): Promise<void> {
  const result = await reviewSubmissionResult(formData, submitReview);
  if (result.status === "error") {
    reviewError(result.message);
  }

  revalidatePath("/review");
  revalidatePath("/problems");
  revalidatePath("/analytics");
  revalidatePath("/");
  redirect("/review");
}
