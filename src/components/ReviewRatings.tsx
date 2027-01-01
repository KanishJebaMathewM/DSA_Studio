import { useEffect, useRef, useState } from "react";
import {
  formatReviewDay,
  rateRevision,
  ratings,
  reviewDay,
  reviewDayDate,
  type Rating,
  type ReviewSchedule,
} from "@/lib/revision-schedule";

export function ReviewRatings({
  title,
  entry,
  disabled,
  onRate,
}: {
  title: string;
  entry?: ReviewSchedule;
  disabled: boolean;
  onRate: (rating: Rating, reviewedAt: Date) => boolean | void | Promise<boolean | void>;
}) {
  const renderDay = reviewDay();
  const [dayOverride, setDayOverride] = useState<string | null>(null);
  const [pendingRating, setPendingRating] = useState<Rating | null>(null);
  const submittingRef = useRef(false);
  const submissionIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const activeDay = dayOverride && dayOverride > renderDay ? dayOverride : renderDay;
  const previewNow = activeDay === renderDay ? new Date() : reviewDayDate(activeDay);

  useEffect(() => {
    submittingRef.current = false;
    submissionIdRef.current += 1;
  }, [entry?.nextReviewAt, entry?.interval, entry?.easeFactor, title, activeDay]);

  useEffect(() => {
    if (pendingRating && renderDay >= activeDay && dayOverride === null) {
      setPendingRating(null);
    }
  }, [renderDay, activeDay, dayOverride, pendingRating]);

  function handleRateClick(rating: Rating) {
    if (disabled || submittingRef.current) return;
    const clickNow = new Date();
    const clickDay = reviewDay(clickNow);
    if (clickDay !== activeDay) {
      setDayOverride(clickDay);
      setPendingRating(rating);
      return;
    }
    const submissionId = ++submissionIdRef.current;
    submittingRef.current = true;
    setPendingRating(null);
    let result: boolean | void | Promise<boolean | void>;
    try {
      result = onRate(rating, clickNow);
    } catch (error) {
      submittingRef.current = false;
      throw error;
    }

    if (result && typeof (result as PromiseLike<boolean | void>).then === "function") {
      const releaseIfCurrent = () => {
        if (mountedRef.current && submissionIdRef.current === submissionId) {
          submittingRef.current = false;
        }
      };
      Promise.resolve(result).then(releaseIfCurrent, releaseIfCurrent);
      return;
    }

    if (result === false) {
      submittingRef.current = false;
      return;
    }

    queueMicrotask(() => {
      if (mountedRef.current && submissionIdRef.current === submissionId) {
        submittingRef.current = false;
      }
    });
  }

  const pendingPreview = pendingRating
    ? formatReviewDay(rateRevision(entry ?? {}, pendingRating, previewNow).nextReviewAt)
    : null;

  return (
    <div className="mt-2">
      <div
        role="group"
        aria-label={"Rate your recall of " + title}
        className="flex flex-wrap gap-2"
      >
        {ratings.map((rating) => {
          const { interval, nextReviewAt } = rateRevision(entry ?? {}, rating, previewNow);
          const intervalLabel = interval === 1 ? "Tomorrow" : "In " + interval + " days";
          const preview = `${intervalLabel} · ${formatReviewDay(nextReviewAt)}`;
          const isPending = pendingRating === rating;
          return (
            <button
              key={rating}
              type="button"
              disabled={disabled}
              onClick={() => handleRateClick(rating)}
              aria-label={`${rating} ${preview}`}
              aria-pressed={isPending ? true : undefined}
              className={`rounded-lg border px-3 py-2 text-left text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 ${
                isPending ? "border-primary bg-accent" : "border-border bg-card"
              }`}
            >
              {rating}
              <span className="block text-xs font-normal text-muted-foreground">{preview}</span>
            </button>
          );
        })}
      </div>
      {pendingRating && pendingPreview && (
        <p role="status" className="mt-1.5 text-xs text-muted-foreground">
          Day changed. {pendingRating} now schedules for {pendingPreview} — click {pendingRating}{" "}
          again to confirm.
        </p>
      )}
    </div>
  );
}
