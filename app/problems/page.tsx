import Link from "next/link";
import { UndoReviewForm } from "@/app/problems/undo-review-form";
import {
  changeProblemStatus,
  createProblem,
  startProblemReviews,
  updateProblem,
} from "@/app/actions";
import {
  difficulties,
  findProblem,
  listProblems,
  statuses,
} from "@/lib/problems";

type HomeProps = {
  searchParams: Promise<{ edit?: string; error?: string }>;
};

export default async function ProblemsPage({ searchParams }: HomeProps) {
  const params = await searchParams;
  const editId = Number(params.edit);
  const problemToEdit = Number.isInteger(editId)
    ? findProblem(editId)
    : undefined;
  const problems = listProblems();
  const formAction = problemToEdit ? updateProblem : createProblem;

  return (
    <main>
      <h1>LeetCode Review</h1>

      <section>
        <h2>{problemToEdit ? "Edit problem" : "Add problem"}</h2>
        {params.error && <p className="error">{params.error}</p>}

        <form
          key={problemToEdit?.id ?? "new"}
          action={formAction}
          className="problem-form"
        >
          {problemToEdit && (
            <input type="hidden" name="id" value={problemToEdit.id} />
          )}

          <label>
            Problem number
            <input
              name="leetcode_number"
              type="number"
              min="1"
              step="1"
              defaultValue={problemToEdit?.leetcode_number}
              required
            />
          </label>

          <label>
            Title
            <input
              name="title"
              defaultValue={problemToEdit?.title}
              required
            />
          </label>

          <label>
            Difficulty
            <select
              name="difficulty"
              defaultValue={problemToEdit?.difficulty ?? "Medium"}
              required
            >
              {difficulties.map((difficulty) => (
                <option key={difficulty}>{difficulty}</option>
              ))}
            </select>
          </label>

          <label>
            LeetCode URL
            <input
              name="leetcode_url"
              type="url"
              defaultValue={problemToEdit?.leetcode_url}
              placeholder="https://leetcode.com/problems/..."
              required
            />
          </label>

          <label>
            Status
            <select
              name="status"
              defaultValue={problemToEdit?.status ?? "Unsolved"}
              required
            >
              {statuses.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>

          <label className="notes-field">
            My notes / solution notes
            <textarea
              name="notes"
              rows={5}
              defaultValue={problemToEdit?.notes}
            />
          </label>

          <div className="form-actions">
            <button type="submit">
              {problemToEdit ? "Save changes" : "Add problem"}
            </button>
            {problemToEdit && <Link href="/problems">Cancel</Link>}
          </div>
        </form>
      </section>

      <section>
        <h2>Saved problems</h2>
        {problems.length === 0 ? (
          <p>No problems saved yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Difficulty</th>
                  <th>Status</th>
                  <th>Notes</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {problems.map((problem) => {
                  const nextStatus =
                    problem.status === "Solved" ? "Unsolved" : "Solved";

                  return (
                    <tr key={problem.id}>
                      <td>{problem.leetcode_number}</td>
                      <td>
                        <a
                          href={problem.leetcode_url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {problem.title}
                        </a>
                      </td>
                      <td>{problem.difficulty}</td>
                      <td>{problem.status}</td>
                      <td className="notes">{problem.notes || "—"}</td>
                      <td>
                        <div className="row-actions">
                          <Link href={`/problems?edit=${problem.id}`}>Edit</Link>
                          <form action={changeProblemStatus}>
                            <input type="hidden" name="id" value={problem.id} />
                            <input
                              type="hidden"
                              name="status"
                              value={nextStatus}
                            />
                            <button type="submit">Mark {nextStatus}</button>
                          </form>
                          {problem.status === "Solved" &&
                            !problem.reviews_started && (
                              <form action={startProblemReviews}>
                                <input
                                  type="hidden"
                                  name="id"
                                  value={problem.id}
                                />
                                <button type="submit">Start reviews</button>
                              </form>
                            )}
                          {problem.reviews_started === 1 && (
                            <span className="review-active">Reviews active</span>
                          )}
                          {problem.can_undo_review === 1 && (
                            <UndoReviewForm
                              problemId={problem.id}
                              title={problem.title}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
