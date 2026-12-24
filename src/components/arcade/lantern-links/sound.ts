export function createLanternLinksSound() {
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

  function tone(frequency: number, duration: number, type: OscillatorType = "sine", peak = 0.045) {
    const audio = ensureContext();
    if (!audio) return;
    try {
      const start = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      // Restricted environments can ignore arcade audio.
    }
  }

  return {
    setEnabled(value: boolean) {
      enabled = value;
    },
    merge() {
      tone(440, 0.11);
      tone(587.33, 0.14);
    },
    redundant() {
      tone(220, 0.16, "triangle", 0.035);
    },
    undo() {
      tone(392, 0.1);
    },
    win() {
      tone(523.25, 0.12);
      tone(659.25, 0.14);
      tone(783.99, 0.22);
    },
    dispose() {
      if (context) {
        void context.close();
        context = null;
      }
    },
  };
}
