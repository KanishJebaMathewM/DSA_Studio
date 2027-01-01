export const FOCUS_MINUTES = [15, 25, 45] as const;
export const BREAK_MINUTES = [5, 10, 15] as const;
export const MIN_CUSTOM_FOCUS_MINUTES = 1;
export const MAX_CUSTOM_FOCUS_MINUTES = 120;

export type FocusMinutes = number;
export type BreakMinutes = (typeof BREAK_MINUTES)[number];
export type TimerMode = "focus" | "break";

export interface FocusTimerState {
  version: 1;
  mode: TimerMode;
  focusMinutes: FocusMinutes;
  breakMinutes: BreakMinutes;
  autoAdvance: boolean;
  notifyOnEnd: boolean;
  remainingMs: number;
  deadline: number | null;
}

export function isValidFocusMinutes(minutes: unknown): minutes is FocusMinutes {
  return (
    typeof minutes === "number" &&
    Number.isInteger(minutes) &&
    minutes >= MIN_CUSTOM_FOCUS_MINUTES &&
    minutes <= MAX_CUSTOM_FOCUS_MINUTES
  );
}

export function isValidBreakMinutes(minutes: unknown): minutes is BreakMinutes {
  return typeof minutes === "number" && BREAK_MINUTES.includes(minutes as BreakMinutes);
}

export function timerDuration(
  state: Pick<FocusTimerState, "mode" | "focusMinutes" | "breakMinutes">,
): number {
  return (state.mode === "focus" ? state.focusMinutes : state.breakMinutes) * 60_000;
}

export function nextTimerMode(mode: TimerMode): TimerMode {
  return mode === "focus" ? "break" : "focus";
}

export function newFocusTimer(
  mode: TimerMode = "focus",
  focusMinutes: FocusMinutes = 25,
  options: Partial<Pick<FocusTimerState, "breakMinutes" | "autoAdvance" | "notifyOnEnd">> = {},
): FocusTimerState {
  const safeFocus = isValidFocusMinutes(focusMinutes) ? focusMinutes : 25;
  const breakMinutes: BreakMinutes = isValidBreakMinutes(options.breakMinutes)
    ? options.breakMinutes
    : 5;
  const autoAdvance = Boolean(options.autoAdvance);
  const notifyOnEnd = Boolean(options.notifyOnEnd);

  return {
    version: 1,
    mode,
    focusMinutes: safeFocus,
    breakMinutes,
    autoAdvance,
    notifyOnEnd,
    remainingMs: timerDuration({ mode, focusMinutes: safeFocus, breakMinutes }),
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

export function advanceFocusTimer(state: FocusTimerState, now: number): FocusTimerState {
  const mode = nextTimerMode(state.mode);
  const duration = timerDuration({
    mode,
    focusMinutes: state.focusMinutes,
    breakMinutes: state.breakMinutes,
  });
  return {
    ...state,
    mode,
    remainingMs: duration,
    deadline: state.autoAdvance ? now + duration : null,
  };
}

export function parseFocusTimer(raw: string | null): FocusTimerState {
  try {
    const value = raw ? (JSON.parse(raw) as Partial<FocusTimerState> | null) : null;
    if (
      value?.version === 1 &&
      (value.mode === "focus" || value.mode === "break") &&
      isValidFocusMinutes(value.focusMinutes) &&
      typeof value.remainingMs === "number" &&
      Number.isFinite(value.remainingMs) &&
      value.remainingMs >= 0 &&
      (value.deadline === null ||
        (typeof value.deadline === "number" && Number.isFinite(value.deadline)))
    ) {
      const breakMinutes: BreakMinutes = isValidBreakMinutes(value.breakMinutes)
        ? value.breakMinutes
        : 5;
      const maxDuration = timerDuration({
        mode: value.mode,
        focusMinutes: value.focusMinutes,
        breakMinutes,
      });
      if (value.remainingMs <= maxDuration) {
        return {
          version: 1,
          mode: value.mode,
          focusMinutes: value.focusMinutes,
          breakMinutes,
          autoAdvance: value.autoAdvance === true,
          notifyOnEnd: value.notifyOnEnd === true,
          remainingMs: value.remainingMs,
          deadline: value.deadline,
        };
      }
    }
  } catch {
    return newFocusTimer();
  }
  return newFocusTimer();
}
