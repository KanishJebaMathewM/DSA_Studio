import type { PetMood } from "./pet-engine.ts";
import {
  getAnimationPersonalityMultipliers,
  type CompanionAnimationPersonality,
} from "./companion-customization.ts";
import {
  getCompanionDefinition,
  type CompanionId,
  type CompanionMotionPersonality,
} from "./companion-registry.ts";

export type PetMovementMode = "static" | "roaming";
export type PetFacing = "left" | "right";
export type PetMotionAction =
  | "idle"
  | "walking"
  | "pausing"
  | "curious"
  | "hopping"
  | "taking_off"
  | "hovering"
  | "landing"
  | "resting";
export type PetLookDirection = "left" | "right" | "up" | "center";

export interface RoamPoint {
  x: number;
  y: number;
}

/** Normalized viewport position inside [0, 1] x [0, 1] for responsive persistence. */
export interface NormalizedHome {
  rx: number;
  ry: number;
}

export interface RoamViewport {
  width: number;
  height: number;
  petSize: number;
  marginX: number;
  marginY: number;
}

export interface RoamRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface RoamBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MoodRoamingProfile {
  canRoam: boolean;
  speedPxPerSec: number;
  stridePx: number;
  maxStepPx: number;
  homeRadiusX: number;
  homeRadiusY: number;
  pauseMinMs: number;
  pauseMaxMs: number;
  restMinMs: number;
  restMaxMs: number;
  weights: Record<"walking" | "pausing" | "curious" | "hopping" | "taking_off" | "resting", number>;
}

export interface RoamStep {
  action: PetMotionAction;
  target: RoamPoint;
  durationMs: number;
  walkCycleMs: number;
  facing: PetFacing;
  lookDirection: PetLookDirection;
}

export const MOVEMENT_STORAGE_PREFIX = "dsa-studio:pet-movement-v1:";
export const POSITION_STORAGE_PREFIX = "dsa-studio:pet-position-v1:";
export const DEFAULT_NORMALIZED_HOME: NormalizedHome = Object.freeze({ rx: 1, ry: 1 });
export const DRAG_THRESHOLD_PX = 6;

export const MOVEMENT_MODE_COPY: Record<
  PetMovementMode,
  { label: string; shortLabel: string; description: string }
> = {
  static: {
    label: "Static",
    shortLabel: "Stays in place",
    description: "Your companion stays cosy where you place it.",
  },
  roaming: {
    label: "Roaming",
    shortLabel: "Explores nearby",
    description: "Your companion wanders gently near its home spot.",
  },
};

export function getMovementStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${MOVEMENT_STORAGE_PREFIX}${safeOwner}`;
}

export function getPositionStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${POSITION_STORAGE_PREFIX}${safeOwner}`;
}

export function parsePetMovementMode(value: string | null | undefined): PetMovementMode {
  return value === "roaming" ? "roaming" : "static";
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(0, Math.min(1, value));
}

export function parseNormalizedHome(raw: string | null | undefined): NormalizedHome | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const record = parsed as { rx?: unknown; ry?: unknown };
    if (
      typeof record.rx !== "number" ||
      typeof record.ry !== "number" ||
      !Number.isFinite(record.rx) ||
      !Number.isFinite(record.ry)
    ) {
      return null;
    }
    return {
      rx: Math.round(clampUnit(record.rx) * 10_000) / 10_000,
      ry: Math.round(clampUnit(record.ry) * 10_000) / 10_000,
    };
  } catch {
    return null;
  }
}

export function isDefaultHome(home: NormalizedHome): boolean {
  return (
    Math.abs(home.rx - DEFAULT_NORMALIZED_HOME.rx) < 0.005 &&
    Math.abs(home.ry - DEFAULT_NORMALIZED_HOME.ry) < 0.005
  );
}

export function computeViewportBounds(viewport: RoamViewport): RoamBounds {
  const minX = Math.max(0, viewport.marginX);
  const minY = Math.max(0, viewport.marginY);
  const maxX = Math.max(minX, viewport.width - viewport.petSize - viewport.marginX);
  const maxY = Math.max(minY, viewport.height - viewport.petSize - viewport.marginY);
  return { minX, maxX, minY, maxY };
}

