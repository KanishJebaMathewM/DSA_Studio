import { UNIQUE_PROBLEM_IDS } from "@/data/problems";
import type { ProgressMap } from "@/lib/progress-store";

export const WEEKLY_GOALS = [3, 5, 10, 15, 20] as const;
export type WeeklyGoal = (typeof WEEKLY_GOALS)[number];
export const DEFAULT_WEEKLY_GOAL: WeeklyGoal = 5;

export function parseWeeklyGoal(value: string | null): WeeklyGoal {
  return WEEKLY_GOALS.find((goal) => String(goal) === value) ?? DEFAULT_WEEKLY_GOAL;
}

export function getWeeklyPractice(progress: ProgressMap, now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  let solved = 0;
  for (const id of UNIQUE_PROBLEM_IDS) {
    const entry = progress[id];
    if (!entry?.completed || !entry.completedAt) continue;
    const completed = Date.parse(entry.completedAt);
    if (completed >= start.getTime() && completed <= now.getTime()) solved++;
  }
  return { start, end, solved };
}
