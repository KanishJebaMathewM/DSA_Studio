import type { ProblemTableRow } from "@/components/ProblemTable";
import { ALL_PLACEMENTS, PROBLEM_MAP, type Placement, type Problem } from "@/data/problems";
import {
  validateProblemFilters,
  matchesProblemFilters,
  type ProblemFilterValues,
} from "@/lib/problem-filters";
import type { ProgressMap } from "@/lib/progress-store";

export const BOOKMARKS_VIEWS = ["list", "topic"] as const;
export type BookmarksView = (typeof BOOKMARKS_VIEWS)[number];

export interface BookmarksSearch extends ProblemFilterValues {
  view?: BookmarksView;
}

export interface BookmarkGroup {
  topicSlug: string;
  topicName: string;
  rows: ProblemTableRow[];
}

export interface CanonicalBookmarkItem {
  problem: Problem;
  placement: Placement;
}

let cachedPrimaryPlacements: CanonicalBookmarkItem[] | undefined;

// Use each problem's first placement in roadmap order so multi-track problems
// always map to one consistent topic across views, counts, and searches.
export function getCanonicalBookmarkCatalog(): CanonicalBookmarkItem[] {
  if (cachedPrimaryPlacements) return cachedPrimaryPlacements;
  const seen = new Set<string>();
  const items: CanonicalBookmarkItem[] = [];
  for (const placement of ALL_PLACEMENTS) {
    if (seen.has(placement.problemId)) continue;
    const problem = PROBLEM_MAP[placement.problemId];
    if (!problem) continue;
    seen.add(placement.problemId);
    items.push({ problem, placement });
  }
  cachedPrimaryPlacements = items;
  return items;
}

export function validateBookmarksSearch(search: Record<string, unknown>): BookmarksSearch {
  const filters = validateProblemFilters(search);
  return search.view === "topic" ? { ...filters, view: "topic" } : filters;
}

export function buildBookmarkViewData(
  progress: ProgressMap,
  filters: ProblemFilterValues,
  query: string,
) {
  const q = query.trim().toLowerCase();
  const rows: ProblemTableRow[] = [];
  const groupMap = new Map<string, BookmarkGroup>();
  let totalBookmarkedCount = 0;

  for (const { problem, placement } of getCanonicalBookmarkCatalog()) {
    const entry = progress[problem.id];
    if (!entry?.bookmarked) continue;
    totalBookmarkedCount++;

    if (!matchesProblemFilters(problem, entry, filters)) continue;
    if (
      q &&
      !problem.title.toLowerCase().includes(q) &&
      !placement.topicName.toLowerCase().includes(q)
    ) {
      continue;
    }

    const row: ProblemTableRow = {
      problem,
      pattern: `${placement.topicName} • ${placement.levelTitle}`,
    };
    rows.push(row);

    let group = groupMap.get(placement.topicSlug);
    if (!group) {
      group = {
        topicSlug: placement.topicSlug,
        topicName: placement.topicName,
        rows: [],
      };
      groupMap.set(placement.topicSlug, group);
    }
    group.rows.push(row);
  }

  return {
    rows,
    groups: [...groupMap.values()],
    totalBookmarkedCount,
  };
}
