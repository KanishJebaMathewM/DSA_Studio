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
