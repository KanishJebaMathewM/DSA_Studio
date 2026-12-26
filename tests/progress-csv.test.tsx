import { describe, expect, it } from "vitest";
import {
  PROGRESS_CSV_HEADERS,
  buildProgressCsv,
  escapeCsvCell,
  progressCsvFilename,
} from "../src/lib/progress-csv";
import type { Problem } from "../src/data/problems";
import type { ProgressEntry } from "../src/lib/progress-store";

function entry(overrides: Partial<ProgressEntry> = {}): ProgressEntry {
  return {
    completed: false,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    whiteboard: "",
    completedAt: null,
    lastRevisedAt: null,
    nextReviewAt: null,
    ...overrides,
  };
}

describe("progress CSV export", () => {
  it("escapes commas, double quotes, newlines, and spreadsheet formulas", () => {
    expect(escapeCsvCell("Two Sum")).toBe("Two Sum");
    expect(escapeCsvCell('Rotate "Matrix", In-Place')).toBe('"Rotate ""Matrix"", In-Place"');
    expect(escapeCsvCell("Line 1\nLine 2")).toBe('"Line 1\nLine 2"');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+1,2")).toBe(`"'+1,2"`);
  });

  it("handles empty exports and notes-only entries explicitly", () => {
    expect(buildProgressCsv({})).toEqual({
      csv: PROGRESS_CSV_HEADERS.join(","),
      rowCount: 0,
    });

    const notesOnly = {
      "two-sum": entry({
        notes: "Private scratchpad note that must never export",
        whiteboard: '{"strokes":[1,2,3]}',
      }),
    };
    const result = buildProgressCsv(notesOnly);
    expect(result.rowCount).toBe(0);
    expect(result.csv).not.toContain("Private scratchpad note");
    expect(result.csv).not.toContain("strokes");
  });

  it("deduplicates repeated catalog placements and excludes private notes & account ids", () => {
    const catalog: Record<string, Problem> = {
      "comma-quote": {
        id: "comma-quote",
        title: 'Median of "Two", Sorted Arrays',
        url: "https://leetcode.com/problems/median-of-two-sorted-arrays/",
        platform: "LeetCode",
        difficulty: "Hard",
      },
      "dp-grid": {
        id: "dp-grid",
        title: "Grid Paths",
        url: "https://cses.fi/problemset/task/1638",
        platform: "CSES",
        difficulty: "Medium",
      },
    };
    const progress: Record<string, ProgressEntry> = {
      "comma-quote": entry({
        completed: true,
        needsRevision: true,
        notes: "SECRET_PRIVATE_NOTE_123",
        whiteboard: "SECRET_WHITEBOARD_456",
        completedAt: "2026-12-20T10:00:00.000Z",
        lastRevisedAt: "2026-12-24",
        nextReviewAt: "2026-12-30",
      }),
      "dp-grid": entry({
        bookmarked: true,
      }),
      "account:user-secret-id": entry({
        completed: true,
        notes: "non-catalog entry",
      }),
    };

    // Simulate duplicate placement IDs across topics/sheets
    const { csv, rowCount } = buildProgressCsv(progress, catalog, [
      "comma-quote",
      "dp-grid",
      "comma-quote",
      "account:user-secret-id",
    ]);

    expect(rowCount).toBe(2);
    const lines = csv.split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe(
      '"Median of ""Two"", Sorted Arrays",LeetCode,Hard,Yes,No,Yes,2026-12-20T10:00:00.000Z,2026-12-24,2026-12-30',
    );
    expect(lines[2]).toBe("Grid Paths,CSES,Medium,No,Yes,No,,,");
    expect(csv).not.toContain("SECRET_PRIVATE_NOTE_123");
    expect(csv).not.toContain("SECRET_WHITEBOARD_456");
    expect(csv).not.toContain("account:user-secret-id");
  });

  it("exports real catalog samples for both guest and signed-in progress shapes", () => {
    const guestSample: Record<string, ProgressEntry> = {
      "two-sum": entry({
        completed: true,
        completedAt: "2026-12-25T08:00:00.000Z",
        notes: "guest private note",
      }),
    };
    const signedInSample: Record<string, ProgressEntry> = {
      "two-sum": entry({
        completed: true,
        bookmarked: true,
        needsRevision: true,
        completedAt: "2026-12-21T09:30:00.000Z",
        lastRevisedAt: "2026-12-23",
        nextReviewAt: "2026-12-27",
        notes: "signed-in private note",
      }),
    };

    const guestCsv = buildProgressCsv(guestSample);
    expect(guestCsv.rowCount).toBe(1);
    expect(guestCsv.csv).toContain("Two Sum,LeetCode,Easy,Yes,No,No,2026-12-25T08:00:00.000Z,,");
    expect(guestCsv.csv).not.toContain("guest private note");

    const signedInCsv = buildProgressCsv(signedInSample);
    expect(signedInCsv.rowCount).toBe(1);
    expect(signedInCsv.csv).toContain(
      "Two Sum,LeetCode,Easy,Yes,Yes,Yes,2026-12-21T09:30:00.000Z,2026-12-23,2026-12-27",
    );
    expect(signedInCsv.csv).not.toContain("signed-in private note");
  });

  it("formats dated CSV filenames cleanly", () => {
    expect(progressCsvFilename(new Date(2026, 11, 26))).toBe("dsa-progress-2026-12-26.csv");
  });
});
