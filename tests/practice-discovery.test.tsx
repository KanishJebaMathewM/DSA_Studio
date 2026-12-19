import { describe, expect, it } from "vitest";
import { ALL_PLACEMENTS, UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { findLibraryProblems, validateLibrarySearch } from "@/lib/problem-library";
import { defaultEntry } from "@/lib/progress-store";
import { getWeeklyPractice, parseWeeklyGoal } from "@/lib/weekly-goal";

describe("problem library", () => {
  it("shows each problem once, including problems on more than one track", () => {
    const all = findLibraryProblems({});
    expect(all.map(({ problem }) => problem.id)).toEqual(UNIQUE_PROBLEM_IDS);

    const first = ALL_PLACEMENTS[0];
    const alternate = ALL_PLACEMENTS.find((item, index) =>
      ALL_PLACEMENTS.slice(0, index).some(
        (previous) =>
          previous.problemId === item.problemId && previous.topicSlug !== item.topicSlug,
      ),
    )!;
    const result = findLibraryProblems({
      problem: alternate.problemId,
      topic: alternate.topicSlug,
    });
    expect(result).toHaveLength(1);
    expect(result[0].placement.topicSlug).toBe(alternate.topicSlug);
    expect(findLibraryProblems({ problem: first.problemId })[0].problem.id).toBe(first.problemId);
  });

  it("combines tokens and progress filters without changing their meaning", () => {
    const [entry, other] = findLibraryProblems({});
    const { id, platform, title } = entry.problem;
    const progress = {
      [id]: { ...defaultEntry(), completed: true, bookmarked: true },
      [other.problem.id]: { ...defaultEntry(), needsRevision: true },
    };
    const search = { q: `${title} ${platform}`, platform };
    expect(findLibraryProblems({ ...search, status: "bookmarked" }, progress)).toEqual([entry]);
    expect(findLibraryProblems({ ...search, status: "unsolved" }, progress)).not.toContainEqual(
      entry,
    );
    expect(findLibraryProblems({ status: "revision" }, progress)).toEqual([other]);
  });

  it("normalizes valid query params and rejects invalid values", () => {
    expect(
      validateLibrarySearch({
        q: "  binary search ",
        topic: "__proto__",
        problem: "not-in-the-catalog",
        difficulty: "Impossible",
        platform: "Unknown",
        status: "unknown",
        sort: "title",
        page: -3,
      }),
    ).toEqual({
      q: "binary search",
      topic: undefined,
      problem: undefined,
      difficulty: undefined,
      platform: undefined,
      status: undefined,
      sort: "title",
      page: undefined,
    });
  });
});

describe("weekly practice goal", () => {
  it("counts current catalog completions from local Monday through the current moment", () => {
    const sunday = new Date(2026, 11, 6, 23, 59);
    const monday = new Date(2026, 11, 7);
    const wednesday = new Date(2026, 11, 9, 12);
    const [current, earlier, future, invalid, unchecked] = UNIQUE_PROBLEM_IDS;
    const completed = (date: Date) => ({
      ...defaultEntry(),
      completed: true,
      completedAt: date.toISOString(),
    });
    const stats = getWeeklyPractice(
      {
        [current]: completed(monday),
        [earlier]: completed(sunday),
        [future]: completed(new Date(2026, 11, 9, 13)),
        [invalid]: { ...completed(monday), completedAt: "invalid" },
        [unchecked]: { ...completed(monday), completed: false },
        removed: completed(monday),
      },
      wednesday,
    );
    expect(stats).toEqual({ start: monday, end: new Date(2026, 11, 13), solved: 1 });
  });

  it("falls back to the default for unsupported targets", () => {
    expect(parseWeeklyGoal("10")).toBe(10);
    expect(parseWeeklyGoal("0")).toBe(5);
    expect(parseWeeklyGoal(null)).toBe(5);
  });
});
