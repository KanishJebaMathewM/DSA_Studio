/**
 * Lightweight Web Audio synthesizer for optional product-tour chimes.
 * Zero network fetches, starts muted, and only creates an AudioContext
 * when the visitor explicitly unmutes.
 */

const SCENE_NOTES_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5] as const;

type AudioWindow = Window & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

export interface ShowcaseAudio {
  unlockAndChime: () => void;
  playSceneTone: (sceneIndex: number) => void;
  playTapTone: () => void;
  playCompleteChord: () => void;
  dispose: () => void;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as AudioWindow;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function createShowcaseAudio(): ShowcaseAudio {
  let ctx: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    const Ctor = getAudioContextConstructor();
    if (!Ctor) return null;
    try {
      if (!ctx) {
        ctx = new Ctor();
      }
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  }

  function playTone(
    freq: number,
    options: { duration?: number; gain?: number; delay?: number; type?: OscillatorType } = {},
  ) {
    const audio = ensureContext();
    if (!audio) return;

    const duration = options.duration ?? 0.28;
    const peakGain = options.gain ?? 0.05;
    const delay = options.delay ?? 0;

    try {
      const start = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = options.type ?? "sine";
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // Ignore audio scheduling errors in restricted browser environments.
    }
  }

  return {
    unlockAndChime() {
      playTone(523.25, { duration: 0.24, gain: 0.055 });
      playTone(659.25, { duration: 0.3, gain: 0.045, delay: 0.07 });
    },
    playSceneTone(sceneIndex: number) {
      const freq = SCENE_NOTES_HZ[sceneIndex % SCENE_NOTES_HZ.length] ?? 523.25;
      playTone(freq, { duration: 0.26, gain: 0.045 });
    },
    playTapTone() {
      playTone(698.46, { duration: 0.11, gain: 0.032, type: "triangle" });
    },
    playCompleteChord() {
      playTone(523.25, { duration: 0.48, gain: 0.045 });
      playTone(659.25, { duration: 0.48, gain: 0.04, delay: 0.06 });
      playTone(783.99, { duration: 0.56, gain: 0.04, delay: 0.12 });
    },
    dispose() {
      if (!ctx) return;
      const current = ctx;
      ctx = null;
      try {
        void current.close().catch(() => {});
      } catch {
        // Ignore close errors.
      }
    },
  };
}
