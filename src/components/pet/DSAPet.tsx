import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useProgressAccess } from "@/lib/progress-store";
import { useCompanionPreferences } from "@/lib/pet/companion-context";
import type { CompanionCustomization } from "@/lib/pet/companion-customization";
import type { CompanionDefinition } from "@/lib/pet/companion-registry";
import { PET_MOOD_META } from "@/lib/pet/pet-engine";
import { readPetViewport, usePetRoaming } from "@/lib/pet/usePetRoaming";
import { usePet } from "@/lib/pet/usePet";
import { CompanionRenderer } from "./CompanionRenderer";
import { PetMoodDot } from "./PetMood";
import "./pet.css";

const LazyPetPanel = lazy(() => import("./PetPanel"));

function computePanelPosition(anchorPoint: { x: number; y: number }): React.CSSProperties {
  const viewport = readPetViewport();
  const panelWidth = Math.min(336, viewport.width - 24);
  const gap = 10;

  const anchorCenterX = anchorPoint.x + viewport.petSize / 2;
  const anchorCenterY = anchorPoint.y + viewport.petSize / 2;

  const rawLeft =
    anchorCenterX >= viewport.width / 2
      ? anchorPoint.x + viewport.petSize - panelWidth
      : anchorPoint.x;
  const left = Math.max(12, Math.min(viewport.width - panelWidth - 12, rawLeft));

  if (anchorCenterY >= viewport.height / 2) {
    const bottom = Math.max(12, viewport.height - anchorPoint.y + gap);
    const maxHeight = Math.max(220, Math.min(760, viewport.height - bottom - 12));
    return { left, bottom, maxHeight };
  }

  const top = Math.max(12, anchorPoint.y + viewport.petSize + gap);
  const maxHeight = Math.max(220, Math.min(760, viewport.height - top - 12));
  return { left, top, maxHeight };
}

