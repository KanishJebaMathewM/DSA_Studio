import { describe, expect, it } from "vitest";
import { ALL_PLACEMENTS, UNIQUE_PROBLEM_IDS } from "@/data/problems";
import {
  buildBookmarkViewData,
  getCanonicalBookmarkCatalog,
  validateBookmarksSearch,
} from "@/lib/bookmarks";
import { defaultEntry, type ProgressMap } from "@/lib/progress-store";

function findMultiTopicProblem() {
  const byId = new Map<string, typeof ALL_PLACEMENTS>();
  for (const placement of ALL_PLACEMENTS) {
    const list = byId.get(placement.problemId) ?? [];
    list.push(placement);
    byId.set(placement.problemId, list);
  }
  for (const [problemId, placements] of byId) {
    const distinctTopics = new Set(placements.map((p) => p.topicSlug));
    if (distinctTopics.size > 1) {
      const primary = placements[0];
      const secondary = placements.find((p) => p.topicSlug !== primary.topicSlug)!;
      return { problemId, primary, secondary };
    }
  }
  throw new Error("Expected at least one multi-topic problem in the catalog");
}

function bookmarkedEntry(overrides: Partial<ReturnType<typeof defaultEntry>> = {}) {
  return { ...defaultEntry(), bookmarked: true, ...overrides };
}

describe("bookmarks topic view helpers", () => {
  it("validates view and filter query params consistently", () => {
    expect(
      validateBookmarksSearch({
        view: "topic",
        difficulty: "Medium",
        platform: "LeetCode",
        status: "solved",
      }),
    ).toStrictEqual({
      view: "topic",
      difficulty: "Medium",
      platform: "LeetCode",
      status: "solved",
    });

    expect(
      validateBookmarksSearch({
        view: "list",
        difficulty: "Unverified",
        platform: "Unknown",
        status: "invalid",
      }),
    ).toStrictEqual({});

    expect(validateBookmarksSearch({ view: "cards" })).toStrictEqual({});
  });

  it("assigns every catalog problem exactly one canonical placement in roadmap order", () => {
    const catalog = getCanonicalBookmarkCatalog();
    expect(catalog.map((item) => item.problem.id)).toEqual(UNIQUE_PROBLEM_IDS);
  });

  it("places and counts a multi-topic bookmark once under its canonical topic even when searching", () => {
    const { problemId, primary, secondary } = findMultiTopicProblem();
    const progress: ProgressMap = {
      [problemId]: bookmarkedEntry(),
    };

    const allData = buildBookmarkViewData(progress, {}, "");
    expect(allData.totalBookmarkedCount).toBe(1);
    expect(allData.rows).toHaveLength(1);
    expect(allData.groups).toHaveLength(1);
    expect(allData.groups[0].topicSlug).toBe(primary.topicSlug);
    expect(allData.groups[0].topicName).toBe(primary.topicName);
    expect(allData.groups[0].rows).toHaveLength(1);

    // Searching by the canonical topic keeps the bookmark in that single group.
    const primarySearch = buildBookmarkViewData(progress, {}, primary.topicName);
    expect(primarySearch.rows).toHaveLength(1);
    expect(primarySearch.groups).toHaveLength(1);
    expect(primarySearch.groups[0].topicSlug).toBe(primary.topicSlug);

    // Searching by the secondary track name must not relocate the bookmark to another topic.
    const secondarySearch = buildBookmarkViewData(progress, {}, secondary.topicName);
    if (!allData.rows[0].problem.title.toLowerCase().includes(secondary.topicName.toLowerCase())) {
      expect(secondarySearch.rows).toHaveLength(0);
      expect(secondarySearch.groups).toHaveLength(0);
      expect(secondarySearch.totalBookmarkedCount).toBe(1);
    } else {
      expect(secondarySearch.groups[0].topicSlug).toBe(primary.topicSlug);
    }
  });

  it("keeps counts and filters aligned across list and topic views and handles empty results", () => {
    const catalog = getCanonicalBookmarkCatalog();
    const multi = findMultiTopicProblem();
    const easyGfg = catalog.find(
      (item) =>
        item.problem.difficulty === "Easy" &&
        item.problem.platform === "GFG" &&
        item.problem.id !== multi.problemId,
    )!;
    const mediumLc = catalog.find(
      (item) =>
        item.problem.difficulty === "Medium" &&
        item.problem.platform === "LeetCode" &&
        item.placement.topicSlug !== easyGfg.placement.topicSlug &&
        item.problem.id !== multi.problemId,
    )!;
    const unbookmarked = catalog.find(
      (item) =>
        item.problem.id !== multi.problemId &&
        item.problem.id !== easyGfg.problem.id &&
        item.problem.id !== mediumLc.problem.id,
    )!;

    const progress: ProgressMap = {
      [multi.problemId]: bookmarkedEntry({ completed: true }),
      [easyGfg.problem.id]: bookmarkedEntry({ completed: false, needsRevision: true }),
      [mediumLc.problem.id]: bookmarkedEntry({ completed: true }),
      [unbookmarked.problem.id]: { ...defaultEntry(), bookmarked: false, completed: true },
    };

    const unfiltered = buildBookmarkViewData(progress, {}, "");
    expect(unfiltered.totalBookmarkedCount).toBe(3);
    expect(unfiltered.rows).toHaveLength(3);
    expect(unfiltered.groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(3);

    const byDifficulty = buildBookmarkViewData(progress, { difficulty: "Medium" }, "");
    expect(byDifficulty.rows.map((row) => row.problem.id)).toContain(mediumLc.problem.id);
    expect(byDifficulty.groups.reduce((sum, group) => sum + group.rows.length, 0)).toBe(
      byDifficulty.rows.length,
    );

    const byPlatform = buildBookmarkViewData(progress, { platform: "GFG" }, "");
    expect(byPlatform.rows.map((row) => row.problem.id)).toEqual([easyGfg.problem.id]);
    expect(byPlatform.groups).toHaveLength(1);
    expect(byPlatform.groups[0].topicSlug).toBe(easyGfg.placement.topicSlug);

    const byStatus = buildBookmarkViewData(progress, { status: "revision" }, "");
    expect(byStatus.rows.map((row) => row.problem.id)).toEqual([easyGfg.problem.id]);

    const empty = buildBookmarkViewData(progress, { platform: "AtCoder" }, "");
    expect(empty.totalBookmarkedCount).toBe(3);
    expect(empty.rows).toHaveLength(0);
    expect(empty.groups).toHaveLength(0);

    const emptySearch = buildBookmarkViewData(progress, {}, "zzzz-no-such-bookmark");
    expect(emptySearch.totalBookmarkedCount).toBe(3);
    expect(emptySearch.rows).toHaveLength(0);
    expect(emptySearch.groups).toHaveLength(0);
  });
});
