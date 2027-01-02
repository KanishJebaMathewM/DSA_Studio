export function createCircuitRoutesSound() {
  let context: AudioContext | null = null;
  let enabled = false;

  function ensureContext(): AudioContext | null {
    if (!enabled || typeof window === "undefined" || typeof window.AudioContext !== "function") {
      return null;
    }
    try {
      context ??= new window.AudioContext();
      if (context.state === "suspended") void context.resume();
      return context;
    } catch {
      return null;
    }
  }

  function playTone(
    frequency: number,
    duration: number,
    delay = 0,
    type: OscillatorType = "triangle",
    peak = 0.045,
  ) {
    const audio = ensureContext();
    if (!audio) return;
    try {
      const start = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // Restricted devices can safely ignore arcade audio.
    }
  }

  return {
    setEnabled(value: boolean) {
      enabled = value;
    },
    step(hop: number) {
      playTone(340 + Math.min(hop, 8) * 35, 0.08);
    },
    undo() {
      playTone(260, 0.08, 0, "sine", 0.035);
    },
    warn() {
      playTone(190, 0.14, 0, "square", 0.025);
    },
    optimal() {
      playTone(523.25, 0.12, 0);
      playTone(659.25, 0.14, 0.08);
      playTone(783.99, 0.22, 0.16);
    },
    timeout() {
      playTone(290, 0.16, 0, "sawtooth", 0.025);
      playTone(210, 0.24, 0.14, "sawtooth", 0.025);
    },
    dispose() {
      if (context) {
        void context.close().catch(() => {
          // Already closed or unsupported.
        });
        context = null;
      }
    },
  };
}
