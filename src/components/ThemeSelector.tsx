import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, ChevronRight, Moon, Palette, Sparkles, Sun, Upload } from "lucide-react";
import { useTheme, THEME_PRESETS, getThemePreset } from "@/lib/theme";
import {
  CUSTOM_BACKGROUND_ACCEPT,
  prepareCustomBackground,
  type ProcessedCustomBackground,
} from "@/lib/custom-background";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

export function ThemeSelector() {
  const {
    mode,
    preset,
    isArtworkEnabled,
    isAmbientGlowEnabled,
    isPreferenceRestored,
    customBackgroundUrl,
    hasCustomBackground,
    setMode,
    toggle,
    setPreset,
    cyclePreset,
    setIsArtworkEnabled,
    setIsAmbientGlowEnabled,
    setCustomBackground,
    removeCustomBackground,
  } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<ProcessedCustomBackground | null>(null);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [bgError, setBgError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const draftUrlRef = useRef<string | null>(null);
  const prepareRequestRef = useRef(0);
  const presetButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const isDark = mode === "dark";
  const currentPreset = getThemePreset(preset);
  const activeAccent = isDark ? currentPreset.accentColor.dark : currentPreset.accentColor.light;
  const supportsArtwork = currentPreset.hasArtwork || hasCustomBackground;
  const artworkStatusLabel = !supportsArtwork
    ? "No artwork"
    : isArtworkEnabled
      ? "Artwork on"
      : "Artwork off";

  function clearDraft() {
    prepareRequestRef.current += 1;
    if (draftUrlRef.current) {
      URL.revokeObjectURL(draftUrlRef.current);
      draftUrlRef.current = null;
    }
    setDraft(null);
    setProcessing(false);
  }

  useEffect(() => {
    return () => {
      prepareRequestRef.current += 1;
      if (draftUrlRef.current) {
        URL.revokeObjectURL(draftUrlRef.current);
        draftUrlRef.current = null;
      }
    };
  }, []);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || saving) return;

    const requestId = ++prepareRequestRef.current;
    setBgError("");
    setProcessing(true);
    try {
      const processed = await prepareCustomBackground(file);
      if (requestId !== prepareRequestRef.current) {
        URL.revokeObjectURL(processed.previewUrl);
        return;
      }
      if (draftUrlRef.current) {
        URL.revokeObjectURL(draftUrlRef.current);
      }
      draftUrlRef.current = processed.previewUrl;
      setDraft(processed);
    } catch (error) {
      if (requestId !== prepareRequestRef.current) return;
      setBgError(
        error instanceof Error
          ? error.message
          : "Could not read this image. Try another PNG, JPEG, or WebP file.",
      );
    } finally {
      if (requestId === prepareRequestRef.current) {
        setProcessing(false);
      }
    }
  }

  async function applyDraft() {
    if (!draft || saving) return;
    setBgError("");
    setSaving(true);
    try {
      await setCustomBackground({
        blob: draft.blob,
        name: draft.name,
        width: draft.width,
        height: draft.height,
      });
      clearDraft();
    } catch (error) {
      setBgError(
        error instanceof Error
          ? error.message
          : "Could not save this image on this device. Free up browser storage and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (saving) return;
    setBgError("");
    setSaving(true);
    try {
      await removeCustomBackground();
      clearDraft();
    } catch (error) {
      setBgError(
        error instanceof Error
          ? error.message
          : "Could not remove the saved background. Try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  // Global keyboard shortcut: Press "T" outside input to cycle theme atmospheres
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        cyclePreset();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cyclePreset]);

  const handlePresetKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = THEME_PRESETS.length;
    if (count === 0) return;

    let nextIndex: number | null = null;
    if (e.key === "ArrowDown") {
      nextIndex = (index + 1) % count;
    } else if (e.key === "ArrowUp") {
      nextIndex = (index - 1 + count) % count;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      presetButtonRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      {/* Quick Day / Night Toggle Button */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggle}
        className="h-[var(--ctrl-sm)] w-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] sm:w-[var(--ctrl-md)] text-muted-foreground hover:text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={isDark ? "Switch to day mode" : "Switch to night mode"}
        title={isDark ? "Switch to day mode" : "Switch to night mode"}
      >
        {/* The saved mode is only known in the browser. Until it is restored,
            keep the slot empty so a dark-mode user never sees the moon flash (#17). */}
        {!isPreferenceRestored ? (
          <span aria-hidden="true" className="inline-block h-[var(--icon-sm)] w-[var(--icon-sm)]" />
        ) : isDark ? (
          <Sun className="h-[var(--icon-sm)] w-[var(--icon-sm)]" />
        ) : (
          <Moon className="h-[var(--icon-sm)] w-[var(--icon-sm)]" />
        )}
      </Button>

      {/* Theme Library Popover Trigger */}
      <Popover
        open={isOpen}
        onOpenChange={(open) => {
          setIsOpen(open);
          if (!open) {
            clearDraft();
            setBgError("");
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] px-1.5 sm:gap-1.5 sm:px-3 text-fluid-xs text-muted-foreground hover:text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Open theme library"
            title={`Atmosphere: ${currentPreset.name} (Press T to cycle)`}
          >
            <Palette className="h-[var(--icon-sm)] w-[var(--icon-sm)] text-primary shrink-0" />
            <span className="hidden sm:inline-flex items-center gap-1.5 font-medium text-foreground">
              {currentPreset.name}
              <span
                className="h-[clamp(0.5rem,0.55vw,0.65rem)] w-[clamp(0.5rem,0.55vw,0.65rem)] rounded-full shrink-0 shadow-xs"
                style={{ backgroundColor: activeAccent }}
              />
            </span>
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          sideOffset={6}
          collisionPadding={8}
          aria-labelledby="theme-library-title"
          className="theme-library flex w-[calc(100vw-1rem)] max-w-[21rem] max-h-[min(var(--radix-popover-content-available-height,32rem),32rem)] flex-col overflow-y-auto overscroll-contain p-0 shadow-xl backdrop-blur-md"
        >
          {/* Header & Active State Summary */}
          <div className="shrink-0 border-b px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                  <h3 id="theme-library-title" className="truncate text-sm font-semibold">
                    Theme Library
                  </h3>
                </div>
                <p
                  data-slot="active-theme-summary"
                  className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: activeAccent }}
                  />
                  <span className="truncate font-medium text-foreground">{currentPreset.name}</span>
                  <span aria-hidden="true">·</span>
                  <span data-slot="artwork-status" className="shrink-0">
                    {artworkStatusLabel}
                  </span>
                </p>
              </div>

              <div
                role="group"
                aria-label="Color mode"
                className="inline-flex shrink-0 items-center rounded-md border bg-muted/50 p-0.5"
              >
                {(
                  [
                    ["light", "Light", Sun],
                    ["dark", "Dark", Moon],
                  ] as const
                ).map(([value, label, Icon]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={mode === value}
                    onClick={() => setMode(value)}
                    className="inline-flex min-h-9 items-center gap-1 rounded px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Icon className="h-3 w-3" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bounded Scrollable Theme Presets List */}
          <div className="flex min-h-40 flex-1 flex-col px-3 py-2">
            <div className="mb-1.5 flex shrink-0 items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-muted-foreground">Select environment</p>
              <button
                type="button"
                onClick={cyclePreset}
                className="inline-flex min-h-8 items-center gap-0.5 rounded px-1.5 text-[11px] font-medium text-primary hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title="Cycle to next theme preset"
              >
                <span>Next</span>
                <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>

            <div
              role="group"
              aria-label="Theme presets"
              className="min-h-24 max-h-[min(36dvh,14rem)] space-y-1.5 overflow-y-auto overscroll-contain pr-0.5"
            >
              {THEME_PRESETS.map((p, index) => {
                const isSelected = preset === p.id;
                const thumbUrl = p.thumb ? (isDark ? p.thumb.dark : p.thumb.light) : null;
                const accent = isDark ? p.accentColor.dark : p.accentColor.light;

                return (
                  <button
                    key={p.id}
                    ref={(el) => {
                      presetButtonRefs.current[index] = el;
                    }}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setPreset(p.id)}
                    onKeyDown={(e) => handlePresetKeyDown(e, index)}
                    className={`group flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                        : "border-border hover:border-border/80 hover:bg-muted/40"
                    }`}
                  >
                    {/* Compact thumbnail preview (never fetches full-size background artwork) */}
                    <div className="relative h-9 w-14 shrink-0 overflow-hidden rounded-md border border-border/60 bg-muted/60">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt=""
                          width={56}
                          height={36}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="clean-slate-preview grid h-full w-full place-items-center">
                          <div
                            className="clean-slate-preview-window scale-[0.72]"
                            aria-hidden="true"
                          >
                            <span />
                            <span />
                            <span />
                          </div>
                        </div>
                      )}
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 left-1 h-2 w-2 rounded-full border border-white/60 shadow-xs"
                        style={{ backgroundColor: accent }}
                      />
                    </div>

                    {/* Preset metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-foreground">{p.name}</div>
                      <div className="truncate text-[11px] text-muted-foreground">{p.tagline}</div>
                    </div>

                    {/* Active indicator */}
                    {isSelected && (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xs">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span className="sr-only">Active</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Compact Background, Custom Image & Effects Section */}
          <div
            data-slot="theme-effects-section"
            className="shrink-0 space-y-2.5 border-t bg-muted/20 px-3 py-2.5"
          >
            <p className="text-[11px] font-medium text-muted-foreground">
              Appearance &amp; Effects
            </p>
            <div className="flex min-h-10 items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <Label
                  htmlFor="artwork-toggle"
                  className={`block text-xs font-medium ${
                    supportsArtwork
                      ? "cursor-pointer text-foreground"
                      : "cursor-not-allowed text-muted-foreground"
                  }`}
                >
                  Background Artwork
                </Label>
                <p className="truncate text-[11px] text-muted-foreground">
                  {!supportsArtwork
                    ? "Not used by Clean Slate"
                    : hasCustomBackground && !currentPreset.hasArtwork
                      ? "Show or hide your custom background."
                      : isArtworkEnabled
                        ? "Theme scene visible"
                        : "Scene hidden for focus"}
                </p>
              </div>
              <Switch
                id="artwork-toggle"
                checked={supportsArtwork && isArtworkEnabled}
                disabled={!supportsArtwork}
                onCheckedChange={setIsArtworkEnabled}
              />
            </div>

            <div className="flex min-h-10 items-center justify-between gap-3">
              <div className="min-w-0 space-y-0.5">
                <Label
                  htmlFor="ambient-glow-toggle"
                  className="block cursor-pointer text-xs font-medium text-foreground"
                >
                  Ambient Glow
                </Label>
                <p className="truncate text-[11px] text-muted-foreground">
                  Subtle theme-tinted light along the edges. Static with reduced motion.
                </p>
              </div>
              <Switch
                id="ambient-glow-toggle"
                checked={isAmbientGlowEnabled}
                onCheckedChange={setIsAmbientGlowEnabled}
              />
            </div>

            <div className="space-y-2 border-t border-border/60 pt-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-foreground">Custom background</p>
                  <p className="text-[10px] text-muted-foreground">Stays on this device.</p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={CUSTOM_BACKGROUND_ACCEPT}
                  disabled={processing || saving}
                  aria-label="Choose custom background image"
                  className="sr-only"
                  onChange={(event) => void handleFileChange(event)}
                />
                {!draft && !hasCustomBackground && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={processing || saving}
                    onClick={() => fileInputRef.current?.click()}
                    className="h-8 shrink-0 px-2.5 text-xs"
                  >
                    <Upload aria-hidden="true" className="size-3.5" /> Choose image
                  </Button>
                )}
              </div>

              {processing && (
                <p role="status" className="text-xs text-muted-foreground">
                  Processing image…
                </p>
              )}

              {draft ? (
                <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-2">
                  <img
                    src={draft.previewUrl}
                    alt="Custom background preview"
                    className="h-14 w-full rounded border border-border object-cover"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[11px] text-muted-foreground">
                      {draft.name}
                    </span>
                    <div className="flex shrink-0 gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        onClick={clearDraft}
                        className="h-8 px-2 text-xs"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={saving}
                        onClick={() => void applyDraft()}
                        className="h-8 px-2.5 text-xs"
                      >
                        {saving ? "Saving…" : "Apply"}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                hasCustomBackground &&
                customBackgroundUrl && (
                  <div className="space-y-2 rounded-lg border border-border/70 bg-muted/30 p-2">
                    <img
                      src={customBackgroundUrl}
                      alt="Current custom background"
                      className="h-14 w-full rounded border border-border object-cover"
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={processing || saving}
                        onClick={() => fileInputRef.current?.click()}
                        className="h-8 px-2.5 text-xs"
                      >
                        Replace
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={processing || saving}
                        onClick={() => void handleRemove()}
                        className="h-8 px-2.5 text-xs text-destructive hover:text-destructive"
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                )
              )}

              {bgError && (
                <p role="alert" className="text-xs text-destructive">
                  {bgError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
              <span>
                Press{" "}
                <kbd className="rounded border bg-muted/60 px-1 py-0.5 font-mono text-[10px]">
                  T
                </kbd>{" "}
                to cycle
              </span>
              <span>
                <kbd className="rounded border bg-muted/60 px-1 py-0.5 font-mono text-[10px]">
                  Esc
                </kbd>{" "}
                to close
              </span>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