export function clampRoamPoint(point: RoamPoint, bounds: RoamBounds): RoamPoint {
  return {
    x: Math.round(Math.max(bounds.minX, Math.min(bounds.maxX, point.x))),
    y: Math.round(Math.max(bounds.minY, Math.min(bounds.maxY, point.y))),
  };
}

export function normalizedHomeToPoint(home: NormalizedHome, viewport: RoamViewport): RoamPoint {
  const bounds = computeViewportBounds(viewport);
  return clampRoamPoint(
    {
      x: bounds.minX + clampUnit(home.rx) * (bounds.maxX - bounds.minX),
      y: bounds.minY + clampUnit(home.ry) * (bounds.maxY - bounds.minY),
    },
    bounds,
  );
}

export function pointToNormalizedHome(point: RoamPoint, viewport: RoamViewport): NormalizedHome {
  const bounds = computeViewportBounds(viewport);
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  const clamped = clampRoamPoint(point, bounds);
  return {
    rx: spanX > 0 ? Math.round(((clamped.x - bounds.minX) / spanX) * 10_000) / 10_000 : 1,
    ry: spanY > 0 ? Math.round(((clamped.y - bounds.minY) / spanY) * 10_000) / 10_000 : 1,
  };
}

/**
 * Compute calm local roaming bounds anchored around the user's chosen home point.
 * Keeps Byte within a polite radius near home and inside the viewport.
 */
export function computeHomeRoamBounds(
  homePoint: RoamPoint,
  viewport: RoamViewport,
  profile: MoodRoamingProfile,
  sidebarRightEdge = 0,
): RoamBounds {
  const full = computeViewportBounds(viewport);
  const isMobile = viewport.width < 768;
  const radiusX = isMobile ? Math.min(92, profile.homeRadiusX) : profile.homeRadiusX;
  const radiusY = isMobile ? Math.min(28, profile.homeRadiusY) : profile.homeRadiusY;

  // Respect the left sidebar only if Byte's home itself sits to the right of it.
  const keepClearOfSidebar =
    sidebarRightEdge > 0 && homePoint.x >= sidebarRightEdge + 8
      ? Math.max(full.minX, sidebarRightEdge + 12)
      : full.minX;

  const minX = Math.max(keepClearOfSidebar, homePoint.x - radiusX);
  const maxX = Math.min(full.maxX, homePoint.x + radiusX);
  const minY = Math.max(full.minY, homePoint.y - radiusY);
  const maxY = Math.min(full.maxY, homePoint.y + radiusY);

  return {
    minX: Math.min(minX, maxX),
    maxX: Math.max(minX, maxX),
    minY: Math.min(minY, maxY),
    maxY: Math.max(minY, maxY),
  };
}

