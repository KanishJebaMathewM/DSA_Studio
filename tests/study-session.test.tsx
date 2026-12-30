import { afterEach, describe, expect, it } from "vitest";
import { cleanup, renderHook, act } from "@testing-library/react";
import { ALL_PLACEMENTS, getProblem } from "@/data/problems";
import { defaultEntry } from "@/lib/progress-store";
import {
  buildStudyPlan,
  parseStudySession,
  studySessionKey,
  type StudyOptions,
  type StudySession,
} from "@/lib/study-session";
import { useStudySession } from "@/hooks/use-study-session";

const options: StudyOptions = { mode: "mixed", topic: "all", difficulty: "all", size: 5 };

afterEach(() => {
  cleanup();
  sessionStorage.clear();
});

describe("buildStudyPlan", () => {
  it("alternates old revision work with fresh problems and excludes solved entries", () => {
    const fresh = buildStudyPlan({ ...options, mode: "new", size: 3 }, {});
    const progress = {
      [fresh[0].problemId]: { ...defaultEntry(), completed: true },
      "gfg-bfs": {
        ...defaultEntry(),
        completed: true,
        needsRevision: true,
        lastRevisedAt: "2025-01-02T00:00:00Z",
      },
      "gfg-dfs": { ...defaultEntry(), needsRevision: true },
    };
    const plan = buildStudyPlan(options, progress);
    expect(plan.map((item) => item.kind)).toEqual(["revision", "new", "revision", "new", "new"]);
    expect(plan[0].problemId).toBe("gfg-dfs");
    expect(plan[2].problemId).toBe("gfg-bfs");
    expect(plan.some((item) => item.problemId === fresh[0].problemId)).toBe(false);
    expect(new Set(plan.map((item) => item.problemId)).size).toBe(plan.length);
  });

  it("respects the chosen topic, difficulty, size and revision-only empty state", () => {
    const task = { ...options, topic: "sorting", difficulty: "Easy", size: 3 } as const;
    const plan = buildStudyPlan(task, {});
    expect(plan).toHaveLength(3);
    expect(
      plan.every(
        (item) => item.topicSlug === "sorting" && getProblem(item.problemId)?.difficulty === "Easy",
      ),
    ).toBe(true);
    expect(buildStudyPlan({ ...task, mode: "revision" }, {})).toEqual([]);
  });

  it("excludes unbookmarked problems when bookmarkedOnly is true", () => {
    const bookmarkedOnlyPlan = buildStudyPlan(
      { ...options, mode: "new", size: 8, bookmarkedOnly: true },
      { "gfg-bubble-sort": { ...defaultEntry(), bookmarked: false } },
    );
    expect(bookmarkedOnlyPlan.map((item) => item.problemId)).not.toContain("gfg-bubble-sort");

    const unfiltered = buildStudyPlan({ ...options, mode: "new", size: 8 }, {});
    expect(unfiltered.some((item) => item.problemId === "gfg-bubble-sort")).toBe(true);
  });

  it("preserves existing behavior when bookmarkedOnly is omitted", () => {
    const progress = {
      "gfg-bfs": { ...defaultEntry(), bookmarked: true },
      "gfg-dfs": { ...defaultEntry(), bookmarked: false },
    };
    const withoutOption = buildStudyPlan({ ...options, mode: "new", size: 8 }, progress);
    const explicitFalse = buildStudyPlan(
      { ...options, mode: "new", size: 8, bookmarkedOnly: false },
      progress,
    );
    expect(withoutOption).toEqual(explicitFalse);
  });

  it("respects topic and difficulty filters alongside bookmark filtering", () => {
    const progress = {
      "gfg-bubble-sort": { ...defaultEntry(), bookmarked: true },
      "gfg-selection-sort": { ...defaultEntry(), bookmarked: true },
    };
    const plan = buildStudyPlan(
      {
        ...options,
        mode: "new",
        size: 8,
        topic: "sorting",
        difficulty: "Easy",
        bookmarkedOnly: true,
      },
      progress,
    );
    expect(plan.length).toBeGreaterThan(0);
    expect(plan.map((item) => item.problemId)).toContain("gfg-bubble-sort");
    expect(plan.map((item) => item.problemId)).toContain("gfg-selection-sort");
    expect(plan.every((item) => item.topicSlug === "sorting")).toBe(true);
    expect(plan.every((item) => getProblem(item.problemId)?.difficulty === "Easy")).toBe(true);
  });

  it("respects the requested session size when enough bookmarked problems exist", () => {
    const progress: Record<string, ReturnType<typeof defaultEntry>> = {};
    for (const { problemId } of ALL_PLACEMENTS.slice(0, 10)) {
      progress[problemId] = { ...defaultEntry(), bookmarked: true };
    }
    const plan = buildStudyPlan(
      { ...options, mode: "new", size: 3, bookmarkedOnly: true },
      progress,
    );
    expect(plan).toHaveLength(3);
  });

  it("excludes unbookmarked revision problems when bookmarkedOnly is true", () => {
    const fresh = buildStudyPlan({ ...options, mode: "new", size: 3 }, {});
    const progress = {
      [fresh[0].problemId]: { ...defaultEntry(), completed: true },
      "gfg-bfs": {
        ...defaultEntry(),
        completed: true,
        needsRevision: true,
        bookmarked: false,
        lastRevisedAt: "2025-01-02T00:00:00Z",
      },
      "gfg-dfs": {
        ...defaultEntry(),
        needsRevision: true,
        bookmarked: true,
      },
    };
    const plan = buildStudyPlan({ ...options, bookmarkedOnly: true }, progress, "2026-12-30");
    expect(plan.map((item) => item.problemId)).not.toContain("gfg-bfs");
    expect(plan.map((item) => item.problemId)).toContain("gfg-dfs");
  });

  it("includes bookmarked revision problems only when due", () => {
    const today = "2026-12-30";
    const dueProgress = {
      "gfg-dfs": {
        ...defaultEntry(),
        needsRevision: true,
        bookmarked: true,
        lastRevisedAt: "2025-01-02T00:00:00Z",
      },
    };
    const duePlan = buildStudyPlan({ ...options, bookmarkedOnly: true }, dueProgress, today);
    expect(duePlan.map((item) => item.problemId)).toContain("gfg-dfs");

    const futureProgress = {
      "gfg-dfs": {
        ...defaultEntry(),
        needsRevision: true,
        bookmarked: true,
        lastRevisedAt: "2099-01-01T00:00:00Z",
        nextReviewAt: "2099-01-01",
      },
    };
    const futurePlan = buildStudyPlan({ ...options, bookmarkedOnly: true }, futureProgress, today);
    expect(futurePlan.map((item) => item.problemId)).not.toContain("gfg-dfs");
  });
});

