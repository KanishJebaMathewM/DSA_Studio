export const FOCUS_MINUTES = [15, 25, 45] as const;
export type FocusMinutes = (typeof FOCUS_MINUTES)[number];
export type TimerMode = "focus" | "break";

export interface FocusTimerState {
  version: 1;
  mode: TimerMode;
  focusMinutes: FocusMinutes;
  remainingMs: number;
  deadline: number | null;
}

export function timerDuration(state: Pick<FocusTimerState, "mode" | "focusMinutes">): number {
  return (state.mode === "focus" ? state.focusMinutes : 5) * 60_000;
}

export function newFocusTimer(
  mode: TimerMode = "focus",
  focusMinutes: FocusMinutes = 25,
): FocusTimerState {
  return {
    version: 1,
    mode,
    focusMinutes,
    remainingMs: timerDuration({ mode, focusMinutes }),
    deadline: null,
  };
}

export function remainingTime(state: FocusTimerState, now: number): number {
  return Math.max(
    0,
    Math.min(state.remainingMs, state.deadline === null ? state.remainingMs : state.deadline - now),
  );
}

export function pauseFocusTimer(state: FocusTimerState, now: number): FocusTimerState {
  return { ...state, remainingMs: remainingTime(state, now), deadline: null };
}

export function startFocusTimer(state: FocusTimerState, now: number): FocusTimerState {
  if (state.deadline !== null && remainingTime(state, now) > 0) return state;
  const remainingMs = remainingTime(state, now) || timerDuration(state);
  return { ...state, remainingMs, deadline: now + remainingMs };
}

export function parseFocusTimer(raw: string | null): FocusTimerState {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<FocusTimerState> | null) : null;
    if (
      value?.version === 1 &&
      (value.mode === "focus" || value.mode === "break") &&
      value.focusMinutes !== undefined &&
      FOCUS_MINUTES.includes(value.focusMinutes) &&
      typeof value.remainingMs === "number" &&
      Number.isFinite(value.remainingMs) &&
      value.remainingMs >= 0 &&
      value.remainingMs <= timerDuration({ mode: value.mode, focusMinutes: value.focusMinutes }) &&
      (value.deadline === null ||
        (typeof value.deadline === "number" && Number.isFinite(value.deadline)))
    ) {
      return {
        version: 1,
        mode: value.mode,
        focusMinutes: value.focusMinutes,
        remainingMs: value.remainingMs,
        deadline: value.deadline,
      };
    }
  } catch {
    return newFocusTimer();
  }
  return newFocusTimer();
}
