import { useEffect, useRef, useState } from "react";
import { Check, Footprints, Hand, Pause, Wind } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { pickCompanionDialogue, type CompanionDefinition } from "@/lib/pet/companion-registry";
import type { PetMood } from "@/lib/pet/pet-engine";
import { computeWalkCycleMs, getMoodRoamingProfile } from "@/lib/pet/pet-movement";
import { cn } from "@/lib/utils";
import { CompanionRenderer } from "@/components/pet/CompanionRenderer";
import { PetDialogue } from "@/components/pet/PetDialogue";
import "@/components/pet/pet.css";
import type { CompanionCustomization } from "@/lib/pet/companion-customization";

interface CompanionPreviewProps {
  companion: CompanionDefinition | null;
  customization?: CompanionCustomization;
  displayName?: string;
  isCurrent: boolean;
  reducedMotion: boolean;
  onClose: () => void;
  onConfirm: (companion: CompanionDefinition) => void;
}

const PREVIEW_MOODS: readonly { id: PetMood; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "happy", label: "Happy" },
  { id: "thinking", label: "Thinking" },
  { id: "sleepy", label: "Sleepy" },
];

export function CompanionPreview({
  companion,
  customization,
  displayName,
  isCurrent,
  reducedMotion,
  onClose,
  onConfirm,
}: CompanionPreviewProps) {
  const [previewMood, setPreviewMood] = useState<PetMood>("idle");
  const [isWalking, setIsWalking] = useState(false);
  const [isFlying, setIsFlying] = useState(false);
  const [isReacting, setIsReacting] = useState(false);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [message, setMessage] = useState("");
  const reactTimerRef = useRef<number | undefined>(undefined);
  const walkFlipTimerRef = useRef<number | undefined>(undefined);
  const interactIndexRef = useRef(0);

  useEffect(() => {
    if (!companion) return;
    setPreviewMood("idle");
    setIsWalking(false);
    setIsFlying(false);
    setIsReacting(false);
    setFacing("right");
    setMessage(pickCompanionDialogue(companion.id, "idle", 0));
  }, [companion]);

  useEffect(() => {
    if (!isWalking || !companion || reducedMotion) return;
    walkFlipTimerRef.current = window.setInterval(() => {
      setFacing((prev) => (prev === "right" ? "left" : "right"));
    }, 2400);
    return () => window.clearInterval(walkFlipTimerRef.current);
  }, [isWalking, companion, reducedMotion]);

  useEffect(() => {
    return () => {
      window.clearTimeout(reactTimerRef.current);
      window.clearInterval(walkFlipTimerRef.current);
    };
  }, []);

  if (!companion) return null;

  const effectiveName = displayName?.trim() || companion.name;
  const profile = getMoodRoamingProfile("idle", companion.id);
  const walkCycleMs = computeWalkCycleMs(profile.speedPxPerSec, profile.stridePx);

  const handleMoodClick = (nextMood: PetMood) => {
    setPreviewMood(nextMood);
    setIsWalking(false);
    setIsFlying(false);
    const category =
      nextMood === "thinking"
        ? "practicing"
        : nextMood === "sleepy"
          ? "sleepy"
          : nextMood === "happy"
            ? "happy"
            : "idle";
    setMessage(pickCompanionDialogue(companion.id, category, 0));
  };

  const handleInteract = () => {
    setIsReacting(true);
    setMessage(pickCompanionDialogue(companion.id, "playful", interactIndexRef.current++));
    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => setIsReacting(false), 680);
  };

  return (
    <Dialog open={Boolean(companion)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent
        data-testid="companion-preview-dialog"
        className="w-[calc(100vw-1.5rem)] max-w-md rounded-3xl p-5 sm:p-6"
      >
        <DialogHeader className="text-left">
          <div className="flex items-center gap-2">
            <DialogTitle className="text-lg font-bold tracking-tight">{effectiveName}</DialogTitle>
            <span className="rounded-full border border-border/80 bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {companion.species}
            </span>
          </div>
          <DialogDescription className="text-xs leading-relaxed">
            {companion.personality} Previewing does not change your saved companion until you
            confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleInteract}
            aria-label={`Interact with ${effectiveName}`}
            className="byte-stage !h-[188px] !w-[216px]"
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
              mood={previewMood}
              motion={
                isFlying && companion.motionPersonality.canHover && !reducedMotion
                  ? "hovering"
                  : isWalking && !reducedMotion
                    ? "walking"
                    : "idle"
              }
              facing={facing}
              walkCycleMs={walkCycleMs}
              isReacting={isReacting}
              reducedMotion={reducedMotion}
              size={172}
              className="size-[164px] sm:size-[172px]"
            />
          </button>

          <div key={message} className="byte-bubble-enter w-full max-w-xs">
            <PetDialogue message={message} />
          </div>

          <p className="text-center text-[11px] text-muted-foreground">
            {companion.motionPersonality.movementStyle}
          </p>

          {/* Preview controls */}
          <div className="flex w-full flex-col gap-2 pt-1">
            <div
              role="group"
              aria-label={`Preview ${effectiveName} mood`}
              className="grid grid-cols-4 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1"
            >
              {PREVIEW_MOODS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={previewMood === item.id && !isWalking}
                  onClick={() => handleMoodClick(item.id)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    previewMood === item.id && !isWalking
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={isWalking ? "secondary" : "outline"}
                size="sm"
                aria-pressed={isWalking}
                disabled={reducedMotion}
                onClick={() => {
                  setPreviewMood("idle");
                  setMessage(pickCompanionDialogue(companion.id, "idle", 0));
                  setIsFlying(false);
                  setIsWalking((prev) => !prev);
                }}
                className="gap-1.5 text-xs cursor-pointer"
              >
                {isWalking ? (
                  <>
                    <Pause aria-hidden="true" className="size-3.5" />
                    Stop walk
                  </>
                ) : (
                  <>
                    <Footprints aria-hidden="true" className="size-3.5" />
                    Preview walk
                  </>
                )}
              </Button>
              {companion.motionPersonality.canHover ? (
                <Button
                  type="button"
                  variant={isFlying ? "secondary" : "outline"}
                  size="sm"
                  aria-pressed={isFlying}
                  disabled={reducedMotion}
                  onClick={() => {
                    setPreviewMood("idle");
                    setMessage(pickCompanionDialogue(companion.id, "idle", 0));
                    setIsWalking(false);
                    setIsFlying((prev) => !prev);
                  }}
                  className="gap-1.5 text-xs cursor-pointer"
                >
                  {isFlying ? (
                    <>
                      <Pause aria-hidden="true" className="size-3.5" />
                      Land
                    </>
                  ) : (
                    <>
                      <Wind aria-hidden="true" className="size-3.5" />
                      Preview flight
                    </>
                  )}
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleInteract}
                  className="gap-1.5 text-xs cursor-pointer"
                >
                  <Hand aria-hidden="true" className="size-3.5" />
                  Say hi
                </Button>
              )}
            </div>
            {companion.motionPersonality.canHover && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleInteract}
                className="w-full gap-1.5 text-xs cursor-pointer"
              >
                <Hand aria-hidden="true" className="size-3.5" />
                Say hi
              </Button>
            )}
            {reducedMotion && (
              <p className="text-center text-[10px] text-muted-foreground">
                Walk preview is paused while Reduced animations are enabled.
              </p>
            )}
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2 sm:gap-2">
          <Button type="button" variant="outline" onClick={onClose} className="cursor-pointer">
            Cancel
          </Button>
          <Button
            type="button"
            onClick={() => {
              onConfirm(companion);
              onClose();
            }}
            className="gap-1.5 cursor-pointer"
          >
            {isCurrent ? (
              <>
                <Check aria-hidden="true" className="size-4" />
                Keep {effectiveName}
              </>
            ) : (
              `Choose ${effectiveName}`
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
