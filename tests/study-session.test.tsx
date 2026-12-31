import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, act, screen } from "@testing-library/react";
import { ALL_PLACEMENTS, getProblem } from "@/data/problems";
import { ReviewRatings } from "@/components/ReviewRatings";
import { defaultEntry, useProgress, useProgressActions } from "@/lib/progress-store";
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
  localStorage.clear();
  sessionStorage.clear();
  vi.useRealTimers();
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

  it("includes overdue, due-today, and unscheduled flagged problems while excluding upcoming and duplicates", () => {
    const [p1, p2, p3, p4] = Array.from(new Set(ALL_PLACEMENTS.map((p) => p.problemId)));
    const progress = {
      [p1]: { ...defaultEntry(), needsRevision: true, nextReviewAt: "2026-12-20" },
      [p2]: { ...defaultEntry(), needsRevision: true, nextReviewAt: "2026-12-23" },
      [p3]: { ...defaultEntry(), needsRevision: true, nextReviewAt: null },
      [p4]: { ...defaultEntry(), needsRevision: true, nextReviewAt: "2026-12-24" },
    };
    const plan = buildStudyPlan(
      { mode: "revision", topic: "all", difficulty: "all", size: 8 },
      progress,
      "2026-12-23",
    );
    const ids = plan.map((item) => item.problemId);
    expect(ids).toContain(p1);
    expect(ids).toContain(p2);
    expect(ids).toContain(p3);
    expect(ids).not.toContain(p4);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("sorts safely without throwing when progress has malformed, non-string, null, or missing nextReviewAt", () => {
    const [p1, p2, p3, p4, p5, p6, p7] = Array.from(
      new Set(ALL_PLACEMENTS.map((p) => p.problemId)),
    );
    const progress = {
      [p1]: { ...defaultEntry(), needsRevision: true, nextReviewAt: 12345 as unknown as string },
      [p2]: { ...defaultEntry(), needsRevision: true, nextReviewAt: true as unknown as string },
      [p3]: { ...defaultEntry(), needsRevision: true, nextReviewAt: {} as unknown as string },
      [p4]: { ...defaultEntry(), needsRevision: true, nextReviewAt: null },
      [p5]: { ...defaultEntry(), needsRevision: true },
      [p6]: { ...defaultEntry(), needsRevision: true, nextReviewAt: "2026-12-20" },
      [p7]: { ...defaultEntry(), needsRevision: true, nextReviewAt: "2026-12-24" },
    };
    const plan = buildStudyPlan(
      { mode: "revision", topic: "all", difficulty: "all", size: 8 },
      progress,
      "2026-12-23",
    );
    const ids = plan.map((item) => item.problemId);
    expect(ids).toHaveLength(6);
    expect(ids).toContain(p1);
    expect(ids).toContain(p2);
    expect(ids).toContain(p3);
    expect(ids).toContain(p4);
    expect(ids).toContain(p5);
    expect(ids).toContain(p6);
    expect(ids).not.toContain(p7);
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

  it("persists click-time schedule when rating through the Study rating flow across midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));

    function StudyRatingHarness() {
      const progress = useProgress();
      const { markReviewed } = useProgressActions();
      return (
        <ReviewRatings
          title="Two Sum"
          entry={progress["gfg-dfs"]}
          disabled={false}
          onRate={(rating) => markReviewed("gfg-dfs", rating)}
        />
      );
    }

    const { unmount } = render(<StudyRatingHarness />);
    const goodBtn = screen.getByRole("button", { name: /Good In 3 days · 26 December 2026/ });

    const clickTime = new Date(2026, 11, 24, 0, 0, 1);
    vi.setSystemTime(clickTime);
    act(() => {
      fireEvent.click(goodBtn);
    });

    const saved = JSON.parse(localStorage.getItem("dsa-sheet-progress-v1") || "{}");
    expect(saved["gfg-dfs"].nextReviewAt).toBe("2026-12-27");
    expect(saved["gfg-dfs"].lastRevisedAt).toBe(clickTime.toISOString());
    unmount();
  });
});
