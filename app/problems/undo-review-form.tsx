"use client";

import { undoProblemReview } from "@/app/actions";

type UndoReviewFormProps = {
  problemId: number;
  title: string;
};

export function UndoReviewForm({
  problemId,
  title,
}: UndoReviewFormProps) {
  return (
    <form
      action={undoProblemReview}
      onSubmit={(event) => {
        if (!window.confirm(`Undo the latest review for ${title}?`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={problemId} />
      <button className="undo-button" type="submit">
        Undo last review
      </button>
    </form>
  );
}