describe("persisted study sessions", () => {
  it("recovers valid items from old queues and ignores malformed or duplicated entries", () => {
    const { problemId, topicSlug } = ALL_PLACEMENTS[0];
    const item = { problemId, topicSlug, kind: "new", status: "done" } as const;
    expect(parseStudySession("broken")).toBeNull();
    expect(
      parseStudySession(JSON.stringify({ version: 2, mode: "new", items: [item] })),
    ).toBeNull();
    expect(
      parseStudySession(
        JSON.stringify({
          version: 1,
          mode: "new",
          items: [item, { ...item, problemId: "missing-problem" }, item],
        }),
      )?.items,
    ).toEqual([item]);
  });

  it("resumes a session after remount, separates account queues and clears on end", () => {
    const session: StudySession = { version: 1, mode: "new", items: buildStudyPlan(options, {}) };
    const first = renderHook(() => useStudySession("guest"));
    act(() => first.result.current.save(session));
    first.unmount();

    const account = renderHook(() => useStudySession("account:test-user"));
    expect(account.result.current.session).toBeNull();
    const guest = renderHook(() => useStudySession("guest"));
    expect(guest.result.current.session).toEqual(session);
    act(() => guest.result.current.save(null));
    expect(sessionStorage.getItem(studySessionKey("guest"))).toBeNull();
  });
});
