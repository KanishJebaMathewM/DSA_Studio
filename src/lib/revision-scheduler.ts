/**
 * Pure spaced-repetition scheduling engine using local calendar dates (YYYY-MM-DD).
 *
 * Interval policy:
 * - "again": resets repetitions to 0 and schedules for 0 days (due today).
 * - "hard": increments repetitions; sets 1 day on first/reset review, then
 *   grows conservatively via max(prevInterval + 1, round(prevInterval * 1.25)).
 * - "got_it": increments repetitions; sets 2 days on repetition 1, 6 days on
 *   repetition 2, and then max(prevInterval + 1, round(prevInterval * 2)).
 *
 * All date calculations use local calendar components (Date(y, m - 1, d + n))
 * rather than UTC slicing or fixed 86,400,000 ms offsets so local midnight and
 * daylight-saving transitions never shift or skip calendar days.
 */

export type ReviewRating = "again" | "hard" | "got_it";

export interface RevisionSchedule {
  /** Local calendar date (YYYY-MM-DD) when the item is next due. */
  dueDate: string;
  /** Scheduled interval in whole local calendar days (0 for same-day Again). */
  intervalDays: number;
  /** Consecutive successful ("hard" or "got_it") reviews since last "again". */
  repetitions: number;
  /** Most recent rating applied to this item. */
  lastRating: ReviewRating | null;
}

export interface SchedulableEntry {
  needsRevision?: boolean;
  revisionSchedule?: RevisionSchedule | null;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const VALID_RATINGS = new Set<ReviewRating>(["again", "hard", "got_it"]);

function parseLocalDateKey(dateKey: unknown): { year: number; month: number; day: number } | null {
  if (typeof dateKey !== "string") return null;
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  // Verify the key represents a real calendar date (e.g. reject 2026-02-30 or 2026-99-99).
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

export function isValidSchedule(schedule: unknown): schedule is RevisionSchedule {
  if (!schedule || typeof schedule !== "object" || Array.isArray(schedule)) {
    return false;
  }
  const s = schedule as Partial<RevisionSchedule>;
  return (
    parseLocalDateKey(s.dueDate) !== null &&
    typeof s.intervalDays === "number" &&
    Number.isInteger(s.intervalDays) &&
    s.intervalDays >= 0 &&
    typeof s.repetitions === "number" &&
    Number.isInteger(s.repetitions) &&
    s.repetitions >= 0 &&
    (s.lastRating === null ||
      (typeof s.lastRating === "string" && VALID_RATINGS.has(s.lastRating as ReviewRating)))
  );
}

/** Format a Date as a local calendar date key (YYYY-MM-DD). */
export function toLocalDateKey(date: Date): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError("Invalid Date passed to toLocalDateKey");
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Add whole local calendar days to a YYYY-MM-DD key, safe across DST and month/year boundaries. */
export function addLocalDays(dateKey: string, days: number): string {
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) {
    throw new RangeError(`Invalid local date key: "${dateKey}"`);
  }
  if (!Number.isInteger(days)) {
    throw new RangeError(`days must be an integer, received ${days}`);
  }

  const target = new Date(parsed.year, parsed.month - 1, parsed.day + days);
  return toLocalDateKey(target);
}

/**
 * Compute the next spaced-repetition schedule deterministically from previous state, rating, and local time.
 * Malformed previous schedules are ignored and treated as a fresh baseline (repetitions=0, intervalDays=0).
 */
export function computeNextSchedule(
  previousSchedule: RevisionSchedule | null | undefined,
  rating: ReviewRating,
  now: Date = new Date(),
): RevisionSchedule {
  if (!VALID_RATINGS.has(rating)) {
    throw new RangeError(`Unsupported review rating: "${String(rating)}"`);
  }
  const today = toLocalDateKey(now);
  const validPrevious = isValidSchedule(previousSchedule) ? previousSchedule : null;
  const prevReps = validPrevious?.repetitions ?? 0;
  const prevInterval = validPrevious?.intervalDays ?? 0;

  if (rating === "again") {
    return {
      dueDate: today,
      intervalDays: 0,
      repetitions: 0,
      lastRating: "again",
    };
  }

  const repetitions = prevReps + 1;
  let intervalDays: number;

  if (rating === "hard") {
    intervalDays =
      prevInterval <= 0 ? 1 : Math.max(prevInterval + 1, Math.round(prevInterval * 1.25));
  } else {
    // rating === "got_it"
    if (repetitions === 1) {
      intervalDays = 2;
    } else if (repetitions === 2) {
      intervalDays = 6;
    } else {
      intervalDays = Math.max(prevInterval + 1, Math.round(prevInterval * 2));
    }
  }

  return {
    dueDate: addLocalDays(today, intervalDays),
    intervalDays,
    repetitions,
    lastRating: rating,
  };
}

/**
 * Return true when an entry is flagged for revision and due on or before `now`'s local calendar date.
 * - Legacy entries with `needsRevision: true` and `revisionSchedule` absent/null are treated as due immediately.
 * - Entries with a present `revisionSchedule` whose `dueDate` is malformed (not a real YYYY-MM-DD local date)
 *   return `false` so corrupt date strings are never misclassified as due.
 */
export function isDueToday(
  entry: SchedulableEntry | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!entry?.needsRevision) return false;
  if (entry.revisionSchedule == null) return true;
  if (parseLocalDateKey(entry.revisionSchedule.dueDate) === null) return false;
  const today = toLocalDateKey(now);
  return entry.revisionSchedule.dueDate <= today;
}
