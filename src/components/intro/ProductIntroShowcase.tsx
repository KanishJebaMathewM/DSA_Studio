import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type TouchEvent as ReactTouchEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Folders,
  Gamepad2,
  Highlighter,
  Lock,
  Palette,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  StickyNote,
  Timer,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StudioLogo } from "@/components/StudioLogo";
import type { Rating } from "@/lib/revision-schedule";
import {
  DEMO_ARCADE_GAMES,
  DEMO_BASE_STATS,
  DEMO_EDGES,
  DEMO_NODES,
  DEMO_PROBLEM,
  DEMO_RATING_PREVIEWS,
  DEMO_THEMES,
  DEMO_TOPIC_TRACKS,
  DEMO_TRACE_FRAMES,
  INTRO_SCENES,
  LAB_VIEW_DESCRIPTIONS,
  type LabViewMode,
} from "./product-intro-data";
import "./product-intro.css";

export interface ProductIntroShowcaseProps {
  onSkip: () => void;
  onComplete: () => void;
  onSignIn: () => void;
  initialReducedMotion?: boolean;
}

function edgeId(from: string, to: string): string {
  return `${from}-${to}`;
}

function nodeById(id: string) {
  return DEMO_NODES.find((node) => node.id === id) ?? DEMO_NODES[0];
}

function usePrefersReducedMotion(override?: boolean): boolean {
  const [prefers, setPrefers] = useState<boolean>(() => {
    if (override !== undefined) return override;
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (override !== undefined) {
      setPrefers(override);
      return;
    }
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPrefers(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    return undefined;
  }, [override]);

  return prefers;
}

function playSoftTone(muted: boolean, frequency: number, duration = 0.08): void {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    window.setTimeout(
      () => {
        void ctx.close().catch(() => {});
      },
      duration * 1000 + 80,
    );
  } catch {
    // Audio feedback is strictly optional.
  }
}