export function getMoodRoamingProfile(
  mood: PetMood,
  companionOrPersonality?: CompanionId | CompanionMotionPersonality,
  animationPersonality?: CompanionAnimationPersonality,
): MoodRoamingProfile {
  let base: MoodRoamingProfile;
  switch (mood) {
    case "excited":
    case "thinking":
      base = {
        canRoam: false,
        speedPxPerSec: 0,
        stridePx: 28,
        maxStepPx: 0,
        homeRadiusX: 0,
        homeRadiusY: 0,
        pauseMinMs: 2000,
        pauseMaxMs: 3200,
        restMinMs: 3200,
        restMaxMs: 4800,
        weights: { walking: 0, pausing: 1, curious: 0, hopping: 0, taking_off: 0, resting: 0 },
      };
      break;
    case "happy":
      base = {
        canRoam: true,
        speedPxPerSec: 32,
        stridePx: 26,
        maxStepPx: 112,
        homeRadiusX: 165,
        homeRadiusY: 36,
        pauseMinMs: 2400,
        pauseMaxMs: 4200,
        restMinMs: 4200,
        restMaxMs: 6800,
        weights: {
          walking: 32,
          pausing: 20,
          curious: 16,
          hopping: 10,
          taking_off: 10,
          resting: 12,
        },
      };
      break;
    case "sleepy":
      base = {
        canRoam: true,
        speedPxPerSec: 16,
        stridePx: 24,
        maxStepPx: 64,
        homeRadiusX: 90,
        homeRadiusY: 16,
        pauseMinMs: 4200,
        pauseMaxMs: 6800,
        restMinMs: 6500,
        restMaxMs: 10_000,
        weights: { walking: 16, pausing: 28, curious: 8, hopping: 0, taking_off: 0, resting: 48 },
      };
      break;
    case "missing":
      base = {
        canRoam: true,
        speedPxPerSec: 19,
        stridePx: 25,
        maxStepPx: 76,
        homeRadiusX: 115,
        homeRadiusY: 22,
        pauseMinMs: 3400,
        pauseMaxMs: 5600,
        restMinMs: 4800,
        restMaxMs: 7400,
        weights: { walking: 20, pausing: 28, curious: 26, hopping: 2, taking_off: 2, resting: 22 },
      };
      break;
    case "idle":
    default:
      base = {
        canRoam: true,
        speedPxPerSec: 25,
        stridePx: 26,
        maxStepPx: 96,
        homeRadiusX: 145,
        homeRadiusY: 30,
        pauseMinMs: 2800,
        pauseMaxMs: 5000,
        restMinMs: 4600,
        restMaxMs: 7600,
        weights: { walking: 28, pausing: 24, curious: 18, hopping: 6, taking_off: 6, resting: 18 },
      };
      break;
  }

  if (!companionOrPersonality || !base.canRoam) {
    return base;
  }

  const personality =
    typeof companionOrPersonality === "string"
      ? getCompanionDefinition(companionOrPersonality).motionPersonality
      : companionOrPersonality;

  const mult = personality.weightMultipliers;
  const animMult = animationPersonality
    ? getAnimationPersonalityMultipliers(animationPersonality)
    : null;
  const speedScale = personality.speedMultiplier * (animMult?.speedMultiplier ?? 1);
  const hopScale = (mult.hopping ?? 1) * (animMult?.hopMultiplier ?? 1);

  return {
    ...base,
    speedPxPerSec: Math.max(10, Math.round(base.speedPxPerSec * speedScale)),
    stridePx: personality.stridePx,
    maxStepPx: Math.max(24, Math.round(base.maxStepPx * personality.maxStepMultiplier)),
    weights: {
      walking: Math.round(base.weights.walking * (mult.walking ?? 1)),
      pausing: Math.round(base.weights.pausing * (mult.pausing ?? 1)),
      curious: Math.round(base.weights.curious * (mult.curious ?? 1)),
      hopping: Math.round(base.weights.hopping * hopScale),
      taking_off: personality.canHover
        ? Math.round(base.weights.taking_off * (mult.taking_off ?? 1))
        : 0,
      resting: Math.round(base.weights.resting * (mult.resting ?? 1)),
    },
  };
}

export function pointToViewportRect(point: RoamPoint, viewport: RoamViewport): RoamRect {
  return {
    left: point.x,
    top: point.y,
    right: point.x + viewport.petSize,
    bottom: point.y + viewport.petSize,
  };
}

export function rectsOverlap(a: RoamRect, b: RoamRect, padding = 6): boolean {
  return !(
    a.right + padding <= b.left ||
    a.left - padding >= b.right ||
    a.bottom + padding <= b.top ||
    a.top - padding >= b.bottom
  );
}

export function isPointSafe(
  point: RoamPoint,
  viewport: RoamViewport,
  bounds: RoamBounds,
  obstacles: readonly RoamRect[] = [],
): boolean {
  if (
    point.x < bounds.minX ||
    point.x > bounds.maxX ||
    point.y < bounds.minY ||
    point.y > bounds.maxY
  ) {
    return false;
  }

  const candidate = pointToViewportRect(point, viewport);
  if (
    candidate.left < 4 ||
    candidate.top < 4 ||
    candidate.right > viewport.width - 4 ||
    candidate.bottom > viewport.height - 4
  ) {
    return false;
  }

  for (const obstacle of obstacles) {
    if (rectsOverlap(candidate, obstacle, 6)) return false;
  }
  return true;
}

