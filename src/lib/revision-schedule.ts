import { z } from "zod";

export const ratings = ["Again", "Hard", "Good", "Easy"] as const;
export type Rating = (typeof ratings)[number];
const initialEase = 2.5;
const maxDays = 3650;

export const scheduleFields = {
  nextReviewAt: z.iso.date().nullable().optional(),
  interval: z.number().int().min(1).max(maxDays).optional(),
  easeFactor: z.number().min(1.3).max(3).optional(),
};

export interface ReviewSchedule {
  nextReviewAt?: string | null;
  interval?: number;
  easeFactor?: number;
}

export type RevisionBucket = "overdue" | "due_today" | "upcoming";

type Revision = ReviewSchedule & { needsRevision: boolean };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const reviewDayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function isValidReviewDay(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function reviewDayDate(dateKey: string): Date {
  if (!isValidReviewDay(dateKey)) return new Date();
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function formatReviewDay(dateKey: string): string {
  if (!isValidReviewDay(dateKey)) return "Unscheduled";
  return reviewDayFormatter.format(reviewDayDate(dateKey));
}

// Store calendar days so a review stays due on the same date across time zones.
export function reviewDay(now = new Date(), days = 0): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function isDue(entry: Revision | undefined, today: string): boolean {
  const bucket = classifyRevision(entry, today);
  return bucket === "overdue" || bucket === "due_today";
}

export function classifyRevision(
  entry: Revision | undefined,
  today: string,
): RevisionBucket | null {
  if (!entry?.needsRevision) return null;
  // Treat unscheduled or malformed dates as due today so manually flagged items are never lost.
  if (!isValidReviewDay(entry.nextReviewAt)) return "due_today";
  if (entry.nextReviewAt < today) return "overdue";
  if (entry.nextReviewAt === today) return "due_today";
  return "upcoming";
}

export function setRevision(enabled: boolean, now = new Date()) {
  return {
    needsRevision: enabled,
    nextReviewAt: enabled ? reviewDay(now, 1) : null,
    interval: 1,
    easeFactor: initialEase,
  };
}

// Four-grade SM-2 variant. A lapse restarts the interval, retaining learned ease.
export function rateRevision(entry: ReviewSchedule, rating: Rating, now = new Date()) {
  const previous =
    typeof entry.interval === "number" && Number.isFinite(entry.interval) && entry.interval >= 1
      ? Math.min(maxDays, Math.round(entry.interval))
      : 1;
  const ease =
    typeof entry.easeFactor === "number" && Number.isFinite(entry.easeFactor)
      ? Math.min(3, Math.max(1.3, entry.easeFactor))
      : initialEase;
  const adjustment = { Again: -0.2, Hard: -0.15, Good: 0, Easy: 0.15 }[rating];
  const easeFactor = Math.min(3, Math.max(1.3, Math.round((ease + adjustment) * 100) / 100));
  const hard = Math.max(previous + 1, Math.round(previous * 1.2));
  const good = Math.max(hard + 1, Math.round(previous * ease));
  const easy = Math.max(good + 1, Math.round(good * 1.3));
  const interval = Math.min(maxDays, { Again: 1, Hard: hard, Good: good, Easy: easy }[rating]);
  return {
    needsRevision: true,
    lastRevisedAt: now.toISOString(),
    nextReviewAt: reviewDay(now, interval),
    interval,
    easeFactor,
  };
}
