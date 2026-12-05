import { useMemo } from "react";

import type { ProgressMap } from "@/lib/progress-store";

const WEEKS = 52;

function dayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function levelClass(count: number): string {
  if (count === 0) return "bg-muted";
  if (count === 1) return "bg-primary/30";
  if (count === 2) return "bg-primary/50";
  if (count <= 4) return "bg-primary/75";
  return "bg-primary";
}

export function ActivityHeatmap({ progress }: { progress: ProgressMap }) {
  const { cells, total } = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of Object.values(progress)) {
      if (entry.completed && entry.completedAt) {
        const key = dayKey(new Date(entry.completedAt));
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // The grid starts on a Sunday, WEEKS - 1 weeks before this week.
    const start = new Date(today);
    start.setDate(today.getDate() - today.getDay() - (WEEKS - 1) * 7);

    const cells: { key: string; count: number; future: boolean }[] = [];
    let total = 0;

    for (let i = 0; i < WEEKS * 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const key = dayKey(date);
      const count = counts.get(key) ?? 0;
      total += count;
      cells.push({ key, count, future: date > today });
    }

    return { cells, total };
  }, [progress]);

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">{total}</span> problems solved in the last
        year.
      </p>

      <div className="overflow-x-auto pb-1">
        <div
          className="grid grid-flow-col gap-1"
          style={{ gridTemplateRows: "repeat(7, 0.75rem)", gridAutoColumns: "0.75rem" }}
        >
          {cells.map((cell) =>
            cell.future ? (
              <div key={cell.key} />
            ) : (
              <div
                key={cell.key}
                title={`${cell.count} solved on ${cell.key}`}
                className={`rounded-sm ${levelClass(cell.count)}`}
              />
            ),
          )}
        </div>
      </div>

      <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
        <span>Less</span>
        {[0, 1, 2, 3, 5].map((n) => (
          <div key={n} className={`size-3 rounded-sm ${levelClass(n)}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
