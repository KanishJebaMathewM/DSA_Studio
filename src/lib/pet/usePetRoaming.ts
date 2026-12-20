import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PetMood } from "./pet-engine";
import { useCompanionContext } from "./companion-context";
import type { CompanionAnimationPersonality } from "./companion-customization";
import { DEFAULT_COMPANION_ID, type CompanionId } from "./companion-registry";
import {
  chooseNextRoamingStep,
  clampRoamPoint,
  computeHomeRoamBounds,
  computeViewportBounds,
  DEFAULT_NORMALIZED_HOME,
  DRAG_THRESHOLD_PX,
  getMoodRoamingProfile,
  getMovementStorageKey,
  getPositionStorageKey,
  isDefaultHome,
  normalizedHomeToPoint,
  parseNormalizedHome,
  parsePetMovementMode,
  pointToNormalizedHome,
  type NormalizedHome,
  type PetFacing,
  type PetLookDirection,
  type PetMotionAction,
  type PetMovementMode,
  type RoamPoint,
  type RoamRect,
  type RoamViewport,
} from "./pet-movement";

interface UsePetRoamingOptions {
  owner: string;
  companionId?: CompanionId;
  animationPersonality?: CompanionAnimationPersonality;
  mood: PetMood;
  panelOpen: boolean;
  isHovered: boolean;
  isFocused: boolean;
  interactionPaused?: boolean;
  moverRef: React.RefObject<HTMLDivElement | null>;
}

interface ActiveDrag {
  pointerId: number;
  startX: number;
  startY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  active: boolean;
}

export interface PetRoamingState {
  mode: PetMovementMode;
  effectiveMode: PetMovementMode;
  reducedMotion: boolean;
  motion: PetMotionAction;
  facing: PetFacing;
  lookDirection: PetLookDirection;
  walkCycleMs: number;
  paused: boolean;
  isDragging: boolean;
  isAtDefaultHome: boolean;
  anchorPoint: RoamPoint;
  setMode: (next: PetMovementMode) => void;
  resetPosition: () => void;
  consumeSuppressedClick: () => boolean;
  dragHandlers: {
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerMove: (event: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerUp: (event: React.PointerEvent<HTMLButtonElement>) => void;
    onPointerCancel: (event: React.PointerEvent<HTMLButtonElement>) => void;
  };
}

function readStoredMode(owner: string): PetMovementMode {
  if (typeof window === "undefined") return "static";
  try {
    return parsePetMovementMode(window.localStorage.getItem(getMovementStorageKey(owner)));
  } catch {
    return "static";
  }
}

function writeStoredMode(owner: string, mode: PetMovementMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getMovementStorageKey(owner), mode);
  } catch {
    // Storage may be full or blocked.
  }
}

function readStoredHome(owner: string): NormalizedHome {
  if (typeof window === "undefined") return DEFAULT_NORMALIZED_HOME;
  try {
    return (
      parseNormalizedHome(window.localStorage.getItem(getPositionStorageKey(owner))) ??
      DEFAULT_NORMALIZED_HOME
    );
  } catch {
    return DEFAULT_NORMALIZED_HOME;
  }
}

function writeStoredHome(owner: string, home: NormalizedHome | null): void {
  if (typeof window === "undefined") return;
  try {
    const key = getPositionStorageKey(owner);
    if (home === null || isDefaultHome(home)) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(home));
    }
  } catch {
    // Storage may be full or blocked.
  }
}

