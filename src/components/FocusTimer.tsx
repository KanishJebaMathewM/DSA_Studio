import { twoDigits } from "@/lib/dates";
import { useEffect, useId, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  BREAK_MINUTES,
  FOCUS_MINUTES,
  MAX_CUSTOM_FOCUS_MINUTES,
  MIN_CUSTOM_FOCUS_MINUTES,
  advanceFocusTimer,
  isValidBreakMinutes,
  isValidFocusMinutes,
  newFocusTimer,
  parseFocusTimer,
  pauseFocusTimer,
  remainingTime,
  startFocusTimer,
  timerDuration,
  type FocusTimerState,
} from "@/lib/focus-timer";

export function FocusTimer({ owner }: { owner: string }) {
  const key = `dsa-studio:focus-timer:${owner}`;
  const labelId = useId();
  const autoAdvanceId = useId();
  const notifyId = useId();
  const customFocusId = useId();
  const customFocusErrorId = useId();

  const [timer, setTimer] = useState(() => {
    try {
      return parseFocusTimer(window.sessionStorage.getItem(key));
    } catch {
      return newFocusTimer();
    }
  });
  const [now, setNow] = useState(Date.now);
  const [storageError, setStorageError] = useState(false);
  const [notifyNote, setNotifyNote] = useState("");
  const [customInput, setCustomInput] = useState(() => String(timer.focusMinutes));
  const [showCustomInput, setShowCustomInput] = useState(
    () => !(FOCUS_MINUTES as readonly number[]).includes(timer.focusMinutes),
  );
  const [customFocusError, setCustomFocusError] = useState<string | null>(null);
  const [lastTransition, setLastTransition] = useState<string | null>(null);
  const notifiedDeadlineRef = useRef<number | null>(null);

  const time = remainingTime(timer, now);
  const finished = time === 0;
  const running = timer.deadline !== null && !finished;
  const seconds = Math.ceil(time / 1_000);
  const clock = `${Math.floor(seconds / 60)}:${twoDigits(seconds % 60)}`;
  const isPresetFocus = (FOCUS_MINUTES as readonly number[]).includes(timer.focusMinutes);
  const usingCustomFocus = showCustomInput || !isPresetFocus;
  const hasInvalidCustomFocus =
    timer.mode === "focus" && usingCustomFocus && customFocusError !== null;

  function save(next: FocusTimerState, updatedAt = Date.now()) {
    setTimer(next);
    setNow(updatedAt);
    try {
      window.sessionStorage.setItem(key, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  function sendPhaseNotification(completedMode: FocusTimerState["mode"]) {
    if (
      !timer.notifyOnEnd ||
      typeof window === "undefined" ||
      typeof window.Notification !== "function"
    ) {
      return;
    }
    if (Notification.permission !== "granted") return;
    try {
      const title =
        completedMode === "focus" ? "Focus interval complete" : "Break interval complete";
      const body = timer.autoAdvance
        ? completedMode === "focus"
          ? "Starting your break now."
          : "Starting your next focus interval now."
        : completedMode === "focus"
          ? "Ready for a break?"
          : "Ready to focus again?";
      new Notification(title, { body });
    } catch {
      setNotifyNote(
        "Could not display browser notification — status updates remain available here.",
      );
    }
  }

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [running]);

  useEffect(() => {
    if (!finished || timer.deadline === null) return;
    if (notifiedDeadlineRef.current === timer.deadline) return;
    notifiedDeadlineRef.current = timer.deadline;

    const completedMode = timer.mode;
    sendPhaseNotification(completedMode);

    if (timer.autoAdvance) {
      const updatedAt = Date.now();
      const next = advanceFocusTimer(timer, updatedAt);
      setLastTransition(
        completedMode === "focus"
          ? `Focus complete — break started (${next.breakMinutes} min).`
          : `Break complete — focus started (${next.focusMinutes} min).`,
      );
      save(next, updatedAt);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, timer.deadline, timer.mode, timer.autoAdvance, timer.notifyOnEnd]);

  function toggle() {
    if (!running && hasInvalidCustomFocus) return;
    setLastTransition(null);
    notifiedDeadlineRef.current = null;
    const updatedAt = Date.now();
    save(
      running ? pauseFocusTimer(timer, updatedAt) : startFocusTimer(timer, updatedAt),
      updatedAt,
    );
  }

  async function handleNotifyToggle(enabled: boolean) {
    setNotifyNote("");
    if (enabled) {
      if (typeof window === "undefined" || typeof window.Notification !== "function") {
        setNotifyNote("Browser notifications aren’t available in this browser.");
        save({ ...timer, notifyOnEnd: false });
        return;
      }
      if (Notification.permission === "default") {
        try {
          const result = await Notification.requestPermission();
          if (result !== "granted") {
            setNotifyNote("Notifications are blocked — status updates will still appear here.");
            save({ ...timer, notifyOnEnd: false });
            return;
          }
        } catch {
          setNotifyNote("Could not request notification permission.");
          save({ ...timer, notifyOnEnd: false });
          return;
        }
      } else if (Notification.permission === "denied") {
        setNotifyNote("Notifications are blocked — status updates will still appear here.");
        save({ ...timer, notifyOnEnd: false });
        return;
      }
    }
    save({ ...timer, notifyOnEnd: enabled });
  }

  function validateCustomFocus(rawValue: string): string | null {
    const trimmed = rawValue.trim();
    if (trimmed === "") {
      return `Enter a whole number between ${MIN_CUSTOM_FOCUS_MINUTES} and ${MAX_CUSTOM_FOCUS_MINUTES} minutes.`;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
      return `Enter a whole number between ${MIN_CUSTOM_FOCUS_MINUTES} and ${MAX_CUSTOM_FOCUS_MINUTES} minutes.`;
    }
    if (parsed < MIN_CUSTOM_FOCUS_MINUTES) {
      return `Focus duration must be at least ${MIN_CUSTOM_FOCUS_MINUTES} minute.`;
    }
    if (parsed > MAX_CUSTOM_FOCUS_MINUTES) {
      return `Focus duration cannot exceed ${MAX_CUSTOM_FOCUS_MINUTES} minutes.`;
    }
    return null;
  }

  function applyCustomFocus(rawValue: string) {
    setCustomInput(rawValue);
    const error = validateCustomFocus(rawValue);
    if (error) {
      setCustomFocusError(error);
      return;
    }
    const parsed = Number(rawValue.trim());
    if (!isValidFocusMinutes(parsed)) return;
    setCustomFocusError(null);
    setLastTransition(null);
    save(
      newFocusTimer("focus", parsed, {
        breakMinutes: timer.breakMinutes,
        autoAdvance: timer.autoAdvance,
        notifyOnEnd: timer.notifyOnEnd,
      }),
    );
  }

  return (
    <details className="rounded-xl border border-border/70 bg-card p-4 shadow-sm sm:px-6">
      <summary className="cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-ring">
        <span className="ml-1 inline-flex items-center gap-2 align-middle text-sm font-semibold">
          <Timer aria-hidden="true" className="size-4 text-primary" /> Focus timer
          {(running || finished) && (
            <span className="font-normal text-muted-foreground">
              {finished ? "Complete" : clock}
            </span>
          )}
        </span>
      </summary>
      <div className="mt-4 space-y-4 border-t border-border pt-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <p id={labelId} className="text-xs font-medium text-muted-foreground">
              {timer.mode === "focus" ? "Focus interval" : "Break interval"}
            </p>
            <p
              className="text-3xl font-semibold tracking-tight tabular-nums"
              role="timer"
              aria-labelledby={labelId}
              aria-live="off"
            >
              {clock}
            </p>
            {finished && (
              <p role="status" className="text-sm text-primary">
                {timer.mode === "focus" ? "Focus interval complete." : "Break complete."}
              </p>
            )}
            {!finished && lastTransition && (
              <p role="status" className="text-sm text-primary">
                {lastTransition}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Timer interval" className="flex flex-wrap gap-1">
              <Button
                type="button"
                size="sm"
                variant={timer.mode === "focus" ? "secondary" : "ghost"}
                aria-pressed={timer.mode === "focus"}
                disabled={running || timer.mode === "focus"}
                onClick={() => {
                  setLastTransition(null);
                  setCustomFocusError(usingCustomFocus ? validateCustomFocus(customInput) : null);
                  save(
                    newFocusTimer("focus", timer.focusMinutes, {
                      breakMinutes: timer.breakMinutes,
                      autoAdvance: timer.autoAdvance,
                      notifyOnEnd: timer.notifyOnEnd,
                    }),
                  );
                }}
              >
                Focus
              </Button>
              <Button
                type="button"
                size="sm"
                variant={timer.mode === "break" ? "secondary" : "ghost"}
                aria-pressed={timer.mode === "break"}
                disabled={running || timer.mode === "break"}
                onClick={() => {
                  setLastTransition(null);
                  setCustomFocusError(null);
                  save(
                    newFocusTimer("break", timer.focusMinutes, {
                      breakMinutes: timer.breakMinutes,
                      autoAdvance: timer.autoAdvance,
                      notifyOnEnd: timer.notifyOnEnd,
                    }),
                  );
                }}
              >
                Break
              </Button>
            </div>
            {timer.mode === "focus" ? (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Focus duration"
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  value={usingCustomFocus ? "custom" : String(timer.focusMinutes)}
                  disabled={running}
                  onChange={(event) => {
                    if (event.target.value === "custom") {
                      setShowCustomInput(true);
                      setCustomInput(String(timer.focusMinutes));
                      setCustomFocusError(null);
                      return;
                    }
                    const duration = Number(event.target.value);
                    if (isValidFocusMinutes(duration)) {
                      setShowCustomInput(false);
                      setCustomInput(String(duration));
                      setCustomFocusError(null);
                      setLastTransition(null);
                      save(
                        newFocusTimer("focus", duration, {
                          breakMinutes: timer.breakMinutes,
                          autoAdvance: timer.autoAdvance,
                          notifyOnEnd: timer.notifyOnEnd,
                        }),
                      );
                    }
                  }}
                >
                  {FOCUS_MINUTES.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes} min
                    </option>
                  ))}
                  <option value="custom">Custom…</option>
                </select>
                {usingCustomFocus && (
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor={customFocusId} className="sr-only">
                      Custom focus minutes
                    </Label>
                    <input
                      id={customFocusId}
                      type="number"
                      min={MIN_CUSTOM_FOCUS_MINUTES}
                      max={MAX_CUSTOM_FOCUS_MINUTES}
                      step={1}
                      aria-label="Custom focus minutes"
                      aria-invalid={customFocusError ? true : undefined}
                      aria-describedby={customFocusError ? customFocusErrorId : undefined}
                      disabled={running}
                      value={customInput}
                      onChange={(event) => applyCustomFocus(event.target.value)}
                      className="h-8 w-16 rounded-md border border-input bg-background px-2 text-xs tabular-nums aria-[invalid=true]:border-destructive"
                    />
                    <span className="text-xs text-muted-foreground">min</span>
                  </div>
                )}
              </div>
            ) : (
              <select
                aria-label="Break duration"
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                value={timer.breakMinutes}
                disabled={running}
                onChange={(event) => {
                  const duration = Number(event.target.value);
                  if (isValidBreakMinutes(duration)) {
                    setLastTransition(null);
                    save(
                      newFocusTimer("break", timer.focusMinutes, {
                        breakMinutes: duration,
                        autoAdvance: timer.autoAdvance,
                        notifyOnEnd: timer.notifyOnEnd,
                      }),
                    );
                  }
                }}
              >
                {BREAK_MINUTES.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} min
                  </option>
                ))}
              </select>
            )}
            <Button
              type="button"
              size="sm"
              disabled={!running && hasInvalidCustomFocus}
              onClick={toggle}
            >
              {running ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
              {running
                ? "Pause timer"
                : !finished && time < timerDuration(timer)
                  ? "Resume timer"
                  : "Start timer"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!running && time === timerDuration(timer)}
              onClick={() => {
                setLastTransition(null);
                setCustomFocusError(null);
                setCustomInput(String(timer.focusMinutes));
                notifiedDeadlineRef.current = null;
                save(
                  newFocusTimer(timer.mode, timer.focusMinutes, {
                    breakMinutes: timer.breakMinutes,
                    autoAdvance: timer.autoAdvance,
                    notifyOnEnd: timer.notifyOnEnd,
                  }),
                );
              }}
            >
              <RotateCcw aria-hidden="true" /> Reset timer
            </Button>
          </div>
        </div>
        {hasInvalidCustomFocus && (
          <p id={customFocusErrorId} role="alert" className="text-xs text-destructive">
            {customFocusError}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/60 pt-3">
          <div className="flex items-center gap-2">
            <Switch
              id={autoAdvanceId}
              checked={timer.autoAdvance}
              onCheckedChange={(checked) => save({ ...timer, autoAdvance: checked })}
            />
            <Label htmlFor={autoAdvanceId} className="cursor-pointer text-xs font-medium">
              Auto-start next phase
            </Label>
          </div>
          <div className="flex items-center gap-2">
            <Switch
              id={notifyId}
              checked={timer.notifyOnEnd}
              onCheckedChange={(checked) => void handleNotifyToggle(checked)}
            />
            <Label htmlFor={notifyId} className="cursor-pointer text-xs font-medium">
              Notify when phase ends
            </Label>
          </div>
        </div>
        {notifyNote && (
          <p role="status" className="text-xs text-muted-foreground">
            {notifyNote}
          </p>
        )}
      </div>
      {storageError && (
        <p role="alert" className="mt-3 text-xs text-destructive">
          This browser couldn’t save the timer for a refresh.
        </p>
      )}
    </details>
  );
}
