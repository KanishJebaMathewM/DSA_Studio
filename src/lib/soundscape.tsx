import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const TRACK_URL =
  "https://archive.org/download/gs_lo-fi-hip-hop-late-night-lofi-hiphop-focus-music-for-streaming-gaming-working/01%20Background%20Lofi%20Music.mp3";
export const SOUNDSCAPE_STORAGE_KEY = "dsa-studio-soundscape-enabled";
export const SOUNDSCAPE_VOLUME_STORAGE_KEY = "dsa-studio-soundscape-volume";
export const DEFAULT_SOUNDSCAPE_VOLUME = 0.35;

export function clampSoundscapeVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SOUNDSCAPE_VOLUME;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

function readStoredVolume(): number {
  if (typeof window === "undefined") return DEFAULT_SOUNDSCAPE_VOLUME;
  try {
    const raw = window.localStorage.getItem(SOUNDSCAPE_VOLUME_STORAGE_KEY);
    if (raw === null) return DEFAULT_SOUNDSCAPE_VOLUME;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? clampSoundscapeVolume(parsed) : DEFAULT_SOUNDSCAPE_VOLUME;
  } catch {
    return DEFAULT_SOUNDSCAPE_VOLUME;
  }
}

interface SoundscapeContextValue {
  isOn: boolean;
  volume: number;
  error: string | null;
  toggle: () => void;
  setEnabled: (enabled: boolean) => void;
  setVolume: (volume: number) => void;
}

const SoundscapeContext = createContext<SoundscapeContextValue | null>(null);

export function SoundscapeProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userDisabledRef = useRef<boolean>(true);
  const cleanupGestureRef = useRef<(() => void) | null>(null);
  const [isOn, setIsOn] = useState(false);
  const [volume, setVolumeState] = useState<number>(DEFAULT_SOUNDSCAPE_VOLUME);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(SOUNDSCAPE_STORAGE_KEY);
    } catch {
      saved = null;
    }
    const savedVolume = readStoredVolume();
    // Default to off unless explicitly enabled by user.
    const shouldPlay = saved === "true";

    const audio = new Audio(TRACK_URL);
    audio.loop = true;
    audio.volume = savedVolume;
    audio.preload = shouldPlay ? "auto" : "none";
    audioRef.current = audio;
    setVolumeState(savedVolume);

    if (!shouldPlay) {
      userDisabledRef.current = true;
      setIsOn(false);
    } else {
      userDisabledRef.current = false;
      setIsOn(true);

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          // If browser autoplay policy prevents unmuted playback without interaction,
          // attach a one-time gesture listener so it starts on the user's first interaction.
          if (userDisabledRef.current) return;

          const startOnGesture = () => {
            if (userDisabledRef.current || !audioRef.current) return;
            audioRef.current.play().catch((playErr) => {
              console.warn("Failed to start soundscape on interaction:", playErr);
            });
            cleanup();
          };

          const cleanup = () => {
            window.removeEventListener("pointerdown", startOnGesture);
            window.removeEventListener("keydown", startOnGesture);
            cleanupGestureRef.current = null;
          };

          cleanupGestureRef.current = cleanup;
          window.addEventListener("pointerdown", startOnGesture, { once: true, passive: true });
          window.addEventListener("keydown", startOnGesture, { once: true, passive: true });
        });
      }
    }

    // Sync enabled state and volume across multiple tabs.
    const handleStorageChange = (e: StorageEvent) => {
      if ((e.key === SOUNDSCAPE_STORAGE_KEY || e.key === null) && audioRef.current) {
        if (e.newValue === "true") {
          userDisabledRef.current = false;
          setIsOn(true);
          setError(null);
          audioRef.current.play().catch(() => {});
        } else {
          userDisabledRef.current = true;
          cleanupGestureRef.current?.();
          audioRef.current.pause();
          setIsOn(false);
        }
      }
      if ((e.key === SOUNDSCAPE_VOLUME_STORAGE_KEY || e.key === null) && audioRef.current) {
        const nextVol = readStoredVolume();
        audioRef.current.volume = nextVol;
        setVolumeState(nextVol);
      }
    };
    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      cleanupGestureRef.current?.();
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, []);

  const setEnabled = useCallback((nextEnabled: boolean) => {
    const audio = audioRef.current;
    if (!nextEnabled) {
      userDisabledRef.current = true;
      cleanupGestureRef.current?.();
      audio?.pause();
      setIsOn(false);
      setError(null);
      try {
        localStorage.setItem(SOUNDSCAPE_STORAGE_KEY, "false");
      } catch {
        // Ignore storage errors.
      }
      return;
    }

    userDisabledRef.current = false;
    cleanupGestureRef.current?.();
    setError(null);
    if (!audio) {
      setIsOn(true);
      try {
        localStorage.setItem(SOUNDSCAPE_STORAGE_KEY, "true");
      } catch {
        // Ignore storage errors.
      }
      return;
    }

    audio.preload = "auto";
    audio
      .play()
      .then(() => {
        setIsOn(true);
        try {
          localStorage.setItem(SOUNDSCAPE_STORAGE_KEY, "true");
        } catch {
          // Ignore storage errors.
        }
      })
      .catch((err) => {
        console.warn("Failed to play soundscape:", err);
        setIsOn(false);
        userDisabledRef.current = true;
        setError("Playback couldn't start. Check your browser audio permissions or connection.");
        try {
          localStorage.setItem(SOUNDSCAPE_STORAGE_KEY, "false");
        } catch {
          // Ignore storage errors.
        }
      });
  }, []);

  const toggle = useCallback(() => {
    setEnabled(!isOn);
  }, [isOn, setEnabled]);

  const setVolume = useCallback((nextVolume: number) => {
    const clamped = clampSoundscapeVolume(nextVolume);
    setVolumeState(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
    try {
      localStorage.setItem(SOUNDSCAPE_VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  const value = useMemo<SoundscapeContextValue>(
    () => ({ isOn, volume, error, toggle, setEnabled, setVolume }),
    [isOn, volume, error, toggle, setEnabled, setVolume],
  );

  return <SoundscapeContext.Provider value={value}>{children}</SoundscapeContext.Provider>;
}

export function useSoundscape(): SoundscapeContextValue {
  const ctx = useContext(SoundscapeContext);
  if (!ctx) {
    throw new Error("useSoundscape must be used within a SoundscapeProvider");
  }
  return ctx;
}
