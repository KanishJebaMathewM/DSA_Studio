import { GraduationCap, Lock, Sparkles, Star } from "lucide-react";
import { formatCompanionLevelHeadline } from "@/lib/pet/companion-registry";
import {
  formatXpRemaining,
  PET_COSMETICS,
  PET_NAME,
  type PetCosmeticId,
  type PetEquippedOption,
  type PetLevelInfo,
} from "@/lib/pet/pet-engine";
import { cn } from "@/lib/utils";

interface PetProgressProps {
  companionName?: string;
  levelInfo: PetLevelInfo;
  unlockedCosmetics: readonly PetCosmeticId[];
  equippedCosmetic: PetEquippedOption;
  canCustomize: boolean;
  onSelectCosmetic: (option: PetEquippedOption) => void;
}

const COSMETIC_ICONS: Record<PetCosmeticId, typeof Star> = {
  "star-pin": Star,
  "grad-cap": GraduationCap,
  "sparkle-burst": Sparkles,
};

export function PetProgress({
  companionName = PET_NAME,
  levelInfo,
  unlockedCosmetics,
  equippedCosmetic,
  canCustomize,
  onSelectCosmetic,
}: PetProgressProps) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">
            {formatCompanionLevelHeadline(companionName, levelInfo.level)}
          </p>
          <span className="text-xs font-medium tabular-nums text-muted-foreground">
            {levelInfo.totalXp} XP total
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={`Level ${levelInfo.level} XP progress`}
          aria-valuemin={0}
          aria-valuemax={levelInfo.nextLevelXp}
          aria-valuenow={levelInfo.currentLevelXp}
          className="h-2.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full rounded-full bg-linear-to-r from-amber-400 to-orange-400 transition-[width] duration-500 ease-out dark:from-amber-300 dark:to-orange-300"
            style={{ width: `${levelInfo.progressPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{formatXpRemaining(levelInfo.xpToNextLevel)}</span>
          <span className="shrink-0 tabular-nums">
            {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp}
          </span>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          Unlocks
        </p>
        <div className="flex flex-wrap gap-1.5">
          {PET_COSMETICS.map((item) => {
            const unlocked = unlockedCosmetics.includes(item.id);
            const Icon = COSMETIC_ICONS[item.id];
            const isSelected =
              item.equippable &&
              unlocked &&
              (equippedCosmetic === item.id ||
                (equippedCosmetic === null &&
                  ((item.id === "grad-cap" && unlockedCosmetics.includes("grad-cap")) ||
                    (item.id === "star-pin" && !unlockedCosmetics.includes("grad-cap")))));

            if (item.equippable && unlocked && canCustomize) {
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onSelectCosmetic(isSelected ? "none" : item.id)}
                  title={isSelected ? `Remove ${item.label}` : `Equip ${item.label}`}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isSelected
                      ? "border-primary/50 bg-primary-soft text-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-hover hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-3.5 text-amber-500" />
                  <span>{item.label}</span>
                </button>
              );
            }

            return (
              <span
                key={item.id}
                title={
                  unlocked
                    ? item.description
                    : `Unlocks at Level ${item.unlockLevel} (${item.unlockXp} XP)`
                }
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs",
                  unlocked
                    ? "border-amber-300/60 bg-amber-50/70 font-medium text-amber-900 dark:border-amber-400/35 dark:bg-amber-950/50 dark:text-amber-200"
                    : "border-dashed border-border bg-muted/40 text-muted-foreground",
                )}
              >
                {unlocked ? (
                  <Icon aria-hidden="true" className="size-3.5 text-amber-500" />
                ) : (
                  <Lock aria-hidden="true" className="size-3" />
                )}
                <span>{item.label}</span>
                {!unlocked && (
                  <span className="tabular-nums text-[10px]">Lv {item.unlockLevel}</span>
                )}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
