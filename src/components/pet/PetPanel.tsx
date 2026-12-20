import { useEffect, useRef } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { Footprints, Move, Palette, Pin, RotateCcw, Settings2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CompanionCustomization } from "@/lib/pet/companion-customization";
import {
  DEFAULT_COMPANION_ID,
  getCompanionDefinition,
  type CompanionDefinition,
} from "@/lib/pet/companion-registry";
import { MOVEMENT_MODE_COPY, type PetMovementMode } from "@/lib/pet/pet-movement";
import type { PetViewModel } from "@/lib/pet/usePet";
import { cn } from "@/lib/utils";
import { CompanionRenderer } from "./CompanionRenderer";
import { PetDialogue } from "./PetDialogue";
import { PetMood } from "./PetMood";
import { PetProgress } from "./PetProgress";

interface PetPanelProps {
  panelId: string;
  companion?: CompanionDefinition;
  customization?: CompanionCustomization;
  displayName?: string;
  pet: PetViewModel;
  movementMode: PetMovementMode;
  reducedMotion: boolean;
  isAtDefaultHome: boolean;
  onChangeMovementMode: (mode: PetMovementMode) => void;
  onResetPosition: () => void;
  onClose: () => void;
}

export default function PetPanel({
  panelId,
  companion = getCompanionDefinition(DEFAULT_COMPANION_ID),
  customization,
  displayName,
  pet,
  movementMode,
  reducedMotion,
  isAtDefaultHome,
  onChangeMovementMode,
  onResetPosition,
  onClose,
}: PetPanelProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const effectiveName = displayName?.trim() || companion.name;

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);

  return (
    <section
      id={panelId}
      role="region"
      aria-label={`${effectiveName} companion panel`}
      className="byte-panel-enter w-[min(21rem,calc(100vw-1.5rem))] max-h-[inherit] overflow-y-auto rounded-3xl border border-border/80 bg-card/98 p-4 text-card-foreground shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex items-baseline gap-2">
            <h2 className="truncate text-base font-bold tracking-tight text-foreground">
              {effectiveName}
            </h2>
            <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
              {companion.species}
            </span>
          </div>
          <PetMood mood={pet.mood} inactiveDays={pet.inactiveDays} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-muted-foreground hover:text-foreground"
          >
            <Link
              to="/pet-studio"
              aria-label="Open Pet Studio"
              title="Customize your pet"
              onClick={onClose}
            >
              <Palette aria-hidden="true" className="size-4" />
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-muted-foreground hover:text-foreground"
          >
            <Link
              to="/settings"
              aria-label="Open experience settings"
              title="Experience settings"
              onClick={onClose}
            >
              <Settings2 aria-hidden="true" className="size-4" />
            </Link>
          </Button>
          <Button
            ref={closeButtonRef}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Close ${effectiveName} panel`}
            onClick={onClose}
            className="size-8 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-foreground"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      {/* Dreamy character-first showcase */}
      <div className="mt-1 flex flex-col items-center gap-1.5">
        <button
          type="button"
          onClick={pet.triggerReaction}
          aria-label={`Tap ${effectiveName} to say hi`}
          className="byte-stage"
          style={
            {
              "--companion-stage-light": companion.palette.stageLight,
              "--companion-stage-dark": companion.palette.stageDark,
            } as React.CSSProperties
          }
        >
          <CompanionRenderer
            companionId={companion.id}
            customization={customization}
            mood={pet.mood}
            accessory={pet.visibleAccessory}
            hasSparkleBurst={pet.hasSparkleBurst}
            isReacting={pet.isReacting}
            reducedMotion={reducedMotion}
            size={156}
            className="size-[144px] sm:size-[156px]"
          />
        </button>

        <div key={pet.dialogue} className="byte-bubble-enter w-full">
          <PetDialogue message={pet.dialogue} />
        </div>
      </div>

      {/* Secondary progress & unlocks */}
      <div className="mt-3.5 border-t border-border/60 pt-3">
        {pet.status === "loading" ? (
          <p role="status" className="text-xs text-muted-foreground">
            Loading {effectiveName}&apos;s progress...
          </p>
        ) : pet.status === "error" && !pet.levelInfo ? (
          <div className="space-y-2">
            <p role="alert" className="text-xs text-destructive">
              {pet.error ?? `Unable to load ${effectiveName} right now.`}
            </p>
            <Button type="button" variant="outline" size="sm" onClick={pet.retrySync}>
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Try again
            </Button>
          </div>
        ) : pet.levelInfo ? (
          <>
            <PetProgress
              companionName={effectiveName}
              levelInfo={pet.levelInfo}
              unlockedCosmetics={pet.unlockedCosmetics}
              equippedCosmetic={pet.equippedCosmetic}
              canCustomize={!pet.isGuest && pet.persistenceMode === "ledger"}
              onSelectCosmetic={(option) => void pet.selectCosmetic(option)}
            />
            {pet.error && (
              <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-destructive/25 bg-destructive/10 px-2.5 py-1.5 text-[11px] text-destructive">
                <span>{pet.error}</span>
                <button
                  type="button"
                  onClick={pet.retrySync}
                  className="shrink-0 cursor-pointer font-medium underline"
                >
                  Retry
                </button>
              </div>
            )}
          </>
        ) : null}
      </div>

      {/* Movement mode selector (Static default / Roaming) + Drag hint / Reset position */}
      <div className="mt-3.5 space-y-2 border-t border-border/60 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
            Movement
          </span>
          <button
            type="button"
            disabled={isAtDefaultHome}
            onClick={onResetPosition}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
          >
            <RotateCcw aria-hidden="true" className="size-3" />
            Reset position
          </button>
        </div>
        <div
          role="group"
          aria-label={`${effectiveName} movement mode`}
          className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1"
        >
          {(["static", "roaming"] as const).map((option) => {
            const selected = movementMode === option;
            const meta = MOVEMENT_MODE_COPY[option];
            const Icon = option === "static" ? Pin : Footprints;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => onChangeMovementMode(option)}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span className="inline-flex items-center gap-1 text-xs font-semibold">
                  <Icon aria-hidden="true" className="size-3.5" />
                  {meta.label}
                </span>
                <span className="text-[10px] leading-tight opacity-85">{meta.shortLabel}</span>
              </button>
            );
          })}
        </div>
        <div className="space-y-0.5 text-[11px] text-muted-foreground">
          <p>
            {reducedMotion
              ? `Reduced animations are on — ${effectiveName} stays cosy in Static mode.`
              : movementMode === "static"
                ? companion.staticHint.replace(companion.name, effectiveName)
                : companion.roamingHint.replace(companion.name, effectiveName)}
          </p>
          <p className="inline-flex items-center gap-1 opacity-85">
            <Move aria-hidden="true" className="size-3 shrink-0" />
            Drag {effectiveName} anywhere on screen to move its home spot.
          </p>
        </div>
      </div>

      {pet.isGuest ? (
        <div className="mt-3 rounded-xl border border-border/60 bg-muted/45 px-3 py-2 text-[11px] text-muted-foreground">
          Guest preview based on this browser&apos;s progress.{" "}
          <Link
            to="/login"
            search={{ next: pathname || "/" }}
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </Link>{" "}
          to save {effectiveName}&apos;s XP and unlocks.
        </div>
      ) : pet.persistenceMode === "progress-derived" ? (
        <p className="mt-2.5 text-[11px] text-muted-foreground">
          XP is derived from your saved problems while {effectiveName}&apos;s ledger migration is
          pending.
        </p>
      ) : (
        <p className="mt-2.5 text-[11px] text-muted-foreground">
          Tap {effectiveName} to say hi. Complete any problem to earn +10 XP.
        </p>
      )}
    </section>
  );
}