export function ProductIntroShowcase({
  onSkip,
  onComplete,
  onSignIn,
  initialReducedMotion,
}: ProductIntroShowcaseProps) {
  const reducedMotion = usePrefersReducedMotion(initialReducedMotion);
  const [sceneIndex, setSceneIndex] = useState(0);
  // Start muted per requirements; user can explicitly toggle audio feedback on.
  const [muted, setMuted] = useState(true);
  // Never auto-advance under reduced motion so content stays settled until user acts.
  const [paused, setPaused] = useState(() => reducedMotion);

  // Interactive moment states (fictional demo state only; never mutates real progress)
  const [traceIndex, setTraceIndex] = useState(2);
  const [labMode, setLabMode] = useState<LabViewMode>("3D");
  const [selectedTrackId, setSelectedTrackId] = useState(DEMO_TOPIC_TRACKS[0].id);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [demoSolved, setDemoSolved] = useState(() => reducedMotion);
  const [demoInteracted, setDemoInteracted] = useState(false);
  const [selectedRating, setSelectedRating] = useState<Rating>("Good");

  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastSceneRef = useRef(0);

  const scene = INTRO_SCENES[sceneIndex];
  const isFirst = sceneIndex === 0;
  const isLast = sceneIndex === INTRO_SCENES.length - 1;

  useEffect(() => {
    if (reducedMotion) {
      setPaused(true);
    }
  }, [reducedMotion]);

  // Capture focus on entry and restore on close.
  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    titleRef.current?.focus({ preventScroll: true });

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
      if (previous && document.contains(previous)) {
        previous.focus({ preventScroll: true });
      } else {
        document.getElementById("workspace-main")?.focus({ preventScroll: true });
      }
    };
  }, []);

  // Restore focus to the new scene heading whenever switching scenes drops focus outside the dialog.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.contains(document.activeElement)) {
      titleRef.current?.focus({ preventScroll: true });
    }
  }, [sceneIndex]);

  // Optional gentle sound cue when moving between scenes after user unmutes.
  useEffect(() => {
    if (lastSceneRef.current !== sceneIndex) {
      playSoftTone(muted, 320 + sceneIndex * 32, 0.09);
      lastSceneRef.current = sceneIndex;
    }
  }, [sceneIndex, muted]);

  // Auto-advance timer (disabled on last scene, while paused, or under reduced motion).
  useEffect(() => {
    if (paused || reducedMotion || isLast) return;
    const timer = window.setTimeout(() => {
      setSceneIndex((prev) => Math.min(prev + 1, INTRO_SCENES.length - 1));
    }, scene.durationMs);
    return () => window.clearTimeout(timer);
  }, [paused, reducedMotion, isLast, scene.durationMs, sceneIndex]);

  // Choreograph the Study solve beat automatically during playback (settled immediately in reduced motion).
  useEffect(() => {
    if (scene.id !== "study") return;
    if (reducedMotion) {
      setDemoSolved(true);
      return;
    }
    if (demoInteracted || demoSolved || paused) return;
    const timer = window.setTimeout(() => {
      setDemoSolved(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [scene.id, reducedMotion, demoInteracted, demoSolved, paused]);

  const goToScene = useCallback((nextIndex: number, pausePlayback = false) => {
    const clamped = Math.max(0, Math.min(INTRO_SCENES.length - 1, nextIndex));
    setSceneIndex(clamped);
    if (pausePlayback) setPaused(true);
  }, []);

  const handleNext = useCallback(() => {
    if (isLast) {
      onComplete();
      return;
    }
    setSceneIndex((prev) => Math.min(prev + 1, INTRO_SCENES.length - 1));
  }, [isLast, onComplete]);

  const handlePrev = useCallback(() => {
    setSceneIndex((prev) => Math.max(0, prev - 1));
    setPaused(true);
  }, []);

  const handleReplay = useCallback(() => {
    setSceneIndex(0);
    setTraceIndex(0);
    setShowAnnotations(true);
    setDemoSolved(reducedMotion);
    setDemoInteracted(false);
    setSelectedRating("Good");
    setPaused(reducedMotion);
  }, [reducedMotion]);

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onSkip();
        return;
      }

      // Focus trap inside the modal dialog.
      if (event.key === "Tab") {
        const container = dialogRef.current;
        if (!container) return;
        const focusable = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null || el === document.activeElement);
        if (focusable.length === 0) return;
        const firstEl = focusable[0];
        const lastEl = focusable[focusable.length - 1];
        const active = document.activeElement;
        if (event.shiftKey) {
          if (active === firstEl || !container.contains(active) || active === titleRef.current) {
            event.preventDefault();
            lastEl.focus();
          }
        } else if (active === lastEl || !container.contains(active)) {
          event.preventDefault();
          firstEl.focus();
        }
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        setPaused(true);
        setSceneIndex((prev) => Math.min(prev + 1, INTRO_SCENES.length - 1));
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setPaused(true);
        setSceneIndex((prev) => Math.max(0, prev - 1));
        return;
      }

      if (
        event.key === " " &&
        event.target instanceof HTMLElement &&
        !event.target.closest("button, a, input, select, textarea")
      ) {
        event.preventDefault();
        if (!reducedMotion) {
          setPaused((prev) => !prev);
        }
      }
    },
    [onSkip, reducedMotion],
  );

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) > 64 && Math.abs(dy) < 48) {
      if (dx < 0 && !isLast) {
        goToScene(sceneIndex + 1, true);
      } else if (dx > 0 && !isFirst) {
        goToScene(sceneIndex - 1, true);
      }
    }
  };

  const activeRatingInfo = useMemo(
    () =>
      DEMO_RATING_PREVIEWS.find((item) => item.rating === selectedRating) ??
      DEMO_RATING_PREVIEWS[2],
    [selectedRating],
  );

  return (
    <div
      className="product-intro-backdrop fixed inset-0 z-[100] flex items-center justify-center bg-[#06080d]/72 p-2.5 backdrop-blur-md sm:p-5"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-testid="product-intro-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onSkip();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-intro-title"
        aria-describedby="product-intro-caption"
        data-scene-index={sceneIndex}
        data-scene-id={scene.id}
        onKeyDown={handleKeyDown}
        className="product-intro-dialog flex max-h-[calc(100dvh-1.25rem)] w-full max-w-[920px] flex-col overflow-hidden rounded-2xl border border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.68),0_0_0_1px_rgba(255,255,255,0.04)] sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-3xl"
      >
        {/* Top bar */}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/8 px-4 py-3 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.05] p-1 sm:size-9">
              <StudioLogo className="size-full rounded-md object-contain" />
            </div>
            <span className="truncate text-sm font-semibold tracking-tight text-slate-50">
              DSA Studio
            </span>
            <span className="hidden rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-medium text-slate-300 sm:inline-flex">
              Workspace tour
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setMuted((prev) => {
                  const next = !prev;
                  if (!next) playSoftTone(false, 420, 0.08);
                  return next;
                });
              }}
              aria-pressed={!muted}
              aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/14 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.1] focus-visible:outline-2 focus-visible:outline-indigo-300 sm:min-h-9"
            >
              {muted ? (
                <VolumeX aria-hidden="true" className="size-3.5 text-slate-400" />
              ) : (
                <Volume2 aria-hidden="true" className="size-3.5 text-indigo-300" />
              )}
              <span>{muted ? "Muted" : "Sound"}</span>
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex min-h-9 items-center rounded-full border border-white/18 bg-white/[0.06] px-3.5 py-1.5 text-xs font-medium text-slate-50 transition-colors hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-indigo-300"
            >
              Skip
            </button>
          </div>
        </header>

        {/* Scrollable scene stage */}
        <div
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-8 sm:py-6"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div key={scene.id} className="intro-scene-enter mx-auto my-auto w-full max-w-[760px]">
            {scene.id === "workspace" && (
              <WorkspaceScene titleRef={titleRef} reducedMotion={reducedMotion} />
            )}
            {scene.id === "lab" && (
              <LabScene
                titleRef={titleRef}
                traceIndex={traceIndex}
                onSelectTrace={(index) => {
                  setPaused(true);
                  setTraceIndex(index);
                  playSoftTone(muted, 340 + index * 48, 0.06);
                }}
                mode={labMode}
                onSelectMode={(next) => {
                  setPaused(true);
                  setLabMode(next);
                  playSoftTone(muted, 480, 0.06);
                }}
              />
            )}
            {scene.id === "library" && (
              <LibraryScene
                titleRef={titleRef}
                selectedTrackId={selectedTrackId}
                onSelectTrack={(id) => {
                  setPaused(true);
                  setSelectedTrackId(id);
                }}
              />
            )}
            {scene.id === "whiteboard" && (
              <WhiteboardScene
                titleRef={titleRef}
                showAnnotations={showAnnotations}
                onToggleAnnotations={() => {
                  setPaused(true);
                  setShowAnnotations((prev) => !prev);
                }}
              />
            )}
            {scene.id === "study" && (
              <StudyScene
                titleRef={titleRef}
                solved={demoSolved}
                onToggleSolved={() => {
                  setPaused(true);
                  setDemoInteracted(true);
                  setDemoSolved((prev) => !prev);
                  playSoftTone(muted, 520, 0.08);
                }}
                selectedRating={selectedRating}
                onSelectRating={(rating) => {
                  setPaused(true);
                  setDemoInteracted(true);
                  setDemoSolved(true);
                  setSelectedRating(rating);
                  playSoftTone(muted, 440, 0.07);
                }}
                activeInterval={activeRatingInfo.interval}
                activeEase={activeRatingInfo.easeFactor}
                activeHint={activeRatingInfo.hint}
              />
            )}
            {scene.id === "extras" && <ExtrasScene titleRef={titleRef} />}
            {scene.id === "start" && (
              <StartScene titleRef={titleRef} onSignIn={onSignIn} onReplay={handleReplay} />
            )}
          </div>
        </div>

        {/* Bottom progress + caption + controls */}
        <footer className="shrink-0 space-y-3 border-t border-white/8 bg-[#0b0f17]/95 px-4 py-3.5 sm:px-6 sm:py-4">
          {/* 7-segment progress bar */}
          <div className="flex items-center gap-1.5" role="group" aria-label="Tour scenes">
            {INTRO_SCENES.map((item, idx) => {
              const isPast = idx < sceneIndex;
              const isActive = idx === sceneIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "step" : undefined}
                  aria-label={`Scene ${item.step}: ${item.label}`}
                  onClick={() => goToScene(idx, true)}
                  className="group relative h-2.5 flex-1 cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-300"
                >
                  <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/12 transition-colors group-hover:bg-white/22">
                    {isPast && <span className="block h-full w-full bg-[#81a1ff]" />}
                    {isActive &&
                      (paused || reducedMotion || isLast ? (
                        <span className="block h-full w-full bg-[#81a1ff]" />
                      ) : (
                        <span
                          key={`${scene.id}-${sceneIndex}`}
                          className="intro-progress-fill block h-full w-full bg-[#81a1ff]"
                          style={{ "--segment-duration": `${scene.durationMs}ms` } as CSSProperties}
                        />
                      ))}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Caption and navigation controls */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p
              id="product-intro-caption"
              aria-live="polite"
              className="min-w-0 flex-1 text-xs leading-relaxed text-slate-300 sm:text-[13px]"
            >
              <span className="mr-2 font-semibold tracking-wider text-[#93b4ff]">
                {scene.step} · {scene.label}
              </span>
              {scene.caption}
              {reducedMotion && (
                <span className="sr-only"> (Reduced motion mode active; auto-advance paused.)</span>
              )}
            </p>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <button
                type="button"
                onClick={handlePrev}
                disabled={isFirst}
                aria-label="Previous scene"
                className="inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-indigo-300"
              >
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>

              {!isLast && (
                <button
                  type="button"
                  onClick={() => {
                    if (reducedMotion) return;
                    setPaused((prev) => !prev);
                  }}
                  disabled={reducedMotion}
                  aria-label={
                    reducedMotion
                      ? "Auto-advance paused for reduced motion"
                      : paused
                        ? "Resume tour playback"
                        : "Pause tour playback"
                  }
                  aria-pressed={!paused && !reducedMotion}
                  className="inline-flex size-10 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-slate-200 transition-colors hover:bg-white/[0.1] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-indigo-300"
                >
                  {paused || reducedMotion ? (
                    <Play aria-hidden="true" className="size-4" />
                  ) : (
                    <Pause aria-hidden="true" className="size-4" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="product-intro-primary-btn inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold transition-colors sm:text-sm"
              >
                <span>{isLast ? "Continue to Workspace" : "Continue"}</span>
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 01 — Branded node assembly + workspace map
   ========================================================================== */

function WorkspaceScene({
  titleRef,
  reducedMotion,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  reducedMotion: boolean;
}) {
  return (
    <div className="space-y-4 text-center sm:space-y-5">
      <div className="space-y-2">
        <p className="intro-layer-1 text-[11px] font-semibold tracking-[0.22em] text-[#93b4ff] uppercase">
          Welcome to DSA Studio
        </p>
        <h2
          id="product-intro-title"
          ref={titleRef}
          tabIndex={-1}
          className="intro-layer-1 text-2xl font-bold tracking-tight text-white outline-none sm:text-4xl"
        >
          Your entire DSA workspace.
        </h2>
        <p className="intro-layer-2 mx-auto max-w-lg text-xs leading-relaxed text-slate-300 sm:text-sm">
          Practice tracks, algorithm lab, annotated whiteboards, study sessions, and spaced revision
          organized cleanly in one place.
        </p>
      </div>

      {/* Assembling scattered nodes -> structured graph inside miniature workspace preview */}
      <div className="intro-layer-3 mx-auto w-full max-w-[650px] overflow-hidden rounded-2xl border border-white/12 bg-[#101520] text-left shadow-xl">
        <div className="grid sm:grid-cols-[164px_minmax(0,1fr)]">
          {/* Mini sidebar */}
          <div className="hidden flex-col justify-between border-r border-white/8 bg-[#0c1018] p-3 sm:flex">
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-1">
                <StudioLogo className="size-5 rounded-md object-contain" />
                <span className="text-xs font-semibold text-slate-100">DSA Studio</span>
              </div>
              <div className="space-y-1">
                <p className="px-1.5 text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
                  Workspace
                </p>
                <div className="rounded-md bg-indigo-400/18 px-2 py-1 text-[11px] font-medium text-indigo-200">
                  Dashboard
                </div>
                <div className="px-2 py-1 text-[11px] text-slate-400">Topic Tracks</div>
                <div className="px-2 py-1 text-[11px] text-slate-400">My Sheets</div>
              </div>
              <div className="space-y-1">
                <p className="px-1.5 text-[9px] font-semibold tracking-wider text-slate-400 uppercase">
                  Study tools
                </p>
                <div className="px-2 py-1 text-[11px] text-slate-400">Revision</div>
                <div className="px-2 py-1 text-[11px] text-slate-400">Bookmarks</div>
                <div className="px-2 py-1 text-[11px] text-slate-400">Notes Library</div>
              </div>
            </div>
            <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[11px] font-medium text-slate-200">
              Visualization Lab
            </div>
          </div>

          {/* Right main showcase: scattered nodes assembling into Shortest Route to Harbor */}
          <div className="product-intro-stage-grid relative p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">
                Demo: {DEMO_PROBLEM.title}
              </span>
              <span className="rounded-full border border-indigo-400/25 bg-indigo-400/10 px-2 py-0.5 text-[10px] font-medium text-indigo-200">
                Guest ready
              </span>
            </div>

            <svg
              viewBox="0 0 540 220"
              role="img"
              aria-label="Animated data structure assembling from scattered nodes S, A, B, and H into a connected shortest-path graph"
              className="mx-auto block h-auto w-full max-w-[440px]"
            >
              {/* Branded pulse behind center */}
              <circle
                cx="268"
                cy="120"
                r="52"
                fill="none"
                stroke="rgba(129,161,255,0.32)"
                strokeWidth="1.5"
                className={reducedMotion ? "" : "intro-pulse-ring"}
              />

              {/* Assembling edges */}
              {DEMO_EDGES.map((edge, index) => {
                const from = nodeById(edge.from);
                const to = nodeById(edge.to);
                return (
                  <g key={edgeId(edge.from, edge.to)}>
                    <line
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      stroke={edge.onShortestPath ? "#81a1ff" : "rgba(148,163,184,0.32)"}
                      strokeWidth={edge.onShortestPath ? 3 : 1.75}
                      strokeLinecap="round"
                      className="intro-edge-draw"
                      style={{ "--edge-delay": `${260 + index * 95}ms` } as CSSProperties}
                    />
                    <text
                      x={edge.labelX}
                      y={edge.labelY}
                      textAnchor="middle"
                      fill={edge.onShortestPath ? "#c7d6ff" : "#94a3b8"}
                      fontSize="11"
                      fontWeight="600"
                      className="intro-layer-3"
                    >
                      {edge.weight}
                    </text>
                  </g>
                );
              })}

              {/* Scattered nodes snapping into graph positions */}
              {DEMO_NODES.map((node, index) => (
                <g
                  key={node.id}
                  className="intro-node-assemble"
                  style={
                    {
                      "--dx": `${node.scatterX}px`,
                      "--dy": `${node.scatterY}px`,
                      "--rot": `${node.scatterRotate}deg`,
                      "--node-delay": `${index * 90}ms`,
                    } as CSSProperties
                  }
                >
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="21"
                    fill="#111827"
                    stroke={node.id === "S" || node.id === "H" ? "#81a1ff" : "#64748b"}
                    strokeWidth={node.id === "S" || node.id === "H" ? 2.5 : 1.75}
                  />
                  <text
                    x={node.x}
                    y={node.y + 5}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="13"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                </g>
              ))}
            </svg>

            <div className="mt-2 grid grid-cols-3 gap-2 text-left">
              <MiniStat label="TOPICS" value="20+" />
              <MiniStat label="LAB" value="2D / 3D" />
              <MiniStat label="STUDY" value="SM-2" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/8 bg-[#0c1018]/90 px-2.5 py-2">
      <div className="text-[9px] font-semibold tracking-wider text-slate-400">{label}</div>
      <div className="text-xs font-semibold text-slate-100 sm:text-sm">{value}</div>
    </div>
  );
}

/* ==========================================================================
   Scene 02 — Interactive Lab trace (Dijkstra on Shortest Route to Harbor)
   ========================================================================== */

function LabScene({
  titleRef,
  traceIndex,
  onSelectTrace,
  mode,
  onSelectMode,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  traceIndex: number;
  onSelectTrace: (index: number) => void;
  mode: LabViewMode;
  onSelectMode: (mode: LabViewMode) => void;
}) {
  const frame = DEMO_TRACE_FRAMES[traceIndex];
  const graphClass =
    mode === "3D" ? "intro-graph-3d" : mode === "3D + time" ? "intro-graph-time" : "intro-graph-2d";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#93b4ff] uppercase">
            Visualization Lab · Demo Trace
          </p>
          <h2
            id="product-intro-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight text-white outline-none sm:text-3xl"
          >
            Watch {DEMO_PROBLEM.title} step by step.
          </h2>
        </div>

        <div
          className="inline-flex rounded-full border border-white/12 bg-white/[0.04] p-0.5"
          role="group"
          aria-label="Lab view mode"
        >
          {(["2D", "3D", "3D + time"] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={mode === item}
              onClick={() => onSelectMode(item)}
              className={`min-h-8 rounded-full px-3 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-300 ${
                mode === item ? "bg-[#81a1ff] text-[#090f1d]" : "text-slate-300 hover:text-white"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-white/12 bg-[#0f141e] p-3.5 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-indigo-400/25 bg-indigo-400/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-200">
              {mode} view · Guest ready
            </span>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-slate-300">
              Frontier {frame.frontier}
            </span>
          </div>
          <span className="text-[11px] font-medium text-slate-300">
            Step {traceIndex + 1} / {DEMO_TRACE_FRAMES.length}
          </span>
        </div>

        <div className="product-intro-stage-grid overflow-hidden rounded-xl border border-white/8 bg-[#080c14] px-2 py-4 sm:py-5">
          <svg
            viewBox="0 0 540 242"
            role="img"
            aria-label={`Dijkstra step ${traceIndex + 1}: ${frame.title}. ${frame.summary}`}
            className={`${graphClass} mx-auto block h-auto w-full max-w-[460px]`}
          >
            {mode === "3D + time" && (
              <rect
                x="42"
                y="12"
                width="456"
                height="218"
                rx="16"
                fill="rgba(129,161,255,0.04)"
                stroke="rgba(129,161,255,0.18)"
                strokeDasharray="6 6"
              />
            )}

            {DEMO_EDGES.map((edge) => {
              const from = nodeById(edge.from);
              const to = nodeById(edge.to);
              const id = edgeId(edge.from, edge.to);
              const isBest = frame.bestEdges.includes(id);
              const isRelaxing = frame.activeEdges.includes(id);
              const stroke = isBest ? "#81a1ff" : isRelaxing ? "#fbbf24" : "rgba(148,163,184,0.28)";
              return (
                <g key={id}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={stroke}
                    strokeWidth={isBest ? 4 : isRelaxing ? 3 : 2}
                    strokeLinecap="round"
                  />
                  <rect
                    x={edge.labelX - 11}
                    y={edge.labelY - 10}
                    width="22"
                    height="18"
                    rx="6"
                    fill="#0d1320"
                    stroke={isBest ? "rgba(129,161,255,0.5)" : "rgba(148,163,184,0.25)"}
                  />
                  <text
                    x={edge.labelX}
                    y={edge.labelY + 3}
                    textAnchor="middle"
                    fill={isBest ? "#dbe7ff" : isRelaxing ? "#fde68a" : "#cbd5e1"}
                    fontSize="11"
                    fontWeight="600"
                  >
                    {edge.weight}
                  </text>
                </g>
              );
            })}

            {DEMO_NODES.map((node) => {
              const settled = frame.settled.includes(node.id);
              const active = frame.activeNode === node.id;
              const dist = frame.distances[node.id];
              const labelY = node.id === "A" ? node.y - 36 : node.y + 38;
              return (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="23"
                    fill={
                      active
                        ? "rgba(129,161,255,0.24)"
                        : settled
                          ? "rgba(52,211,153,0.16)"
                          : "#111827"
                    }
                    stroke={active ? "#81a1ff" : settled ? "#34d399" : "#64748b"}
                    strokeWidth={active || settled ? 2.5 : 1.75}
                  />
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fill="#f8fafc"
                    fontSize="13"
                    fontWeight="700"
                  >
                    {node.label}
                  </text>
                  <rect
                    x={node.x - 19}
                    y={labelY - 10}
                    width="38"
                    height="17"
                    rx="6"
                    fill="#0d1320"
                    stroke={settled ? "rgba(52,211,153,0.35)" : "rgba(129,161,255,0.35)"}
                  />
                  <text
                    x={node.x}
                    y={labelY + 2}
                    textAnchor="middle"
                    fill={settled ? "#6ee7b7" : "#93b4ff"}
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    d={dist}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Interactive trace stepper */}
        <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-100">{frame.title}</div>
            <div className="text-xs text-slate-300">{frame.summary}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectTrace(Math.max(0, traceIndex - 1))}
              disabled={traceIndex === 0}
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-white/14 bg-white/[0.04] px-3 text-xs font-medium text-slate-100 hover:bg-white/[0.1] disabled:opacity-35"
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Prev step
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectTrace(traceIndex === DEMO_TRACE_FRAMES.length - 1 ? 0 : traceIndex + 1)
              }
              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-indigo-400/40 bg-indigo-400/18 px-3 text-xs font-medium text-indigo-100 hover:bg-indigo-400/28"
            >
              <span>
                {traceIndex === DEMO_TRACE_FRAMES.length - 1 ? "Restart trace" : "Next step"}
              </span>
              {traceIndex === DEMO_TRACE_FRAMES.length - 1 ? (
                <RotateCcw aria-hidden="true" className="size-3.5" />
              ) : (
                <ChevronRight aria-hidden="true" className="size-3.5" />
              )}
            </button>
          </div>
        </div>
        <p className="mt-2.5 text-[11px] text-slate-400">{LAB_VIEW_DESCRIPTIONS[mode]}</p>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 03 — Problem Library & Topic Tracks
   ========================================================================== */

function LibraryScene({
  titleRef,
  selectedTrackId,
  onSelectTrack,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  selectedTrackId: string;
  onSelectTrack: (id: string) => void;
}) {
  const activeTrack =
    DEMO_TOPIC_TRACKS.find((track) => track.id === selectedTrackId) ?? DEMO_TOPIC_TRACKS[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#93b4ff] uppercase">
            Topic Tracks · Problem Library
          </p>
          <h2
            id="product-intro-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight text-white outline-none sm:text-3xl"
          >
            Structured tracks by pattern.
          </h2>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-slate-200">
          20+ topics
        </span>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {DEMO_TOPIC_TRACKS.map((track) => {
          const pct = Math.round((track.solved / track.total) * 100);
          const selected = track.id === activeTrack.id;
          return (
            <button
              key={track.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectTrack(track.id)}
              className={`rounded-xl border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-indigo-300 ${
                selected
                  ? "border-[#81a1ff]/70 bg-[#81a1ff]/12"
                  : "border-white/10 bg-[#101520] hover:border-white/22"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100 sm:text-sm">
                  {track.name}
                </span>
                <span className="text-[11px] font-medium text-slate-300">{pct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="intro-bar-fill h-full rounded-full bg-[#81a1ff]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <div className="mt-1.5 text-[11px] text-slate-400">
                {track.solved} / {track.total} solved · {track.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0f141e]">
        <div className="flex items-center justify-between border-b border-white/8 px-3.5 py-2 text-[11px] text-slate-300">
          <span className="font-semibold text-slate-100">{activeTrack.name} · Preview</span>
          <span className="text-slate-400">Filter by difficulty · platform</span>
        </div>
        <ul className="divide-y divide-white/8">
          {activeTrack.rows.map((row) => (
            <li
              key={row.title}
              className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs ${
                row.highlighted ? "bg-[#81a1ff]/10" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                    row.solved ? "border-[#81a1ff] bg-[#81a1ff] text-[#0a0f1d]" : "border-white/25"
                  }`}
                >
                  {row.solved && <Check className="size-3 stroke-[3]" />}
                </span>
                <span className="truncate font-medium text-slate-100">{row.title}</span>
                {row.highlighted && (
                  <span className="rounded bg-indigo-400/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                    Same problem
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {row.hasNote && (
                  <StickyNote aria-hidden="true" className="size-3.5 text-slate-400" />
                )}
                {row.bookmarked && (
                  <Bookmark aria-hidden="true" className="size-3.5 text-amber-300" />
                )}
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    row.difficulty === "Easy"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : row.difficulty === "Medium"
                        ? "bg-amber-500/15 text-amber-300"
                        : "bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {row.difficulty}
                </span>
                <span className="rounded border border-white/12 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                  Demo
                </span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 04 — Annotated Whiteboard
   ========================================================================== */

function WhiteboardScene({
  titleRef,
  showAnnotations,
  onToggleAnnotations,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  showAnnotations: boolean;
  onToggleAnnotations: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#93b4ff] uppercase">
            Annotated Whiteboard · {DEMO_PROBLEM.title}
          </p>
          <h2
            id="product-intro-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight text-white outline-none sm:text-3xl"
          >
            Sketch the insight right on the problem.
          </h2>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200">
          Guest ready · Sync needs sign-in
        </span>
      </div>

      <div className="rounded-2xl border border-white/12 bg-[#0f141e] p-3.5 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1">
              <PenTool aria-hidden="true" className="size-3 text-indigo-300" /> Pen
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/12 px-2.5 py-1 text-amber-200">
              <Highlighter aria-hidden="true" className="size-3" /> Highlight
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 sm:inline-flex">
              <StickyNote aria-hidden="true" className="size-3 text-emerald-300" /> Note
            </span>
          </div>
          <button
            type="button"
            aria-pressed={showAnnotations}
            onClick={onToggleAnnotations}
            className="inline-flex min-h-8 items-center rounded-full border border-indigo-400/35 bg-indigo-400/14 px-3 text-[11px] font-medium text-indigo-100 hover:bg-indigo-400/24 focus-visible:outline-2 focus-visible:outline-indigo-300"
          >
            {showAnnotations ? "Hide annotations" : "Show annotations"}
          </button>
        </div>

        <div className="product-intro-stage-grid overflow-hidden rounded-xl border border-white/8 bg-[#090d16] p-3">
          <svg
            viewBox="0 0 540 248"
            role="img"
            aria-label="Annotated whiteboard diagram showing why S to B to A to H beats S to A to H"
            className="mx-auto block h-auto w-full max-w-[480px]"
          >
            {DEMO_EDGES.map((edge) => {
              const from = nodeById(edge.from);
              const to = nodeById(edge.to);
              return (
                <g key={edgeId(edge.from, edge.to)}>
                  <line
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={
                      showAnnotations && edge.onShortestPath ? "#81a1ff" : "rgba(148,163,184,0.34)"
                    }
                    strokeWidth={showAnnotations && edge.onShortestPath ? 3.5 : 2}
                    strokeDasharray={showAnnotations && !edge.onShortestPath ? "5 5" : undefined}
                    strokeLinecap="round"
                  />
                  <text
                    x={edge.labelX}
                    y={edge.labelY}
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="11"
                    fontWeight="600"
                  >
                    {edge.weight}
                  </text>
                </g>
              );
            })}

            {DEMO_NODES.map((node) => (
              <g key={node.id}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="20"
                  fill="#111827"
                  stroke={showAnnotations ? "#93b4ff" : "#64748b"}
                  strokeWidth="2"
                />
                <text
                  x={node.x}
                  y={node.y + 4}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="13"
                  fontWeight="700"
                >
                  {node.label}
                </text>
              </g>
            ))}

            {showAnnotations && (
              <g>
                {/* Hand-drawn highlight ring around the shortcut edge B->A */}
                <ellipse
                  cx="274"
                  cy="121"
                  rx="26"
                  ry="40"
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="2.2"
                  strokeDasharray="320"
                  className="intro-ink-stroke"
                  style={{ "--ink-delay": "90ms" } as CSSProperties}
                />
                {/* Callout note */}
                <rect
                  x="148"
                  y="3"
                  width="248"
                  height="26"
                  rx="8"
                  fill="rgba(251,191,36,0.14)"
                  stroke="rgba(251,191,36,0.45)"
                />
                <text
                  x="272"
                  y="20"
                  textAnchor="middle"
                  fill="#fde68a"
                  fontSize="11"
                  fontWeight="600"
                >
                  Shortcut: 2 + 1 + 3 = 6 beats direct 7
                </text>
                {/* Underline path annotation above note text */}
                <path
                  d="M 104 214 Q 270 226 438 214"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="intro-ink-stroke"
                  style={{ "--ink-delay": "220ms" } as CSSProperties}
                />
                <text
                  x="270"
                  y="239"
                  textAnchor="middle"
                  fill="#6ee7b7"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  {DEMO_PROBLEM.noteSnippet}
                </text>
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 05 — Study Session -> Progress -> Scheduled SM-2 Revision
   ========================================================================== */

function StudyScene({
  titleRef,
  solved,
  onToggleSolved,
  selectedRating,
  onSelectRating,
  activeInterval,
  activeEase,
  activeHint,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  solved: boolean;
  onToggleSolved: () => void;
  selectedRating: Rating;
  onSelectRating: (rating: Rating) => void;
  activeInterval: number;
  activeEase: number;
  activeHint: string;
}) {
  const solvedCount = DEMO_BASE_STATS.solvedBefore + (solved ? 1 : 0);
  const weeklyCount = DEMO_BASE_STATS.weeklyBefore + (solved ? 1 : 0);
  const mediumCount = DEMO_BASE_STATS.mediumBefore + (solved ? 1 : 0);
  const overallPct = Math.round((solvedCount / DEMO_BASE_STATS.total) * 100);
  const weeklyPct = Math.round((weeklyCount / DEMO_BASE_STATS.weeklyTarget) * 100);
  const mediumPct = Math.round((mediumCount / DEMO_BASE_STATS.mediumTotal) * 100);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-[#93b4ff] uppercase">
            Study Session · Progress & Revision
          </p>
          <h2
            id="product-intro-title"
            ref={titleRef}
            tabIndex={-1}
            className="text-xl font-bold tracking-tight text-white outline-none sm:text-3xl"
          >
            Built to help it stick.
          </h2>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-slate-200">
          · Guest ready
        </span>
      </div>

      {/* Study session card */}
      <div className="rounded-2xl border border-white/12 bg-[#101520] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-400/12 text-indigo-200">
              <ClipboardList aria-hidden="true" className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-sm font-semibold text-white">
                  {DEMO_PROBLEM.title}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[10px] text-slate-300">
                  <Timer aria-hidden="true" className="size-3" /> Focus 25:00
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Queue: 1 of 5 · {solved ? "Marked solved in demo" : "Tap to simulate solving"}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-pressed={solved}
            onClick={onToggleSolved}
            className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-indigo-300 ${
              solved
                ? "border border-emerald-400/40 bg-emerald-400/15 text-emerald-200"
                : "product-intro-primary-btn"
            }`}
          >
            <Check aria-hidden="true" className="size-3.5" />
            <span>{solved ? "Solved" : "Mark solved"}</span>
          </button>
        </div>
      </div>

      {/* Progress & Revision reaction */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#0f141e] p-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-100">Dashboard Progress</span>
            <span className="font-medium text-[#93b4ff]">{overallPct}%</span>
          </div>
          <div className="space-y-2.5 text-xs">
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Solved</span>
                <span className="font-semibold text-white">
                  {solvedCount} / {DEMO_BASE_STATS.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="intro-bar-fill h-full rounded-full bg-[#81a1ff]"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Weekly goal</span>
                <span className="font-semibold text-white">
                  {weeklyCount} / {DEMO_BASE_STATS.weeklyTarget}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="intro-bar-fill h-full rounded-full bg-emerald-400"
                  style={{ width: `${weeklyPct}%` }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-slate-300">
                <span>Medium track</span>
                <span className="font-semibold text-amber-300">
                  {mediumCount} / {DEMO_BASE_STATS.mediumTotal}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="intro-bar-fill h-full rounded-full bg-amber-400"
                  style={{ width: `${mediumPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#0f141e] p-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-100">Revision Queue (SM-2)</span>
              <span className="text-[11px] text-slate-400">Ease {activeEase.toFixed(2)}</span>
            </div>
            <p className="text-xs text-slate-300">
              {solved
                ? `Next review in ${activeInterval} ${activeInterval === 1 ? "day" : "days"} — ${activeHint}.`
                : "Solve the problem above, then pick how recall felt."}
            </p>
          </div>

          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="SM-2 recall rating">
            {DEMO_RATING_PREVIEWS.map((item) => {
              const active = solved && selectedRating === item.rating;
              return (
                <button
                  key={item.rating}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectRating(item.rating)}
                  className={`flex min-h-11 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-indigo-300 ${
                    active
                      ? "border-[#81a1ff] bg-[#81a1ff]/20 text-white"
                      : "border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25"
                  }`}
                >
                  <span>{item.rating}</span>
                  <span className="text-[10px] text-slate-400">{item.interval}d</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 06 — Fast overview: Notes, Bookmarks, Sheets & Sharing, Arcade, Themes
   ========================================================================== */

function ExtrasScene({ titleRef }: { titleRef: React.RefObject<HTMLHeadingElement | null> }) {
  return (
    <div className="space-y-4">
      <div className="space-y-1 text-center">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-[#93b4ff] uppercase">
          Customize & Share
        </p>
        <h2
          id="product-intro-title"
          ref={titleRef}
          tabIndex={-1}
          className="text-xl font-bold tracking-tight text-white outline-none sm:text-3xl"
        >
          Make the workspace yours.
        </h2>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#101520] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <StickyNote aria-hidden="true" className="size-4 text-indigo-300" />
              Notes & Bookmarks
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Pin tricky problems, write rich notes, and keep personal Notes Library pages alongside
              problem progress.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
            Guest ready · Sync needs sign-in
          </span>
        </div>

        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#101520] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Folders aria-hidden="true" className="size-4 text-amber-300" />
              My Sheets & Sharing
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Curate custom problem lists and publish shareable links like{" "}
              <span className="font-mono text-[11px] text-slate-200">dsa.studio/s/demo-relay</span>.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/12 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
            <Lock aria-hidden="true" className="size-3" /> Sign-in required
          </span>
        </div>

        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#101520] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <UserRound aria-hidden="true" className="size-4 text-amber-300" />
              Profile & Studio Card
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Share your activity heatmap and coding profiles with a public Studio Card.
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1 rounded-full border border-amber-400/35 bg-amber-400/12 px-2.5 py-0.5 text-[10px] font-medium text-amber-200">
            <Lock aria-hidden="true" className="size-3" /> Sign-in required
          </span>
        </div>

        <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#101520] p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-white">
                <Gamepad2 aria-hidden="true" className="size-4 text-emerald-300" />
                Mini-Game Arcade
              </span>
              <span className="flex items-center gap-1" aria-hidden="true">
                {DEMO_ARCADE_GAMES.slice(0, 4).map((game) => (
                  <span
                    key={game.name}
                    className="size-2 rounded-full"
                    style={{ backgroundColor: game.color }}
                  />
                ))}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Take quick breaks with {DEMO_ARCADE_GAMES.map((g) => g.name).join(", ")}.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-medium text-slate-300">
            Guest ready
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0f141e] px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Palette aria-hidden="true" className="size-3.5 text-indigo-300" />
          <span className="font-medium text-slate-200">Themes & Focus Mode:</span>
          {DEMO_THEMES.map((theme) => (
            <span
              key={theme.name}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: theme.color }}
                aria-hidden="true"
              />
              {theme.name}
            </span>
          ))}
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-300">
          Guest ready
        </span>
      </div>
    </div>
  );
}

/* ==========================================================================
   Scene 07 — Workspace Ready CTA
   ========================================================================== */

function StartScene({
  titleRef,
  onSignIn,
  onReplay,
}: {
  titleRef: React.RefObject<HTMLHeadingElement | null>;
  onSignIn: () => void;
  onReplay: () => void;
}) {
  return (
    <div className="space-y-5 py-4 text-center sm:py-8">
      <div className="intro-logo-float mx-auto flex size-16 items-center justify-center rounded-2xl border border-white/12 bg-white/[0.05] p-3 shadow-lg sm:size-20">
        <StudioLogo className="size-full rounded-lg object-contain" />
      </div>
      <div className="space-y-2">
        <h2
          id="product-intro-title"
          ref={titleRef}
          tabIndex={-1}
          className="text-2xl font-bold tracking-tight text-white outline-none sm:text-4xl"
        >
          Your workspace is ready.
        </h2>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
          Start practicing right away as a guest. Sign in anytime to sync across devices, create
          Custom Sheets, and share links.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onSignIn}
          className="inline-flex min-h-10 items-center justify-center rounded-full border border-white/18 bg-white/[0.06] px-5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-indigo-300 sm:text-sm"
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={onReplay}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-white/18 bg-white/[0.06] px-5 text-xs font-medium text-slate-100 transition-colors hover:bg-white/[0.14] focus-visible:outline-2 focus-visible:outline-indigo-300 sm:text-sm"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Replay
        </button>
      </div>
    </div>
  );
}
