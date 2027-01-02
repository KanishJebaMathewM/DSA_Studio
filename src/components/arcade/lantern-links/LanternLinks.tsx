import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Flame,
  GitBranch,
  RotateCcw,
  Sparkles,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  LEVELS,
  applyLink,
  badgeForRoot,
  countComponents,
  createGame,
  findRoot,
  guidedNextEdgeId,
  nextLevel,
  restartLevel,
  selectTower,
  startLevel,
  undoMove,
  type LanternState,
} from "./engine";
import { createLanternLinksSound } from "./sound";
import "./lantern-links.css";

export interface LanternLinksProps {
  audio: boolean;
  toggleAudio: () => void;
  back: () => void;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LanternLinks({ audio, toggleAudio, back }: LanternLinksProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<ReturnType<typeof createLanternLinksSound> | null>(null);
  const [state, setState] = useState<LanternState>(createGame);
  const stateRef = useRef(state);
  const [showAlgo, setShowAlgo] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [waveStep, setWaveStep] = useState(0);

  const level = LEVELS[state.levelIndex];
  const components = countComponents(state.parent);
  const nextGuidedId = guidedNextEdgeId(state);

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const sound = createLanternLinksSound();
    soundRef.current = sound;
    return () => sound.dispose();
  }, []);

  useEffect(() => {
    soundRef.current?.setEnabled(audio);
  }, [audio]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (state.litWave.length === 0 || reducedMotion) {
      setWaveStep(state.litWave.length);
      return;
    }
    setWaveStep(1);
    const timers: number[] = [];
    for (let step = 2; step <= state.litWave.length; step++) {
      timers.push(window.setTimeout(() => setWaveStep(step), (step - 1) * 140));
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [state.litWave, state.linksUsed, reducedMotion]);

  const apply = useCallback((next: LanternState, previous: LanternState) => {
    stateRef.current = next;
    setState(next);
    if (next.phase === "won" && previous.phase !== "won") soundRef.current?.win();
    else if (next.redundantAttempts > previous.redundantAttempts) soundRef.current?.redundant();
    else if (next.linksUsed > previous.linksUsed) soundRef.current?.merge();
    else if (next.linksUsed < previous.linksUsed) soundRef.current?.undo();
  }, []);

  const onConnectEdge = useCallback(
    (edgeId: string) => {
      apply(applyLink(stateRef.current, edgeId), stateRef.current);
    },
    [apply],
  );

  const onSelectTower = useCallback(
    (towerId: number) => {
      apply(selectTower(stateRef.current, towerId), stateRef.current);
    },
    [apply],
  );

  const onUndo = useCallback(() => {
    apply(undoMove(stateRef.current), stateRef.current);
  }, [apply]);

  const onRestart = useCallback(() => {
    const next = restartLevel(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  const onSwitchLevel = useCallback((idx: number) => {
    const next = startLevel(idx);
    stateRef.current = next;
    setState(next);
  }, []);

  const onNextLevel = useCallback(() => {
    const next = nextLevel(stateRef.current);
    stateRef.current = next;
    setState(next);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (target && target !== document.body && !root!.contains(target)) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "z" || event.key === "Z") {
        event.preventDefault();
        onUndo();
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        onRestart();
      } else if (event.key === "v" || event.key === "V") {
        event.preventDefault();
        setShowAlgo((prev) => !prev);
      }
    }
    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  }, [onUndo, onRestart]);

  const builtSet = useMemo(() => new Set(state.builtEdgeIds), [state.builtEdgeIds]);
  const cycleEdgeSet = useMemo(() => new Set(state.highlightedEdgeIds), [state.highlightedEdgeIds]);
  const cycleNodeSet = useMemo(() => new Set(state.highlightedPath), [state.highlightedPath]);
  const waveLitSet = useMemo(
    () => new Set(state.litWave.slice(0, waveStep)),
    [state.litWave, waveStep],
  );

  const componentSizes = useMemo(() => {
    return level.towers.map((tower) => {
      const root = findRoot(state.parent, tower.id);
      return {
        tower,
        root,
        size: state.size[root],
        badge: badgeForRoot(root),
      };
    });
  }, [level.towers, state.parent, state.size]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className="lantern-links"
      data-testid="lantern-links"
      data-phase={state.phase}
      data-links-used={state.linksUsed}
      data-components={components}
      data-reduced-motion={reducedMotion ? "true" : "false"}
    >
      <div className="arcade-toolbar lantern-links-toolbar">
        <button className="arcade-icon" aria-label="All games" title="All games" onClick={back}>
          <ArrowLeft />
        </button>
        <strong>Lantern Links</strong>
        <button
          className="arcade-icon"
          aria-label="Game sound"
          aria-pressed={audio}
          title={audio ? "Mute" : "Enable sound"}
          onClick={toggleAudio}
        >
          {audio ? <Volume2 /> : <VolumeX />}
        </button>
        <button
          className="arcade-icon"
          aria-label="Algorithm view"
          aria-pressed={showAlgo}
          title="Toggle Disjoint-Set Union algorithm view (V)"
          onClick={() => setShowAlgo((prev) => !prev)}
        >
          <GitBranch />
        </button>
        <button
          className="arcade-icon"
          aria-label="Reduced motion"
          aria-pressed={reducedMotion}
          title="Toggle reduced motion"
          onClick={() => setReducedMotion((prev) => !prev)}
        >
          <Sparkles />
        </button>
        <button
          className="arcade-icon"
          aria-label="Undo"
          title="Undo last merge (Z)"
          disabled={state.undoStack.length === 0}
          onClick={onUndo}
        >
          <Undo2 />
        </button>
        <button
          className="arcade-icon"
          aria-label="Restart"
          title="Restart level (R)"
          onClick={onRestart}
        >
          <RotateCcw />
        </button>
      </div>

      <div className="lantern-links-body">
        <header className="lantern-links-header">
          <div>
            <p className="lantern-links-kicker">
              <Flame size={12} style={{ display: "inline", verticalAlign: "-2px" }} aria-hidden />{" "}
              Disjoint-Set Union Puzzle
            </p>
            <h2>{level.name}</h2>
            <p className="lantern-links-summary">{level.subtitle}</p>
          </div>

          <div
            className="lantern-links-levels"
            role="tablist"
            aria-label="Lantern Links levels"
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              const delta = event.key === "ArrowRight" ? 1 : -1;
              const nextIdx = (state.levelIndex + delta + LEVELS.length) % LEVELS.length;
              event.preventDefault();
              onSwitchLevel(nextIdx);
              const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='tab']");
              tabs[nextIdx]?.focus();
            }}
          >
            {LEVELS.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={idx === state.levelIndex}
                tabIndex={idx === state.levelIndex ? 0 : -1}
                className="lantern-links-tab"
                onClick={() => onSwitchLevel(idx)}
              >
                {item.name}
              </button>
            ))}
          </div>
        </header>

        <div className="lantern-links-stats">
          <span className="lantern-links-stat" data-testid="lantern-links-budget">
            Links{" "}
            <strong>
              {state.linksUsed}/{level.linkBudget}
            </strong>
          </span>
          <span className="lantern-links-stat" data-testid="lantern-links-groups">
            Groups <strong>{components}</strong>
          </span>
          <span className="lantern-links-stat" data-testid="lantern-links-cycles">
            Redundant checks <strong>{state.redundantAttempts}</strong>
          </span>
        </div>

        <p
          className="lantern-links-message"
          data-tone={state.tone}
          data-testid="lantern-links-message"
          role="status"
          aria-live="polite"
        >
          {state.message}
        </p>

        {state.phase === "won" && (
          <div className="lantern-links-win" data-testid="lantern-links-win">
            <span>
              <strong>All towers lit!</strong> Connected {level.towers.length} towers in{" "}
              {state.linksUsed}/{level.linkBudget} links.
            </span>
            <div className="lantern-links-win-actions">
              <button
                type="button"
                onClick={() => {
                  onRestart();
                  rootRef.current?.focus();
                }}
              >
                Replay
              </button>
              <button
                type="button"
                onClick={() => {
                  onNextLevel();
                  rootRef.current?.focus();
                }}
              >
                {state.levelIndex + 1 < LEVELS.length ? "Next level" : "Back to Tutorial"}
              </button>
            </div>
          </div>
        )}

        <div className="lantern-links-main">
          <div className="lantern-links-board-wrap">
            <div
              className="lantern-links-board"
              data-testid="lantern-links-board"
              aria-label="Village lantern map"
            >
              <svg
                className="ll-edge-svg lantern-links-svg"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0 78 Q28 65 55 76 T100 72 L100 100 L0 100 Z"
                  fill="rgba(15, 23, 42, 0.7)"
                />
                {level.edges.map((edge) => {
                  const a = level.towers[edge.a];
                  const b = level.towers[edge.b];
                  const built = builtSet.has(edge.id);
                  const cycle = cycleEdgeSet.has(edge.id);
                  const root = findRoot(state.parent, edge.a);
                  const badge = badgeForRoot(root);
                  return (
                    <line
                      key={edge.id}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      className="ll-edge-line"
                      data-edge={edge.id}
                      data-built={built ? "true" : undefined}
                      data-cycle={cycle ? "true" : undefined}
                      data-guided={edge.id === nextGuidedId ? "true" : undefined}
                      style={
                        built && !cycle ? { stroke: badge.color, color: badge.color } : undefined
                      }
                    />
                  );
                })}
              </svg>

              {componentSizes.map(({ tower, root, size, badge }) => {
                const isLit = size > 1;
                const isWaveActive =
                  !reducedMotion && waveStep < state.litWave.length && waveLitSet.has(tower.id);
                const isSelected = state.selectedTowerId === tower.id;
                const inCycle = cycleNodeSet.has(tower.id);
                return (
                  <button
                    key={tower.id}
                    type="button"
                    className="ll-tower"
                    style={
                      {
                        left: `${tower.x}%`,
                        top: `${tower.y}%`,
                        "--ll-color": badge.color,
                      } as React.CSSProperties
                    }
                    data-tower-id={tower.id}
                    data-lit={isLit ? "true" : undefined}
                    data-wave={isWaveActive ? "true" : undefined}
                    data-selected={isSelected ? "true" : undefined}
                    data-cycle={inCycle ? "true" : undefined}
                    aria-pressed={isSelected}
                    aria-label={`Tower ${tower.name}, group ${badge.label} ${badge.symbol}, root ${level.towers[root].name}, size ${size}`}
                    onClick={() => onSelectTower(tower.id)}
                  >
                    <span className="ll-tower-badge">
                      <span className="ll-tower-symbol" aria-hidden="true">
                        {badge.symbol}
                      </span>
                      <span>{tower.name}</span>
                    </span>
                    <span className="ll-tower-meta">
                      {isLit ? `r:${level.towers[root].code} · ${size}` : "unlit"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lantern-links-side">
            <section className="lantern-links-panel" aria-label="Candidate lantern bridges">
              <h3>Candidate Paths</h3>
              <div
                className="ll-edge-list"
                data-testid="lantern-links-edges"
                onKeyDown={(event) => {
                  const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"];
                  if (!keys.includes(event.key)) return;
                  const buttons = Array.from(
                    event.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
                  );
                  const currentIdx = buttons.indexOf(event.target as HTMLButtonElement);
                  if (currentIdx < 0) return;
                  event.preventDefault();
                  const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
                  const nextIdx = (currentIdx + delta + buttons.length) % buttons.length;
                  buttons[nextIdx]?.focus();
                }}
              >
                {level.edges.map((edge) => {
                  const nameA = level.towers[edge.a].name;
                  const nameB = level.towers[edge.b].name;
                  const built = builtSet.has(edge.id);
                  const guided = edge.id === nextGuidedId;
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      className="ll-edge-btn"
                      data-edge-id={edge.id}
                      data-built={built ? "true" : undefined}
                      data-guided={guided ? "true" : undefined}
                      aria-label={`Link ${nameA} to ${nameB}${built ? ", already connected" : guided ? ", suggested next link" : ""}`}
                      onClick={() => onConnectEdge(edge.id)}
                    >
                      <span>
                        {nameA} – {nameB}
                      </span>
                      <span className="ll-edge-tag">
                        {built ? "Lit" : guided ? "Next" : "Link"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {showAlgo && (
              <section
                className="lantern-links-panel"
                data-testid="lantern-links-algo"
                aria-label="Union-Find Algorithm View"
              >
                <h3>Union-by-Size Inspector</h3>
                <p className="ll-algo-note">
                  {state.lastUnion
                    ? `Last merge: ${level.towers[state.lastUnion.attachedRoot].name} (size ${state.lastUnion.attachedSizeBefore}) attached under ${level.towers[state.lastUnion.survivingRoot].name} (size ${state.lastUnion.survivingSizeBefore}) -> size ${state.lastUnion.newSize}.`
                    : "Each tower starts as its own root of size 1. Smaller trees attach under larger roots."}
                </p>
                <table className="ll-algo-table">
                  <thead>
                    <tr>
                      <th>Tower</th>
                      <th>Grp</th>
                      <th>Parent</th>
                      <th>Root</th>
                      <th>Size</th>
                    </tr>
                  </thead>
                  <tbody>
                    {componentSizes.map(({ tower, root, size, badge }) => (
                      <tr key={tower.id}>
                        <td>{tower.name}</td>
                        <td>{badge.symbol}</td>
                        <td>{level.towers[state.parent[tower.id]].code}</td>
                        <td>{level.towers[root].code}</td>
                        <td>{size}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
        </div>
      </div>

      <div className="arcade-controls">
        Click two towers or choose a path · Z undo · R restart · V algorithm view · Untimed
      </div>
    </div>
  );
}

export default LanternLinks;