export function readPetViewport(): RoamViewport {
  if (typeof window === "undefined") {
    return { width: 1440, height: 900, petSize: 82, marginX: 14, marginY: 12 };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isMobile = width < 640;
  return {
    width,
    height,
    petSize: isMobile ? 72 : 82,
    marginX: isMobile ? 10 : 14,
    marginY: isMobile ? 10 : 12,
  };
}

function readObstacles(): {
  sidebarRight: number;
  obstacles: RoamRect[];
  breakReminderHeight: number;
} {
  if (typeof document === "undefined") {
    return { sidebarRight: 0, obstacles: [], breakReminderHeight: 0 };
  }
  const width = window.innerWidth;
  let sidebarRight = 0;
  const sidebar = document.querySelector('[data-sidebar="sidebar"]');
  if (sidebar && width >= 768) {
    const rect = sidebar.getBoundingClientRect();
    if (rect.width > 0 && rect.left < 60) {
      sidebarRight = rect.right;
    }
  }

  let breakReminderHeight = 0;
  const reminder = document.querySelector('[aria-label="Break reminder"]');
  if (reminder) {
    const r = reminder.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      breakReminderHeight = Math.ceil(window.innerHeight - r.top);
    }
  }

  const obstacles: RoamRect[] = [];
  for (const el of document.querySelectorAll(
    '[role="dialog"], [role="alertdialog"], [aria-label="Break reminder"]',
  )) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      obstacles.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
    }
  }

  return { sidebarRight, obstacles, breakReminderHeight };
}

function readCurrentTransformPoint(el: HTMLDivElement | null, fallback: RoamPoint): RoamPoint {
  if (!el || typeof window === "undefined") return fallback;
  const computed = window.getComputedStyle(el).transform;
  if (!computed || computed === "none") return fallback;

  const matrixMatch = /matrix(3d)?\(([^)]+)\)/.exec(computed);
  if (!matrixMatch) return fallback;
  const values = matrixMatch[2].split(",").map((part) => Number.parseFloat(part.trim()));
  if (matrixMatch[1] === "3d" && values.length >= 14) {
    return {
      x: Number.isFinite(values[12]) ? values[12] : fallback.x,
      y: Number.isFinite(values[13]) ? values[13] : fallback.y,
    };
  }
  if (values.length >= 6) {
    return {
      x: Number.isFinite(values[4]) ? values[4] : fallback.x,
      y: Number.isFinite(values[5]) ? values[5] : fallback.y,
    };
  }
  return fallback;
}

function applyTransform(el: HTMLDivElement | null, point: RoamPoint, transition: string): void {
  if (!el) return;
  el.style.transition = transition;
  el.style.transform = `translate3d(${point.x}px, ${point.y}px, 0px)`;
}

function resolveHomePoint(home: NormalizedHome): RoamPoint {
  const viewport = readPetViewport();
  const base = normalizedHomeToPoint(home, viewport);
  if (!isDefaultHome(home)) return base;

  // Dodge the MiniGames break reminder gracefully when sitting at the default bottom-right spot.
  const { breakReminderHeight } = readObstacles();
  if (breakReminderHeight > 0) {
    const bounds = computeViewportBounds(viewport);
    return clampRoamPoint(
      { x: base.x, y: viewport.height - breakReminderHeight - viewport.petSize - 14 },
      bounds,
    );
  }
  return base;
}

