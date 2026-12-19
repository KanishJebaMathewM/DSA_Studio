import type { Problem } from "@/data/problems";
import type { ProgressEntry } from "@/lib/progress-store";

export const PROBLEM_FILTERS = {
  difficulty: {
    label: "Difficulty",
    all: "All difficulties",
    values: [
      ["Easy", "Easy"],
      ["Medium", "Medium"],
      ["Hard", "Hard"],
      ["Unverified", "Unverified"],
    ],
  },
  platform: {
    label: "Platform",
    all: "All platforms",
    values: [
      ["LeetCode", "LeetCode"],
      ["GFG", "GFG"],
      ["CSES", "CSES"],
      ["AtCoder", "AtCoder"],
    ],
  },
  status: {
    label: "Status",
    all: "All statuses",
    values: [
      ["solved", "Solved"],
      ["unsolved", "Unsolved"],
      ["bookmarked", "Bookmarked"],
      ["revision", "Needs Revision"],
    ],
  },
} as const;

export const FILTER_KEYS = ["difficulty", "platform", "status"] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];
export type ProblemFilterValues = Partial<Record<FilterKey, string>>;

export function filterOptions(key: FilterKey, includeUnverified: boolean) {
  return PROBLEM_FILTERS[key].values.filter(
    ([value]) => includeUnverified || value !== "Unverified",
  );
}

export function validateProblemFilters(
  search: Record<string, unknown>,
  includeUnverified = false,
): ProblemFilterValues {
  const filters: ProblemFilterValues = {};
  for (const key of FILTER_KEYS) {
    const value = filterOptions(key, includeUnverified).find(([option]) => option === search[key]);
    if (value) filters[key] = value[0];
  }
  return filters;
}

export function matchesProblemFilters(
  problem: Problem,
  entry: ProgressEntry | undefined,
  { difficulty, platform, status }: ProblemFilterValues,
): boolean {
  if (difficulty && difficulty !== problem.difficulty) return false;
  if (platform && platform !== problem.platform) return false;

  switch (status) {
    case "solved":
      return Boolean(entry?.completed);
    case "unsolved":
      return !entry?.completed;
    case "bookmarked":
      return Boolean(entry?.bookmarked);
    case "revision":
      return Boolean(entry?.needsRevision);
    default:
      return true;
  }
}
