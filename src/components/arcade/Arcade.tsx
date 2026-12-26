import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowLeft,
  Check,
  Feather,
  Gamepad2,
  Gem,
  Heart,
  OctagonX,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { gameOrder, games, type Game3DId, type GameId, type Player, type Stats } from "./catalog";
import type { RushMode } from "./rush";
import { FarmPanel } from "./farm/FarmPanel";
import "./arcade.css";

const loadGame2048 = () => import("./game2048/Game2048");
const loadHeapHarbor = () => import("./heap-harbor/HeapHarbor");

function createLazyGame2048() {
  return lazy(loadGame2048);
}

function createLazyHeapHarbor() {
  return lazy(loadHeapHarbor);
}

interface GameErrorBoundaryProps {
  children: ReactNode;
  title: string;
  onRetry: () => void;
  onBack: () => void;
}

interface GameErrorBoundaryState {
  hasError: boolean;
}

class GameErrorBoundary extends Component<GameErrorBoundaryProps, GameErrorBoundaryState> {
  state: GameErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GameErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <>
          <div className="arcade-toolbar">
            <button
              className="arcade-icon"
              aria-label="All games"
              title="All games"
              onClick={this.props.onBack}
            >
              <ArrowLeft />
            </button>
            <strong>{this.props.title}</strong>
          </div>
          <div className="arcade-stage">
            <div className="arcade-overlay" role="alert">
              <strong>Couldn’t load the game</strong>
              <span>Check your connection and try again, or reload the page.</span>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    this.setState({ hasError: false });
                    this.props.onRetry();
                  }}
                >
                  Try again
                </button>
                <button type="button" onClick={this.props.onBack}>
                  All games
                </button>
                <button type="button" onClick={() => window.location.reload()}>
                  Reload page
                </button>
              </div>
            </div>
          </div>
        </>
      );
    }
    return this.props.children;
  }
}

