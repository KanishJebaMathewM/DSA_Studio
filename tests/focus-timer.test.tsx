import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FocusTimer } from "@/components/FocusTimer";
import {
  newFocusTimer,
  parseFocusTimer,
  pauseFocusTimer,
  remainingTime,
  startFocusTimer,
} from "@/lib/focus-timer";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.useRealTimers();
});

describe("study focus timer", () => {
  it("resumes against a deadline, preserves time when paused and ignores invalid storage", () => {
    const started = startFocusTimer(newFocusTimer("break"), 100_000);
    expect(remainingTime(started, 160_000)).toBe(240_000);
    const paused = pauseFocusTimer(started, 160_000);
    expect(remainingTime(paused, 900_000)).toBe(240_000);
    expect(remainingTime(startFocusTimer(paused, 900_000), 910_000)).toBe(230_000);
    expect(remainingTime(started, 900_000)).toBe(0);
    expect(
      parseFocusTimer(
        '{"version":1,"mode":"break","focusMinutes":25,"remainingMs":800000,"deadline":null}',
      ),
    ).toEqual(newFocusTimer());
  });

  it("keeps running when Study is remounted and announces when the interval ends", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    const timer = render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Start timer" }));
    timer.unmount();

    vi.setSystemTime(new Date("2026-12-08T12:04:58Z"));
    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    expect(screen.getByRole("timer").textContent).toBe("0:02");
    act(() => vi.advanceTimersByTime(2400));
    expect(screen.getByRole("status").textContent).toBe("Break complete.");
  });
});
