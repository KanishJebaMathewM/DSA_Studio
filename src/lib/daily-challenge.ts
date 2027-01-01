import {
  ALL_PLACEMENTS,
  PROBLEM_MAP,
  TOPIC_MAP,
  UNIQUE_PROBLEM_IDS,
  type Problem,
} from "@/data/problems";
import { dayKey } from "@/lib/dates";
import type { ProgressMap } from "@/lib/progress-store";

/**
 * Daily DSA Challenge selection uses **UTC calendar days (`YYYY-MM-DD`)**,
 * resetting daily at `00:00 UTC` to match DSA Studio's activity/telemetry
 * convention in `src/lib/dates.ts` and LeetCode's daily challenge boundary.
 */
export interface DailyChallenge {
  dateKey: string;
  problem: Problem;
  topicSlug: string;
  topicName: string;
}

const MAX_STREAK_LOOKBACK_DAYS = 365;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

// Sort once so lookup order is canonical across environments.
const CATALOG_POOL: readonly string[] = [...UNIQUE_PROBLEM_IDS].sort();

const PRIMARY_PLACEMENT_BY_ID = (() => {
  const map = new Map<string, { topicSlug: string; topicName: string }>();
  for (const placement of ALL_PLACEMENTS) {
    if (map.has(placement.problemId)) continue;
    const topic = TOPIC_MAP[placement.topicSlug];
    map.set(placement.problemId, {
      topicSlug: placement.topicSlug,
      topicName: topic?.name ?? placement.topicSlug,
    });
  }
  return map;
})();

function hashDayKey(key: string): number {
  // FNV-1a 32-bit unsigned hash for deterministic day -> problem mapping.
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getDailyChallengeDateKey(date: Date = new Date()): string {
  return dayKey(date, "utc");
}

export function getDailyChallengeProblemIdForKey(dateKey: string): string {
  if (CATALOG_POOL.length === 0) {
    throw new Error("Problem catalog is empty.");
  }
  return CATALOG_POOL[hashDayKey(dateKey) % CATALOG_POOL.length];
}

export function getDailyChallenge(date: Date = new Date()): DailyChallenge | null {
  if (CATALOG_POOL.length === 0) return null;
  const dateKey = getDailyChallengeDateKey(date);
  const problemId = getDailyChallengeProblemIdForKey(dateKey);
  const problem = PROBLEM_MAP[problemId];
  if (!problem) return null;
  const placement = PRIMARY_PLACEMENT_BY_ID.get(problemId);

  return {
    dateKey,
    problem,
    topicSlug: placement?.topicSlug ?? "arrays",
    topicName: placement?.topicName ?? "Practice",
  };
}

function completedUtcDayKey(progress: ProgressMap, problemId: string): string | null {
  const entry = progress[problemId];
  if (!entry?.completed || !entry.completedAt) return null;
  const completedDate = new Date(entry.completedAt);
  if (Number.isNaN(completedDate.getTime())) return null;
  return getDailyChallengeDateKey(completedDate);
}

/**
 * Returns true when the featured problem was completed on the given UTC day
 * (`dateKey`, defaults to today in UTC). This matches `getDailyChallengeStreak`
 * so the UI completion state and streak count always agree.
 */
export function isDailyChallengeCompleted(
  progress: ProgressMap,
  problemId: string,
  dateKey: string = getDailyChallengeDateKey(),
): boolean {
  return completedUtcDayKey(progress, problemId) === dateKey;
}

/**
 * Returns true when the problem is already marked completed in existing
 * progress from another date (or without a valid timestamp), so the UI can
 * reflect that history without counting it as today's completion or erasing it.
 */
export function isDailyChallengePreviouslySolved(
  progress: ProgressMap,
  problemId: string,
  dateKey: string = getDailyChallengeDateKey(),
): boolean {
  if (!progress[problemId]?.completed) return false;
  return completedUtcDayKey(progress, problemId) !== dateKey;
}

/**
 * Counts consecutive UTC days ending today (or yesterday if today's challenge
 * is not yet completed) where that day's featured problem was completed on
 * that same UTC day using existing progress `completedAt` timestamps.
 */
export function getDailyChallengeStreak(progress: ProgressMap, today: Date = new Date()): number {
  if (CATALOG_POOL.length === 0) return 0;

  const completionsByDay = new Map<string, Set<string>>();
  for (const [problemId, entry] of Object.entries(progress)) {
    if (!entry?.completed || !entry.completedAt) continue;
    const completedDate = new Date(entry.completedAt);
    if (Number.isNaN(completedDate.getTime())) continue;
    const key = getDailyChallengeDateKey(completedDate);
    let ids = completionsByDay.get(key);
    if (!ids) {
      ids = new Set<string>();
      completionsByDay.set(key, ids);
    }
    ids.add(problemId);
  }

  const utcMidnightMs = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  const todayKey = getDailyChallengeDateKey(new Date(utcMidnightMs));
  const todayProblemId = getDailyChallengeProblemIdForKey(todayKey);
  const completedToday = completionsByDay.get(todayKey)?.has(todayProblemId) ?? false;

  let offsetDays = completedToday ? 0 : 1;
  let streak = 0;

  while (offsetDays < MAX_STREAK_LOOKBACK_DAYS) {
    const dayDate = new Date(utcMidnightMs - offsetDays * ONE_DAY_MS);
    const key = getDailyChallengeDateKey(dayDate);
    const problemId = getDailyChallengeProblemIdForKey(key);
    if (completionsByDay.get(key)?.has(problemId)) {
      streak += 1;
      offsetDays += 1;
    } else {
      break;
    }
  }

  return streak;
}
