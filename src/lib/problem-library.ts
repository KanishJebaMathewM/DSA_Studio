import {
  ALL_PLACEMENTS,
  getProblem,
  getTopic,
  type Difficulty,
  type Placement,
  type Platform,
  type Problem,
} from "@/data/problems";
import type { ProgressMap } from "@/lib/progress-store";

export const LIBRARY_DIFFICULTIES = ["Easy", "Medium", "Hard", "Unverified"] as const;
export const LIBRARY_PLATFORMS = ["LeetCode", "GFG", "CSES", "AtCoder"] as const;
export const LIBRARY_STATUSES = ["unsolved", "solved", "revision", "bookmarked"] as const;
export const LIBRARY_SORTS = ["title", "difficulty"] as const;
export const LIBRARY_PAGE_SIZE = 20;

export interface LibrarySearch {
  q?: string;
  topic?: string;
  difficulty?: Difficulty;
  platform?: Platform;
  status?: (typeof LIBRARY_STATUSES)[number];
  sort?: (typeof LIBRARY_SORTS)[number];
  page?: number;
  problem?: string;
}

interface CatalogEntry {
  problem: Problem;
  placements: { placement: Placement; searchable: string }[];
}

function buildCatalog() {
  const byId = new Map<string, CatalogEntry>();
  const byTopic = new Map<string, Set<CatalogEntry>>();
  for (const placement of ALL_PLACEMENTS) {
    const problem = getProblem(placement.problemId);
    if (!problem) continue;
    let entry = byId.get(problem.id);
    if (!entry) {
      entry = { problem, placements: [] };
      byId.set(problem.id, entry);
    }
    entry.placements.push({
      placement,
      searchable: [
        problem.title,
        problem.id,
        problem.platform,
        problem.difficulty,
        placement.topicName,
        placement.levelTitle,
        placement.partTitle,
      ]
        .join(" ")
        .toLowerCase(),
    });
  }
  for (const entry of byId.values()) {
    for (const { placement } of entry.placements) {
      let topicEntries = byTopic.get(placement.topicSlug);
      if (!topicEntries) {
        topicEntries = new Set();
        byTopic.set(placement.topicSlug, topicEntries);
      }
      topicEntries.add(entry);
    }
  }
  return { byId, byTopic };
}

let catalog: ReturnType<typeof buildCatalog> | undefined;
function getCatalog() {
  return (catalog ??= buildCatalog());
}

function option<T extends string>(options: readonly T[], value: unknown): T | undefined {
  return options.find((entry) => entry === value);
}

export function validateLibrarySearch(search: Record<string, unknown>): LibrarySearch {
  const q = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
  return {
    q: q || undefined,
    topic:
      typeof search.topic === "string" && getCatalog().byTopic.has(search.topic)
        ? getTopic(search.topic)?.slug
        : undefined,
    difficulty: option(LIBRARY_DIFFICULTIES, search.difficulty),
    platform: option(LIBRARY_PLATFORMS, search.platform),
    status: option(LIBRARY_STATUSES, search.status),
    sort: option(LIBRARY_SORTS, search.sort),
    page:
      typeof search.page === "number" && Number.isSafeInteger(search.page) && search.page > 1
        ? search.page
        : undefined,
    problem:
      typeof search.problem === "string" && getCatalog().byId.has(search.problem)
        ? search.problem
        : undefined,
  };
}

export function findLibraryProblems(search: LibrarySearch, progress: ProgressMap = {}) {
  const terms = search.q?.toLowerCase().split(/\s+/) ?? [];
  const results: { problem: Problem; placement: Placement }[] = [];
  const { byId, byTopic } = getCatalog();
  let entries: Iterable<CatalogEntry> = byId.values();
  if (search.problem) {
    const entry = byId.get(search.problem);
    entries = entry ? [entry] : [];
  } else if (search.topic) {
    entries = byTopic.get(search.topic) ?? [];
  }
  for (const { problem, placements } of entries) {
    if (search.difficulty && search.difficulty !== problem.difficulty) continue;
    if (search.platform && search.platform !== problem.platform) continue;
    const entry = progress[problem.id];
    if (search.status === "solved" && !entry?.completed) continue;
    if (search.status === "unsolved" && entry?.completed) continue;
    if (search.status === "revision" && !entry?.needsRevision) continue;
    if (search.status === "bookmarked" && !entry?.bookmarked) continue;

    const match = placements.find(
      ({ placement, searchable }) =>
        (!search.topic || placement.topicSlug === search.topic) &&
        terms.every((term) => searchable.includes(term)),
    );
    if (match) results.push({ problem, placement: match.placement });
  }

  const byTitle = (a: Problem, b: Problem) => a.title.localeCompare(b.title, "en");
  if (search.sort === "title") results.sort((a, b) => byTitle(a.problem, b.problem));
  if (search.sort === "difficulty") {
    results.sort(
      (a, b) =>
        LIBRARY_DIFFICULTIES.indexOf(a.problem.difficulty) -
          LIBRARY_DIFFICULTIES.indexOf(b.problem.difficulty) || byTitle(a.problem, b.problem),
    );
  }
  return results;
}
