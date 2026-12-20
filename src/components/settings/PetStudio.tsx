import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  Footprints,
  Hand,
  Palette,
  Pause,
  RotateCcw,
  Save,
  Shuffle,
  Smile,
  Sparkles,
  UserRound,
  Wind,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { CompanionRenderer } from "@/components/pet/CompanionRenderer";
import { PetDialogue } from "@/components/pet/PetDialogue";
import "@/components/pet/pet.css";
import { useCompanionPreferences } from "@/lib/pet/companion-context";
import {
  ANIMATION_PERSONALITY_META,
  BLUSH_STYLE_META,
  BODY_ACCESSORY_META,
  BROW_STYLE_META,
  COMPANION_STUDIO_SCHEMAS,
  customizationsEqual,
  EAR_DETAIL_META,
  EFFECT_ACCESSORY_META,
  EYE_SCALE_FACTORS,
  EYE_STYLE_META,
  FACE_ACCESSORY_META,
  getAnimationPersonalityMultipliers,
  getDefaultCustomization,
  HEAD_ACCESSORY_META,
  HORN_STYLE_META,
  IRIS_COLORS,
  MAX_COMPANION_NAME_LENGTH,
  PATTERN_META,
  randomizeCustomization,
  resolveCustomizationColors,
  validateCustomization,
  validatePetNameInput,
  type BodyAccessoryId,
  type CompanionCustomization,
  type CompanionEyeScale,
  type CompanionIrisColorId,
  type EffectAccessoryId,
  type FaceAccessoryId,
  type HeadAccessoryId,
} from "@/lib/pet/companion-customization";
import {
  COMPANION_LIST,
  getCompanionDefinition,
  pickCompanionDialogue,
  type CompanionId,
} from "@/lib/pet/companion-registry";
import type { PetMood } from "@/lib/pet/pet-engine";
import { computeWalkCycleMs, getMoodRoamingProfile } from "@/lib/pet/pet-movement";
import { cn } from "@/lib/utils";

type StudioCategory = "identity" | "colors" | "face" | "accessories";

const STUDIO_TABS: readonly { id: StudioCategory; label: string; icon: typeof Palette }[] = [
  { id: "colors", label: "Colors & Pattern", icon: Palette },
  { id: "face", label: "Face", icon: Smile },
  { id: "accessories", label: "Accessories & FX", icon: Sparkles },
  { id: "identity", label: "Name & Motion", icon: UserRound },
];

const PREVIEW_MOODS: readonly { id: PetMood; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "happy", label: "Happy" },
  { id: "excited", label: "Excited" },
  { id: "thinking", label: "Thinking" },
  { id: "sleepy", label: "Sleepy" },
  { id: "missing", label: "Missing" },
];