export function computeWalkCycleMs(speedPxPerSec: number, stridePx: number): number {
  if (!Number.isFinite(speedPxPerSec) || speedPxPerSec <= 0) return 1000;
  return Math.max(680, Math.min(1800, Math.round((stridePx / speedPxPerSec) * 1000)));
}

function randomBetween(min: number, max: number, rng: () => number): number {
  return min + (max - min) * rng();
}

function pickWeightedAction(
  profile: MoodRoamingProfile,
  previousAction: PetMotionAction,
  rng: () => number,
): "walking" | "pausing" | "curious" | "hopping" | "taking_off" | "resting" {
  const entries = (
    Object.entries(profile.weights) as Array<
      ["walking" | "pausing" | "curious" | "hopping" | "taking_off" | "resting", number]
    >
  ).filter(([action, weight]) => weight > 0 && action !== previousAction);

  if (entries.length === 0) return "pausing";
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let cursor = rng() * total;
  for (const [action, weight] of entries) {
    cursor -= weight;
    if (cursor <= 0) return action;
  }
  return entries[entries.length - 1][0];
}

function chooseSafeTarget(
  current: RoamPoint,
  homePoint: RoamPoint,
  facing: PetFacing,
  maxStepPx: number,
  isHover: boolean,
  bounds: RoamBounds,
  viewport: RoamViewport,
  obstacles: readonly RoamRect[],
  rng: () => number,
): { target: RoamPoint; nextFacing: PetFacing } {
  const spanX = bounds.maxX - bounds.minX;
  if (spanX < 18) {
    return { target: clampRoamPoint(current, bounds), nextFacing: facing };
  }

  const distanceFromHome = Math.hypot(current.x - homePoint.x, current.y - homePoint.y);

  for (let attempt = 0; attempt < 8; attempt++) {
    // Gently pull back toward home when wandering far from Byte's chosen spot.
    let dir: 1 | -1;
    if (distanceFromHome > Math.max(80, spanX * 0.6) && rng() < 0.7) {
      dir = homePoint.x < current.x ? -1 : 1;
    } else if (current.x <= bounds.minX + 20) {
      dir = 1;
    } else if (current.x >= bounds.maxX - 20) {
      dir = -1;
    } else if (rng() < 0.62) {
      dir = facing === "left" ? -1 : 1;
    } else {
      dir = facing === "left" ? 1 : -1;
    }

    const minStep = isHover ? 18 : 34;
    const cap = isHover ? Math.min(64, maxStepPx) : maxStepPx;
    const stepX = Math.min(spanX, randomBetween(minStep, Math.max(minStep, cap), rng));
    const offsetY = isHover ? -randomBetween(18, 34, rng) : randomBetween(-10, 10, rng);

    const candidate = clampRoamPoint(
      {
        x: current.x + dir * stepX,
        y: (isHover ? current.y : homePoint.y) + offsetY,
      },
      bounds,
    );

    if (Math.abs(candidate.x - current.x) < 12 && attempt < 6) continue;
    if (isPointSafe(candidate, viewport, bounds, obstacles)) {
      return {
        target: candidate,
        nextFacing: candidate.x < current.x ? "left" : "right",
      };
    }
  }

  const homeClamped = clampRoamPoint(homePoint, bounds);
  return {
    target: isPointSafe(homeClamped, viewport, bounds, obstacles)
      ? homeClamped
      : clampRoamPoint(current, bounds),
    nextFacing: homeClamped.x < current.x ? "left" : "right",
  };
}

/**
 * Controlled roaming state machine:
 * idle -> walking -> pausing/curious/resting -> taking_off -> hovering -> landing -> idle.
 */