export function usePetRoaming({
  owner,
  companionId = DEFAULT_COMPANION_ID,
  animationPersonality,
  mood,
  panelOpen,
  isHovered,
  isFocused,
  interactionPaused = false,
  moverRef,
}: UsePetRoamingOptions): PetRoamingState {
  const companionCtx = useCompanionContext();
  const [localMode, setLocalModeState] = useState<PetMovementMode>(() => readStoredMode(owner));
  const [home, setHomeState] = useState<NormalizedHome>(() => readStoredHome(owner));
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [isTabActive, setIsTabActive] = useState(() =>
    typeof document === "undefined" ? true : !document.hidden,
  );
  const [motion, setMotion] = useState<PetMotionAction>("idle");
  const [facing, setFacing] = useState<PetFacing>("right");
  const [lookDirection, setLookDirection] = useState<PetLookDirection>("center");
  const [walkCycleMs, setWalkCycleMs] = useState(1040);
  const [isDragging, setIsDragging] = useState(false);
  const [anchorPoint, setAnchorPoint] = useState<RoamPoint>(() => resolveHomePoint(home));

  const mode = companionCtx ? companionCtx.movementMode : localMode;
  const reducedMotion = companionCtx ? companionCtx.effectiveReducedMotion : systemReducedMotion;
  const resetNonce = companionCtx?.resetPositionNonce ?? 0;

  const homeRef = useRef<NormalizedHome>(home);
  const positionRef = useRef<RoamPoint>(anchorPoint);
  const facingRef = useRef<PetFacing>("right");
  const actionRef = useRef<PetMotionAction>("idle");
  const stepTimerRef = useRef<number | undefined>(undefined);
  const dragRef = useRef<ActiveDrag | null>(null);
  const suppressClickRef = useRef(false);
  const resetSuppressTimerRef = useRef<number | undefined>(undefined);
  const handledResetNonceRef = useRef(resetNonce);

  homeRef.current = home;

  // Sync position immediately before paint on mount so Byte never jumps from (0, 0).
  useLayoutEffect(() => {
    const point = resolveHomePoint(homeRef.current);
    positionRef.current = point;
    setAnchorPoint(point);
    applyTransform(moverRef.current, point, "none");
  }, [moverRef]);

  // Reload per-owner mode & home position when account switches.
  useEffect(() => {
    const nextMode = readStoredMode(owner);
    const nextHome = readStoredHome(owner);
    const point = resolveHomePoint(nextHome);

    setLocalModeState(nextMode);
    setHomeState(nextHome);
    homeRef.current = nextHome;
    positionRef.current = point;
    facingRef.current = "right";
    actionRef.current = "idle";
    setAnchorPoint(point);
    setFacing("right");
    setMotion("idle");
    setLookDirection("center");
    applyTransform(moverRef.current, point, "none");
  }, [owner, moverRef]);

  // Listen to prefers-reduced-motion dynamically when mounted standalone without CompanionProvider.
  useEffect(() => {
    if (companionCtx) return;
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReducedMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, [companionCtx]);

  // Pause roaming when tab is hidden.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVisibility = () => setIsTabActive(!document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // Watch DOM mounts so default-corner companions automatically yield to the Break Reminder.
  useEffect(() => {
    if (typeof MutationObserver === "undefined" || typeof document === "undefined") return;
    const touchesReminder = (nodes: NodeList): boolean => {
      for (const node of nodes) {
        if (
          node instanceof Element &&
          (node.matches('[aria-label="Break reminder"]') ||
            node.querySelector('[aria-label="Break reminder"]'))
        ) {
          return true;
        }
      }
      return false;
    };
    const observer = new MutationObserver((mutations) => {
      if (dragRef.current?.active || !isDefaultHome(homeRef.current)) return;
      const relevant = mutations.some(
        (m) => touchesReminder(m.addedNodes) || touchesReminder(m.removedNodes),
      );
      if (!relevant) return;
      const resolved = resolveHomePoint(homeRef.current);
      if (resolved.y !== positionRef.current.y && actionRef.current !== "walking") {
        positionRef.current = resolved;
        setAnchorPoint(resolved);
        applyTransform(
          moverRef.current,
          resolved,
          reducedMotion ? "none" : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
        );
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [moverRef, reducedMotion]);

  // Clean up timers on unmount.
  useEffect(() => {
    return () => {
      window.clearTimeout(stepTimerRef.current);
      window.clearTimeout(resetSuppressTimerRef.current);
    };
  }, []);

  // Responsive viewport clamp on resize (desktop <-> tablet <-> mobile).
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => {
      if (dragRef.current?.active) return;
      const viewport = readPetViewport();
      const bounds = computeViewportBounds(viewport);
      const next =
        mode === "static"
          ? resolveHomePoint(homeRef.current)
          : clampRoamPoint(
              readCurrentTransformPoint(moverRef.current, positionRef.current),
              bounds,
            );
      positionRef.current = next;
      setAnchorPoint(next);
      applyTransform(moverRef.current, next, "transform 240ms ease-out");
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [mode, moverRef]);

  const setMode = useCallback(
    (next: PetMovementMode) => {
      if (companionCtx) {
        companionCtx.setMovementMode(next);
      } else {
        setLocalModeState(next);
        writeStoredMode(owner, next);
      }
      window.clearTimeout(stepTimerRef.current);

      if (next === "static") {
        const homePoint = resolveHomePoint(homeRef.current);
        positionRef.current = homePoint;
        facingRef.current = "right";
        actionRef.current = "idle";
        setAnchorPoint(homePoint);
        setFacing("right");
        setMotion("idle");
        setLookDirection("center");
        applyTransform(
          moverRef.current,
          homePoint,
          reducedMotion ? "none" : "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)",
        );
      } else {
        actionRef.current = "idle";
      }
    },
    [companionCtx, owner, moverRef, reducedMotion],
  );

  const resetPosition = useCallback(() => {
    window.clearTimeout(stepTimerRef.current);
    setHomeState(DEFAULT_NORMALIZED_HOME);
    homeRef.current = DEFAULT_NORMALIZED_HOME;
    writeStoredHome(owner, null);
    companionCtx?.notifyPositionDefaultChange(true);

    const homePoint = resolveHomePoint(DEFAULT_NORMALIZED_HOME);
    positionRef.current = homePoint;
    facingRef.current = "right";
    actionRef.current = "idle";
    setAnchorPoint(homePoint);
    setFacing("right");
    setMotion("idle");
    setLookDirection("center");
    applyTransform(
      moverRef.current,
      homePoint,
      reducedMotion ? "none" : "transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
    );
  }, [owner, moverRef, reducedMotion, companionCtx]);

  // Honor position reset triggered externally from the Experience Settings page.
  useEffect(() => {
    if (handledResetNonceRef.current === resetNonce) return;
    handledResetNonceRef.current = resetNonce;
    resetPosition();
  }, [resetNonce, resetPosition]);

  const consumeSuppressedClick = useCallback(() => {
    if (!suppressClickRef.current) return false;
    suppressClickRef.current = false;
    return true;
  }, []);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const el = moverRef.current;
      if (!el) return;

      const current = readCurrentTransformPoint(el, positionRef.current);
      positionRef.current = current;
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        grabOffsetX: event.clientX - current.x,
        grabOffsetY: event.clientY - current.y,
        active: false,
      };
      // Capture immediately on pointerdown so fast drags never escape the button before threshold.
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic events in some test runners may not support capture.
      }
    },
    [moverRef],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      if (!drag.active) {
        const moved = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
        if (moved < DRAG_THRESHOLD_PX) return;

        drag.active = true;
        suppressClickRef.current = true;
        window.clearTimeout(stepTimerRef.current);
        window.getSelection?.()?.removeAllRanges();
        setIsDragging(true);
        setMotion("idle");
        setLookDirection("center");
      }

      const viewport = readPetViewport();
      const bounds = computeViewportBounds(viewport);
      const next = clampRoamPoint(
        {
          x: event.clientX - drag.grabOffsetX,
          y: event.clientY - drag.grabOffsetY,
        },
        bounds,
      );
      positionRef.current = next;
      applyTransform(moverRef.current, next, "none");
    },
    [moverRef],
  );

  const finishDrag = useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;

      try {
        if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture release errors on already-detached pointers.
      }

      if (!drag.active) return;

      const viewport = readPetViewport();
      const finalPoint = clampRoamPoint(positionRef.current, computeViewportBounds(viewport));
      const normalized = pointToNormalizedHome(finalPoint, viewport);

      positionRef.current = finalPoint;
      homeRef.current = normalized;
      actionRef.current = "idle";
      setHomeState(normalized);
      setAnchorPoint(finalPoint);
      setIsDragging(false);
      writeStoredHome(owner, normalized);
      companionCtx?.notifyPositionDefaultChange(isDefaultHome(normalized));
      applyTransform(moverRef.current, finalPoint, "none");

      window.clearTimeout(resetSuppressTimerRef.current);
      resetSuppressTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    },
    [owner, moverRef, companionCtx],
  );

  const effectiveMode: PetMovementMode = reducedMotion ? "static" : mode;
  const moodProfile = getMoodRoamingProfile(mood, companionId, animationPersonality);
  const paused =
    effectiveMode === "roaming" &&
    (isDragging ||
      panelOpen ||
      isHovered ||
      isFocused ||
      interactionPaused ||
      !isTabActive ||
      !moodProfile.canRoam);

  // Sync anchorPoint when opening the panel so the panel opens right beside Byte's current spot.
  useEffect(() => {
    if (!panelOpen) return;
    const current = readCurrentTransformPoint(moverRef.current, positionRef.current);
    positionRef.current = current;
    setAnchorPoint(current);
  }, [panelOpen, moverRef]);

  // Deliberate roaming state machine loop.
  useEffect(() => {
    if (isDragging) {
      window.clearTimeout(stepTimerRef.current);
      return;
    }

    if (effectiveMode === "static") {
      window.clearTimeout(stepTimerRef.current);
      const homePoint = resolveHomePoint(homeRef.current);
      positionRef.current = homePoint;
      actionRef.current = "idle";
      setMotion("idle");
      setLookDirection("center");
      setFacing("right");
      setAnchorPoint(homePoint);
      applyTransform(
        moverRef.current,
        homePoint,
        reducedMotion ? "none" : "transform 680ms cubic-bezier(0.22, 1, 0.36, 1)",
      );
      return;
    }

    if (paused) {
      window.clearTimeout(stepTimerRef.current);
      const frozen = readCurrentTransformPoint(moverRef.current, positionRef.current);
      positionRef.current = frozen;
      setAnchorPoint(frozen);
      applyTransform(moverRef.current, frozen, "none");
      if (actionRef.current !== "idle") {
        actionRef.current = "pausing";
      }
      setMotion("pausing");
      setLookDirection("center");
      return;
    }

    let cancelled = false;

    const scheduleNext = (delayMs: number) => {
      window.clearTimeout(stepTimerRef.current);
      stepTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        runStep();
      }, delayMs);
    };

    const runStep = () => {
      const viewport = readPetViewport();
      const homePoint = resolveHomePoint(homeRef.current);
      const { sidebarRight, obstacles } = readObstacles();
      const profile = getMoodRoamingProfile(mood, companionId, animationPersonality);
      const bounds = computeHomeRoamBounds(homePoint, viewport, profile, sidebarRight);
      const current = clampRoamPoint(positionRef.current, bounds);

      const step = chooseNextRoamingStep({
        mood,
        companionId,
        animationPersonality,
        current,
        homePoint,
        facing: facingRef.current,
        previousAction: actionRef.current,
        bounds,
        viewport,
        obstacles,
      });

      actionRef.current = step.action;
      facingRef.current = step.facing;
      positionRef.current = step.target;
      setMotion(step.action);
      setFacing(step.facing);
      setLookDirection(step.lookDirection);
      setWalkCycleMs(step.walkCycleMs);

      if (step.action === "walking") {
        applyTransform(moverRef.current, step.target, `transform ${step.durationMs}ms linear`);
      } else if (step.action === "hovering") {
        applyTransform(
          moverRef.current,
          step.target,
          `transform ${step.durationMs}ms cubic-bezier(0.37, 0, 0.63, 1)`,
        );
      } else if (step.action === "landing") {
        applyTransform(
          moverRef.current,
          step.target,
          `transform ${step.durationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        );
      }

      scheduleNext(step.durationMs);
    };

    scheduleNext(380);

    return () => {
      cancelled = true;
      window.clearTimeout(stepTimerRef.current);
    };
  }, [
    effectiveMode,
    paused,
    isDragging,
    mood,
    companionId,
    animationPersonality,
    moverRef,
    reducedMotion,
  ]);

  return {
    mode,
    effectiveMode,
    reducedMotion,
    motion,
    facing,
    lookDirection,
    walkCycleMs,
    paused,
    isDragging,
    isAtDefaultHome: isDefaultHome(home),
    anchorPoint,
    setMode,
    resetPosition,
    consumeSuppressedClick,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