export function PetStudio() {
  const navigate = useNavigate();
  const {
    preferences,
    effectiveReducedMotion,
    getCompanionCustomization,
    saveCustomization,
    setCharacterId,
  } = useCompanionPreferences();

  const [selectedId, setSelectedId] = useState<CompanionId>(preferences.characterId);
  const [draft, setDraft] = useState<CompanionCustomization>(() =>
    getCompanionCustomization(preferences.characterId),
  );
  const [nameInput, setNameInput] = useState<string>(
    () => getCompanionCustomization(preferences.characterId).customName,
  );
  const [category, setCategory] = useState<StudioCategory>("colors");
  const [previewMood, setPreviewMood] = useState<PetMood>("idle");
  const [isWalking, setIsWalking] = useState(false);
  const [isFlying, setIsFlying] = useState(false);
  const [isReacting, setIsReacting] = useState(false);
  const [facing, setFacing] = useState<"left" | "right">("right");
  const [dialogue, setDialogue] = useState(() =>
    pickCompanionDialogue(preferences.characterId, "idle", 0),
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const reactTimerRef = useRef<number | undefined>(undefined);
  const walkFlipTimerRef = useRef<number | undefined>(undefined);
  const statusTimerRef = useRef<number | undefined>(undefined);
  const tapIndexRef = useRef(0);

  const companion = getCompanionDefinition(selectedId);
  const schema = COMPANION_STUDIO_SCHEMAS[selectedId];
  const savedConfig = getCompanionCustomization(selectedId);
  const nameValidation = validatePetNameInput(nameInput);

  const effectiveDraft = useMemo<CompanionCustomization>(
    () => ({
      ...draft,
      customName: nameValidation.valid ? nameValidation.cleaned : draft.customName,
    }),
    [draft, nameValidation],
  );

  const hasUnsavedChanges =
    !customizationsEqual(effectiveDraft, savedConfig) ||
    nameInput.trim() !== savedConfig.customName;

  const colors = resolveCustomizationColors(selectedId, effectiveDraft);
  const profile = getMoodRoamingProfile("idle", selectedId, effectiveDraft.animationPersonality);
  const animTempo = getAnimationPersonalityMultipliers(effectiveDraft.animationPersonality);
  const walkCycleMs = Math.round(
    computeWalkCycleMs(profile.speedPxPerSec, profile.stridePx) * animTempo.tempoMultiplier,
  );

  // Sync draft when switching which companion is being customized in Studio.
  const handleSelectCharacter = (nextId: CompanionId) => {
    const nextSaved = getCompanionCustomization(nextId);
    setSelectedId(nextId);
    setDraft(nextSaved);
    setNameInput(nextSaved.customName);
    setPreviewMood("idle");
    setIsWalking(false);
    setIsFlying(false);
    setFacing("right");
    setDialogue(pickCompanionDialogue(nextId, "idle", 0));
    setStatusMessage(null);
  };

  useEffect(() => {
    if (!isWalking || effectiveReducedMotion) return;
    walkFlipTimerRef.current = window.setInterval(() => {
      setFacing((prev) => (prev === "right" ? "left" : "right"));
    }, 2200);
    return () => window.clearInterval(walkFlipTimerRef.current);
  }, [isWalking, effectiveReducedMotion]);

  useEffect(() => {
    return () => {
      window.clearTimeout(reactTimerRef.current);
      window.clearInterval(walkFlipTimerRef.current);
      window.clearTimeout(statusTimerRef.current);
    };
  }, []);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const handleMood = (mood: PetMood) => {
    setPreviewMood(mood);
    setIsWalking(false);
    setIsFlying(false);
    const cat =
      mood === "thinking"
        ? "practicing"
        : mood === "sleepy"
          ? "sleepy"
          : mood === "missing"
            ? "missing"
            : mood === "excited"
              ? "solved"
              : mood === "happy"
                ? "happy"
                : "idle";
    setDialogue(pickCompanionDialogue(selectedId, cat, 0));
  };

  const handleInteract = () => {
    setIsReacting(true);
    setDialogue(pickCompanionDialogue(selectedId, "playful", tapIndexRef.current++));
    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => setIsReacting(false), 680);
  };

  const handlePaletteSelect = (paletteId: string) => {
    const palette = schema.palettes.find((p) => p.id === paletteId);
    if (!palette) return;
    const bodyMatch =
      schema.bodySwatches.find((s) => s.value === palette.body)?.id ?? schema.defaultBodyColorId;
    const bellyMatch =
      schema.bellySwatches.find((s) => s.value === palette.belly)?.id ?? schema.defaultBellyColorId;
    const accentMatch =
      schema.accentSwatches.find((s) => s.value === palette.accent)?.id ??
      schema.defaultAccentColorId;
    setDraft((prev) => ({
      ...prev,
      paletteId: palette.id,
      bodyColorId: bodyMatch,
      bellyColorId: bellyMatch,
      accentColorId: accentMatch,
    }));
  };

  const handleRandomize = () => {
    const next = randomizeCustomization(
      selectedId,
      nameValidation.valid ? nameValidation.cleaned : companion.name,
    );
    setDraft(next);
    setNameInput(next.customName);
    setDialogue(pickCompanionDialogue(selectedId, "solved", tapIndexRef.current++));
    flashStatus(`Randomized ${next.customName}'s look — click Save to keep it.`);
  };

  const handleReset = () => {
    const original = getDefaultCustomization(selectedId);
    setDraft(original);
    setNameInput(original.customName);
    flashStatus(`Reset preview to ${companion.name}'s original look. Click Save to apply.`);
  };

  const handleCancel = () => {
    const restored = getCompanionCustomization(selectedId);
    setDraft(restored);
    setNameInput(restored.customName);
    setIsWalking(false);
    setIsFlying(false);
    setPreviewMood("idle");
    void navigate({ to: "/settings" });
  };

  const handleSave = () => {
    if (!nameValidation.valid) {
      setCategory("identity");
      return;
    }
    const finalConfig: CompanionCustomization = validateCustomization(selectedId, {
      ...draft,
      customName: nameValidation.cleaned,
    });
    saveCustomization(selectedId, finalConfig);
    setDraft(finalConfig);
    setNameInput(finalConfig.customName);
    setCharacterId(selectedId);
    flashStatus(`Saved ${finalConfig.customName}'s look!`);
    setDialogue(pickCompanionDialogue(selectedId, "happy", 0));
  };

  const stageLight = `radial-gradient(ellipse at 50% 60%, ${colors.body.highlight}E8 0%, ${colors.accent.light}80 58%, transparent 80%)`;
  const stageDark = `radial-gradient(ellipse at 50% 60%, ${colors.body.value}28 0%, ${colors.accent.value}28 58%, transparent 80%)`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-12">
      {/* Studio Top Bar */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCancel}
              className="-ml-2 h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Back to Settings
            </Button>
            {hasUnsavedChanges && (
              <span
                data-testid="studio-unsaved-badge"
                className="rounded-full border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:border-amber-400/35 dark:bg-amber-950/60 dark:text-amber-200"
              >
                Unsaved changes
              </span>
            )}
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Pet Customization Studio
          </h2>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Design each companion&apos;s own colors, expression, accessories, name, and personality.
          </p>
        </div>

        {/* Character Selector Tabs */}
        <div
          role="group"
          aria-label="Choose companion to customize"
          className="flex flex-wrap gap-1 rounded-xl border border-border/80 bg-muted/45 p-1"
        >
          {COMPANION_LIST.map((item) => {
            const active = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                data-testid={`studio-char-${item.id}`}
                onClick={() => handleSelectCharacter(item.id)}
                className={cn(
                  "cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item.name}
              </button>
            );
          })}
        </div>
      </header>

      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          data-testid="studio-status"
          className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-200"
        >
          <Check aria-hidden="true" className="size-3.5 shrink-0" />
          {statusMessage}
        </p>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* Live Interactive Preview Stage */}
        <section
          aria-label="Live companion preview"
          className="flex flex-col items-center gap-3 rounded-3xl border border-border/80 bg-card p-5 shadow-xs lg:sticky lg:top-20 lg:self-start"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <div className="min-w-0">
              <h3
                data-testid="studio-preview-name"
                className="truncate text-lg font-bold tracking-tight text-foreground"
              >
                {effectiveDraft.customName}
              </h3>
              <p className="text-xs text-muted-foreground">
                {companion.species} · {effectiveDraft.animationPersonality}
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-border/80 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              Live Preview
            </span>
          </div>

          <button
            type="button"
            onClick={handleInteract}
            aria-label={`Interact with ${effectiveDraft.customName}`}
            className="byte-stage !h-[216px] !w-[236px]"
            style={
              {
                "--companion-stage-light": stageLight,
                "--companion-stage-dark": stageDark,
              } as React.CSSProperties
            }
          >
            <CompanionRenderer
              companionId={selectedId}
              customization={effectiveDraft}
              mood={previewMood}
              motion={
                isFlying && companion.motionPersonality.canHover && !effectiveReducedMotion
                  ? "hovering"
                  : isWalking && !effectiveReducedMotion
                    ? "walking"
                    : "idle"
              }
              facing={facing}
              walkCycleMs={walkCycleMs}
              isReacting={isReacting}
              reducedMotion={effectiveReducedMotion}
              size={196}
              className="size-[184px] sm:size-[196px]"
            />
          </button>

          <div key={dialogue} className="byte-bubble-enter w-full max-w-xs">
            <PetDialogue message={dialogue} />
          </div>

          {/* Mood & Walk Preview Bar */}
          <div className="w-full space-y-2 pt-1">
            <div
              role="group"
              aria-label="Preview mood"
              className="grid grid-cols-3 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1"
            >
              {PREVIEW_MOODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={previewMood === m.id && !isWalking}
                  onClick={() => handleMood(m.id)}
                  className={cn(
                    "cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors",
                    previewMood === m.id && !isWalking
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={isWalking ? "secondary" : "outline"}
                size="sm"
                aria-pressed={isWalking}
                disabled={effectiveReducedMotion}
                onClick={() => {
                  setPreviewMood("idle");
                  setDialogue(pickCompanionDialogue(selectedId, "idle", 0));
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
                  disabled={effectiveReducedMotion}
                  onClick={() => {
                    setPreviewMood("idle");
                    setDialogue(pickCompanionDialogue(selectedId, "idle", 0));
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
          </div>

          <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
            {schema.speciesNote}
          </p>
        </section>

        {/* Organized Customization Controls Panel */}
        <section
          aria-label="Customization options"
          className="flex flex-col gap-5 rounded-3xl border border-border/80 bg-card p-4 shadow-xs sm:p-6"
        >
          {/* Category Tabs */}
          <div
            role="tablist"
            aria-label="Customization categories"
            className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1 sm:grid-cols-4"
          >
            {STUDIO_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = category === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setCategory(tab.id)}
                  className={cn(
                    "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Colors & Pattern Tab */}
          {category === "colors" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Curated palettes
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {schema.palettes.map((palette) => {
                    const active = draft.paletteId === palette.id;
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handlePaletteSelect(palette.id)}
                        className={cn(
                          "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "border-border/80 hover:bg-muted/50",
                        )}
                      >
                        <span className="flex shrink-0 -space-x-1.5">
                          <span
                            className="size-4 rounded-full border border-black/15"
                            style={{ backgroundColor: palette.body }}
                          />
                          <span
                            className="size-4 rounded-full border border-black/15"
                            style={{ backgroundColor: palette.belly }}
                          />
                          <span
                            className="size-4 rounded-full border border-black/15"
                            style={{ backgroundColor: palette.accent }}
                          />
                        </span>
                        <span className="min-w-0 truncate text-xs font-medium text-foreground">
                          {palette.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {schema.colorLabels?.body ?? "Body color"}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {schema.bodySwatches.map((swatch) => {
                    const active = draft.bodyColorId === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        aria-label={`Body color: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            bodyColorId: swatch.id,
                            paletteId: "custom",
                          }))
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                            : "border-border/80 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch.value }}
                        />
                        {swatch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {schema.colorLabels?.belly ?? "Belly & chest color"}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {schema.bellySwatches.map((swatch) => {
                    const active = draft.bellyColorId === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        aria-label={`Belly color: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            bellyColorId: swatch.id,
                            paletteId: "custom",
                          }))
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                            : "border-border/80 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch.value }}
                        />
                        {swatch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {schema.colorLabels?.accent ?? "Accent & outfit color"}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {schema.accentSwatches.map((swatch) => {
                    const active = draft.accentColorId === swatch.id;
                    return (
                      <button
                        key={swatch.id}
                        type="button"
                        aria-label={`Accent color: ${swatch.label}`}
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            accentColorId: swatch.id,
                            paletteId: "custom",
                          }))
                        }
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                            : "border-border/80 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch.value }}
                        />
                        {swatch.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Pattern
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {PATTERN_META.filter((p) => schema.supportedPatterns.includes(p.id)).map((p) => {
                    const active = draft.pattern === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft((prev) => ({ ...prev, pattern: p.id }))}
                        className={cn(
                          "flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "border-border/80 hover:bg-muted/50",
                        )}
                      >
                        <span className="text-xs font-semibold text-foreground">{p.label}</span>
                        <span className="text-[10px] text-muted-foreground">{p.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Face Tab */}
          {category === "face" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Eye style
                </h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {EYE_STYLE_META.map((style) => {
                    const active = draft.eyeStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft((prev) => ({ ...prev, eyeStyle: style.id }))}
                        className={cn(
                          "flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "border-border/80 hover:bg-muted/50",
                        )}
                      >
                        <span className="text-xs font-semibold text-foreground">{style.label}</span>
                        <span className="text-[10px] text-muted-foreground">{style.hint}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Mood expressions (like Sleepy and Missing you) always remain expressive with any
                  eye style.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Iris color
                </h4>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(IRIS_COLORS) as CompanionIrisColorId[]).map((id) => {
                    const iris = IRIS_COLORS[id];
                    const active = draft.irisColor === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-label={`Iris color: ${iris.label}`}
                        aria-pressed={active}
                        onClick={() => setDraft((prev) => ({ ...prev, irisColor: id }))}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          active
                            ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                            : "border-border/80 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span
                          className="size-3.5 rounded-full border border-black/20"
                          style={{ backgroundColor: iris.mid }}
                        />
                        {iris.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Eye size
                  </h4>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border/70 bg-muted/45 p-1">
                    {(Object.keys(EYE_SCALE_FACTORS) as CompanionEyeScale[]).map((id) => {
                      const active = draft.eyeScale === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDraft((prev) => ({ ...prev, eyeScale: id }))}
                          className={cn(
                            "cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "bg-card text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {EYE_SCALE_FACTORS[id].label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Eyebrows
                  </h4>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border/70 bg-muted/45 p-1">
                    {BROW_STYLE_META.map((b) => {
                      const active = draft.browStyle === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDraft((prev) => ({ ...prev, browStyle: b.id }))}
                          className={cn(
                            "cursor-pointer rounded-lg px-2 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "bg-card text-foreground shadow-xs"
                              : "text-muted-foreground hover:text-foreground",
                          )}
                        >
                          {b.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Blush style
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {BLUSH_STYLE_META.map((blush) => {
                      const active = draft.blushStyle === blush.id;
                      return (
                        <button
                          key={blush.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setDraft((prev) => ({ ...prev, blushStyle: blush.id }))}
                          className={cn(
                            "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                            active
                              ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                              : "border-border/80 text-muted-foreground hover:text-foreground",
                          )}
                        >
                          <span
                            className="size-3.5 rounded-full border border-black/15"
                            style={{
                              backgroundColor: blush.opacity === 0 ? "transparent" : blush.color,
                            }}
                          />
                          {blush.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-muted/35 px-3.5 py-2">
                  <Label
                    htmlFor="studio-eyelashes-toggle"
                    className="cursor-pointer text-xs font-medium"
                  >
                    Eyelashes
                  </Label>
                  <Switch
                    id="studio-eyelashes-toggle"
                    checked={draft.eyelashes}
                    onCheckedChange={(checked) =>
                      setDraft((prev) => ({ ...prev, eyelashes: checked }))
                    }
                  />
                </div>
              </div>

              {schema.supportedHornStyles && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Horn style
                  </h4>
                  <div className="grid grid-cols-3 gap-2">
                    {HORN_STYLE_META.filter((h) => schema.supportedHornStyles?.includes(h.id)).map(
                      (h) => {
                        const active = (draft.hornStyle ?? schema.defaultHornStyle) === h.id;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDraft((prev) => ({ ...prev, hornStyle: h.id }))}
                            className={cn(
                              "flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors",
                              active
                                ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                                : "border-border/80 hover:bg-muted/50",
                            )}
                          >
                            <span className="text-xs font-semibold text-foreground">{h.label}</span>
                            <span className="text-[10px] text-muted-foreground">{h.hint}</span>
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              )}

              {schema.supportedEarDetails && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Ear detail
                  </h4>
                  <div className="grid grid-cols-3 gap-2">
                    {EAR_DETAIL_META.filter((e) => schema.supportedEarDetails?.includes(e.id)).map(
                      (e) => {
                        const active = (draft.earDetail ?? schema.defaultEarDetail) === e.id;
                        return (
                          <button
                            key={e.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDraft((prev) => ({ ...prev, earDetail: e.id }))}
                            className={cn(
                              "flex cursor-pointer flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors",
                              active
                                ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                                : "border-border/80 hover:bg-muted/50",
                            )}
                          >
                            <span className="text-xs font-semibold text-foreground">{e.label}</span>
                            <span className="text-[10px] text-muted-foreground">{e.hint}</span>
                          </button>
                        );
                      },
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Accessories & FX Tab */}
          {category === "accessories" && (
            <div className="space-y-5">
              <AccessorySlotGrid
                label="Head accessory"
                items={HEAD_ACCESSORY_META.filter((i) =>
                  schema.supportedHeadAccessories.includes(i.id),
                )}
                value={draft.headAccessory}
                onChange={(id) =>
                  setDraft((prev) => ({ ...prev, headAccessory: id as HeadAccessoryId }))
                }
              />

              {schema.supportedFaceAccessories.some((id) => id !== "none") && (
                <AccessorySlotGrid
                  label="Face accessory"
                  items={FACE_ACCESSORY_META.filter((i) =>
                    schema.supportedFaceAccessories.includes(i.id),
                  )}
                  value={draft.faceAccessory}
                  onChange={(id) =>
                    setDraft((prev) => ({ ...prev, faceAccessory: id as FaceAccessoryId }))
                  }
                />
              )}

              <AccessorySlotGrid
                label="Body & outfit"
                items={BODY_ACCESSORY_META.filter((i) =>
                  schema.supportedBodyAccessories.includes(i.id),
                )}
                value={draft.bodyAccessory}
                onChange={(id) =>
                  setDraft((prev) => ({ ...prev, bodyAccessory: id as BodyAccessoryId }))
                }
              />

              <AccessorySlotGrid
                label="Ambient effects"
                items={EFFECT_ACCESSORY_META.filter((i) => schema.supportedEffects.includes(i.id))}
                value={draft.effectAccessory}
                onChange={(id) =>
                  setDraft((prev) => ({ ...prev, effectAccessory: id as EffectAccessoryId }))
                }
              />
            </div>
          )}

          {/* Name & Animation Personality Tab */}
          {category === "identity" && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="studio-pet-name" className="text-sm font-semibold">
                    Custom name for {companion.name}
                  </Label>
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {nameInput.trim().length} / {MAX_COMPANION_NAME_LENGTH}
                  </span>
                </div>
                <Input
                  id="studio-pet-name"
                  value={nameInput}
                  maxLength={MAX_COMPANION_NAME_LENGTH + 4}
                  placeholder={companion.name}
                  onChange={(event) => {
                    const value = event.target.value;
                    setNameInput(value);
                    const check = validatePetNameInput(value);
                    if (check.valid) {
                      setDraft((prev) => ({ ...prev, customName: check.cleaned }));
                    }
                  }}
                  aria-invalid={!nameValidation.valid}
                  className="max-w-sm"
                />
                {!nameValidation.valid ? (
                  <p role="alert" className="text-xs text-destructive">
                    {nameValidation.error}
                  </p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Saved separately for {companion.species}. Renaming never changes your XP,
                    levels, or unlocks.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="text-sm font-semibold text-foreground">Animation personality</h4>
                <div
                  role="group"
                  aria-label="Animation personality"
                  className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                >
                  {ANIMATION_PERSONALITY_META.map((p) => {
                    const active = draft.animationPersonality === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, animationPersonality: p.id }))
                        }
                        className={cn(
                          "flex cursor-pointer flex-col items-start gap-0.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                          active
                            ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                            : "border-border/80 hover:bg-muted/50",
                        )}
                      >
                        <span className="text-xs font-semibold text-foreground">{p.label}</span>
                        <span className="text-[11px] leading-snug text-muted-foreground">
                          {p.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Works alongside your Static/Roaming choice and always honors Reduced animations.
                </p>
              </div>
            </div>
          )}

          {/* Action Footer */}
          <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleRandomize}
                className="gap-1.5 cursor-pointer"
              >
                <Shuffle aria-hidden="true" className="size-3.5" />
                Randomize
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                className="gap-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
                Reset
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCancel}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!nameValidation.valid}
                onClick={handleSave}
                className="gap-1.5 cursor-pointer"
              >
                <Save aria-hidden="true" className="size-3.5" />
                Save
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function AccessorySlotGrid({
  label,
  items,
  value,
  onChange,
}: {
  label: string;
  items: readonly { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </h4>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {items.map((item) => {
          const active = value === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(item.id)}
              className={cn(
                "cursor-pointer rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "border-primary bg-primary/10 text-foreground ring-1 ring-primary/30"
                  : "border-border/80 text-muted-foreground hover:bg-muted/50 hover:text-foreground",
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
