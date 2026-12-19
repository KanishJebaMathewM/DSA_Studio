const UTC_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface HeatmapCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  weekday: number;
}

export function normalizeUtcActivityMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const activity: Record<string, number> = {};
  for (const [date, count] of Object.entries(raw)) {
    if (!UTC_DATE_RE.test(date)) continue;
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      continue;
    }
    if (typeof count !== "number" || !Number.isFinite(count) || count <= 0) continue;

    const normalizedCount = Math.floor(count);
    if (normalizedCount > 0) activity[date] = normalizedCount;
  }
  return activity;
}

export function getActivityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 6) return 3;
  return 4;
}

export function buildUtcHeatmapGrid(
  activity: Record<string, number>,
  referenceDate: Date = new Date(),
  weeks = 52,
): HeatmapCell[][] {
  const safeWeeks = Number.isFinite(weeks) ? Math.max(1, Math.min(53, Math.floor(weeks))) : 52;
  const endUtc = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
    ),
  );
  const endWeekday = endUtc.getUTCDay();
  const totalDays = (safeWeeks - 1) * 7 + endWeekday + 1;
  const startUtc = new Date(endUtc.getTime() - (totalDays - 1) * 86_400_000);

  const columns: HeatmapCell[][] = [];
  let column: HeatmapCell[] = [];

  for (let index = 0; index < totalDays; index++) {
    const day = new Date(startUtc.getTime() + index * 86_400_000);
    const date = day.toISOString().slice(0, 10);
    const weekday = day.getUTCDay();
    column.push({
      date,
      count: activity[date] ?? 0,
      level: getActivityLevel(activity[date] ?? 0),
      weekday,
    });

    if (weekday === 6 || index === totalDays - 1) {
      columns.push(column);
      column = [];
    }
  }

  return columns;
}
