import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FocusTimer } from "@/components/FocusTimer";
import {
  advanceFocusTimer,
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
  vi.unstubAllGlobals();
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

  it("migrates legacy v1 saved timers with safe Pomodoro defaults", () => {
    const legacy = JSON.stringify({
      version: 1,
      mode: "focus",
      focusMinutes: 45,
      remainingMs: 1_200_000,
      deadline: null,
    });
    expect(parseFocusTimer(legacy)).toEqual({
      version: 1,
      mode: "focus",
      focusMinutes: 45,
      breakMinutes: 5,
      autoAdvance: false,
      notifyOnEnd: false,
      remainingMs: 1_200_000,
      deadline: null,
    });
  });

  it("keeps running when Study is remounted during a break and announces when the interval ends", () => {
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

  it("supports configurable break duration and custom focus duration across remounts", () => {
    const timer = render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));

    // Custom focus duration (37 minutes)
    fireEvent.change(screen.getByLabelText("Focus duration"), { target: { value: "custom" } });
    fireEvent.change(screen.getByLabelText("Custom focus minutes"), { target: { value: "37" } });
    expect(screen.getByRole("timer").textContent).toBe("37:00");

    // Configurable break duration (10 minutes)
    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    fireEvent.change(screen.getByLabelText("Break duration"), { target: { value: "10" } });
    expect(screen.getByRole("timer").textContent).toBe("10:00");

    // Toggle auto-start next phase
    fireEvent.click(screen.getByRole("switch", { name: "Auto-start next phase" }));

    timer.unmount();
    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    expect(screen.getByRole("timer").textContent).toBe("10:00");
    expect((screen.getByLabelText("Break duration") as HTMLSelectElement).value).toBe("10");
    expect(
      screen.getByRole("switch", { name: "Auto-start next phase" }).getAttribute("aria-checked"),
    ).toBe("true");

    // Switching back to focus restores the saved custom 37-minute focus duration.
    fireEvent.click(screen.getByRole("button", { name: "Focus", exact: true }));
    expect(screen.getByRole("timer").textContent).toBe("37:00");
    expect((screen.getByLabelText("Custom focus minutes") as HTMLInputElement).value).toBe("37");
  });

  it("auto-advances to the next phase when enabled", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    const focus = startFocusTimer(
      newFocusTimer("focus", 15, { breakMinutes: 10, autoAdvance: true }),
      Date.now(),
    );
    const transitioned = advanceFocusTimer(focus, Date.now() + 15 * 60_000);
    expect(transitioned.mode).toBe("break");
    expect(transitioned.remainingMs).toBe(10 * 60_000);
    expect(transitioned.deadline).toBe(Date.now() + 25 * 60_000);

    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    fireEvent.click(screen.getByRole("switch", { name: "Auto-start next phase" }));
    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    fireEvent.change(screen.getByLabelText("Break duration"), { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Start timer" }));

    act(() => vi.advanceTimersByTime(5 * 60_000 + 300));
    expect(screen.getByText("Focus interval")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Break complete — focus started");
  });

  it("sends a browser notification when enabled and permitted", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    const notifySpy = vi.fn();
    const requestPermission = vi.fn(async () => "granted" as NotificationPermission);
    class MockNotification {
      static permission: NotificationPermission = "default";
      static requestPermission = requestPermission;
      constructor(title: string, options?: NotificationOptions) {
        notifySpy(title, options);
      }
    }
    vi.stubGlobal("Notification", MockNotification);

    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Notify when phase ends" }));
    });
    expect(requestPermission).toHaveBeenCalledTimes(1);
    MockNotification.permission = "granted";

    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Start timer" }));
    act(() => vi.advanceTimersByTime(5 * 60_000 + 300));
    expect(notifySpy).toHaveBeenCalledWith("Break interval complete", {
      body: "Ready to focus again?",
    });
  });

  it("degrades gracefully when Notification API is unavailable", async () => {
    vi.stubGlobal("Notification", undefined);
    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Notify when phase ends" }));
    });
    expect(
      screen.getByRole("switch", { name: "Notify when phase ends" }).getAttribute("aria-checked"),
    ).toBe("false");
    expect(screen.getByRole("status").textContent).toContain("aren’t available");
  });

  it("validates custom focus duration boundaries and blocks starting with invalid input", () => {
    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    fireEvent.change(screen.getByLabelText("Focus duration"), { target: { value: "custom" } });

    const input = screen.getByLabelText("Custom focus minutes") as HTMLInputElement;
    const startButton = screen.getByRole("button", { name: "Start timer" }) as HTMLButtonElement;

    // Valid lower and upper boundaries.
    fireEvent.change(input, { target: { value: "1" } });
    expect(screen.getByRole("timer").textContent).toBe("1:00");
    expect(startButton.disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();

    fireEvent.change(input, { target: { value: "120" } });
    expect(screen.getByRole("timer").textContent).toBe("120:00");
    expect(startButton.disabled).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();

    // Invalid values show accessible error, keep last valid state (120:00), and block starting.
    for (const [invalidValue, expectedText] of [
      ["", "whole number between 1 and 120"],
      ["12.5", "whole number between 1 and 120"],
      ["0", "at least 1 minute"],
      ["121", "cannot exceed 120 minutes"],
    ] as const) {
      fireEvent.change(input, { target: { value: invalidValue } });
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(input.getAttribute("aria-describedby")).toBeTruthy();
      expect(screen.getByRole("alert").textContent).toContain(expectedText);
      expect(screen.getByRole("timer").textContent).toBe("120:00");
      expect(startButton.disabled).toBe(true);
    }

    // Restoring a valid value clears the error and re-enables starting.
    fireEvent.change(input, { target: { value: "30" } });
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("timer").textContent).toBe("30:00");
    expect(startButton.disabled).toBe(false);
  });

  it("revalidates an invalid custom draft after switching to Break and back to Focus", () => {
    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    fireEvent.change(screen.getByLabelText("Focus duration"), { target: { value: "custom" } });

    const input = screen.getByLabelText("Custom focus minutes") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "121" } });
    expect(screen.getByRole("alert").textContent).toContain("cannot exceed 120 minutes");
    expect(
      (screen.getByRole("button", { name: "Start timer" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // Switch to Break: Break timer can still start normally.
    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Start timer" }) as HTMLButtonElement).disabled,
    ).toBe(false);

    // Switch back to Focus: invalid draft is preserved, error returns, and Start stays disabled.
    fireEvent.click(screen.getByRole("button", { name: "Focus", exact: true }));
    const restoredInput = screen.getByLabelText("Custom focus minutes") as HTMLInputElement;
    expect(restoredInput.value).toBe("121");
    expect(restoredInput.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toContain("cannot exceed 120 minutes");
    expect(
      (screen.getByRole("button", { name: "Start timer" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    // Fixing the draft clears the error and re-enables Start.
    fireEvent.change(restoredInput, { target: { value: "40" } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Start timer" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("shows a status message and still completes when constructing Notification throws", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-08T12:00:00Z"));
    class ThrowingNotification {
      static permission: NotificationPermission = "granted";
      static requestPermission = vi.fn(async () => "granted" as NotificationPermission);
      constructor() {
        throw new Error("Notification blocked by OS");
      }
    }
    vi.stubGlobal("Notification", ThrowingNotification);

    render(<FocusTimer owner="guest" />);
    fireEvent.click(screen.getByText("Focus timer"));
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: "Notify when phase ends" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Break", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Start timer" }));

    act(() => vi.advanceTimersByTime(5 * 60_000 + 300));
    const statuses = screen.getAllByRole("status").map((el) => el.textContent);
    expect(statuses.some((text) => text?.includes("Break complete."))).toBe(true);
    expect(statuses.some((text) => text?.includes("Could not display browser notification"))).toBe(
      true,
    );
  });
});
