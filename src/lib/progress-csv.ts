import { PROBLEM_MAP, UNIQUE_PROBLEM_IDS, type Problem } from "../data/problems";
import type { ProgressEntry } from "./progress-store";

export const PROGRESS_CSV_HEADERS = [
  "Title",
  "Platform",
  "Difficulty",
  "Completed",
  "Bookmarked",
  "Needs Revision",
  "Completed At",
  "Last Revised At",
  "Next Review At",
] as const;

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: string): string {
  const safe = FORMULA_PREFIX.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function isTrackedProgressEntry(entry: ProgressEntry | undefined): entry is ProgressEntry {
  if (!entry) return false;
  return Boolean(
    entry.completed ||
    entry.bookmarked ||
    entry.needsRevision ||
    entry.completedAt ||
    entry.lastRevisedAt ||
    entry.nextReviewAt,
  );
}

export interface ProgressCsvResult {
  csv: string;
  rowCount: number;
}

/**
 * Builds a spreadsheet-ready RFC 4180 CSV export with one row per tracked catalog problem.
 * Private fields (notes, whiteboard) and account identifiers are intentionally excluded.
 */
export function buildProgressCsv(
  progress: Record<string, ProgressEntry>,
  catalog: Record<string, Problem> = PROBLEM_MAP,
  problemIds: readonly string[] = UNIQUE_PROBLEM_IDS,
): ProgressCsvResult {
  const seen = new Set<string>();
  const rows: string[] = [PROGRESS_CSV_HEADERS.map(escapeCsvCell).join(",")];

  for (const id of problemIds) {
    if (seen.has(id)) continue;
    seen.add(id);

    const problem = catalog[id];
    const entry = progress[id];
    if (!problem || !isTrackedProgressEntry(entry)) continue;

    const cells = [
      problem.title,
      problem.platform,
      problem.difficulty,
      entry.completed ? "Yes" : "No",
      entry.bookmarked ? "Yes" : "No",
      entry.needsRevision ? "Yes" : "No",
      entry.completedAt ?? "",
      entry.lastRevisedAt ?? "",
      entry.nextReviewAt ?? "",
    ];
    rows.push(cells.map(escapeCsvCell).join(","));
  }

  return {
    csv: rows.join("\r\n"),
    rowCount: rows.length - 1,
  };
}

export function progressCsvFilename(date = new Date()): string {
  const datePart = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return `dsa-progress-${datePart}.csv`;
}
