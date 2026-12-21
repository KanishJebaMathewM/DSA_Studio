import type { CompanionId } from "./companion-registry.ts";
import type { PetSoundCue } from "./pet-interactions.ts";

export interface PetSfxPreferences {
  enabled: boolean;
  volume: number;
}

export const PET_SFX_STORAGE_PREFIX = "dsa-studio:pet-sfx-v1:";
export const DEFAULT_PET_SFX_VOLUME = 0.4;
export const DEFAULT_PET_SFX_PREFERENCES: PetSfxPreferences = Object.freeze({
  enabled: true,
  volume: DEFAULT_PET_SFX_VOLUME,
});

export function getPetSfxStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${PET_SFX_STORAGE_PREFIX}${safeOwner}`;
}

export function clampPetSfxVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PET_SFX_VOLUME;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function parsePetSfxPreferences(raw: string | null | undefined): PetSfxPreferences {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ...DEFAULT_PET_SFX_PREFERENCES };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ...DEFAULT_PET_SFX_PREFERENCES };
    }
    const record = parsed as { enabled?: unknown; volume?: unknown };
    return {
      enabled: typeof record.enabled === "boolean" ? record.enabled : true,
      volume:
        typeof record.volume === "number" && Number.isFinite(record.volume)
          ? clampPetSfxVolume(record.volume)
          : DEFAULT_PET_SFX_VOLUME,
    };
  } catch {
    return { ...DEFAULT_PET_SFX_PREFERENCES };
  }
}

export function serializePetSfxPreferences(prefs: PetSfxPreferences): string {
  return JSON.stringify({
    enabled: Boolean(prefs.enabled),
    volume: clampPetSfxVolume(prefs.volume),
  });
}

interface ToneNote {
  freq: number;
  endFreq?: number;
  delay: number;
  dur: number;
  gain: number;
  type?: OscillatorType;
}

/** Original, soft, warm synthesized Web Audio palettes per companion (zero external assets). */
function buildNotes(companionId: CompanionId, cue: PetSoundCue): ToneNote[] {
  switch (companionId) {
    case "gizmo":
      // Bubbly electronic chirps & gentle robotic boops
      if (cue === "pet")
        return [
          { freq: 620, endFreq: 760, delay: 0, dur: 0.08, gain: 0.24, type: "sine" },
          { freq: 860, endFreq: 1020, delay: 0.09, dur: 0.1, gain: 0.22, type: "sine" },
        ];
      if (cue === "eat")
        return [
          { freq: 520, endFreq: 680, delay: 0, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 720, endFreq: 900, delay: 0.09, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 980, endFreq: 1120, delay: 0.18, dur: 0.11, gain: 0.2, type: "sine" },
        ];
      if (cue === "sleep")
        return [
          { freq: 540, endFreq: 420, delay: 0, dur: 0.18, gain: 0.14, type: "sine" },
          { freq: 380, endFreq: 310, delay: 0.19, dur: 0.22, gain: 0.11, type: "sine" },
        ];
      if (cue === "wake")
        return [
          { freq: 440, endFreq: 620, delay: 0, dur: 0.11, gain: 0.18, type: "sine" },
          { freq: 660, endFreq: 880, delay: 0.11, dur: 0.13, gain: 0.2, type: "sine" },
        ];
      if (cue === "milestone")
        return [
          { freq: 523, delay: 0, dur: 0.09, gain: 0.24, type: "triangle" },
          { freq: 659, delay: 0.09, dur: 0.09, gain: 0.24, type: "triangle" },
          { freq: 784, delay: 0.18, dur: 0.1, gain: 0.26, type: "sine" },
          { freq: 1046, delay: 0.29, dur: 0.2, gain: 0.28, type: "sine" },
        ];
      if (cue === "celebrate")
        return [
          { freq: 587, delay: 0, dur: 0.09, gain: 0.24, type: "sine" },
          { freq: 784, delay: 0.09, dur: 0.1, gain: 0.25, type: "sine" },
          { freq: 1046, delay: 0.19, dur: 0.17, gain: 0.26, type: "sine" },
        ];
      return [{ freq: 520, endFreq: 600, delay: 0, dur: 0.14, gain: 0.16, type: "sine" }];

    case "byte":
      // Cute soft baby-duck quacks & gentle squeaks
      if (cue === "pet")
        return [
          { freq: 490, endFreq: 610, delay: 0, dur: 0.09, gain: 0.26, type: "triangle" },
          { freq: 560, endFreq: 700, delay: 0.12, dur: 0.1, gain: 0.24, type: "triangle" },
        ];
      if (cue === "eat")
        return [
          { freq: 420, endFreq: 520, delay: 0, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 460, endFreq: 580, delay: 0.1, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 620, endFreq: 760, delay: 0.2, dur: 0.12, gain: 0.24, type: "sine" },
        ];
      if (cue === "sleep")
        return [{ freq: 440, endFreq: 310, delay: 0, dur: 0.28, gain: 0.13, type: "sine" }];
      if (cue === "wake")
        return [
          { freq: 390, endFreq: 520, delay: 0, dur: 0.11, gain: 0.18, type: "triangle" },
          { freq: 540, endFreq: 680, delay: 0.12, dur: 0.12, gain: 0.2, type: "sine" },
        ];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 523, endFreq: 610, delay: 0, dur: 0.09, gain: 0.25, type: "triangle" },
          { freq: 659, endFreq: 740, delay: 0.1, dur: 0.1, gain: 0.25, type: "triangle" },
          { freq: 784, endFreq: 930, delay: 0.2, dur: 0.18, gain: 0.27, type: "sine" },
        ];
      return [{ freq: 460, endFreq: 530, delay: 0, dur: 0.15, gain: 0.16, type: "sine" }];

    case "pixel":
      // Tiny playful fox yips
      if (cue === "pet")
        return [
          { freq: 680, endFreq: 860, delay: 0, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 740, endFreq: 960, delay: 0.09, dur: 0.08, gain: 0.22, type: "sine" },
        ];
      if (cue === "eat")
        return [
          { freq: 580, endFreq: 700, delay: 0, dur: 0.07, gain: 0.22, type: "triangle" },
          { freq: 760, endFreq: 920, delay: 0.1, dur: 0.1, gain: 0.22, type: "sine" },
        ];
      if (cue === "sleep")
        return [{ freq: 500, endFreq: 350, delay: 0, dur: 0.28, gain: 0.12, type: "sine" }];
      if (cue === "wake")
        return [{ freq: 560, endFreq: 800, delay: 0, dur: 0.14, gain: 0.19, type: "triangle" }];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 587, delay: 0, dur: 0.08, gain: 0.23, type: "triangle" },
          { freq: 740, delay: 0.08, dur: 0.08, gain: 0.24, type: "triangle" },
          { freq: 880, delay: 0.17, dur: 0.16, gain: 0.25, type: "sine" },
        ];
      return [{ freq: 540, endFreq: 620, delay: 0, dur: 0.13, gain: 0.16, type: "sine" }];

    case "mochi":
      // Gentle warm kitten mew & soft purr flutter
      if (cue === "pet")
        return [
          { freq: 520, endFreq: 640, delay: 0, dur: 0.14, gain: 0.21, type: "sine" },
          { freq: 240, endFreq: 210, delay: 0.15, dur: 0.18, gain: 0.13, type: "triangle" },
        ];
      if (cue === "eat")
        return [
          { freq: 440, endFreq: 520, delay: 0, dur: 0.1, gain: 0.2, type: "sine" },
          { freq: 230, endFreq: 205, delay: 0.12, dur: 0.2, gain: 0.12, type: "triangle" },
        ];
      if (cue === "sleep")
        return [
          { freq: 195, endFreq: 170, delay: 0, dur: 0.25, gain: 0.11, type: "triangle" },
          { freq: 185, endFreq: 155, delay: 0.26, dur: 0.24, gain: 0.09, type: "sine" },
        ];
      if (cue === "wake")
        return [{ freq: 460, endFreq: 610, delay: 0, dur: 0.17, gain: 0.18, type: "sine" }];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 523, endFreq: 587, delay: 0, dur: 0.11, gain: 0.22, type: "sine" },
          { freq: 659, endFreq: 784, delay: 0.12, dur: 0.16, gain: 0.24, type: "sine" },
        ];
      return [{ freq: 420, endFreq: 490, delay: 0, dur: 0.18, gain: 0.15, type: "sine" }];

    case "pippin":
      // Sweet penguin chirps & soft rising whistle
      if (cue === "pet")
        return [
          { freq: 720, endFreq: 940, delay: 0, dur: 0.09, gain: 0.2, type: "sine" },
          { freq: 860, endFreq: 1080, delay: 0.1, dur: 0.09, gain: 0.19, type: "sine" },
        ];
      if (cue === "eat")
        return [
          { freq: 640, endFreq: 800, delay: 0, dur: 0.08, gain: 0.19, type: "sine" },
          { freq: 840, endFreq: 1000, delay: 0.1, dur: 0.1, gain: 0.19, type: "sine" },
        ];
      if (cue === "sleep")
        return [{ freq: 620, endFreq: 420, delay: 0, dur: 0.26, gain: 0.11, type: "sine" }];
      if (cue === "wake")
        return [{ freq: 620, endFreq: 900, delay: 0, dur: 0.15, gain: 0.18, type: "sine" }];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 659, delay: 0, dur: 0.08, gain: 0.21, type: "sine" },
          { freq: 784, delay: 0.09, dur: 0.08, gain: 0.22, type: "sine" },
          { freq: 1046, delay: 0.18, dur: 0.18, gain: 0.23, type: "sine" },
        ];
      return [{ freq: 600, endFreq: 700, delay: 0, dur: 0.14, gain: 0.15, type: "sine" }];

    case "rex":
      // Warm soft playful wolf huff & gentle musical howl
      if (cue === "pet")
        return [{ freq: 290, endFreq: 390, delay: 0, dur: 0.16, gain: 0.24, type: "triangle" }];
      if (cue === "eat")
        return [
          { freq: 250, endFreq: 320, delay: 0, dur: 0.08, gain: 0.22, type: "triangle" },
          { freq: 310, endFreq: 380, delay: 0.1, dur: 0.12, gain: 0.22, type: "triangle" },
        ];
      if (cue === "sleep")
        return [{ freq: 270, endFreq: 190, delay: 0, dur: 0.3, gain: 0.14, type: "sine" }];
      if (cue === "wake")
        return [{ freq: 240, endFreq: 370, delay: 0, dur: 0.18, gain: 0.2, type: "triangle" }];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 294, endFreq: 392, delay: 0, dur: 0.16, gain: 0.24, type: "triangle" },
          { freq: 440, endFreq: 587, delay: 0.17, dur: 0.24, gain: 0.24, type: "sine" },
        ];
      return [{ freq: 260, endFreq: 310, delay: 0, dur: 0.17, gain: 0.17, type: "sine" }];

    case "ember":
      // Tiny bubbly magical dragon roar & ember shimmer
      if (cue === "pet")
        return [
          { freq: 320, endFreq: 440, delay: 0, dur: 0.11, gain: 0.23, type: "triangle" },
          { freq: 660, endFreq: 880, delay: 0.1, dur: 0.11, gain: 0.17, type: "sine" },
        ];
      if (cue === "eat")
        return [
          { freq: 300, endFreq: 390, delay: 0, dur: 0.08, gain: 0.22, type: "triangle" },
          { freq: 520, endFreq: 740, delay: 0.09, dur: 0.11, gain: 0.19, type: "sine" },
        ];
      if (cue === "sleep")
        return [{ freq: 310, endFreq: 210, delay: 0, dur: 0.32, gain: 0.13, type: "sine" }];
      if (cue === "wake")
        return [
          { freq: 280, endFreq: 420, delay: 0, dur: 0.14, gain: 0.2, type: "triangle" },
          { freq: 540, endFreq: 720, delay: 0.13, dur: 0.13, gain: 0.18, type: "sine" },
        ];
      if (cue === "milestone" || cue === "celebrate")
        return [
          { freq: 349, endFreq: 440, delay: 0, dur: 0.11, gain: 0.24, type: "triangle" },
          { freq: 523, endFreq: 659, delay: 0.11, dur: 0.12, gain: 0.23, type: "sine" },
          { freq: 784, endFreq: 988, delay: 0.23, dur: 0.2, gain: 0.23, type: "sine" },
        ];
      return [{ freq: 330, endFreq: 400, delay: 0, dur: 0.16, gain: 0.17, type: "triangle" }];
  }
}

class PetSoundEngine {
  private ctx: AudioContext | null = null;
  private busyUntil = 0;
  private lastCueAt = new Map<PetSoundCue, number>();

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx || this.ctx.state === "closed") {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private scheduleNotes(
    ctx: AudioContext,
    companionId: CompanionId,
    cue: PetSoundCue,
    prefs: PetSfxPreferences,
    now: number,
  ): boolean {
    const notes = buildNotes(companionId, cue);
    if (notes.length === 0) return false;

    const masterVol = clampPetSfxVolume(prefs.volume);
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 2600;
    filter.connect(ctx.destination);

    const startTime = ctx.currentTime + 0.01;
    let totalDur = 0;

    try {
      for (const note of notes) {
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();
        osc.type = note.type ?? "sine";
        const t0 = startTime + note.delay;
        const tEnd = t0 + note.dur;
        osc.frequency.setValueAtTime(note.freq, t0);
        if (note.endFreq) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, note.endFreq), tEnd);
        }
        const peak = Math.max(0.0001, note.gain * masterVol);
        gainNode.gain.setValueAtTime(0.0001, t0);
        gainNode.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.025, note.dur * 0.35));
        gainNode.gain.exponentialRampToValueAtTime(0.0001, tEnd);

        osc.connect(gainNode);
        gainNode.connect(filter);
        osc.start(t0);
        osc.stop(tEnd + 0.02);
        totalDur = Math.max(totalDur, note.delay + note.dur + 0.04);
      }

      this.busyUntil = now + Math.max(240, Math.round(totalDur * 1000));
      this.lastCueAt.set(cue, now);
      return true;
    } catch {
      return false;
    }
  }

  public play(
    companionId: CompanionId,
    cue: PetSoundCue,
    prefs: PetSfxPreferences,
    companionEnabled = true,
  ): boolean {
    if (!companionEnabled || !prefs.enabled || prefs.volume <= 0) return false;
    if (typeof document !== "undefined" && document.hidden) return false;

    const now = Date.now();
    if (now < this.busyUntil) return false;
    const prevCueAt = this.lastCueAt.get(cue) ?? 0;
    const minCooldown = cue === "pet" || cue === "eat" ? 420 : 650;
    if (now - prevCueAt < minCooldown) return false;

    const ctx = this.getContext();
    if (!ctx) return false;

    if (ctx.state === "suspended") {
      // Reserve cooldown briefly so rapid clicks don't queue overlapping resumes.
      this.busyUntil = now + 260;
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            this.scheduleNotes(ctx, companionId, cue, prefs, Date.now());
          }
        })
        .catch(() => {});
      return true;
    }

    return this.scheduleNotes(ctx, companionId, cue, prefs, now);
  }

  public dispose(): void {
    if (this.ctx && this.ctx.state !== "closed") {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = null;
    this.busyUntil = 0;
    this.lastCueAt.clear();
  }
}

export const petSoundEngine = new PetSoundEngine();