export function chooseNextRoamingStep(params: {
  mood: PetMood;
  companionId?: CompanionId;
  animationPersonality?: CompanionAnimationPersonality;
  current: RoamPoint;
  homePoint: RoamPoint;
  facing: PetFacing;
  previousAction: PetMotionAction;
  bounds: RoamBounds;
  viewport: RoamViewport;
  obstacles?: readonly RoamRect[];
  rng?: () => number;
}): RoamStep {
  const {
    mood,
    companionId,
    animationPersonality,
    current,
    homePoint,
    facing,
    previousAction,
    bounds,
    viewport,
    obstacles = [],
    rng = Math.random,
  } = params;

  const profile = getMoodRoamingProfile(mood, companionId, animationPersonality);
  const walkCycleMs = computeWalkCycleMs(profile.speedPxPerSec, profile.stridePx);

  if (!profile.canRoam) {
    return {
      action: "pausing",
      target: current,
      durationMs: 1600,
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  // Deterministic, graceful 3-stage flight sequence: taking_off -> hovering -> landing.
  if (previousAction === "taking_off") {
    const { target, nextFacing } = chooseSafeTarget(
      current,
      homePoint,
      facing,
      profile.maxStepPx,
      true,
      bounds,
      viewport,
      obstacles,
      rng,
    );
    return {
      action: "hovering",
      target,
      durationMs: Math.round(randomBetween(2200, 3000, rng)),
      walkCycleMs,
      facing: nextFacing,
      lookDirection: "center",
    };
  }

  if (previousAction === "hovering") {
    const landed = clampRoamPoint({ x: current.x, y: homePoint.y }, bounds);
    return {
      action: "landing",
      target: isPointSafe(landed, viewport, bounds, obstacles) ? landed : current,
      durationMs: 740,
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  // After landing, settle softly before wandering again.
  if (previousAction === "landing") {
    return {
      action: "pausing",
      target: current,
      durationMs: Math.round(randomBetween(1800, 2800, rng)),
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  // When first toggling Roaming on, take a calm purposeful walk immediately.
  const chosen =
    previousAction === "idle" ? "walking" : pickWeightedAction(profile, previousAction, rng);

  if (chosen === "walking") {
    const { target, nextFacing } = chooseSafeTarget(
      current,
      homePoint,
      facing,
      profile.maxStepPx,
      false,
      bounds,
      viewport,
      obstacles,
      rng,
    );
    const distance = Math.hypot(target.x - current.x, target.y - current.y);
    if (distance < 10) {
      return {
        action: "pausing",
        target: current,
        durationMs: Math.round(randomBetween(profile.pauseMinMs, profile.pauseMaxMs, rng)),
        walkCycleMs,
        facing,
        lookDirection: "center",
      };
    }
    const durationMs = Math.max(
      1400,
      Math.min(7200, Math.round((distance / profile.speedPxPerSec) * 1000)),
    );
    return {
      action: "walking",
      target,
      durationMs,
      walkCycleMs,
      facing: nextFacing,
      lookDirection: "center",
    };
  }

  if (chosen === "taking_off") {
    return {
      action: "taking_off",
      target: current,
      durationMs: 440,
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  if (chosen === "hopping") {
    return {
      action: "hopping",
      target: current,
      durationMs: 760,
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  if (chosen === "curious") {
    const dirs: readonly PetLookDirection[] = ["left", "right", "up"];
    const lookDirection = dirs[Math.floor(rng() * dirs.length)] ?? "up";
    const nextFacing: PetFacing =
      lookDirection === "left" ? "left" : lookDirection === "right" ? "right" : facing;
    return {
      action: "curious",
      target: current,
      durationMs: Math.round(randomBetween(2200, 3400, rng)),
      walkCycleMs,
      facing: nextFacing,
      lookDirection,
    };
  }

  if (chosen === "resting") {
    return {
      action: "resting",
      target: current,
      durationMs: Math.round(randomBetween(profile.restMinMs, profile.restMaxMs, rng)),
      walkCycleMs,
      facing,
      lookDirection: "center",
    };
  }

  return {
    action: "pausing",
    target: current,
    durationMs: Math.round(randomBetween(profile.pauseMinMs, profile.pauseMaxMs, rng)),
    walkCycleMs,
    facing,
    lookDirection: "center",
  };
}
