import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DailyChallengeButton } from "@/components/DailyChallengeButton";
import {
  getDailyChallenge,
  getDailyChallengeDateKey,
  getDailyChallengeStreak,
  isDailyChallengeCompleted,
  isDailyChallengePreviouslySolved,
} from "@/lib/daily-challenge";
import type { ProgressEntry, ProgressMap } from "@/lib/progress-store";

function solvedOn(isoDate: string): ProgressEntry {
  return {
    completed: true,
    completedAt: isoDate,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    lastRevisedAt: null,
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});

describe("daily DSA challenge selection", () => {
  it("returns the same catalog problem on repeated visits the same UTC day and advances at 00:00 UTC", () => {
    const morning = new Date("2027-01-02T01:00:00.000Z");
    const night = new Date("2027-01-02T23:59:59.000Z");
    const nextDay = new Date("2027-01-03T00:00:00.000Z");

    const first = getDailyChallenge(morning)!;
    const second = getDailyChallenge(night)!;
    const tomorrow = getDailyChallenge(nextDay)!;

    expect(first.dateKey).toBe("2027-01-02");
    expect(second.dateKey).toBe("2027-01-02");
    expect(first.problem.id).toBe(second.problem.id);
    expect(tomorrow.dateKey).toBe("2027-01-03");
    expect(getDailyChallengeDateKey(nextDay)).toBe("2027-01-03");
    expect(tomorrow.problem.id).toBeTruthy();
  });

  it("tracks completion state and consecutive UTC day streaks from existing progress", () => {
    const day0 = new Date("2027-01-02T12:00:00.000Z");
    const day1 = new Date("2027-01-01T12:00:00.000Z");
    const day2 = new Date("2026-12-31T12:00:00.000Z");

    const c0 = getDailyChallenge(day0)!;
    const c1 = getDailyChallenge(day1)!;
    const c2 = getDailyChallenge(day2)!;

    expect(getDailyChallengeStreak({}, day0)).toBe(0);
    expect(isDailyChallengeCompleted({}, c0.problem.id, "2027-01-02")).toBe(false);

    // Completing yesterday and two days ago keeps a 2-day active streak before today is solved.
    const twoDayHistory: ProgressMap = {
      [c1.problem.id]: solvedOn("2027-01-01T08:00:00.000Z"),
      [c2.problem.id]: solvedOn("2026-12-31T08:00:00.000Z"),
    };
    expect(getDailyChallengeStreak(twoDayHistory, day0)).toBe(2);

    // Completing today extends the streak to 3.
    const threeDayHistory: ProgressMap = {
      ...twoDayHistory,
      [c0.problem.id]: solvedOn("2027-01-02T09:00:00.000Z"),
    };
    expect(isDailyChallengeCompleted(threeDayHistory, c0.problem.id, "2027-01-02")).toBe(true);
    expect(getDailyChallengeStreak(threeDayHistory, day0)).toBe(3);

    // Missing yesterday breaks the streak back to 1 (today only).
    const brokenHistory: ProgressMap = {
      [c0.problem.id]: solvedOn("2027-01-02T09:00:00.000Z"),
      [c2.problem.id]: solvedOn("2026-12-31T08:00:00.000Z"),
    };
    expect(getDailyChallengeStreak(brokenHistory, day0)).toBe(1);

    // A problem completed on an earlier date is marked previously solved, not completed today.
    const earlierHistory: ProgressMap = {
      [c0.problem.id]: solvedOn("2026-12-20T09:00:00.000Z"),
    };
    expect(isDailyChallengeCompleted(earlierHistory, c0.problem.id, "2027-01-02")).toBe(false);
    expect(isDailyChallengePreviouslySolved(earlierHistory, c0.problem.id, "2027-01-02")).toBe(
      true,
    );
    expect(getDailyChallengeStreak(earlierHistory, day0)).toBe(0);
  });
});

describe("DailyChallengeButton", () => {
  it("renders a clean SSR trigger without hydration mismatch", () => {
    const html = renderToString(<DailyChallengeButton />);
    expect(html).toContain('aria-label="Daily DSA challenge"');
    expect(html).not.toContain("streak");
  });

  it("opens the same daily problem across reloads and reflects existing progress", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T10:00:00.000Z"));
    const expected = getDailyChallenge(new Date("2027-01-02T10:00:00.000Z"))!;

    const firstMount = render(<DailyChallengeButton />);
    fireEvent.click(screen.getByRole("button", { name: "Daily DSA challenge" }));
    expect(screen.getByText(expected.problem.title)).toBeTruthy();
    expect(screen.getByText("2027-01-02 UTC")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Open problem/i }).getAttribute("href")).toBe(
      expected.problem.url,
    );

    // Toggle solved through existing progress store.
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Mark solved" }));
    });
    expect(screen.getByText("Completed")).toBeTruthy();
    firstMount.unmount();

    // Simulate reload on the same UTC day: same problem and completed state persist.
    render(<DailyChallengeButton />);
    fireEvent.click(screen.getByRole("button", { name: /Daily DSA challenge/i }));
    expect(screen.getByText(expected.problem.title)).toBeTruthy();
    expect(screen.getByText("Completed")).toBeTruthy();
    expect(screen.getByText("1d streak")).toBeTruthy();
  });

  it("refreshes the displayed date and problem at UTC midnight while the tab stays open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T23:59:58.000Z"));
    const todayChallenge = getDailyChallenge(new Date("2027-01-02T23:59:58.000Z"))!;
    const tomorrowChallenge = getDailyChallenge(new Date("2027-01-03T00:00:00.000Z"))!;

    render(<DailyChallengeButton />);
    fireEvent.click(screen.getByRole("button", { name: "Daily DSA challenge" }));
    expect(screen.getByText("2027-01-02 UTC")).toBeTruthy();
    expect(screen.getByText(todayChallenge.problem.title)).toBeTruthy();

    // Advance past 00:00 UTC without firing visibilitychange.
    act(() => {
      vi.advanceTimersByTime(2_100);
    });

    expect(screen.getByText("2027-01-03 UTC")).toBeTruthy();
    expect(screen.getByText(tomorrowChallenge.problem.title)).toBeTruthy();
  });

  it("treats a problem completed on an earlier date consistently without clearing progress", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-02T10:00:00.000Z"));
    const expected = getDailyChallenge(new Date("2027-01-02T10:00:00.000Z"))!;
    const earlierTimestamp = "2026-12-20T09:00:00.000Z";

    localStorage.setItem(
      "dsa-sheet-progress-v1",
      JSON.stringify({ [expected.problem.id]: solvedOn(earlierTimestamp) }),
    );

    render(<DailyChallengeButton />);
    const trigger = screen.getByRole("button", { name: /Daily DSA challenge/i });
    expect(trigger.getAttribute("aria-label")).toBe("Daily DSA challenge (solved earlier)");
    expect(screen.queryByText(/d streak/)).toBeNull();

    fireEvent.click(trigger);
    expect(screen.getByText("Solved earlier")).toBeTruthy();
    expect(screen.queryByText("Completed")).toBeNull();
    expect(screen.queryByText(/d streak/)).toBeNull();

    // Action button does not erase existing historical progress.
    const action = screen.getByRole("button", { name: "Already solved" }) as HTMLButtonElement;
    expect(action.disabled).toBe(true);
    fireEvent.click(action);

    const saved = JSON.parse(localStorage.getItem("dsa-sheet-progress-v1") || "{}");
    expect(saved[expected.problem.id]?.completed).toBe(true);
    expect(saved[expected.problem.id]?.completedAt).toBe(earlierTimestamp);
  });
});
