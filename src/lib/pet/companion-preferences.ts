import { DEFAULT_COMPANION_ID, isCompanionId, type CompanionId } from "./companion-registry.ts";

export type MotionPreference = "normal" | "reduced";

export interface CompanionPreferences {
  enabled: boolean;
  characterId: CompanionId;
  motionPreference: MotionPreference;
}

export const COMPANION_PREFS_STORAGE_PREFIX = "dsa-studio:companion-prefs-v1:";

export const DEFAULT_COMPANION_PREFERENCES: CompanionPreferences = Object.freeze({
  enabled: true,
  characterId: DEFAULT_COMPANION_ID,
  motionPreference: "normal",
});

export function getCompanionPrefsStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${COMPANION_PREFS_STORAGE_PREFIX}${safeOwner}`;
}

export function parseMotionPreference(value: unknown): MotionPreference {
  return value === "reduced" ? "reduced" : "normal";
}

export function parseCompanionPreferences(raw: string | null | undefined): CompanionPreferences {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ...DEFAULT_COMPANION_PREFERENCES };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_COMPANION_PREFERENCES };
    }
    const record = parsed as {
      enabled?: unknown;
      characterId?: unknown;
      motionPreference?: unknown;
    };
    return {
      enabled: typeof record.enabled === "boolean" ? record.enabled : true,
      characterId: isCompanionId(record.characterId) ? record.characterId : DEFAULT_COMPANION_ID,
      motionPreference: parseMotionPreference(record.motionPreference),
    };
  } catch {
    return { ...DEFAULT_COMPANION_PREFERENCES };
  }
}

export function serializeCompanionPreferences(prefs: CompanionPreferences): string {
  return JSON.stringify({
    enabled: Boolean(prefs.enabled),
    characterId: isCompanionId(prefs.characterId) ? prefs.characterId : DEFAULT_COMPANION_ID,
    motionPreference: parseMotionPreference(prefs.motionPreference),
  });
}

export function computeEffectiveReducedMotion(
  systemReducedMotion: boolean,
  motionPreference: MotionPreference,
): boolean {
  return Boolean(systemReducedMotion) || motionPreference === "reduced";
}
