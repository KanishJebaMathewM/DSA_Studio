import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Bookmark,
  BookOpenCheck,
  Boxes,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  Folders,
  Gamepad2,
  LayoutDashboard,
  Lock,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Search,
  StickyNote,
  SunMedium,
  Target,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StudioLogo } from "@/components/StudioLogo";
import { createShowcaseAudio, type ShowcaseAudio } from "./showcase-audio";
import {
  DEMO_DASHBOARD_HIGHLIGHTS,
  DEMO_LAB_MODES,
  DEMO_STUDY_TOOLS,
  DEMO_THEMES,
  DEMO_TOPIC_CARDS,
  SHOWCASE_SCENES,
} from "./showcase-data";
import "./showcase.css";

export interface ProductShowcaseProps {
  onSkip: () => void;
  onComplete: () => void;
  onSignIn?: () => void;
}

const LAST_SCENE_INDEX = SHOWCASE_SCENES.length - 1;
const FOCUSABLE_SELECTOR =
  'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handleChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    setReduced(media.matches);
    media.addEventListener("change", handleChange);
    return () => media.removeEventListener("change", handleChange);
  }, []);

  return reduced;
}

export default function ProductShowcase({ onSkip, onComplete, onSignIn }: ProductShowcaseProps) {
  const reducedMotion = usePrefersReducedMotion();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const [sceneIndex, setSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(() => !reducedMotion);
  const [isMuted, setIsMuted] = useState(true);
  const audioRef = useRef<ShowcaseAudio | null>(null);
  const [activeDashId, setActiveDashId] =
    useState<(typeof DEMO_DASHBOARD_HIGHLIGHTS)[number]["id"]>("goal");
  const [activeTopicId, setActiveTopicId] =
    useState<(typeof DEMO_TOPIC_CARDS)[number]["id"]>("math");
  const [activeLabMode, setActiveLabMode] = useState<(typeof DEMO_LAB_MODES)[number]["id"]>("2d");

  const scene = SHOWCASE_SCENES[sceneIndex];
  const isLastScene = sceneIndex === LAST_SCENE_INDEX;

  useEffect(() => {
    if (reducedMotion) {
      setIsPlaying(false);
    }
  }, [reducedMotion]);

  useEffect(() => {
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus({ preventScroll: true });

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = originalOverflow;
      audioRef.current?.dispose();
      audioRef.current = null;
      const target = document.getElementById("workspace-main") ?? previousFocusRef.current;
      target?.focus?.({ preventScroll: true });
    };
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (!next) {
        if (!audioRef.current) {
          audioRef.current = createShowcaseAudio();
        }
        audioRef.current.unlockAndChime();
      }
      return next;
    });
  }, []);

  const playTap = useCallback(() => {
    if (!isMuted) {
      audioRef.current?.playTapTone();
    }
  }, [isMuted]);

  const goToScene = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(LAST_SCENE_INDEX, nextIndex));
      if (clamped !== sceneIndex && !isMuted) {
        if (clamped === LAST_SCENE_INDEX) {
          audioRef.current?.playCompleteChord();
        } else {
          audioRef.current?.playSceneTone(clamped);
        }
      }
      setSceneIndex(clamped);
      if (clamped === LAST_SCENE_INDEX) {
        setIsPlaying(false);
      }
    },
    [isMuted, sceneIndex],
  );

  const handleContinue = useCallback(() => {
    if (isLastScene) {
      if (!isMuted) {
        audioRef.current?.playCompleteChord();
      }
      onComplete();
      return;
    }
    goToScene(sceneIndex + 1);
  }, [goToScene, isLastScene, isMuted, onComplete, sceneIndex]);

  const handlePrev = useCallback(() => {
    if (sceneIndex > 0) {
      goToScene(sceneIndex - 1);
    }
  }, [goToScene, sceneIndex]);

  const handleReplay = useCallback(() => {
    setActiveDashId("goal");
    setActiveTopicId("math");
    setActiveLabMode("2d");
    setSceneIndex(0);
    setIsPlaying(!reducedMotion);
  }, [reducedMotion]);

  // Auto-advance between scenes while playing.
  useEffect(() => {
    if (!isPlaying || reducedMotion || scene.durationMs <= 0) return;
    const timer = window.setTimeout(() => {
      if (sceneIndex < LAST_SCENE_INDEX) {
        goToScene(sceneIndex + 1);
      } else {
        setIsPlaying(false);
      }
    }, scene.durationMs);
    return () => window.clearTimeout(timer);
  }, [goToScene, isPlaying, reducedMotion, scene.durationMs, sceneIndex]);

  // Gently cycle Lab view mode (2D -> 3D -> 3D + time) during auto-play so visitors see all 3 modes.
  useEffect(() => {
    if (!isPlaying || reducedMotion || scene.id !== "lab") return;
    setActiveLabMode("2d");
    const t1 = window.setTimeout(() => setActiveLabMode("3d"), 2300);
    const t2 = window.setTimeout(() => setActiveLabMode("time"), 4600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isPlaying, reducedMotion, scene.id]);

  const handleKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onSkip();
        return;
      }

      if (event.key === "ArrowRight") {
        event.preventDefault();
        if (sceneIndex < LAST_SCENE_INDEX) goToScene(sceneIndex + 1);
        return;
      }

      if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (sceneIndex > 0) goToScene(sceneIndex - 1);
        return;
      }

      if (event.key === "Home") {
        event.preventDefault();
        goToScene(0);
        return;
      }

      if (event.key === "End") {
        event.preventDefault();
        goToScene(LAST_SCENE_INDEX);
        return;
      }

      if (event.key === " " && event.target === dialogRef.current) {
        event.preventDefault();
        if (!isLastScene) setIsPlaying((prev) => !prev);
        return;
      }

      if (event.key === "Enter" && event.target === dialogRef.current) {
        event.preventDefault();
        handleContinue();
        return;
      }

      if (event.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        ).filter((el) => el.getAttribute("aria-hidden") !== "true");
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (event.shiftKey) {
          if (active === first || active === dialogRef.current) {
            event.preventDefault();
            last.focus();
          }
        } else if (active === last) {
          event.preventDefault();
          first.focus();
        }
      }
    },
    [goToScene, handleContinue, isLastScene, onSkip, sceneIndex],
  );

  const showcase = (
    <div
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className="intro-backdrop"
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
        aria-label="DSA Studio product showcase"
        aria-describedby="intro-scene-caption"
        data-reduced-motion={reducedMotion ? "true" : "false"}
        data-scene-id={scene.id}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className="intro-stage outline-none select-none"
      >
        {/* Top bar */}
        <header className="flex w-full shrink-0 items-center justify-between gap-2 px-4 pt-3.5 pb-2 sm:px-6 sm:pt-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <StudioLogo className="size-7 shrink-0 rounded-lg ring-1 ring-white/15" />
            <span className="truncate text-sm font-semibold tracking-tight text-[var(--intro-text)]">
              DSA Studio
            </span>
            <span className="hidden rounded-full border border-[var(--intro-border)] bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-[var(--intro-muted)] sm:inline-flex">
              Workspace tour
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={!isMuted}
              aria-label={isMuted ? "Unmute tour audio" : "Mute tour audio"}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)] ${
                isMuted
                  ? "border-[var(--intro-border)] bg-white/5 text-[var(--intro-muted)] hover:bg-white/12 hover:text-[var(--intro-text)]"
                  : "border-[var(--intro-accent)]/50 bg-[var(--intro-accent-soft)] text-[var(--intro-accent)] hover:bg-[var(--intro-accent)]/20"
              }`}
            >
              {isMuted ? (
                <VolumeX aria-hidden="true" className="size-3.5" />
              ) : (
                <Volume2 aria-hidden="true" className="size-3.5" />
              )}
              <span className="hidden sm:inline">{isMuted ? "Muted" : "Sound on"}</span>
            </button>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-[var(--intro-border-strong)] bg-white/5 px-4 text-xs font-medium text-[var(--intro-text)] transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
            >
              Skip
            </button>
          </div>
        </header>

        {/* Main stage */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 py-2 sm:px-6 sm:py-3">
          <div key={scene.id} className="intro-scene-enter my-auto mx-auto w-full max-w-2xl">
            {scene.id === "welcome" && <WelcomeScene />}
            {scene.id === "dashboard" && (
              <DashboardScene
                activeId={activeDashId}
                onSelect={(id) => {
                  setIsPlaying(false);
                  setActiveDashId(id);
                  playTap();
                }}
              />
            )}
            {scene.id === "topics" && (
              <TopicsScene
                activeTopicId={activeTopicId}
                onSelectTopic={(id) => {
                  setIsPlaying(false);
                  setActiveTopicId(id);
                  playTap();
                }}
              />
            )}
            {scene.id === "lab" && (
              <LabScene
                activeMode={activeLabMode}
                onSelectMode={(mode) => {
                  setIsPlaying(false);
                  setActiveLabMode(mode);
                  playTap();
                }}
              />
            )}
            {scene.id === "tools" && <StudyToolsScene />}
            {scene.id === "extras" && <ExtrasScene />}
            {scene.id === "launch" && <LaunchScene onReplay={handleReplay} onSignIn={onSignIn} />}
          </div>
        </div>

        {/* Bottom timeline + caption + controls */}
        <footer className="w-full shrink-0 px-4 pt-2 pb-3.5 sm:px-6 sm:pb-5">
          <div className="mx-auto w-full max-w-2xl space-y-2.5 sm:space-y-3">
            <nav aria-label="Showcase scenes" className="grid grid-cols-7 gap-1.5">
              {SHOWCASE_SCENES.map((item, idx) => {
                const isActive = idx === sceneIndex;
                const isPast = idx < sceneIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => goToScene(idx)}
                    aria-label={`Scene ${idx + 1}: ${item.label}`}
                    aria-current={isActive ? "step" : undefined}
                    className="group flex h-6 items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
                  >
                    <span className="relative block h-1 w-full overflow-hidden rounded-full bg-white/15">
                      {isPast && (
                        <span className="block h-full w-full rounded-full bg-[var(--intro-accent)]" />
                      )}
                      {isActive && isPlaying && !reducedMotion && item.durationMs > 0 && (
                        <span
                          key={`${item.id}-${sceneIndex}-playing`}
                          className="intro-segment-fill block h-full w-full rounded-full bg-[var(--intro-accent)]"
                          style={{ animationDuration: `${item.durationMs}ms` }}
                        />
                      )}
                      {isActive && (!isPlaying || reducedMotion || item.durationMs === 0) && (
                        <span className="block h-full w-full rounded-full bg-[var(--intro-accent)]" />
                      )}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p
                id="intro-scene-caption"
                aria-live="polite"
                className="min-w-0 text-sm leading-relaxed text-[var(--intro-text)]/90 sm:max-w-md"
              >
                <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--intro-accent)]">
                  0{sceneIndex + 1} · {scene.label}
                </span>
                {scene.caption}
              </p>

              <div className="flex shrink-0 items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handlePrev}
                  disabled={sceneIndex === 0}
                  aria-label="Previous scene"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[var(--intro-border)] bg-white/5 px-2.5 text-xs text-[var(--intro-text)] transition-colors hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
                >
                  <ChevronLeft aria-hidden="true" className="size-4" />
                </button>

                {!isLastScene && (
                  <button
                    type="button"
                    onClick={() => setIsPlaying((prev) => !prev)}
                    aria-label={isPlaying ? "Pause showcase" : "Play showcase"}
                    aria-pressed={isPlaying}
                    className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-full border border-[var(--intro-border)] bg-white/5 px-2.5 text-xs text-[var(--intro-text)] transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
                  >
                    {isPlaying ? (
                      <Pause aria-hidden="true" className="size-4" />
                    ) : (
                      <Play aria-hidden="true" className="size-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleContinue}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--intro-accent-solid)] px-5 text-xs font-semibold text-[#06110c] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
                >
                  <span>{isLastScene ? "Continue to Workspace" : "Continue"}</span>
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );

  if (typeof document !== "undefined" && document.body) {
    return createPortal(showcase, document.body);
  }
  return showcase;
}

/* -------------------------------------------------------------------------- */
/* Scene 1: Animated miniature DSA Studio UI shell assembling                 */
/* -------------------------------------------------------------------------- */
function WelcomeScene() {
  return (
    <div className="space-y-5 text-center sm:space-y-6">
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--intro-accent)]">
          Welcome to DSA Studio
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--intro-text)] sm:text-4xl">
          Your entire DSA workspace.
        </h1>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-[var(--intro-muted)] sm:text-sm">
          Practice tracks, study sessions, notes, revision, and visualizers organized cleanly in one
          place.
        </p>
      </div>

      {/* Miniature animated app shell */}
      <div
        aria-label="Preview of the DSA Studio layout"
        className="mx-auto flex w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--intro-border-strong)] bg-[#0b110f]/95 text-left shadow-2xl"
      >
        {/* Sidebar */}
        <aside className="intro-layer-left hidden w-38 shrink-0 flex-col justify-between border-r border-[var(--intro-border)] bg-black/35 p-3 sm:flex">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <StudioLogo className="size-5 rounded-md" />
              <span className="text-[11px] font-semibold text-[var(--intro-text)]">DSA Studio</span>
            </div>

            <div className="space-y-1">
              <p className="px-1.5 text-[9px] font-medium uppercase tracking-wider text-[var(--intro-muted)]">
                Workspace
              </p>
              <div className="flex items-center gap-1.5 rounded-md bg-[var(--intro-accent-soft)] px-2 py-1 text-[10px] font-medium text-[var(--intro-accent)]">
                <LayoutDashboard aria-hidden="true" className="size-3" />
                Dashboard
              </div>
              <div className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] text-[var(--intro-muted)]">
                <BookOpenCheck aria-hidden="true" className="size-3" />
                Topic Tracks
              </div>
              <div className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] text-[var(--intro-muted)]">
                <Folders aria-hidden="true" className="size-3" />
                My Sheets
              </div>
            </div>

            <div className="space-y-1">
              <p className="px-1.5 text-[9px] font-medium uppercase tracking-wider text-[var(--intro-muted)]">
                Study tools
              </p>
              <div className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] text-[var(--intro-muted)]">
                <RotateCcw aria-hidden="true" className="size-3" />
                Revision
              </div>
              <div className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] text-[var(--intro-muted)]">
                <Bookmark aria-hidden="true" className="size-3" />
                Bookmarks
              </div>
              <div className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] text-[var(--intro-muted)]">
                <StickyNote aria-hidden="true" className="size-3" />
                Notes Library
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-md border border-[var(--intro-border)] bg-white/[0.03] px-2 py-1.5 text-[10px] font-medium text-[var(--intro-text)]">
            <Boxes aria-hidden="true" className="size-3 text-[var(--intro-accent)]" />
            Visualization Lab
          </div>
        </aside>

        {/* Main preview column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header bar */}
          <div className="intro-layer-down flex items-center justify-between gap-2 border-b border-[var(--intro-border)] bg-white/[0.02] px-3 py-2">
            <span className="text-[11px] font-semibold text-[var(--intro-text)]">Dashboard</span>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--intro-border)] bg-black/30 px-2 py-0.5 text-[9px] text-[var(--intro-muted)]">
                <Search aria-hidden="true" className="size-2.5" />
                Search
              </span>
              <span className="hidden size-5 items-center justify-center rounded-md border border-[var(--intro-border)] text-[var(--intro-muted)] sm:inline-flex">
                <Gamepad2 aria-hidden="true" className="size-3" />
              </span>
              <span className="hidden size-5 items-center justify-center rounded-md border border-[var(--intro-border)] text-[var(--intro-muted)] sm:inline-flex">
                <Palette aria-hidden="true" className="size-3" />
              </span>
              <span className="rounded-md bg-[var(--intro-accent-solid)] px-2 py-0.5 text-[9px] font-semibold text-[#06110c]">
                Log in
              </span>
            </div>
          </div>

          {/* Dashboard mini cards */}
          <div className="grid gap-2 p-3">
            <div className="intro-layer intro-layer-delay-1 grid grid-cols-1 gap-2 sm:grid-cols-[1.4fr_1fr]">
              <div className="rounded-lg border border-[var(--intro-border)] bg-white/[0.04] p-2.5">
                <p className="text-[11px] font-semibold text-[var(--intro-text)]">
                  What will you practice today?
                </p>
                <div className="mt-2 flex gap-1.5">
                  <span className="rounded bg-[var(--intro-accent-solid)] px-2 py-0.5 text-[9px] font-semibold text-[#06110c]">
                    Study sessions
                  </span>
                  <span className="rounded border border-[var(--intro-border-strong)] px-2 py-0.5 text-[9px] text-[var(--intro-text)]">
                    Browse problems
                  </span>
                </div>
              </div>
              <div className="rounded-lg border border-[var(--intro-border)] bg-white/[0.03] p-2.5">
                <div className="flex items-center justify-between text-[9px] text-[var(--intro-muted)]">
                  <span>Weekly goal</span>
                  <span className="text-[var(--intro-accent)]">3 / 5</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="intro-bar-grow h-full w-3/5 rounded-full bg-[var(--intro-accent-solid)]" />
                </div>
              </div>
            </div>

            <div className="intro-layer intro-layer-delay-2 rounded-lg border border-[var(--intro-border)] bg-white/[0.03] p-2.5">
              <div className="flex items-center justify-between text-[9px]">
                <span className="uppercase tracking-wider text-[var(--intro-muted)]">
                  DSA Progress
                </span>
                <span className="font-medium text-[var(--intro-accent)]">15 / 835</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="intro-bar-grow h-full w-1/4 rounded-full bg-[var(--intro-accent-solid)]" />
              </div>
            </div>

            <div className="intro-layer intro-layer-delay-3 grid grid-cols-3 gap-1.5">
              {[
                { label: "Topics", count: "20+" },
                { label: "Lab", count: "2D / 3D" },
                { label: "Study", count: "SM-2" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-lg border border-[var(--intro-border)] bg-white/[0.02] px-2 py-1.5"
                >
                  <p className="text-[8px] uppercase tracking-wider text-[var(--intro-muted)]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[11px] font-semibold text-[var(--intro-text)]">
                    {item.count}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 2: Real Dashboard overview (interactive highlight cards)             */
/* -------------------------------------------------------------------------- */
function DashboardScene({
  activeId,
  onSelect,
}: {
  activeId: (typeof DEMO_DASHBOARD_HIGHLIGHTS)[number]["id"];
  onSelect: (id: (typeof DEMO_DASHBOARD_HIGHLIGHTS)[number]["id"]) => void;
}) {
  const active =
    DEMO_DASHBOARD_HIGHLIGHTS.find((item) => item.id === activeId) ?? DEMO_DASHBOARD_HIGHLIGHTS[0];

  return (
    <section
      aria-label="Dashboard overview"
      className="intro-surface mx-auto w-full max-w-xl space-y-2.5 rounded-2xl p-3.5 sm:space-y-3.5 sm:p-6"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--intro-accent)]">
            Dashboard · Home View
          </p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight sm:mt-1 sm:text-xl">
            Everything at a glance.
          </h2>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--intro-border)] bg-white/5 px-2.5 py-1 text-[10px] text-[var(--intro-muted)]">
          Tap a card
        </span>
      </div>

      {/* Mini hero row */}
      <div className="grid gap-2 sm:grid-cols-[1.45fr_1fr] sm:gap-2.5">
        <div className="rounded-xl border border-[var(--intro-accent)]/25 bg-white/[0.04] p-3 sm:p-3.5">
          <p className="text-xs font-semibold text-[var(--intro-text)] sm:text-sm">
            What will you practice today?
          </p>
          <p className="mt-1 hidden text-[11px] text-[var(--intro-muted)] sm:block">
            Jump straight into a short session or filter the full problem library.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 sm:mt-3">
            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--intro-accent-solid)] px-2.5 py-1 text-[10px] font-semibold text-[#06110c]">
              <ClipboardList aria-hidden="true" className="size-3" />
              Study sessions
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--intro-border-strong)] px-2.5 py-1 text-[10px] text-[var(--intro-text)]">
              Browse problems
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onSelect("goal")}
          aria-pressed={activeId === "goal"}
          className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)] sm:p-3.5 ${
            activeId === "goal"
              ? "border-[var(--intro-accent)] bg-[var(--intro-accent-soft)]"
              : "border-[var(--intro-border)] bg-white/[0.03] hover:bg-white/[0.06]"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--intro-text)]">
              <Target aria-hidden="true" className="size-3.5 text-[var(--intro-accent)]" />
              Weekly goal
            </span>
            <span className="font-mono text-xs font-semibold text-[var(--intro-accent)]">
              3 / 5
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10 sm:mt-2.5">
            <div className="intro-bar-grow h-full w-3/5 rounded-full bg-[var(--intro-accent-solid)]" />
          </div>
          <p className="mt-1.5 hidden text-[10px] text-[var(--intro-muted)] sm:mt-2 sm:block">
            Weekly target
          </p>
        </button>
      </div>

      {/* Interactive stat cards */}
      <div className="grid grid-cols-3 gap-2">
        {DEMO_DASHBOARD_HIGHLIGHTS.filter((item) => item.id !== "goal").map((item) => {
          const selected = activeId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              aria-pressed={selected}
              className={`rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)] sm:p-3 ${
                selected
                  ? "border-[var(--intro-accent)] bg-[var(--intro-accent-soft)]"
                  : "border-[var(--intro-border)] bg-white/[0.03] hover:bg-white/[0.06]"
              }`}
            >
              <span className="block truncate text-[10px] uppercase tracking-wider text-[var(--intro-muted)]">
                {item.id === "reviews" ? (
                  <>
                    <span className="sm:hidden">Due</span>
                    <span className="hidden sm:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </span>
              <span className="mt-1 block text-lg font-semibold text-[var(--intro-text)] sm:text-xl">
                {item.value}
              </span>
            </button>
          );
        })}
      </div>

      {/* Difficulty split + dynamic callout */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: "Easy", pct: "5%", width: "22%", tone: "bg-emerald-400" },
          { label: "Medium", pct: "1%", width: "10%", tone: "bg-amber-400" },
          { label: "Hard", pct: "2%", width: "14%", tone: "bg-rose-400" },
        ].map((diff) => (
          <div
            key={diff.label}
            className="rounded-lg border border-[var(--intro-border)] bg-black/25 px-2.5 py-2"
          >
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-medium text-[var(--intro-text)]">{diff.label}</span>
              <span className="text-[var(--intro-muted)]">{diff.pct}</span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className={`intro-bar-grow h-full rounded-full ${diff.tone}`}
                style={{ width: diff.width }}
              />
            </div>
          </div>
        ))}
      </div>

      <p className="rounded-lg border border-[var(--intro-border)] bg-black/30 px-3 py-2 text-xs text-[var(--intro-text)]/90">
        <span className="mr-1.5 font-semibold text-[var(--intro-accent)]">{active.label}:</span>
        {active.note}
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 3: Topic Tracks grid + live level-by-level problem list preview      */
/* -------------------------------------------------------------------------- */
function TopicsScene({
  activeTopicId,
  onSelectTopic,
}: {
  activeTopicId: (typeof DEMO_TOPIC_CARDS)[number]["id"];
  onSelectTopic: (id: (typeof DEMO_TOPIC_CARDS)[number]["id"]) => void;
}) {
  const active =
    DEMO_TOPIC_CARDS.find((topic) => topic.id === activeTopicId) ?? DEMO_TOPIC_CARDS[0];

  return (
    <section
      aria-label="Topic tracks and problem list overview"
      className="intro-surface mx-auto w-full max-w-xl space-y-3.5 rounded-2xl p-4 sm:p-6"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--intro-accent)]">
            Topic Tracks · Sidebar &amp; Library
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">
            Structured tracks by pattern.
          </h2>
        </div>
        <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--intro-border)] bg-white/5 px-2.5 py-1 text-[10px] text-[var(--intro-muted)]">
          20+ topics
        </span>
      </div>

      {/* Topic selector grid */}
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Sample topic tracks">
        {DEMO_TOPIC_CARDS.map((topic) => {
          const selected = topic.id === activeTopicId;
          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => onSelectTopic(topic.id)}
              aria-pressed={selected}
              className={`rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)] sm:p-3 ${
                selected
                  ? "border-[var(--intro-accent)] bg-[var(--intro-accent-soft)]"
                  : "border-[var(--intro-border)] bg-white/[0.03] hover:bg-white/[0.06]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-semibold text-[var(--intro-text)]">
                  {topic.name}
                </span>
                <span className="shrink-0 text-[10px] text-[var(--intro-muted)]">{topic.pct}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="intro-bar-grow h-full rounded-full bg-[var(--intro-accent-solid)]"
                  style={{ width: `${topic.pct}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10px] text-[var(--intro-muted)]">{topic.solved} solved</p>
            </button>
          );
        })}
      </div>

      {/* Problem table preview matching real topic page */}
      <div className="overflow-hidden rounded-xl border border-[var(--intro-border)] bg-black/25">
        <div className="flex items-center justify-between border-b border-[var(--intro-border)] bg-white/[0.03] px-3 py-2 text-[10px]">
          <span className="font-semibold text-[var(--intro-text)]">{active.name} · Level 1</span>
          <span className="text-[var(--intro-muted)]">Filter by difficulty · platform</span>
        </div>

        <div className="divide-y divide-[var(--intro-border)]">
          {active.rows.map((row) => (
            <div key={row.title} className="flex items-center justify-between gap-2 px-3 py-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex size-4 shrink-0 items-center justify-center rounded border ${
                    row.done
                      ? "border-[var(--intro-accent)] bg-[var(--intro-accent-solid)] text-[#06110c]"
                      : "border-[var(--intro-border-strong)]"
                  }`}
                >
                  {row.done && <Check aria-hidden="true" className="size-3 stroke-[2.5]" />}
                </span>
                <span className="truncate text-xs font-medium text-[var(--intro-text)]">
                  {row.title}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <StickyNote
                  aria-hidden="true"
                  className="hidden size-3 text-[var(--intro-muted)] sm:block"
                />
                <Bookmark
                  aria-hidden="true"
                  className="hidden size-3 text-[var(--intro-muted)] sm:block"
                />
                <span
                  className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${
                    row.difficulty === "Easy"
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {row.difficulty}
                </span>
                <span className="hidden rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-medium text-amber-200 sm:inline">
                  {row.platform}
                </span>
                <ExternalLink aria-hidden="true" className="size-3 text-[var(--intro-accent)]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 4: Visualization Lab UI showcase (2D / 3D / 3D + time)               */
/* -------------------------------------------------------------------------- */
function LabScene({
  activeMode,
  onSelectMode,
}: {
  activeMode: (typeof DEMO_LAB_MODES)[number]["id"];
  onSelectMode: (mode: (typeof DEMO_LAB_MODES)[number]["id"]) => void;
}) {
  const mode = DEMO_LAB_MODES.find((item) => item.id === activeMode) ?? DEMO_LAB_MODES[0];
  const isTilted = activeMode !== "2d";

  return (
    <section
      aria-label="Visualization Lab overview"
      className="intro-surface mx-auto w-full max-w-xl space-y-3.5 rounded-2xl p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--intro-accent)]">
            Visualization Lab
          </p>
          <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">
            Watch algorithms step by step.
          </h2>
        </div>

        {/* Real Lab mode switcher */}
        <div
          role="group"
          aria-label="Visualization Lab modes"
          className="inline-flex rounded-full border border-[var(--intro-border)] bg-black/30 p-0.5"
        >
          {DEMO_LAB_MODES.map((item) => {
            const selected = item.id === activeMode;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectMode(item.id)}
                aria-pressed={selected}
                className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)] sm:px-3 ${
                  selected
                    ? "bg-[var(--intro-accent-solid)] text-[#06110c]"
                    : "text-[var(--intro-muted)] hover:text-[var(--intro-text)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mock Lab viewport */}
      <div className="rounded-xl border border-[var(--intro-border)] bg-black/35 p-4">
        {/* Algorithm selector chips */}
        <div className="mb-3 flex flex-wrap gap-1.5 text-[10px]">
          {["Sorting", "Binary Search", "BFS & DFS", "Dijkstra", "Custom Scenes"].map(
            (pill, idx) => (
              <span
                key={pill}
                className={`rounded-full border px-2 py-0.5 ${
                  idx === 0
                    ? "border-[var(--intro-accent)]/50 bg-[var(--intro-accent-soft)] text-[var(--intro-accent)]"
                    : "border-[var(--intro-border)] bg-white/[0.03] text-[var(--intro-muted)]"
                }`}
              >
                {pill}
              </span>
            ),
          )}
        </div>

        {/* Stage viewport */}
        <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-lg border border-[var(--intro-border)] bg-[#070c0a] sm:h-36">
          <div
            className={`flex items-end gap-2.5 ${isTilted ? "intro-lab-deck" : "intro-lab-flat"}`}
          >
            {[
              { h: "h-10", active: false },
              { h: "h-20", active: true },
              { h: "h-14", active: false },
              { h: "h-24", active: true },
              { h: "h-12", active: false },
            ].map((bar, idx) => (
              <div
                key={idx}
                className={`intro-lab-bar w-6 rounded-t-md border sm:w-8 ${bar.h} ${
                  bar.active
                    ? "border-[var(--intro-accent)] bg-[var(--intro-accent-soft)] shadow-[0_0_20px_-6px_var(--intro-accent)]"
                    : "border-[var(--intro-border-strong)] bg-white/[0.08]"
                }`}
              />
            ))}
          </div>

          {activeMode === "time" && (
            <div className="absolute right-3 bottom-2.5 rounded-full border border-[var(--intro-accent)]/40 bg-black/75 px-2.5 py-0.5 text-[9px] font-medium text-[var(--intro-accent)]">
              Pinned comparison frame
            </div>
          )}

          <div className="absolute top-2.5 left-3 rounded-full border border-[var(--intro-border)] bg-black/70 px-2 py-0.5 text-[9px] text-[var(--intro-muted)]">
            {mode.label} view · Guest ready
          </div>
        </div>

        {/* Player transport bar */}
        <div className="mt-3 flex items-center gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--intro-accent-solid)] text-[#06110c]">
            <Play aria-hidden="true" className="size-3 fill-current" />
          </span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div className="intro-bar-grow h-full w-2/3 rounded-full bg-[var(--intro-accent-solid)]" />
          </div>
          <span className="shrink-0 text-[10px] text-[var(--intro-muted)]">Speed · Fullscreen</span>
        </div>
      </div>

      <p className="text-xs text-[var(--intro-muted)]">
        <span className="mr-1.5 font-semibold text-[var(--intro-accent)]">{mode.label}:</span>
        {mode.summary}
      </p>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 5: Study tools sidebar section                                       */
/* -------------------------------------------------------------------------- */
function StudyToolsScene() {
  const icons = {
    study: ClipboardList,
    revision: RotateCcw,
    notes: StickyNote,
    bookmarks: Bookmark,
  } as const;

  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-2.5 text-center sm:mb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--intro-accent)]">
          Study tools
        </p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-3xl">
          Built to help it stick.
        </h2>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-3">
        {DEMO_STUDY_TOOLS.map((item, idx) => {
          const Icon = icons[item.id];
          return (
            <article
              key={item.id}
              className={`intro-surface intro-layer intro-layer-delay-${idx} flex flex-col justify-between gap-1.5 rounded-xl px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:p-4`}
            >
              <div className="space-y-1 sm:space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--intro-accent)] sm:size-8">
                    <Icon aria-hidden="true" className="size-3.5 sm:size-4" />
                  </span>
                  <h3 className="truncate text-[13px] font-semibold text-[var(--intro-text)] sm:text-sm">
                    {item.title}
                  </h3>
                </div>
                <p className="line-clamp-1 text-[11px] leading-snug text-[var(--intro-text)]/80 sm:line-clamp-none sm:text-xs sm:leading-relaxed">
                  {item.detail}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                <span className="hidden text-[10px] font-medium text-[var(--intro-accent)] sm:inline">
                  {item.preview}
                </span>
                <span className="inline-flex shrink-0 items-center rounded-full border border-[var(--intro-border)] bg-white/5 px-2 py-0.5 text-[10px] text-[var(--intro-muted)]">
                  {item.badge}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 6: Extras — Sheets, Profile Card, Themes & Soundscape, Arcade        */
/* -------------------------------------------------------------------------- */
function ExtrasScene() {
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="mb-2.5 text-center sm:mb-5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--intro-accent)]">
          Customize &amp; share
        </p>
        <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-3xl">
          Make the workspace yours.
        </h2>
      </div>

      <div className="grid gap-1.5 sm:grid-cols-2 sm:gap-3">
        {/* Custom Sheets & Sharing */}
        <article className="intro-surface intro-layer flex flex-col justify-between gap-1.5 rounded-xl px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:p-4">
          <div className="space-y-1 sm:space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--intro-accent)] sm:size-8">
                <Folders aria-hidden="true" className="size-3.5 sm:size-4" />
              </span>
              <h3 className="truncate text-[13px] font-semibold text-[var(--intro-text)] sm:text-sm">
                My Sheets &amp; Sharing
              </h3>
            </div>
            <p className="line-clamp-1 text-[11px] text-[var(--intro-text)]/80 sm:line-clamp-none sm:text-xs sm:leading-relaxed">
              Curate custom problem lists and publish shareable links (dsa.studio/s/example).
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/35 bg-[var(--intro-warning-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--intro-warning)]">
              <Lock aria-hidden="true" className="size-2.5" />
              Sign-in required
            </span>
          </div>
        </article>

        {/* Public Profile Card */}
        <article className="intro-surface intro-layer intro-layer-delay-1 flex flex-col justify-between gap-1.5 rounded-xl px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:p-4">
          <div className="space-y-1 sm:space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--intro-accent)] sm:size-8">
                <UserRound aria-hidden="true" className="size-3.5 sm:size-4" />
              </span>
              <h3 className="truncate text-[13px] font-semibold text-[var(--intro-text)] sm:text-sm">
                Profile &amp; Studio Card
              </h3>
            </div>
            <p className="line-clamp-1 text-[11px] text-[var(--intro-text)]/80 sm:line-clamp-none sm:text-xs sm:leading-relaxed">
              Share your activity heatmap and coding profiles with a public Studio Card.
            </p>
          </div>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/35 bg-[var(--intro-warning-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--intro-warning)]">
              <Lock aria-hidden="true" className="size-2.5" />
              Sign-in required
            </span>
          </div>
        </article>

        {/* Themes & Soundscape */}
        <article className="intro-surface intro-layer intro-layer-delay-2 flex flex-col justify-between gap-1.5 rounded-xl px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:p-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--intro-accent)] sm:size-8">
                  <Palette aria-hidden="true" className="size-3.5 sm:size-4" />
                </span>
                <h3 className="truncate text-[13px] font-semibold text-[var(--intro-text)] sm:text-sm">
                  Themes &amp; Focus Mode
                </h3>
              </div>
              <SunMedium
                aria-hidden="true"
                className="size-3.5 shrink-0 text-[var(--intro-muted)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DEMO_THEMES.map((theme) => (
                <span
                  key={theme.name}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--intro-border)] bg-white/[0.03] px-2 py-0.5 text-[10px] text-[var(--intro-muted)]"
                >
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: theme.color }}
                  />
                  {theme.name}
                </span>
              ))}
            </div>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-[var(--intro-border)] bg-white/5 px-2 py-0.5 text-[10px] text-[var(--intro-muted)]">
            Guest ready
          </span>
        </article>

        {/* Mini-Game Arcade */}
        <article className="intro-surface intro-layer intro-layer-delay-3 flex flex-col justify-between gap-1.5 rounded-xl px-3 py-2.5 sm:gap-3 sm:rounded-2xl sm:p-4">
          <div className="space-y-1 sm:space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-lg bg-white/8 text-[var(--intro-accent)] sm:size-8">
                  <Gamepad2 aria-hidden="true" className="size-3.5 sm:size-4" />
                </span>
                <h3 className="truncate text-[13px] font-semibold text-[var(--intro-text)] sm:text-sm">
                  Mini-Game Arcade
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1" aria-hidden="true">
                <span className="intro-arcade-dot size-2 rounded-full bg-teal-300" />
                <span className="intro-arcade-dot size-2 rounded-full bg-amber-300" />
                <span className="intro-arcade-dot size-2 rounded-full bg-pink-300" />
                <span className="intro-arcade-dot size-2 rounded-full bg-sky-300" />
              </div>
            </div>
            <p className="line-clamp-1 text-[11px] text-[var(--intro-text)]/80 sm:line-clamp-none sm:text-xs sm:leading-relaxed">
              Take quick breaks with Pocket Earth, Bubble Bloom, 2048, and Heap Harbor.
            </p>
          </div>
          <span className="inline-flex w-fit items-center rounded-full border border-[var(--intro-border)] bg-white/5 px-2 py-0.5 text-[10px] text-[var(--intro-muted)]">
            Guest ready
          </span>
        </article>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scene 7: Clean close into the real workspace                               */
/* -------------------------------------------------------------------------- */
function LaunchScene({ onReplay, onSignIn }: { onReplay: () => void; onSignIn?: () => void }) {
  return (
    <div className="flex flex-col items-center text-center">
      <div className="intro-layer flex size-16 items-center justify-center rounded-2xl border border-[var(--intro-border-strong)] bg-[var(--intro-surface)] shadow-lg sm:size-18">
        <StudioLogo className="size-10 rounded-lg sm:size-11" />
      </div>

      <h2 className="intro-layer intro-layer-delay-1 mt-5 text-2xl font-semibold tracking-tight sm:text-4xl">
        Your workspace is ready.
      </h2>
      <p className="intro-layer intro-layer-delay-2 mt-2.5 max-w-md text-sm leading-relaxed text-[var(--intro-muted)]">
        Start practicing right away as a guest. Sign in anytime to sync across devices, create
        Custom Sheets, and share links.
      </p>

      <div className="intro-layer intro-layer-delay-3 mt-7 flex flex-wrap items-center justify-center gap-3">
        {onSignIn && (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--intro-border-strong)] bg-white/5 px-5 text-sm font-medium text-[var(--intro-text)] transition-colors hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
          >
            Sign in
          </button>
        )}

        <button
          type="button"
          onClick={onReplay}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[var(--intro-border)] bg-white/[0.03] px-5 text-sm text-[var(--intro-muted)] transition-colors hover:text-[var(--intro-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--intro-accent)]"
        >
          <RotateCcw aria-hidden="true" className="size-3.5" />
          Replay
        </button>
      </div>
    </div>
  );
}
