import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Check,
  Footprints,
  Monitor,
  Moon,
  Move,
  Music,
  Palette,
  Pin,
  RotateCcw,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useCompanionPreferences } from "@/lib/pet/companion-context";
import type { MotionPreference } from "@/lib/pet/companion-preferences";
import type { CompanionDefinition } from "@/lib/pet/companion-registry";
import { MOVEMENT_MODE_COPY } from "@/lib/pet/pet-movement";
import { useSoundscape } from "@/lib/soundscape";
import { getThemePreset, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { CompanionSelector } from "./CompanionSelector";

export function ExperienceSettings() {
  const {
    preferences,
    companion,
    displayName,
    movementMode,
    systemReducedMotion,
    effectiveReducedMotion,
    isAtDefaultHome,
    sfxPreferences,
    setEnabled,
    setCharacterId,
    setMotionPreference,
    setMovementMode,
    setSfxEnabled,
    setSfxVolume,
    playCompanionSound,
    requestResetPosition,
  } = useCompanionPreferences();

  const soundscape = useSoundscape();
  const theme = useTheme();
  const currentPreset = getThemePreset(theme.preset);

  const [confirmation, setConfirmation] = useState<string | null>(null);
  const confirmationTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      window.clearTimeout(confirmationTimerRef.current);
    };
  }, []);

  const flashConfirmation = (message: string) => {
    setConfirmation(message);
    window.clearTimeout(confirmationTimerRef.current);
    confirmationTimerRef.current = window.setTimeout(() => {
      setConfirmation((prev) => (prev === message ? null : prev));
    }, 3200);
  };

  const handleSelectCompanion = (next: CompanionDefinition) => {
    if (next.id === preferences.characterId) return;
    setCharacterId(next.id);
    flashConfirmation(`${next.name} is now your companion. Your XP and progress are preserved.`);
  };

  const handleResetPosition = () => {
    requestResetPosition();
    flashConfirmation(`${displayName} returned to the default corner spot.`);
  };

  const volumePercent = Math.round(soundscape.volume * 100);
  const sfxVolumePercent = Math.round(sfxPreferences.volume * 100);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-10">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Experience &amp; Personalization
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose your coding companion, control ambient music, and tailor workspace motion to
              match how you focus best.
            </p>
          </div>
          {confirmation && (
            <p
              role="status"
              aria-live="polite"
              data-testid="settings-confirmation"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/60 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-200"
            >
              <Check aria-hidden="true" className="size-3.5 shrink-0" />
              {confirmation}
            </p>
          )}
        </div>
      </header>

      {/* A. Coding Companion */}
      <section
        aria-labelledby="settings-companion-heading"
        className="space-y-5 rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-border/60 pb-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles aria-hidden="true" className="size-4 text-primary" />
              <h3 id="settings-companion-heading" className="text-base font-semibold">
                Coding Companion
              </h3>
            </div>
            <p className="max-w-xl text-sm text-muted-foreground">
              Enjoy a little coding companion while you practise. Turn it off whenever you prefer a
              distraction-free workspace.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3 self-start rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2 sm:self-center">
            <Label
              htmlFor="coding-companion-toggle"
              className="cursor-pointer text-xs font-semibold text-foreground"
            >
              {preferences.enabled ? "Enabled" : "Disabled"}
            </Label>
            <Switch
              id="coding-companion-toggle"
              checked={preferences.enabled}
              aria-label="Enable coding companion"
              onCheckedChange={(checked) => {
                setEnabled(checked);
                flashConfirmation(
                  checked
                    ? `${displayName} is back in your workspace.`
                    : "Coding companion hidden. Your XP, level, and unlocks remain saved.",
                );
              }}
            />
          </div>
        </div>

        {!preferences.enabled && (
          <div
            role="status"
            className="rounded-xl border border-border/70 bg-muted/45 px-4 py-3 text-xs text-muted-foreground"
          >
            Your companion is currently hidden and paused for a distraction-free workspace. Your XP,
            levels, unlocked cosmetics, saved position, and selected character are safely preserved
            and will return as soon as you turn it back on.
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-foreground">Select character</h4>
              <p className="text-xs text-muted-foreground">
                Switching companions preserves your XP, level, solved problems, and position.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground">
                Active: <strong className="text-foreground">{displayName}</strong> (
                {companion.species})
              </span>
              <Button asChild variant="outline" size="sm" className="gap-1.5 cursor-pointer">
                <Link to="/pet-studio">
                  <Palette aria-hidden="true" className="size-3.5 text-primary" />
                  Pet Studio
                </Link>
              </Button>
            </div>
          </div>

          <CompanionSelector
            selectedId={preferences.characterId}
            disabled={!preferences.enabled}
            reducedMotion={effectiveReducedMotion}
            onSelect={handleSelectCompanion}
          />
        </div>

        {/* Movement Mode & Position */}
        <div className="grid grid-cols-1 gap-4 border-t border-border/60 pt-5 md:grid-cols-[1fr_auto] md:items-center">
          <div className="space-y-2">
            <div>
              <h4 className="text-sm font-semibold text-foreground">Movement behavior</h4>
              <p className="text-xs text-muted-foreground">
                {effectiveReducedMotion
                  ? `Reduced animations are active — ${displayName} stays calm in Static mode.`
                  : movementMode === "static"
                    ? companion.staticHint.replace(companion.name, displayName)
                    : companion.roamingHint.replace(companion.name, displayName)}
              </p>
            </div>
            <div
              role="group"
              aria-label="Companion movement mode"
              className="grid w-full max-w-sm grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1"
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
                    onClick={() => setMovementMode(option)}
                    className={cn(
                      "flex cursor-pointer flex-col items-center gap-0.5 rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      selected
                        ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                      <Icon aria-hidden="true" className="size-3.5" />
                      {meta.label}
                    </span>
                    <span className="text-[11px] opacity-80">{meta.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col items-start gap-2 md:items-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isAtDefaultHome}
              onClick={handleResetPosition}
              className="gap-1.5 cursor-pointer"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reset position
            </Button>
            <p className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Move aria-hidden="true" className="size-3 shrink-0" />
              Drag your companion anywhere on screen to move its home spot.
            </p>
          </div>
        </div>

        {/* Companion Sound Effects (independent of background music) */}
        <div className="space-y-3 border-t border-border/60 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h4 className="text-sm font-semibold text-foreground">Companion sound effects</h4>
              <p className="text-xs text-muted-foreground">
                Soft, character-specific chirps, purrs, and celebration chimes. Independent of
                background music.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!preferences.enabled || !sfxPreferences.enabled || sfxVolumePercent === 0}
                onClick={() => playCompanionSound("pet")}
                className="h-8 gap-1.5 text-xs cursor-pointer"
              >
                <Volume2 aria-hidden="true" className="size-3.5" />
                Test sound
              </Button>
              <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/40 px-3 py-1.5">
                <Label
                  htmlFor="companion-sfx-toggle"
                  className="cursor-pointer text-xs font-semibold text-foreground"
                >
                  {sfxPreferences.enabled ? "On" : "Off"}
                </Label>
                <Switch
                  id="companion-sfx-toggle"
                  checked={sfxPreferences.enabled}
                  aria-label="Toggle companion sound effects"
                  onCheckedChange={(checked) => {
                    setSfxEnabled(checked);
                    flashConfirmation(
                      checked
                        ? "Companion sound effects enabled."
                        : "Companion sound effects muted.",
                    );
                  }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 max-w-md">
              <Label
                htmlFor="companion-sfx-volume-slider"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground"
              >
                {sfxVolumePercent === 0 || !sfxPreferences.enabled ? (
                  <VolumeX aria-hidden="true" className="size-3.5 text-muted-foreground" />
                ) : (
                  <Volume2 aria-hidden="true" className="size-3.5 text-muted-foreground" />
                )}
                Effects volume
              </Label>
              <span
                data-testid="sfx-volume-value"
                className="text-xs font-semibold tabular-nums text-muted-foreground"
              >
                {sfxVolumePercent}%
              </span>
            </div>
            <Slider
              id="companion-sfx-volume-slider"
              min={0}
              max={100}
              step={1}
              value={[sfxVolumePercent]}
              aria-label="Companion sound effects volume"
              onValueChange={([next]) => {
                if (typeof next === "number") {
                  setSfxVolume(next / 100);
                }
              }}
              className="max-w-md cursor-pointer"
            />
          </div>
        </div>
      </section>

      {/* B. Music & Audio */}
      <section
        aria-labelledby="settings-audio-heading"
        className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-border/60 pb-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Music aria-hidden="true" className="size-4 text-primary" />
              <h3 id="settings-audio-heading" className="text-base font-semibold">
                Music &amp; Audio
              </h3>
            </div>
            <p className="max-w-xl text-sm text-muted-foreground">
              Calm looping lo-fi background music that continues playing smoothly as you navigate
              between pages.
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-3 self-start rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2 sm:self-center">
            <Label
              htmlFor="background-music-toggle"
              className="cursor-pointer text-xs font-semibold text-foreground"
            >
              {soundscape.isOn ? "On" : "Off"}
            </Label>
            <Switch
              id="background-music-toggle"
              checked={soundscape.isOn}
              aria-label="Toggle background music"
              onCheckedChange={(checked) => {
                soundscape.setEnabled(checked);
              }}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <Label
              htmlFor="music-volume-slider"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground"
            >
              {volumePercent === 0 ? (
                <VolumeX aria-hidden="true" className="size-4 text-muted-foreground" />
              ) : (
                <Volume2 aria-hidden="true" className="size-4 text-muted-foreground" />
              )}
              Volume
            </Label>
            <span
              data-testid="music-volume-value"
              className="text-xs font-semibold tabular-nums text-muted-foreground"
            >
              {volumePercent}%
            </span>
          </div>
          <Slider
            id="music-volume-slider"
            min={0}
            max={100}
            step={1}
            value={[volumePercent]}
            aria-label="Background music volume"
            onValueChange={([next]) => {
              if (typeof next === "number") {
                soundscape.setVolume(next / 100);
              }
            }}
            className="max-w-md cursor-pointer"
          />
          {soundscape.error ? (
            <p role="alert" className="text-xs text-destructive">
              {soundscape.error}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Your audio preference saves automatically across visits. Some browsers require a click
              before resuming playback after reload.
            </p>
          )}
        </div>
      </section>

      {/* C. Motion Preferences & D. Workspace Experience */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section
          aria-labelledby="settings-motion-heading"
          className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Monitor aria-hidden="true" className="size-4 text-primary" />
              <h3 id="settings-motion-heading" className="text-base font-semibold">
                Motion Preferences
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Reduce companion animations and roaming motion whenever you want a calmer screen.
            </p>
          </div>

          <div
            role="group"
            aria-label="Motion preferences"
            className="grid grid-cols-2 gap-1 rounded-xl border border-border/70 bg-muted/45 p-1"
          >
            {(
              [
                {
                  id: "normal" as MotionPreference,
                  label: "Normal animations",
                  hint: "Blinks, walks, and gentle reactions",
                },
                {
                  id: "reduced" as MotionPreference,
                  label: "Reduced animations",
                  hint: "Calm static posture",
                },
              ] as const
            ).map((option) => {
              const selected = preferences.motionPreference === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setMotionPreference(option.id);
                    flashConfirmation(
                      option.id === "reduced"
                        ? "Reduced animations enabled."
                        : "Normal animations restored.",
                    );
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-0.5 rounded-lg px-2.5 py-2 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "bg-card text-foreground shadow-xs ring-1 ring-border/70"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span className="text-xs font-semibold">{option.label}</span>
                  <span className="text-[10px] opacity-80">{option.hint}</span>
                </button>
              );
            })}
          </div>

          {systemReducedMotion && (
            <p className="rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              Your operating system&apos;s reduced-motion setting is active. DSA Studio respects it
              automatically and keeps companion movement paused.
            </p>
          )}
        </section>

        <section
          aria-labelledby="settings-workspace-heading"
          className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-xs sm:p-6"
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Palette aria-hidden="true" className="size-4 text-primary" />
              <h3 id="settings-workspace-heading" className="text-base font-semibold">
                Workspace Experience
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Adjust appearance controls powered by your active theme ({currentPreset.name}).
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 px-3.5 py-2.5">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-foreground">Appearance</p>
                <p className="text-xs text-muted-foreground">
                  Currently using {theme.mode === "dark" ? "night" : "day"} mode.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={theme.toggle}
                className="gap-1.5 cursor-pointer"
              >
                {theme.mode === "dark" ? (
                  <>
                    <Sun aria-hidden="true" className="size-3.5" />
                    Day mode
                  </>
                ) : (
                  <>
                    <Moon aria-hidden="true" className="size-3.5" />
                    Night mode
                  </>
                )}
              </Button>
            </div>

            {theme.preset !== "clean-slate" && (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/35 px-3.5 py-2.5">
                <div className="space-y-0.5">
                  <Label
                    htmlFor="settings-artwork-toggle"
                    className="cursor-pointer text-sm font-medium text-foreground"
                  >
                    Background artwork
                  </Label>
                  <p className="text-xs text-muted-foreground">{currentPreset.tagline}</p>
                </div>
                <Switch
                  id="settings-artwork-toggle"
                  checked={theme.isArtworkEnabled}
                  onCheckedChange={theme.setIsArtworkEnabled}
                />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
