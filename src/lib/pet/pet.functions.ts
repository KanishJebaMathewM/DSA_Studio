import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { authMiddleware } from "@/lib/auth/auth.middleware";
import { assertExpectedUser } from "@/lib/progress/progress.types";
import {
  calculateLevelInfo,
  derivePetFromProgress,
  getUnlockedCosmetics,
  type PetCosmeticId,
  type PetEquippedOption,
} from "./pet-engine";

export type PetPersistenceMode = "ledger" | "progress-derived";

export interface PetServerSnapshot {
  persistenceMode: PetPersistenceMode;
  xp: number;
  awardedCount: number;
  lastSolvedAt: string | null;
  unlockedCosmetics: PetCosmeticId[];
  equippedCosmetic: PetEquippedOption;
  newlyAwardedIds: string[];
  level: number;
}

const VALID_COSMETICS = new Set<PetCosmeticId>(["star-pin", "grad-cap", "sparkle-burst"]);
const VALID_EQUIPPED = new Set<string>(["none", "star-pin", "grad-cap"]);
const VALID_PROBLEM_ID_SET = new Set<string>(UNIQUE_PROBLEM_IDS);

const userSessionSchema = z.strictObject({
  expectedUserId: z.uuid(),
});

const equipCosmeticSchema = z.strictObject({
  expectedUserId: z.uuid(),
  cosmetic: z.union([z.enum(["none", "star-pin", "grad-cap"]), z.null()]),
});

interface RpcSyncRow {
  xp?: unknown;
  last_solved_at?: unknown;
  unlocked_cosmetics?: unknown;
  equipped_cosmetic?: unknown;
  newly_awarded_ids?: unknown;
  awarded_count?: unknown;
}

function isMissingPetSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (
    error.code === "42P01" ||
    error.code === "42883" ||
    error.code === "PGRST202" ||
    error.code === "PGRST205"
  ) {
    return true;
  }
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("sync_user_pet_state") ||
    message.includes("set_user_pet_cosmetic") ||
    message.includes("user_pet_state")
  );
}

function normalizeCosmetics(value: unknown): PetCosmeticId[] {
  if (!Array.isArray(value)) return [];
  const valid: PetCosmeticId[] = [];
  for (const item of value) {
    if (typeof item === "string" && VALID_COSMETICS.has(item as PetCosmeticId)) {
      if (!valid.includes(item as PetCosmeticId)) {
        valid.push(item as PetCosmeticId);
      }
    }
  }
  return valid;
}

function normalizeEquipped(value: unknown): PetEquippedOption {
  if (value === null || value === undefined) return null;
  if (typeof value === "string" && VALID_EQUIPPED.has(value)) {
    return value as PetEquippedOption;
  }
  return null;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim() !== "");
}

function mapRpcSnapshot(raw: RpcSyncRow): PetServerSnapshot {
  const xp = typeof raw.xp === "number" && Number.isFinite(raw.xp) && raw.xp >= 0 ? raw.xp : 0;
  const level = calculateLevelInfo(xp).level;
  const unlockedFromDb = normalizeCosmetics(raw.unlocked_cosmetics);
  const unlockedCosmetics = unlockedFromDb.length > 0 ? unlockedFromDb : getUnlockedCosmetics(xp);
  const lastSolvedAt = typeof raw.last_solved_at === "string" ? raw.last_solved_at : null;
  const awardedCount =
    typeof raw.awarded_count === "number" && Number.isFinite(raw.awarded_count)
      ? Math.max(0, Math.floor(raw.awarded_count))
      : 0;

  return {
    persistenceMode: "ledger",
    xp,
    awardedCount,
    lastSolvedAt,
    unlockedCosmetics,
    equippedCosmetic: normalizeEquipped(raw.equipped_cosmetic),
    newlyAwardedIds: normalizeStringArray(raw.newly_awarded_ids),
    level,
  };
}

/**
 * Synchronize the companion's persistent XP ledger against confirmed
 * user_progress rows and the database-owned problem catalog. Safe to invoke
 * repeatedly across refreshes and tabs.
 */
export const syncPetState = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(userSessionSchema)
  .handler(async ({ context, data }): Promise<PetServerSnapshot> => {
    const { user, supabase } = context;
    assertExpectedUser(user.id, data.expectedUserId);

    const { data: result, error } = await supabase.rpc("sync_user_pet_state", {
      p_expected_user_id: user.id,
    });

    if (error) {
      if (isMissingPetSchemaError(error)) {
        const { data: rows, error: progressError } = await supabase
          .from("user_progress")
          .select("problem_id,completed,completed_at")
          .eq("user_id", user.id)
          .eq("completed", true);

        if (progressError) {
          console.error("[Pet Server] Failed to derive pet state from progress:", {
            code: progressError.code,
          });
          throw new Error("Unable to load your companion's progress right now.");
        }

        const progressMap: Record<string, { completed: boolean; completedAt: string | null }> = {};
        for (const row of rows ?? []) {
          progressMap[row.problem_id] = {
            completed: Boolean(row.completed),
            completedAt: row.completed_at,
          };
        }

        const derived = derivePetFromProgress(progressMap, VALID_PROBLEM_ID_SET);
        return {
          persistenceMode: "progress-derived",
          xp: derived.xp,
          awardedCount: derived.awardedCount,
          lastSolvedAt: derived.lastSolvedAt,
          unlockedCosmetics: derived.unlockedCosmetics,
          equippedCosmetic: null,
          newlyAwardedIds: [],
          level: derived.levelInfo.level,
        };
      }
      console.error("[Pet Server] Failed to sync pet state:", {
        code: error.code,
        message: error.message,
      });
      throw new Error("Unable to sync your companion's progress right now.");
    }

    if (!result || typeof result !== "object") {
      throw new Error("Unexpected pet sync response.");
    }

    return mapRpcSnapshot(result as RpcSyncRow);
  });

/**
 * Persist the authenticated user's selected cosmetic accessory for their companion.
 */
export const updatePetCosmetic = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(equipCosmeticSchema)
  .handler(
    async ({
      context,
      data,
    }): Promise<{ equippedCosmetic: PetEquippedOption; persisted: boolean }> => {
      const { user, supabase } = context;
      assertExpectedUser(user.id, data.expectedUserId);

      const { data: result, error } = await supabase.rpc("set_user_pet_cosmetic", {
        p_expected_user_id: user.id,
        p_cosmetic: data.cosmetic,
      });

      if (error) {
        if (isMissingPetSchemaError(error)) {
          return { equippedCosmetic: data.cosmetic, persisted: false };
        }
        if (error.code === "42501") {
          throw new Error("That accessory is not unlocked yet.");
        }
        console.error("[Pet Server] Failed to update cosmetic:", {
          code: error.code,
          message: error.message,
        });
        throw new Error("Unable to update your companion's accessory right now.");
      }

      const equipped =
        result && typeof result === "object"
          ? normalizeEquipped((result as { equipped_cosmetic?: unknown }).equipped_cosmetic)
          : data.cosmetic;

      return { equippedCosmetic: equipped, persisted: true };
    },
  );
