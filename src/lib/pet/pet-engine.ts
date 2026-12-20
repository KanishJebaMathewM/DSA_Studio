export type PetMood = "idle" | "happy" | "excited" | "thinking" | "sleepy" | "missing";

export type PetIdleQuirk =
  "none" | "wave" | "look-left" | "look-right" | "tilt" | "smile" | "sparkle";

export type PetAccessoryId = "star-pin" | "grad-cap";
export type PetCosmeticId = PetAccessoryId | "sparkle-burst";
export type PetEquippedOption = PetAccessoryId | "none" | null;

export interface PetCosmeticBase {
  label: string;
  description: string;
  unlockLevel: number;
  unlockXp: number;
}

export type PetCosmeticMeta =
  | (PetCosmeticBase & { id: PetAccessoryId; equippable: true })
  | (PetCosmeticBase & { id: "sparkle-burst"; equippable: false });

export interface PetLevelInfo {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  xpToNextLevel: number;
  progressPercent: number;
}

export interface PetProgressEntryLike {
  completed?: boolean;
  completedAt?: string | null;
}

export interface PetMoodInput {
  lastSolvedAt: string | null | undefined;
  nowMs?: number;
  isCelebrating?: boolean;
  isPracticing?: boolean;
}

export interface DerivedPetSnapshot {
  xp: number;
  awardedCount: number;
  lastSolvedAt: string | null;
  levelInfo: PetLevelInfo;
  unlockedCosmetics: PetCosmeticId[];
}

export const PET_NAME = "Byte";
export const XP_PER_PROBLEM = 10;
export const BASE_LEVEL_XP = 100;
export const LEVEL_XP_STEP = 20;

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HAPPY_WINDOW_MS = 2 * DAY_MS;
export const SLEEPY_MIN_MS = 3 * DAY_MS;
export const MISSING_MIN_MS = 7 * DAY_MS;
export const FUTURE_SKEW_TOLERANCE_MS = 5 * 60 * 1000;

export const PET_COSMETICS: readonly PetCosmeticMeta[] = [
  {
    id: "star-pin",
    label: "Star Pin",
    description: "A tiny golden star unlocked for your companion.",
    unlockLevel: 2,
    unlockXp: 100,
    equippable: true,
  },
  {
    id: "grad-cap",
    label: "Graduation Cap",
    description: "A miniature mortarboard unlocked for your companion.",
    unlockLevel: 3,
    unlockXp: 220,
    equippable: true,
  },
  {
    id: "sparkle-burst",
    label: "Sparkle Burst",
    description: "Extra twinkling celebration sparkles when you solve a problem.",
    unlockLevel: 5,
    unlockXp: 520,
    equippable: false,
  },
];

export const PET_MOOD_META: Record<PetMood, { label: string; summary: string }> = {
  idle: {
    label: "Chilling",
    summary: "Breathing softly and keeping an eye on your track.",
  },
  happy: {
    label: "Happy",
    summary: "Cheering from recent problem-solving momentum.",
  },
  excited: {
    label: "Excited",
    summary: "Flapping wings to celebrate a solved problem!",
  },
  thinking: {
    label: "Thinking",
    summary: "Working through the problem right alongside you.",
  },
  sleepy: {
    label: "Sleepy",
    summary: "Taking a cozy nap after a few quiet days.",
  },
  missing: {
    label: "Missing you",
    summary: "Waiting warmly for your next coding session.",
  },
};

export function xpRequiredForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  return BASE_LEVEL_XP + (safeLevel - 1) * LEVEL_XP_STEP;
}

export function calculateLevelInfo(rawXp: number): PetLevelInfo {
  const totalXp = Number.isFinite(rawXp) && rawXp > 0 ? Math.floor(rawXp) : 0;
  let level = 1;
  let remaining = totalXp;
  let nextLevelXp = xpRequiredForNextLevel(level);

  while (remaining >= nextLevelXp) {
    remaining -= nextLevelXp;
    level += 1;
    nextLevelXp = xpRequiredForNextLevel(level);
  }

  const xpToNextLevel = nextLevelXp - remaining;
  const progressPercent = Math.min(100, Math.max(0, Math.round((remaining / nextLevelXp) * 100)));

  return {
    level,
    totalXp,
    currentLevelXp: remaining,
    nextLevelXp,
    xpToNextLevel,
    progressPercent,
  };
}

export function getUnlockedCosmetics(rawXp: number): PetCosmeticId[] {
  const safeXp = Number.isFinite(rawXp) && rawXp > 0 ? Math.floor(rawXp) : 0;
  return PET_COSMETICS.filter((item) => safeXp >= item.unlockXp).map((item) => item.id);
}