function ActiveCompanion({
  companion,
  customization,
  displayName,
  reducedMotion,
}: {
  companion: CompanionDefinition;
  customization: CompanionCustomization;
  displayName: string;
  reducedMotion: boolean;
}) {
  const { owner } = useProgressAccess();
  const pet = usePet(companion.id, displayName);
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const moverRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const roaming = usePetRoaming({
    owner,
    companionId: companion.id,
    animationPersonality: customization.animationPersonality,
    mood: pet.mood,
    panelOpen: open,
    isHovered: hovered,
    isFocused: focused,
    interactionPaused: pet.interaction !== "none",
    moverRef,
  });

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        (moverRef.current?.contains(target) || panelRef.current?.contains(target))
      ) {
        return;
      }
      setOpen(false);
    }

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const panelStyle = useMemo(
    () => (open ? computePanelPosition(roaming.anchorPoint) : undefined),
    [open, roaming.anchorPoint],
  );

  const moodLabel = PET_MOOD_META[pet.mood].label;
  const buttonLabel = pet.levelInfo
    ? `${open ? "Close" : "Open"} ${displayName}, Level ${pet.levelInfo.level}, ${moodLabel}`
    : `${open ? "Close" : "Open"} ${displayName}, your coding companion`;

  const bubbleAlignRight =
    typeof window === "undefined" || roaming.anchorPoint.x + 40 >= window.innerWidth / 2;
  const bubbleBelow = typeof window !== "undefined" && roaming.anchorPoint.y < 110;

  return (
    <div
      data-testid="dsa-pet-widget"
      data-companion-id={companion.id}
      data-movement-mode={roaming.effectiveMode}
      data-roaming-paused={roaming.paused ? "true" : "false"}
      data-dragging={roaming.isDragging ? "true" : "false"}
      data-at-default-home={roaming.isAtDefaultHome ? "true" : "false"}
      data-motion-pref={reducedMotion ? "reduced" : "normal"}
      data-interaction={pet.interaction}
      data-treat-balance={pet.treatBalance}
    >
      {/* Screen-reader announcements strictly for meaningful solve/level events */}
      <span className="sr-only" aria-live="polite" role="status">
        {pet.announcement}
      </span>

      {/* Smart viewport-clamped expanded panel anchored cleanly near the companion */}
      {open && (
        <div ref={panelRef} className="byte-panel-shell" style={panelStyle}>
          <Suspense
            fallback={
              <div
                role="status"
                className="rounded-xl border border-border/80 bg-card px-4 py-3 text-xs text-muted-foreground shadow-lg"
              >
                Waking up {displayName}...
              </div>
            }
          >
            <LazyPetPanel
              panelId={panelId}
              companion={companion}
              customization={customization}
              displayName={displayName}
              pet={pet}
              movementMode={roaming.mode}
              reducedMotion={roaming.reducedMotion}
              isAtDefaultHome={roaming.isAtDefaultHome}
              onChangeMovementMode={roaming.setMode}
              onResetPosition={roaming.resetPosition}
              onClose={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
            />
          </Suspense>
        </div>
      )}

      {/* Draggable & home-roaming viewport mover */}
      <div
        ref={moverRef}
        className="byte-roamer"
        data-testid="dsa-pet-roamer"
        data-companion-id={companion.id}
        data-motion={roaming.motion}
        data-facing={roaming.facing}
        data-dragging={roaming.isDragging ? "true" : "false"}
      >
        {!open && !roaming.isDragging && pet.bubbleText && (
          <div
            className={
              bubbleBelow
                ? `byte-bubble-enter absolute top-full mt-2 flex w-max max-w-[14.5rem] items-start gap-1.5 rounded-2xl border border-border/80 bg-card/98 px-3 py-2 text-xs font-medium leading-snug text-foreground shadow-lg ${bubbleAlignRight ? "right-0" : "left-0"}`
                : `byte-bubble-enter absolute bottom-full mb-2 flex w-max max-w-[14.5rem] items-start gap-1.5 rounded-2xl border border-border/80 bg-card/98 px-3 py-2 text-xs font-medium leading-snug text-foreground shadow-lg ${bubbleAlignRight ? "right-0" : "left-0"}`
            }
          >
            <p className="min-w-0 flex-1">{pet.bubbleText}</p>
            <button
              type="button"
              aria-label={`Dismiss ${displayName} message`}
              onClick={pet.dismissBubble}
              className="mt-0.5 shrink-0 cursor-pointer rounded text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden="true" className="size-3" />
            </button>
          </div>
        )}

        <button
          ref={triggerRef}
          type="button"
          aria-label={buttonLabel}
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          data-dragging={roaming.isDragging ? "true" : "false"}
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPointerDown={roaming.dragHandlers.onPointerDown}
          onPointerMove={roaming.dragHandlers.onPointerMove}
          onPointerUp={roaming.dragHandlers.onPointerUp}
          onPointerCancel={roaming.dragHandlers.onPointerCancel}
          onClick={() => {
            if (roaming.consumeSuppressedClick()) return;
            if (!open) {
              pet.dismissBubble();
              if (pet.sessionSleepPhase === "sleeping") {
                pet.wakeCompanion();
              }
            }
            setOpen((prev) => !prev);
          }}
          className="byte-trigger"
        >
          {pet.interaction === "sleeping" && !open && (
            <span aria-hidden="true" className="pet-sleep-zzz">
              Zzz
            </span>
          )}
          <CompanionRenderer
            companionId={companion.id}
            customization={customization}
            mood={pet.mood}
            accessory={pet.visibleAccessory}
            hasSparkleBurst={pet.hasSparkleBurst}
            isReacting={pet.isReacting}
            interaction={pet.interaction}
            isHovered={hovered}
            isDragging={roaming.isDragging}
            reducedMotion={reducedMotion}
            motion={roaming.motion}
            facing={roaming.facing}
            lookDirection={roaming.lookDirection}
            walkCycleMs={roaming.walkCycleMs}
            size={82}
            className="relative z-10 size-[68px] sm:size-[78px]"
          />
          <PetMoodDot
            mood={pet.mood}
            className="absolute bottom-2 right-1.5 z-20 size-2.5 shadow-sm sm:bottom-2.5 sm:right-2"
          />
        </button>
      </div>
    </div>
  );
}

/**
 * Unmounts the active companion completely when disabled so zero animations,
 * roaming loops, bubbles, announcements, or interactions run in distraction-free mode.
 */
export function DSAPet() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { preferences, companion, activeCustomization, displayName, effectiveReducedMotion } =
    useCompanionPreferences();

  if (pathname === "/login" || pathname === "/pet-studio" || !preferences.enabled) {
    return null;
  }

  return (
    <ActiveCompanion
      companion={companion}
      customization={activeCustomization}
      displayName={displayName}
      reducedMotion={effectiveReducedMotion}
    />
  );
}