export function Arcade() {
  const [game, setGame] = useState<GameId | null>(null);
  const [round, setRound] = useState(0);
  const [rushMode, setRushMode] = useState<RushMode | "menu">("menu");
  const [audio, setAudio] = useState(false);
  const [game2048Attempt, setGame2048Attempt] = useState(0);
  const [LazyGame2048, setLazyGame2048] = useState(createLazyGame2048);
  const [heapHarborAttempt, setHeapHarborAttempt] = useState(0);
  const [LazyHeapHarbor, setLazyHeapHarbor] = useState(createLazyHeapHarbor);
  const escapeHandlerRef = useRef<((repeat: boolean) => boolean) | null>(null);
  const registerEscape = useCallback((handler: ((repeat: boolean) => boolean) | null) => {
    escapeHandlerRef.current = handler;
  }, []);
  const retryGame2048 = useCallback(() => {
    setLazyGame2048(createLazyGame2048());
    setGame2048Attempt((attempt) => attempt + 1);
  }, []);
  const backToLibrary = useCallback(() => {
    setGame(null);
    setRushMode("menu");
  }, []);
  const startRushPractice = useCallback(() => {
    setRushMode("practice");
    setRound((current) => current + 1);
  }, []);
  const startRushScored = useCallback(() => {
    if (rushMode !== "menu") setRound((current) => current + 1);
    setRushMode("scored");
  }, [rushMode]);
  const gameKey =
    game === "rush"
      ? `rush-${rushMode === "practice" ? "practice" : "scored"}-${round}`
      : (game ?? "") + round;
  const retryHeapHarbor = useCallback(() => {
    setLazyHeapHarbor(createLazyHeapHarbor());
    setHeapHarborAttempt((attempt) => attempt + 1);
  }, []);
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in" />
      <Dialog.Content
        className="arcade"
        data-playing={!!game}
        data-game={game ?? undefined}
        onEscapeKeyDown={(event) => {
          if (escapeHandlerRef.current?.(event.repeat)) event.preventDefault();
        }}
      >
        {game && <Dialog.Title className="sr-only">{games[game].name}</Dialog.Title>}
        <Dialog.Description className="sr-only">
          {game ? games[game].controls : "Choose a game to play without leaving your workspace."}
        </Dialog.Description>
        {game === "2048" ? (
          <GameErrorBoundary
            key={game2048Attempt}
            title="2048"
            onRetry={retryGame2048}
            onBack={backToLibrary}
          >
            <Suspense
              fallback={
                <div className="arcade-overlay" role="status">
                  Loading game…
                </div>
              }
            >
              <LazyGame2048
                audio={audio}
                toggleAudio={() => setAudio((enabled) => !enabled)}
                back={backToLibrary}
                registerEscape={registerEscape}
              />
            </Suspense>
          </GameErrorBoundary>
        ) : game === "heap-harbor" ? (
          <GameErrorBoundary
            key={heapHarborAttempt}
            title="Heap Harbor"
            onRetry={retryHeapHarbor}
            onBack={() => setGame(null)}
          >
            <Suspense
              fallback={
                <div className="arcade-overlay" role="status">
                  Loading game…
                </div>
              }
            >
              <LazyHeapHarbor
                audio={audio}
                toggleAudio={() => setAudio((enabled) => !enabled)}
                back={() => setGame(null)}
              />
            </Suspense>
          </GameErrorBoundary>
        ) : game ? (
          <Game
            key={gameKey}
            id={game}
            audio={audio}
            toggleAudio={() => setAudio((enabled) => !enabled)}
            back={backToLibrary}
            restart={() => setRound((current) => current + 1)}
            rushMode={game === "rush" ? rushMode : undefined}
            onStartPractice={game === "rush" ? startRushPractice : undefined}
            onStartScored={game === "rush" ? startRushScored : undefined}
          />
        ) : (
          <div className="arcade-library">
            <div className="arcade-label">
              <Gamepad2 size={19} /> DSA Studio
            </div>
            <Dialog.Title>Mini games</Dialog.Title>
            <div className="arcade-cards">
              {gameOrder.map((id) => {
                const item = games[id];
                return (
                  <button
                    key={id}
                    className="arcade-card"
                    onClick={() => setGame(id)}
                    style={{ "--accent-game": item.color } as React.CSSProperties}
                  >
                    <img src={"/arcade/" + id + ".webp"} alt="" />
                    <span className="arcade-info">
                      <span className="arcade-label">{item.mood}</span>
                      <strong>{item.name}</strong>
                      <span>{item.summary}</span>
                    </span>
                    <span className="arcade-play">
                      <Play size={15} fill="currentColor" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <Dialog.Close
          className="arcade-icon arcade-close"
          aria-label="Close mini games"
          title="Close mini games"
        >
          <X />
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}

const volumeKey = "dsa-studio:bloom-volume";

function readVolume() {
  try {
    const stored = localStorage.getItem(volumeKey);
    const value = Number(stored);
    if (stored?.trim() && Number.isInteger(value) && value >= 0 && value <= 100) return value;
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return 100;
}

function BloomControls({ player, audio }: { player: Player; audio: boolean }) {
  const [motion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)"));
  const [calm, setCalm] = useState(motion.matches);
  const [volume, setVolume] = useState(readVolume);

  useEffect(() => {
    const sync = () => setCalm(motion.matches);
    motion.addEventListener("change", sync);
    return () => motion.removeEventListener("change", sync);
  }, [motion]);
  useEffect(() => player.setCalm?.(calm), [player, calm]);
  useEffect(() => player.setVolume(volume / 100), [player, volume]);

  return (
    <div className="bloom-controls">
      <button aria-pressed={calm} onClick={() => setCalm(!calm)}>
        <Feather size={15} aria-hidden="true" /> Calm mode
      </button>
      <label>
        Volume
        <input
          type="range"
          min="0"
          max="100"
          value={volume}
          aria-valuetext={volume + "%" + (audio ? "" : " (game muted)")}
          onChange={(event) => {
            setVolume(event.target.valueAsNumber);
            try {
              localStorage.setItem(volumeKey, event.target.value);
            } catch {
              // Keep the in-memory setting for this round.
            }
          }}
        />
        <span aria-hidden="true">{volume}%</span>
      </label>
    </div>
  );
}

interface GameProps {
  id: Game3DId;
  audio: boolean;
  toggleAudio: () => void;
  back: () => void;
  restart: () => void;
  rushMode?: RushMode | "menu";
  onStartPractice?: () => void;
  onStartScored?: () => void;
}

function RushLegend() {
  return (
    <div className="rush-legend" aria-label="Object guide">
      <span className="rush-chip rush-chip-barrier">
        <OctagonX size={13} aria-hidden="true" />
        <span>Barrier · Dodge</span>
      </span>
      <span className="rush-chip rush-chip-crystal">
        <Gem size={13} aria-hidden="true" />
        <span>Crystal · Collect</span>
      </span>
    </div>
  );
}

function Game({
  id,
  audio,
  toggleAudio,
  back,
  restart,
  rushMode,
  onStartPractice,
  onStartScored,
}: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const player = useRef<Player | null>(null);
  const [paused, setPaused] = useState(false);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [stats, update] = useState<Stats>({ score: 0 });
  const config = games[id];
  const isRush = id === "rush";
  const isRushMenu = isRush && rushMode === "menu";
  const isRushPractice = isRush && rushMode === "practice";
  const isRushMenuRef = useRef(isRushMenu);
  const isOverRef = useRef(false);
  useEffect(() => {
    isRushMenuRef.current = isRushMenu;
    isOverRef.current = !!stats.over;
  }, [isRushMenu, stats.over]);
  const [expiredPop, setExpiredPop] = useState(0);

  // The score overlay unmounts on pause, but the last pop should still expire.
  useEffect(() => {
    if (id !== "bloom" || stats.score === 0) return;
    const timer = window.setTimeout(() => setExpiredPop(stats.score), 650);
    return () => window.clearTimeout(timer);
  }, [id, stats.score]);

  useEffect(() => {
    let cancelled = false;
    let shouldLatchPause = document.hidden && !isRushMenuRef.current;
    function fail() {
      if (!cancelled) setStatus("error");
    }
    Promise.all([import("./engine"), id === "farm" ? import("./farm/farm") : null])
      .then(([{ start, scenes }, planet]) => {
        if (cancelled || !canvas.current) return;
        const shouldPauseOnReady = !isRushMenuRef.current && (shouldLatchPause || document.hidden);
        player.current = start(
          canvas.current,
          id === "farm"
            ? planet!.farm
            : id === "rush"
              ? (world) => scenes.rush(world, { mode: isRushPractice ? "practice" : "scored" })
              : scenes[id],
          update,
          fail,
        );
        if (isRushMenuRef.current || shouldPauseOnReady) player.current.pause(true);
        if (shouldPauseOnReady) setPaused(true);
        setStatus("ready");
        if (!isRushMenuRef.current && !shouldPauseOnReady)
          canvas.current.focus({ preventScroll: true });
      })
      .catch(fail);
    function autoPause() {
      if (!document.hidden || isRushMenuRef.current || isOverRef.current) return;
      shouldLatchPause = true;
      setPaused(true);
    }
    document.addEventListener("visibilitychange", autoPause);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", autoPause);
      player.current?.dispose();
      player.current = null;
    };
  }, [id, isRushPractice]);

  useEffect(() => {
    const shouldPause = paused || !!stats.over || status !== "ready" || isRushMenu;
    player.current?.pause(shouldPause);
    if (!shouldPause) canvas.current?.focus({ preventScroll: true });
  }, [paused, stats.over, status, isRushMenu]);
  useEffect(() => {
    player.current?.sound(audio);
  }, [audio, status]);

  const ready = status === "ready" && !stats.over;
  const showOverlay = !ready || paused || isRushMenu;
  return (
    <>
      <div className="arcade-toolbar">
        <button className="arcade-icon" aria-label="All games" title="All games" onClick={back}>
          <ArrowLeft />
        </button>
        <strong>{config.name}</strong>
        <button
          className="arcade-icon"
          aria-label="Game sound"
          aria-pressed={audio}
          title={audio ? "Mute" : "Enable sound"}
          onClick={() => {
            toggleAudio();
            if (ready && !paused && !isRushMenu) canvas.current?.focus({ preventScroll: true });
          }}
        >
          {audio ? <Volume2 /> : <VolumeX />}
        </button>
        {id !== "farm" && !isRushMenu && (
          <button
            className="arcade-icon"
            aria-label={isRushPractice ? "Restart practice" : "Restart"}
            title={isRushPractice ? "Restart practice" : "Restart"}
            onClick={restart}
          >
            <RotateCcw />
          </button>
        )}
        <button
          className="arcade-icon"
          aria-label={paused ? "Resume game" : "Pause game"}
          title={paused ? "Resume" : "Pause"}
          disabled={!ready || isRushMenu}
          onClick={() => setPaused(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
      {id === "bloom" && status === "ready" && player.current && (
        <BloomControls player={player.current} audio={audio} />
      )}
      <div className="arcade-stage" data-farm={id === "farm"}>
        <canvas ref={canvas} tabIndex={0} aria-label={config.name + " — " + config.controls} />
        {ready && !paused && stats.farm && (
          <FarmPanel
            info={stats.farm}
            coins={stats.score}
            action={(command) => player.current?.action(command)}
          />
        )}
        {ready && !paused && !isRushMenu && !stats.farm && (
          <>
            <div className="arcade-hud">
              {isRushPractice && stats.practice ? (
                <>
                  <div
                    className="arcade-score rush-practice-hud"
                    data-aligned={
                      !stats.practice.complete && stats.practice.lane === stats.practice.targetLane
                    }
                    role="group"
                    aria-label="Practice progress"
                  >
                    <span className="rush-mode-badge">Practice</span>
                    <span>
                      <b>
                        {stats.practice.step}/{stats.practice.total}
                      </b>
                    </span>
                    <span className="rush-hud-stat" title="Crystals collected in practice">
                      <Gem size={13} aria-hidden="true" />
                      <span>{stats.practice.crystals}</span>
                    </span>
                    <span className="rush-hud-stat" title="Barriers bumped in practice">
                      <OctagonX size={13} aria-hidden="true" />
                      <span>{stats.practice.hits}</span>
                    </span>
                    {!stats.practice.complete &&
                      stats.practice.lane === stats.practice.targetLane && (
                        <span className="rush-aligned-dot" aria-label="In safe lane" role="status">
                          <Check size={14} strokeWidth={3} aria-hidden="true" />
                        </span>
                      )}
                  </div>
                  <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
                    {`Practice progress: step ${stats.practice.step} of ${stats.practice.total}, ${stats.practice.crystals} ${stats.practice.crystals === 1 ? "crystal" : "crystals"} collected, ${stats.practice.hits} ${stats.practice.hits === 1 ? "barrier" : "barriers"} bumped`}
                  </span>
                </>
              ) : (
                <div
                  className="arcade-score"
                  aria-live={id === "bloom" ? "polite" : undefined}
                  aria-atomic="true"
                >
                  {config.unit} <b>{stats.score}</b>
                  {id === "bloom" && stats.score > expiredPop && (
                    <span key={stats.score} className="bloom-pop" aria-hidden="true">
                      +1
                    </span>
                  )}
                  {stats.lives !== undefined && (
                    <span aria-label={stats.lives + " lives"} className="flex gap-1 text-pink-300">
                      {[1, 2, 3].map((n) => (
                        <Heart
                          key={n}
                          size={15}
                          fill={stats.lives! >= n ? "currentColor" : "none"}
                        />
                      ))}
                    </span>
                  )}
                  {stats.perfect && (
                    <span className="text-amber-200" key={stats.score}>
                      Perfect!
                    </span>
                  )}
                </div>
              )}
            </div>
            {isRushPractice && stats.practice && !stats.practice.complete && (
              <>
                {stats.practice.lane !== stats.practice.targetLane && (
                  <div
                    className="rush-guide-arrow"
                    data-side={stats.practice.lane < stats.practice.targetLane ? "right" : "left"}
                    data-steps={Math.abs(stats.practice.targetLane - stats.practice.lane)}
                    role="status"
                    aria-live="polite"
                    aria-label={
                      stats.practice.lane < stats.practice.targetLane
                        ? Math.abs(stats.practice.targetLane - stats.practice.lane) === 2
                          ? "Move two lanes right"
                          : "Move right"
                        : Math.abs(stats.practice.targetLane - stats.practice.lane) === 2
                          ? "Move two lanes left"
                          : "Move left"
                    }
                  >
                    {stats.practice.lane < stats.practice.targetLane ? (
                      <svg viewBox="0 0 120 64" aria-hidden="true" className="rush-swipe-svg">
                        {stats.practice.targetLane - stats.practice.lane === 2 ? (
                          <>
                            <path className="rush-chevron-back" d="M18 12 L48 32 L18 52 L32 32 Z" />
                            <path
                              className="rush-chevron-front"
                              d="M46 12 L94 32 L46 52 L60 32 Z"
                            />
                          </>
                        ) : (
                          <>
                            <path
                              className="rush-chevron-back"
                              d="M14 23 H62 V10 L106 32 L62 54 V41 H14 Z"
                            />
                          </>
                        )}
                      </svg>
                    ) : (
                      <svg viewBox="0 0 120 64" aria-hidden="true" className="rush-swipe-svg">
                        {stats.practice.lane - stats.practice.targetLane === 2 ? (
                          <>
                            <path
                              className="rush-chevron-back"
                              d="M102 12 L72 32 L102 52 L88 32 Z"
                            />
                            <path
                              className="rush-chevron-front"
                              d="M74 12 L26 32 L74 52 L60 32 Z"
                            />
                          </>
                        ) : (
                          <>
                            <path
                              className="rush-chevron-back"
                              d="M106 23 H58 V10 L14 32 L58 54 V41 H106 Z"
                            />
                          </>
                        )}
                      </svg>
                    )}
                  </div>
                )}
                {stats.practice.feedback &&
                  stats.practice.feedback.message !== "Aligned with safe lane" && (
                    <div
                      key={`${stats.practice.step}-${stats.practice.feedback.kind}-${stats.practice.feedback.message}`}
                      className="rush-feedback-badge"
                      data-kind={stats.practice.feedback.kind}
                      role="status"
                      aria-live="polite"
                      aria-label={stats.practice.feedback.message}
                    >
                      {stats.practice.feedback.kind === "good" ? (
                        <Check size={28} strokeWidth={3} aria-hidden="true" />
                      ) : (
                        <OctagonX size={28} strokeWidth={2.5} aria-hidden="true" />
                      )}
                    </div>
                  )}
              </>
            )}
          </>
        )}
        {showOverlay && (
          <div className="arcade-overlay" role="status">
            {status === "error" ? (
              <>
                <strong>Couldn’t load the game</strong>
                <span>Check your connection and enable WebGL 2 in your browser.</span>
                <button type="button" onClick={restart}>
                  Try again
                </button>
              </>
            ) : status === "loading" ? (
              "Loading game…"
            ) : isRushMenu ? (
              <>
                <strong>Neon Rush</strong>
                <span>Try a steady untimed lane drill before starting a live run.</span>
                <RushLegend />
                <div className="arcade-actions">
                  <button type="button" onClick={onStartScored}>
                    Start scored run
                  </button>
                  <button type="button" className="arcade-secondary" onClick={onStartPractice}>
                    Practice mode
                  </button>
                </div>
              </>
            ) : stats.over ? (
              isRushPractice && stats.practice ? (
                <>
                  <strong>Practice complete</strong>
                  <span>
                    Crystals {stats.practice.crystals}/{stats.practice.total} · Bumps{" "}
                    {stats.practice.hits}
                  </span>
                  <span className="arcade-note">
                    Practice activity stays separate from live runs.
                  </span>
                  <div className="arcade-actions">
                    <button type="button" onClick={onStartScored}>
                      Start scored run
                    </button>
                    <button type="button" className="arcade-secondary" onClick={restart}>
                      Restart practice
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <strong>{id === "rush" ? "Run complete" : "Tower complete"}</strong>
                  <span>
                    {config.unit} · {stats.score}
                  </span>
                  <div className="arcade-actions">
                    <button type="button" onClick={restart}>
                      Play again
                    </button>
                    {isRush && (
                      <button type="button" className="arcade-secondary" onClick={onStartPractice}>
                        Practice mode
                      </button>
                    )}
                  </div>
                </>
              )
            ) : (
              <>
                <strong>Paused</strong>
                {id === "farm" && <span>Ferries and crops keep going.</span>}
                <div className="arcade-actions">
                  <button type="button" onClick={() => setPaused(false)}>
                    Resume
                  </button>
                  {isRushPractice && (
                    <>
                      <button type="button" className="arcade-secondary" onClick={restart}>
                        Restart practice
                      </button>
                      <button type="button" className="arcade-secondary" onClick={onStartScored}>
                        Start scored run
                      </button>
                    </>
                  )}
                  {isRush && !isRushPractice && (
                    <button type="button" className="arcade-secondary" onClick={onStartPractice}>
                      Practice mode
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {isRush ? (
        <div className="arcade-controls rush-controls">
          <div className="rush-hints" aria-label="Controls">
            <span className="rush-hint-pill">Tap left / right</span>
            <span className="rush-hint-pill">
              <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd>
            </span>
          </div>
          {isRushPractice && !stats.over && (
            <div className="rush-quick-actions">
              <button type="button" onClick={restart}>
                Restart practice
              </button>
              <button type="button" className="rush-quick-primary" onClick={onStartScored}>
                Start scored run
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="arcade-controls">{config.controls}</div>
      )}
    </>
  );
}
