import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { ActivityHeatmap } from "@/components/profile/ActivityHeatmap";
import {
  buildUtcHeatmapGrid,
  getActivityLevel,
  normalizeUtcActivityMap,
} from "@/lib/profile-activity";

afterEach(() => {
  cleanup();
});

describe("normalizeUtcActivityMap", () => {
  it("keeps positive counts for valid UTC calendar dates", () => {
    expect(
      normalizeUtcActivityMap({
        "2026-12-10": 3,
        "2026-12-11": 1.8,
        "2026-12-12": 0,
        "2026-12-13": -2,
        "2026-02-30": 5,
        invalid: 4,
        "2026-12-14": "4",
      }),
    ).toEqual({
      "2026-12-10": 3,
      "2026-12-11": 1,
    });
  });

  it("returns an empty map for non-object activity", () => {
    expect(normalizeUtcActivityMap(null)).toEqual({});
    expect(normalizeUtcActivityMap([])).toEqual({});
  });
});

describe("buildUtcHeatmapGrid", () => {
  it("places activity on UTC dates and preserves weekday rows", () => {
    const grid = buildUtcHeatmapGrid(
      { "2025-12-31": 1, "2026-01-01": 5 },
      new Date("2026-01-03T12:00:00Z"),
      4,
    );
    const cells = grid.flat();
    const wednesday = cells.find((cell) => cell.date === "2025-12-31");
    const thursday = cells.find((cell) => cell.date === "2026-01-01");

    expect(wednesday).toMatchObject({ count: 1, weekday: 3, level: 1 });
    expect(thursday).toMatchObject({ count: 5, weekday: 4, level: 3 });
    expect(grid).toHaveLength(4);
  });

  it("maps activity counts to visible intensity levels", () => {
    expect([0, 1, 2, 4, 7].map(getActivityLevel)).toEqual([0, 1, 2, 3, 4]);
  });
});

it("renders an accessible, scrollable heatmap with the current activity included", () => {
  render(
    <ActivityHeatmap
      activity={{ "2025-12-31": 1, "2026-01-01": 5 }}
      referenceDate={new Date("2026-01-03T12:00:00Z")}
    />,
  );

  expect(screen.getByText("6")).toBeTruthy();
  expect(screen.getByText(/problems solved in the last 52 weeks/)).toBeTruthy();
  const grid = screen.getByRole("grid", { name: "Daily activity grid in UTC" });
  expect(within(grid).getAllByRole("gridcell")).toHaveLength(364);
  expect(within(grid).getByLabelText("2025-12-31 UTC: 1 solved").getAttribute("data-level")).toBe(
    "1",
  );
  expect(within(grid).getByLabelText("2026-01-01 UTC: 5 solved").getAttribute("data-level")).toBe(
    "3",
  );
});
