"use client";

import { useEffect, useRef, useState } from "react";
import type { RatingPreview } from "@/lib/fsrs";

function formatElapsed(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

const helperText: Record<string, string> = {
  Again: "Forgot / needed help",
  Hard: "Major struggle",
  Good: "Normal recall",
  Easy: "Immediate / effortless",
};

export function ReviewControls({ problemId, title, previews, action }: {
  problemId: number;
  title: string;
  previews: RatingPreview[];
  action: (formData: FormData) => void | Promise<void>;
}) {
  const startedAt = useRef<number | null>(null);
  const [timerState, setTimerState] = useState<"idle" | "running" | "ended">("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (timerState !== "running") return;

    const updateElapsed = () => {
      if (startedAt.current !== null) {
        setElapsedSeconds(Math.floor((performance.now() - startedAt.current) / 1000));
      }
    };
    const intervalId = window.setInterval(updateElapsed, 250);
    return () => window.clearInterval(intervalId);
  }, [timerState]);

  function beginTimer() {
    if (timerState !== "idle") return;
    startedAt.current = performance.now();
    setElapsedSeconds(0);
    setTimerState("running");
  }

  function endTimer() {
    if (timerState !== "running" || startedAt.current === null) return;
    setElapsedSeconds(
      Math.max(1, Math.ceil((performance.now() - startedAt.current) / 1000)),
    );
    setTimerState("ended");
  }

  return (
    <div className="review-controls">
      <div className="review-timer" aria-live="polite">
        {timerState === "idle" ? (
          <button type="button" onClick={beginTimer}>Begin</button>
        ) : (
          <>
            <span className="elapsed-time">
              <small>Elapsed</small>
              <strong>{formatElapsed(elapsedSeconds)}</strong>
            </span>
            {timerState === "running" && (
              <button type="button" onClick={endTimer}>End</button>
            )}
            {timerState === "ended" && (
              <span className="timer-complete">Timer complete</span>
            )}
          </>
        )}
      </div>

      <div className="rating-grid" aria-label={`Rate ${title}`}>
        {previews.map((preview) => (
          <form action={action} key={preview.rating}>
            <input type="hidden" name="problem_id" value={problemId} />
            <input type="hidden" name="rating" value={preview.rating} />
            {timerState === "ended" && (
              <input type="hidden" name="solve_seconds" value={elapsedSeconds} />
            )}
            <button
              type="submit"
              title={`Due ${preview.due}`}
              disabled={timerState === "running"}
            >
              <strong>{preview.label}</strong>
              <span>{preview.interval}</span>
              <small>{helperText[preview.label]}</small>
            </button>
          </form>
        ))}
      </div>
      {timerState === "running" && (
        <p className="timer-hint">End the timer before choosing a rating.</p>
      )}
    </div>
  );
}
