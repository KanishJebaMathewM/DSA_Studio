import { useCallback, useEffect, useRef, useState } from "react";
import { SESSION_SLEEP_MS, SESSION_SLEEPY_MS } from "./pet-interactions";

export type SessionSleepPhase = "awake" | "sleepy" | "sleeping";

interface UsePetSessionSleepOptions {
  enabled: boolean;
  onSleepEnter?: () => void;
  onWake?: () => void;
}

/**
 * Lightweight, event-driven session inactivity tracker for natural sleep & wake-up.
 * Uses a single scheduled timeout per phase transition (zero polling loops),
 * pauses while the tab is hidden, and avoids spurious wake/sleep loops on tab switches.
 */
export function usePetSessionSleep({ enabled, onSleepEnter, onWake }: UsePetSessionSleepOptions) {
  const [phase, setPhase] = useState<SessionSleepPhase>("awake");
  const lastActivityRef = useRef(Date.now());
  const timerRef = useRef<number | undefined>(undefined);
  const phaseRef = useRef<SessionSleepPhase>("awake");
  const onSleepEnterRef = useRef(onSleepEnter);
  const onWakeRef = useRef(onWake);

  phaseRef.current = phase;
  onSleepEnterRef.current = onSleepEnter;
  onWakeRef.current = onWake;

  const clearTimer = useCallback(() => {
    window.clearTimeout(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const scheduleFromNow = useCallback(() => {
    clearTimer();
    if (!enabled || (typeof document !== "undefined" && document.hidden)) return;

    const elapsed = Math.max(0, Date.now() - lastActivityRef.current);
    if (elapsed >= SESSION_SLEEP_MS) {
      if (phaseRef.current !== "sleeping") {
        phaseRef.current = "sleeping";
        setPhase("sleeping");
        onSleepEnterRef.current?.();
      }
      return;
    }

    if (elapsed >= SESSION_SLEEPY_MS) {
      if (phaseRef.current !== "sleepy") {
        phaseRef.current = "sleepy";
        setPhase("sleepy");
      }
      timerRef.current = window.setTimeout(() => {
        if (typeof document !== "undefined" && document.hidden) return;
        phaseRef.current = "sleeping";
        setPhase("sleeping");
        onSleepEnterRef.current?.();
      }, SESSION_SLEEP_MS - elapsed);
      return;
    }

    if (phaseRef.current !== "awake") {
      phaseRef.current = "awake";
      setPhase("awake");
    }
    timerRef.current = window.setTimeout(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      phaseRef.current = "sleepy";
      setPhase("sleepy");
      scheduleFromNow();
    }, SESSION_SLEEPY_MS - elapsed);
  }, [clearTimer, enabled]);

  const wake = useCallback(
    (notify = true) => {
      const wasSleeping = phaseRef.current === "sleeping" || phaseRef.current === "sleepy";
      lastActivityRef.current = Date.now();
      if (wasSleeping) {
        phaseRef.current = "awake";
        setPhase("awake");
        if (notify) onWakeRef.current?.();
      }
      scheduleFromNow();
    },
    [scheduleFromNow],
  );

  useEffect(() => {
    if (!enabled) {
      clearTimer();
      phaseRef.current = "awake";
      setPhase("awake");
      return;
    }

    let throttleAt = 0;
    const onUserActivity = () => {
      const now = Date.now();
      if (now - throttleAt < 1000) return;
      throttleAt = now;
      const wasSleeping = phaseRef.current === "sleeping";
      const wasSleepy = phaseRef.current === "sleepy";
      lastActivityRef.current = now;
      if (wasSleeping) {
        phaseRef.current = "awake";
        setPhase("awake");
        onWakeRef.current?.();
      } else if (wasSleepy) {
        phaseRef.current = "awake";
        setPhase("awake");
      }
      scheduleFromNow();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimer();
        return;
      }
      // Do not falsely wake or re-trigger sleep when simply switching tabs.
      if (phaseRef.current === "awake") {
        scheduleFromNow();
      }
    };

    lastActivityRef.current = Date.now();
    scheduleFromNow();

    window.addEventListener("pointerdown", onUserActivity, { passive: true });
    window.addEventListener("keydown", onUserActivity, { passive: true });
    window.addEventListener("scroll", onUserActivity, { passive: true });
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      clearTimer();
      window.removeEventListener("pointerdown", onUserActivity);
      window.removeEventListener("keydown", onUserActivity);
      window.removeEventListener("scroll", onUserActivity);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [clearTimer, enabled, scheduleFromNow]);

  return { sessionSleepPhase: phase, wake };
}