export function resolveVisibleAccessory(
  unlockedCosmetics: readonly PetCosmeticId[],
  equipped: PetEquippedOption,
): PetAccessoryId | null {
  if (equipped === "none") return null;
  if (equipped && unlockedCosmetics.includes(equipped)) {
    return equipped;
  }
  if (unlockedCosmetics.includes("grad-cap")) return "grad-cap";
  if (unlockedCosmetics.includes("star-pin")) return "star-pin";
  return null;
}

export function parseValidTimestampMs(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getInactiveDays(
  lastSolvedAt: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  const lastMs = parseValidTimestampMs(lastSolvedAt);
  if (lastMs === null || !Number.isFinite(nowMs)) return null;
  if (lastMs > nowMs + FUTURE_SKEW_TOLERANCE_MS) return null;
  const elapsedMs = Math.max(0, nowMs - lastMs);
  return Math.floor(elapsedMs / DAY_MS);
}

export function derivePetMood(input: PetMoodInput): PetMood {
  if (input.isCelebrating) {
    return "excited";
  }

  if (input.isPracticing) {
    return "thinking";
  }

  const nowMs = Number.isFinite(input.nowMs) ? (input.nowMs as number) : Date.now();
  const lastMs = parseValidTimestampMs(input.lastSolvedAt);
  if (lastMs === null) {
    return "idle";
  }

  if (lastMs > nowMs + FUTURE_SKEW_TOLERANCE_MS) {
    return "idle";
  }

  const elapsedMs = Math.max(0, nowMs - lastMs);

  if (elapsedMs >= MISSING_MIN_MS) {
    return "missing";
  }

  if (elapsedMs >= SLEEPY_MIN_MS) {
    return "sleepy";
  }

  if (elapsedMs < HAPPY_WINDOW_MS) {
    return "happy";
  }

  return "idle";
}

export function applyUniqueProblemAwards(
  awardedIds: Iterable<string>,
  candidateIds: Iterable<string>,
): { nextAwardedIds: Set<string>; newlyAwardedIds: string[]; addedXp: number } {
  const nextAwardedIds = new Set(awardedIds);
  const newlyAwardedIds: string[] = [];

  for (const rawId of candidateIds) {
    if (typeof rawId !== "string") continue;
    const id = rawId.trim();
    if (!id || nextAwardedIds.has(id)) continue;
    nextAwardedIds.add(id);
    newlyAwardedIds.push(id);
  }

  return {
    nextAwardedIds,
    newlyAwardedIds,
    addedXp: newlyAwardedIds.length * XP_PER_PROBLEM,
  };
}

export function getCompletedCatalogProblemIds(
  progress: Record<string, PetProgressEntryLike | undefined>,
  validProblemIds: ReadonlySet<string>,
): string[] {
  const completed: string[] = [];
  for (const [id, entry] of Object.entries(progress)) {
    if (!entry?.completed || !validProblemIds.has(id)) continue;
    completed.push(id);
  }
  completed.sort();
  return completed;
}

export function findLatestSolvedTimestamp(
  progress: Record<string, PetProgressEntryLike | undefined>,
  validProblemIds: ReadonlySet<string>,
): string | null {
  let latestMs: number | null = null;
  let latestIso: string | null = null;

  for (const [id, entry] of Object.entries(progress)) {
    if (!entry?.completed || !validProblemIds.has(id)) continue;
    const parsed = parseValidTimestampMs(entry.completedAt);
    if (parsed === null) continue;
    if (latestMs === null || parsed > latestMs) {
      latestMs = parsed;
      latestIso = new Date(parsed).toISOString();
    }
  }

  return latestIso;
}

export function derivePetFromProgress(
  progress: Record<string, PetProgressEntryLike | undefined>,
  validProblemIds: ReadonlySet<string>,
): DerivedPetSnapshot {
  const completedIds = getCompletedCatalogProblemIds(progress, validProblemIds);
  const xp = completedIds.length * XP_PER_PROBLEM;
  const lastSolvedAt = findLatestSolvedTimestamp(progress, validProblemIds);
  return {
    xp,
    awardedCount: completedIds.length,
    lastSolvedAt,
    levelInfo: calculateLevelInfo(xp),
    unlockedCosmetics: getUnlockedCosmetics(xp),
  };
}

export function formatLevelHeadline(level: number): string {
  return `${PET_NAME} is Level ${Math.max(1, Math.floor(level))}!`;
}

export function formatXpRemaining(xpToNextLevel: number): string {
  return `Only ${Math.max(0, Math.floor(xpToNextLevel))} XP until the next level!`;
}
