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

  it("refreshes stale preview before saving when rating through the Study flow across midnight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));
    const onRateSpy = vi.fn();

    function StudyRatingHarness() {
      const progress = useProgress();
      const { markReviewed } = useProgressActions();
      return (
        <ReviewRatings
          title="Two Sum"
          entry={progress["gfg-dfs"]}
          disabled={false}
          onRate={(rating, reviewedAt) => {
            onRateSpy(rating, reviewedAt);
            markReviewed("gfg-dfs", rating, reviewedAt);
          }}
        />
      );
    }

    const { unmount } = render(<StudyRatingHarness />);
    const goodBtn = screen.getByRole("button", { name: /Good In 3 days · 26 December 2026/ });

    // First stale click refreshes preview without persisting
    const firstClickTime = new Date(2026, 11, 24, 0, 0, 1);
    vi.setSystemTime(firstClickTime);
    act(() => {
      fireEvent.click(goodBtn);
    });
    expect(onRateSpy).not.toHaveBeenCalled();
    expect(localStorage.getItem("dsa-sheet-progress-v1")).toBeNull();

    const refreshedBtn = screen.getByRole("button", { name: /Good In 3 days · 27 December 2026/ });

    // Confirming saves refreshed schedule and click-time lastRevisedAt; rapid second click does not double-save
    const confirmTime = new Date(2026, 11, 24, 0, 0, 5);
    vi.setSystemTime(confirmTime);
    act(() => {
      fireEvent.click(refreshedBtn);
      fireEvent.click(refreshedBtn);
    });

    expect(onRateSpy).toHaveBeenCalledTimes(1);
    const saved = JSON.parse(localStorage.getItem("dsa-sheet-progress-v1") || "{}");
    expect(saved["gfg-dfs"].nextReviewAt).toBe("2026-12-27");
    expect(saved["gfg-dfs"].lastRevisedAt).toBe(confirmTime.toISOString());
    unmount();
  });

  it("releases submission guard when onRate returns false or throws and allows retry without remounting", async () => {
    // 1. Synchronous false followed by true
    const syncRate = vi
      .fn<(rating: string) => boolean>()
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);

    const { unmount } = render(
      <ReviewRatings title="Two Sum" disabled={false} onRate={syncRate} />,
    );
    const goodBtn = screen.getByRole("button", { name: /Good/ });

    act(() => {
      fireEvent.click(goodBtn);
    });
    expect(syncRate).toHaveBeenCalledTimes(1);

    // Retry must succeed without remounting, and subsequent rapid click is still blocked
    act(() => {
      fireEvent.click(goodBtn);
      fireEvent.click(goodBtn);
    });
    expect(syncRate).toHaveBeenCalledTimes(2);

    // Even when entry does not change after a successful sync callback, future clicks are not permanently locked
    await act(async () => {
      await Promise.resolve();
    });
    act(() => {
      fireEvent.click(goodBtn);
    });
    expect(syncRate).toHaveBeenCalledTimes(3);
    unmount();

    // 2. Synchronous throw releases guard for retry
    let shouldThrow = true;
    const throwingRate = vi.fn(() => {
      if (shouldThrow) throw new Error("save failed");
      return true;
    });
    const thrownView = render(
      <ReviewRatings title="Two Sum" disabled={false} onRate={throwingRate} />,
    );
    const hardBtn = screen.getByRole("button", { name: /Hard/ });

    const caughtErrors: string[] = [];
    const onWindowError = (event: ErrorEvent) => {
      caughtErrors.push(event.error instanceof Error ? event.error.message : String(event.message));
      event.preventDefault();
    };
    window.addEventListener("error", onWindowError);
    try {
      act(() => {
        fireEvent.click(hardBtn);
      });
    } finally {
      window.removeEventListener("error", onWindowError);
    }
    expect(caughtErrors).toEqual(["save failed"]);
    expect(throwingRate).toHaveBeenCalledTimes(1);

    shouldThrow = false;
    act(() => {
      fireEvent.click(hardBtn);
    });
    expect(throwingRate).toHaveBeenCalledTimes(2);
    thrownView.unmount();

    // 3. Async pending promise stays locked until resolved false or rejected
    let resolvePending!: (value: boolean) => void;
    const asyncRate = vi
      .fn<() => Promise<boolean>>()
      .mockImplementationOnce(
        () =>
          new Promise<boolean>((resolve) => {
            resolvePending = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error("async error"))
      .mockResolvedValueOnce(true);

    const asyncView = render(
      <ReviewRatings title="Two Sum" disabled={false} onRate={asyncRate} />,
    );
    const easyBtn = screen.getByRole("button", { name: /Easy/ });

    act(() => {
      fireEvent.click(easyBtn);
      // Must stay locked while pending
      fireEvent.click(easyBtn);
    });
    expect(asyncRate).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePending(false);
      await Promise.resolve();
    });

    // Guard released after resolving false; next click triggers rejected promise
    await act(async () => {
      fireEvent.click(easyBtn);
      await Promise.resolve();
    });
    expect(asyncRate).toHaveBeenCalledTimes(2);

    // Guard released after rejection; retry succeeds
    await act(async () => {
      fireEvent.click(easyBtn);
      await Promise.resolve();
    });
    expect(asyncRate).toHaveBeenCalledTimes(3);

    // Even when entry does not change after a resolved true promise, future clicks are not permanently locked
    await act(async () => {
      fireEvent.click(easyBtn);
      await Promise.resolve();
    });
    expect(asyncRate).toHaveBeenCalledTimes(4);
    asyncView.unmount();
  });

  it("supports keyboard Enter and Space activation and switching rating after stale midnight click", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));

    const { unmount } = render(
      <ReviewRatings
        title="Two Sum"
        disabled={false}
        onRate={(rating) => {
          // Simulate Study advance failure on first attempt by returning false once
          return rating === "Hard" ? true : false;
        }}
      />,
    );

    const goodBtn = screen.getByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    }) as HTMLButtonElement;

    // Roll past midnight and activate via keyboard Enter -> refreshes preview without saving
    vi.setSystemTime(new Date(2026, 11, 24, 0, 0, 1));
    goodBtn.focus();
    expect(document.activeElement).toBe(goodBtn);
    act(() => {
      fireEvent.keyDown(goodBtn, { key: "Enter" });
      fireEvent.click(goodBtn);
    });
    expect(screen.getByText(/Day changed\. Good now schedules for 27 December 2026/)).toBeTruthy();

    // Switch to Easy (returns false -> guard released), then confirm Hard via Space
    const easyBtn = screen.getByRole("button", {
      name: /Easy In 4 days · 28 December 2026/,
    }) as HTMLButtonElement;
    easyBtn.focus();
    act(() => {
      fireEvent.keyUp(easyBtn, { key: " " });
      fireEvent.click(easyBtn);
    });

    const hardBtn = screen.getByRole("button", {
      name: /Hard In 2 days · 26 December 2026/,
    }) as HTMLButtonElement;
    hardBtn.focus();
    act(() => {
      fireEvent.keyUp(hardBtn, { key: " " });
      fireEvent.click(hardBtn);
    });

    unmount();
  });

  it("propagates captured clickNow through onRate to markReviewed even if midnight passes before persistence", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));

    const confirmTime = new Date(2026, 11, 24, 23, 59, 59);
    let capturedClickTime: Date | undefined;

    function MidnightRaceHarness() {
      const progress = useProgress();
      const { markReviewed } = useProgressActions();
      return (
        <ReviewRatings
          title="Two Sum"
          entry={progress["gfg-dfs"]}
          disabled={false}
          onRate={(rating, reviewedAt) => {
            capturedClickTime = reviewedAt;
            // Simulate system clock crossing midnight between validation in ReviewRatings and persistence
            vi.setSystemTime(new Date(2026, 11, 25, 0, 0, 1));
            return markReviewed("gfg-dfs", rating, reviewedAt);
          }}
        />
      );
    }

    const { unmount } = render(<MidnightRaceHarness />);
    const goodBtn = screen.getByRole("button", { name: /Good In 3 days · 26 December 2026/ });

    // Stale click at Dec 24 00:00:01 refreshes preview to Dec 27 without saving
    vi.setSystemTime(new Date(2026, 11, 24, 0, 0, 1));
    act(() => {
      fireEvent.click(goodBtn);
    });

    const refreshedBtn = screen.getByRole("button", { name: /Good In 3 days · 27 December 2026/ });

    // Confirm at Dec 24 23:59:59; clock rolls to Dec 25 inside onRate before markReviewed runs
    vi.setSystemTime(confirmTime);
    act(() => {
      fireEvent.click(refreshedBtn);
    });

    expect(capturedClickTime).toEqual(confirmTime);
    const saved = JSON.parse(localStorage.getItem("dsa-sheet-progress-v1") || "{}");
    expect(saved["gfg-dfs"].nextReviewAt).toBe("2026-12-27");
    expect(saved["gfg-dfs"].lastRevisedAt).toBe(confirmTime.toISOString());
    unmount();
  });
});
