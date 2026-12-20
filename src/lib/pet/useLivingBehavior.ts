import { useEffect, useState } from "react";
import type { PetIdleQuirk, PetMood } from "@/lib/pet/pet-engine";

const IDLE_QUIRKS: readonly PetIdleQuirk[] = ["wave", "look-left", "look-right", "tilt", "smile"];

export function useLivingBehavior(
  mood: PetMood,
  active: boolean,
  rootRef: React.RefObject<SVGSVGElement | null>,
  forceReducedMotion = false,
) {
  const [blinkPhase, setBlinkPhase] = useState<"open" | "closed">("open");
  const [quirk, setQuirk] = useState<PetIdleQuirk>("none");
  const [isVisible, setIsVisible] = useState(true);
  const [isTabActive, setIsTabActive] = useState(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReducedMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibility = () => setIsTabActive(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [rootRef]);

  const reducedMotion = systemReducedMotion || forceReducedMotion;
  const canAnimate = active && isVisible && isTabActive && !reducedMotion;

  // Natural irregular blinking with occasional gentle double-blinks.
  useEffect(() => {
    if (!canAnimate || mood === "sleepy") {
      setBlinkPhase("open");
      return;
    }

    let timer: number | undefined;
    let cancelled = false;

    const scheduleBlink = (delayMs?: number) => {
      const wait = delayMs ?? 3000 + Math.random() * 4200;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setBlinkPhase("closed");
        const isDouble = Math.random() < 0.2;
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setBlinkPhase("open");
          if (isDouble) {
            timer = window.setTimeout(() => {
              if (cancelled) return;
              setBlinkPhase("closed");
              timer = window.setTimeout(() => {
                if (cancelled) return;
                setBlinkPhase("open");
                scheduleBlink();
              }, 125);
            }, 140);
          } else {
            scheduleBlink();
          }
        }, 140);
      }, wait);
    };

    scheduleBlink(1800 + Math.random() * 2200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canAnimate, mood]);

  // Restrained, infrequent idle micro-behaviors so companions feel gently alive.
  useEffect(() => {
    if (!canAnimate || (mood !== "idle" && mood !== "happy")) {
      setQuirk("none");
      return;
    }

    let timer: number | undefined;
    let cancelled = false;
    let previous: PetIdleQuirk = "none";

    const scheduleQuirk = () => {
      const wait = 9000 + Math.random() * 7500;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        const pool = IDLE_QUIRKS.filter((item) => item !== previous);
        const next = pool[Math.floor(Math.random() * pool.length)] ?? "tilt";
        previous = next;
        setQuirk(next);

        timer = window.setTimeout(() => {
          if (cancelled) return;
          setQuirk("none");
          scheduleQuirk();
        }, 1600);
      }, wait);
    };

    scheduleQuirk();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [canAnimate, mood]);

  return { blinkPhase, quirk, paused: !canAnimate || reducedMotion, reducedMotion };
}
