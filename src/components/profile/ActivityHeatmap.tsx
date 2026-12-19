import { useEffect, useMemo, useRef } from "react";

import {
  buildUtcHeatmapGrid,
  normalizeUtcActivityMap,
  type HeatmapCell,
} from "@/lib/profile-activity";

const CELL_SIZE = 12;
const CELL_GAP = 3;
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const DAY_LABELS = ["", "Mon", "", "Wed", "", "Fri", ""];
const INTENSITY_LEVELS = [0, 1, 2, 3, 4] as const;

const LEVEL_CLASSES: Record<HeatmapCell["level"], string> = {
  0: "bg-muted/60 border-border/60",
  1: "bg-primary/25 border-primary/35",
  2: "bg-primary/45 border-primary/55",
  3: "bg-primary/70 border-primary/80",
  4: "bg-primary border-primary",
};

export function ActivityHeatmap({
  activity,
  referenceDate,
}: {
  activity: Record<string, number>;
  referenceDate?: Date;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const { columns, monthLabels, total } = useMemo(() => {
    const normalized = normalizeUtcActivityMap(activity);
    const columns = buildUtcHeatmapGrid(normalized, referenceDate);
    const total = columns.flat().reduce((sum, cell) => sum + cell.count, 0);
    const monthLabels: { column: number; label: string }[] = [];
    let lastMonth = "";
    columns.forEach((week, index) => {
      const monthKey = week[0].date.slice(0, 7);
      if (monthKey !== lastMonth) {
        monthLabels.push({
          column: index + 1,
          label: MONTH_NAMES[Number(monthKey.slice(5, 7)) - 1],
        });
        lastMonth = monthKey;
      }
    });
    return { columns, monthLabels, total };
  }, [activity, referenceDate]);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [columns.length]);

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        <span className="font-semibold text-foreground">{total}</span> problems solved in the last
        52 weeks.
      </p>
      <div className="flex items-start gap-2 text-xs text-muted-foreground">
        <div
          className="shrink-0 pt-5 text-right select-none"
          style={{
            display: "grid",
            gridTemplateRows: `repeat(7, ${CELL_SIZE}px)`,
            gap: CELL_GAP,
          }}
        >
          {DAY_LABELS.map((label, index) => (
            <div key={index} style={{ lineHeight: `${CELL_SIZE}px` }}>
              {label}
            </div>
          ))}
        </div>
        <div ref={scroller} className="min-w-0 overflow-x-auto pb-2">
          <div className="w-max">
            <div
              className="mb-1 grid h-4"
              style={{
                gridTemplateColumns: `repeat(${columns.length}, ${CELL_SIZE}px)`,
                columnGap: CELL_GAP,
              }}
            >
              {monthLabels.map(({ column, label }) => (
                <span key={`${label}-${column}`} style={{ gridColumn: column }}>
                  {label}
                </span>
              ))}
            </div>
            <div
              role="grid"
              aria-label="Daily activity grid in UTC"
              className="grid"
              style={{
                gridTemplateRows: `repeat(7, ${CELL_SIZE}px)`,
                gridTemplateColumns: `repeat(${columns.length}, ${CELL_SIZE}px)`,
                gap: CELL_GAP,
              }}
            >
              {columns.flatMap((week, weekIndex) =>
                week.map((cell) => (
                  <div
                    key={cell.date}
                    role="gridcell"
                    data-date={cell.date}
                    data-count={cell.count}
                    data-level={cell.level}
                    aria-label={`${cell.date} UTC: ${cell.count} solved`}
                    title={`${cell.date} (UTC): ${cell.count} solved`}
                    className={`rounded-[2px] border ${LEVEL_CLASSES[cell.level]}`}
                    style={{
                      width: CELL_SIZE,
                      height: CELL_SIZE,
                      gridColumn: weekIndex + 1,
                      gridRow: cell.weekday + 1,
                    }}
                  />
                )),
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
        <span>Less</span>
        {INTENSITY_LEVELS.map((level) => (
          <span
            key={level}
            aria-hidden="true"
            className={`size-3 rounded-[2px] border ${LEVEL_CLASSES[level]}`}
          />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}
