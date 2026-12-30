import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Check, Moon, Palette, Sparkles, Sun, ChevronRight, Upload } from "lucide-react";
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
    isPreferenceRestored,
    customBackgroundUrl,
    hasCustomBackground,
    toggle,
    setPreset,
    cyclePreset,
    setIsArtworkEnabled,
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

  const isDark = mode === "dark";
  const currentPreset = getThemePreset(preset);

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

  return (
    <div className="flex items-center gap-1 sm:gap-2">
      {/* Quick Day / Night Toggle Button */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggle}
        className="h-[var(--ctrl-sm)] w-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] sm:w-[var(--ctrl-md)] text-muted-foreground hover:text-foreground cursor-pointer"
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
            className="h-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] px-1.5 sm:gap-1.5 sm:px-3 text-fluid-xs text-muted-foreground hover:text-foreground cursor-pointer"
            aria-label="Open theme library"
            title={`Atmosphere: ${currentPreset.name} (Press T to cycle)`}
          >
            <Palette className="h-[var(--icon-sm)] w-[var(--icon-sm)] text-primary shrink-0" />
            <span className="hidden sm:inline-flex items-center gap-1.5 font-medium text-foreground">
              {currentPreset.name}
              <span
                className="h-[clamp(0.5rem,0.55vw,0.65rem)] w-[clamp(0.5rem,0.55vw,0.65rem)] rounded-full shrink-0 shadow-xs"
                style={{
                  backgroundColor: isDark
                    ? currentPreset.accentColor.dark
                    : currentPreset.accentColor.light,
                }}
              />
            </span>
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          className="max-h-[min(80dvh,36rem,var(--radix-popover-content-available-height))] w-[calc(100vw-24px)] max-w-sm overflow-y-auto p-3.5 sm:p-4 shadow-xl backdrop-blur-md"
        >
          {/* Header */}
          <div className="mb-3 flex items-center justify-between border-b pb-2">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-sm">Theme Library</h3>
            </div>
            <span className="text-[11px] text-muted-foreground">Study Atmosphere</span>
          </div>

          {/* Theme Presets List */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Select Environment</p>
              <button
                type="button"
                onClick={cyclePreset}
                className="text-[11px] text-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                title="Cycle to next theme preset"
              >
                <span>Next</span>
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
              {THEME_PRESETS.map((p) => {
                const isSelected = preset === p.id;
                const thumbUrl = p.thumb ? (isDark ? p.thumb.dark : p.thumb.light) : null;

                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setPreset(p.id)}
                    className={`group relative flex flex-col overflow-hidden rounded-lg border text-left transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      isSelected
                        ? "border-primary ring-2 ring-primary/20 shadow-sm"
                        : "border-border hover:border-border/80 hover:bg-muted/30"
                    }`}
                  >
                    {/* Thumbnail preview */}
                    <div className="relative h-16 w-full overflow-hidden bg-muted/60">
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={p.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : p.palettePreview ? (
                        <div
                          aria-hidden="true"
                          data-theme-preview={p.id}
                          className="flex h-full w-full items-center justify-center gap-1.5 bg-[var(--canvas)] p-2"
                        >
                          <div className="h-8 w-1/3 rounded border border-border bg-card" />
                          <div className="flex h-8 flex-1 flex-col gap-1 rounded border border-border bg-card p-1.5">
                            <span className="h-1.5 w-1/2 rounded-full bg-primary" />
                            <span className="h-1.5 w-full rounded-full bg-muted" />
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-200 to-slate-400 dark:from-slate-800 dark:to-slate-950 p-2">
                          <div className="h-6 w-full rounded border border-white/20 bg-white/40 dark:border-white/10 dark:bg-white/5" />
                        </div>
                      )}

                      {/* Accent color dot indicator */}
                      <span
                        className="absolute left-2 top-2 h-2.5 w-2.5 rounded-full border border-white/40 shadow-sm"
                        style={{
                          backgroundColor: isDark ? p.accentColor.dark : p.accentColor.light,
                        }}
                        title={`Theme accent color: ${p.name}`}
                      />

                      {isSelected && (
                        <div className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                          <Check className="h-2.5 w-2.5" />
                        </div>
                      )}
                    </div>

                    {/* Metadata */}
                    <div className="p-2">
                      <div className="font-medium text-xs text-foreground truncate">{p.name}</div>
                      <div className="text-[10px] text-muted-foreground line-clamp-1">
                        {p.tagline}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Artwork Toggle (if current preset or custom background supports artwork) */}
          {(currentPreset.hasArtwork || hasCustomBackground) && (
            <div className="mt-4 flex items-center justify-between border-t pt-3">
              <div className="space-y-0.5">
                <Label htmlFor="artwork-toggle" className="text-xs font-medium cursor-pointer">
                  Background Artwork
                </Label>
                <p className="text-[10px] text-muted-foreground">
                  {hasCustomBackground && !currentPreset.hasArtwork
                    ? "Show or hide your custom background without reselecting it."
                    : currentPreset.description}
                </p>
              </div>
              <Switch
                id="artwork-toggle"
                checked={isArtworkEnabled}
                onCheckedChange={setIsArtworkEnabled}
              />
            </div>
          )}

          <div className="mt-3 space-y-2.5 border-t pt-3">
            <div className="flex items-center justify-between gap-2">
              <div>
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
                  className="h-7 px-2.5 text-xs"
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
                  className="h-16 w-full rounded border border-border object-cover"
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
                      className="h-7 px-2 text-xs"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={saving}
                      onClick={() => void applyDraft()}
                      className="h-7 px-2.5 text-xs"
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
                    className="h-16 w-full rounded border border-border object-cover"
                  />
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={processing || saving}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-7 px-2.5 text-xs"
                    >
                      Replace
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={processing || saving}
                      onClick={() => void handleRemove()}
                      className="h-7 px-2.5 text-xs text-destructive hover:text-destructive"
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

          {/* Quick Tip / Keyboard Shortcut Footer */}
          <div className="mt-3 flex items-center justify-between border-t pt-2.5 text-[11px] text-muted-foreground">
            <span>
              Tip: Press{" "}
              <kbd className="rounded border bg-muted/60 px-1 py-0.5 text-[10px] font-mono">T</kbd>{" "}
              to cycle
            </span>
            <span className="text-[10px] text-muted-foreground/80">
              {isDark ? "Night Mode" : "Day Mode"}
            </span>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
