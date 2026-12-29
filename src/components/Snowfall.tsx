import { useEffect, useState } from "react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import "./Snowfall.css";

// Seeded PRNG (mulberry32) for deterministic, varied particle config.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARTICLE_COUNT_DESKTOP = 120;
const PARTICLE_COUNT_TEST = 160; // for density testing

// Deterministic particle configuration. Fixed at module level so SSR and
// client render identically and there is no per-render regeneration.
const PARTICLES = (() => {
  const r = rng(0x5eed1234);
  const count = PARTICLE_COUNT_TEST;
  const particles: {
    x: string;
    size: string;
    delay: string;
    duration: string;
    drift: string;
    opacity: string;
    blur: string;
    type: "speck" | "circle" | "flake";
  }[] = [];

  for (let i = 0; i < count; i++) {
    // Stratified horizontal positioning: even coverage across the viewport.
    const x = ((i + r()) / count) * 100;
    const typeRoll = r();
    const type: "speck" | "circle" | "flake" =
      typeRoll < 0.7 ? "speck" : typeRoll < 0.9 ? "circle" : "flake";

    const sizeBase = type === "speck" ? 0.9 : type === "circle" ? 2.2 : 2.8;
    const sizeJitter = type === "speck" ? 0.5 : type === "circle" ? 0.9 : 0.7;
    const durationBase = type === "speck" ? 10 : type === "circle" ? 8 : 7;
    const duration = durationBase + r() * 6;
    const delay = -(r() * duration); // distribute along falling trajectory

    particles.push({
      x: `${x.toFixed(2)}%`,
      size: `${(sizeBase + r() * sizeJitter).toFixed(2)}px`,
      delay: `${delay.toFixed(2)}s`,
      duration: `${duration.toFixed(2)}s`,
      drift: `${(-45 + r() * 90).toFixed(0)}px`,
      opacity: ((type === "speck" ? 0.4 : type === "circle" ? 0.55 : 0.5) + r() * 0.15).toFixed(2),
      blur: `${(type === "speck" ? 0 : type === "circle" ? 0.4 : 0.6).toFixed(2)}px`,
      type,
    });
  }
  return particles;
})();

interface SnowfallProps {
  enabled: boolean;
}

export function Snowfall({ enabled }: SnowfallProps) {
  const reducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setPaused(document.visibilityState === "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  if (!enabled || reducedMotion) return null;

  return (
    <div
      className="snowfall-layer"
      aria-hidden="true"
      style={{ ["--play" as string]: paused ? "paused" : "running" }}
    >
      {PARTICLES.map((p, i) => (
        <span
          key={i}
          className={`snow-particle snow-particle--${p.type}`}
          style={{
            ["--x" as string]: p.x,
            ["--size" as string]: p.size,
            ["--drift" as string]: p.drift,
            ["--opacity" as string]: p.opacity,
            ["--blur" as string]: p.blur,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}
    </div>
  );
}
