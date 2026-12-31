import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lightbulb,
  RotateCcw,
  Send,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  BOARDS,
  computeRouteCost,
  createGame,
  dijkstraShortestPaths,
  findEdge,
  formatTime,
  getBoardNode,
  getEdgeMidpoint,
  getNeighbors,
  getRouteEdgeIds,
  moveFocusSpatial,
  nextBoard,
  resetRoute,
  selectNode,
  startBoard,
  submitRoute,
  tickTimer,
  toggleRevealOptimal,
  undoStep,
  type BoardDef,
  type BoardEdge,
  type CircuitState,
  type FocusDir,
} from "./engine";
import { createCircuitRoutesSound } from "./sound";
import "./circuit-routes.css";

export interface CircuitRoutesProps {
  audio: boolean;
  toggleAudio: () => void;
  back: () => void;
  initialBoardIndex?: number;
}

function edgePathData(board: BoardDef, edge: BoardEdge, reverse = false): string {
  const from = getBoardNode(board, reverse ? edge.to : edge.from);
  const to = getBoardNode(board, reverse ? edge.from : edge.to);
  if (!from || !to) return "";
  if (edge.curve) {
    return `M ${from.x} ${from.y} Q ${edge.curve.x} ${edge.curve.y} ${to.x} ${to.y}`;
  }
  return `M ${from.x} ${from.y} L ${to.x} ${to.y}`;
}

export function CircuitRoutes({ audio, toggleAudio, back, initialBoardIndex }: CircuitRoutesProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const soundRef = useRef<ReturnType<typeof createCircuitRoutesSound> | null>(null);
  const [state, setState] = useState<CircuitState>(() =>
    typeof initialBoardIndex === "number" ? startBoard(initialBoardIndex) : createGame(),
  );
  const [roundId, setRoundId] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const stateRef = useRef(state);
  const board = BOARDS[state.boardIndex];

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const sound = createCircuitRoutesSound();
    soundRef.current = sound;
    return () => sound.dispose();
  }, []);

  useEffect(() => {
    soundRef.current?.setEnabled(audio);
  }, [audio]);

  useEffect(() => {
    rootRef.current?.focus({ preventScroll: true });
    setShowHint(false);
  }, [state.boardIndex]);

  const apply = useCallback((next: CircuitState, previous: CircuitState) => {
    stateRef.current = next;
    setState(next);
    if (next.phase === "solved" && previous.phase !== "solved") {
      soundRef.current?.optimal();
    } else if (next.phase === "timeout" && previous.phase !== "timeout") {
      soundRef.current?.timeout();
    } else if (next.tone === "warn" && next.message !== previous.message) {
      soundRef.current?.warn();
    } else if (next.route.length > previous.route.length) {
      soundRef.current?.step(next.route.length - 1);
    } else if (next.route.length < previous.route.length) {
      soundRef.current?.undo();
    }
  }, []);

  const focusNode = useCallback((nodeId: string) => {
    const nextNode = Array.from(
      rootRef.current?.querySelectorAll<HTMLElement>(".circuit-routes-node") ?? [],
    ).find((node) => node.dataset.nodeId === nodeId);

    nextNode?.focus({ preventScroll: true });
  }, []);

  const startNewRound = useCallback(
    (boardIndex: number) => {
      const current = stateRef.current;
      apply(startBoard(boardIndex, current), current);
      setRoundId((id) => id + 1);
    },
    [apply],
  );

  // ~60 second round countdown, paused automatically when the browser tab is hidden.
  const timerActive = state.phase === "playing" || state.phase === "suboptimal";

  useEffect(() => {
    if (!timerActive) return;

    const TICK_MS = 1000;
    let timer: number | null = null;
    let remainingMs = TICK_MS;
    let startedAt: number | null = null;
    let disposed = false;

    const clearPending = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };

    const schedule = (delayMs: number) => {
      if (disposed || timer !== null || document.hidden) return;
      const clampedDelay = Math.max(0, delayMs);
      remainingMs = clampedDelay;
      startedAt = performance.now();
      timer = window.setTimeout(() => {
        timer = null;
        if (disposed || document.hidden) return;

        const current = stateRef.current;
        const next = tickTimer(current);

        if (next !== current) {
          apply(next, current);
        }

        if (!disposed && (next.phase === "playing" || next.phase === "suboptimal")) {
          schedule(TICK_MS);
        }
      }, clampedDelay);
    };

    const pause = () => {
      if (startedAt !== null) {
        const elapsed = Math.max(0, performance.now() - startedAt);
        remainingMs = Math.max(0, remainingMs - elapsed);
        startedAt = null;
      }
      clearPending();
    };

    const resume = () => {
      if (disposed || document.hidden || timer !== null) return;
      schedule(remainingMs);
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        pause();
      } else {
        resume();
      }
    };

    if (!document.hidden) {
      schedule(TICK_MS);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      disposed = true;
      clearPending();
      startedAt = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [timerActive, state.boardIndex, roundId, apply]);

  const shortest = useMemo(() => dijkstraShortestPaths(board), [board]);
  const canonicalOptimalPath = useMemo(
    () => shortest.optimalPaths[0] ?? [],
    [shortest.optimalPaths],
  );
  const optimalEdgeIds = useMemo(
    () => getRouteEdgeIds(board, canonicalOptimalPath),
    [board, canonicalOptimalPath],
  );
  const selectedEdgeSteps = useMemo(
    () => getRouteEdgeIds(board, state.route),
    [board, state.route],
  );

  // Determine direction for each selected edge so arrowheads point along the player's route.
  const selectedEdgeReversed = useMemo(() => {
    const map = new Map<string, boolean>();
    for (let i = 1; i < state.route.length; i++) {
      const from = state.route[i - 1];
      const to = state.route[i];
      const edge = findEdge(board, from, to);
      if (edge) map.set(edge.id, edge.from !== from);
    }
    return map;
  }, [board, state.route]);

  const tipNodeId = state.route[state.route.length - 1];
  const adjacentToTip = useMemo(() => {
    if (state.phase !== "playing" && state.phase !== "suboptimal") return new Set<string>();
    return new Set(getNeighbors(board, tipNodeId).filter((id) => !state.route.includes(id)));
  }, [board, state.phase, state.route, tipNodeId]);

  const routeCost = computeRouteCost(board, state.route) ?? 0;
  const atDestination = tipNodeId === board.endId;
  const canSubmit = (state.phase === "playing" || state.phase === "suboptimal") && atDestination;
  const canUndo =
    (state.phase === "playing" || state.phase === "suboptimal") && state.route.length > 1;
  const urgentTime = state.timeRemaining <= 15 && state.phase === "playing";
  const allBoardsSolved = state.completedBoards.length === BOARDS.length;

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const circuitRoot = root;

    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (target && target !== document.body && !circuitRoot.contains(target)) {
        return;
      }
      if (target?.closest("[role='tab']")) {
        return;
      }
      const focusedNonNodeButton =
        target?.closest("button") && !target.closest(".circuit-routes-node");
      const key = event.key;
      if (focusedNonNodeButton && (key === " " || key === "Enter")) {
        return;
      }

      const current = stateRef.current;
      const dirs: Record<string, FocusDir> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
        w: "up",
        W: "up",
        s: "down",
        S: "down",
        a: "left",
        A: "left",
        d: "right",
        D: "right",
      };

      if (key === "s" || key === "S") {
        // Prefer submitting when route reaches destination, otherwise S acts as WASD down.
        if (current.route[current.route.length - 1] === BOARDS[current.boardIndex].endId) {
          event.preventDefault();
          apply(submitRoute(current), current);
          return;
        }
      }

      if (dirs[key]) {
        event.preventDefault();

        const nodeBtn = target?.closest<HTMLElement>(".circuit-routes-node");

        const focusOrigin = nodeBtn?.dataset.nodeId
          ? { ...current, focusNodeId: nodeBtn.dataset.nodeId }
          : current;

        const next = moveFocusSpatial(focusOrigin, dirs[key]);

        apply(next, current);
        focusNode(next.focusNodeId);

        return;
      }

      if (key === " " || key === "Enter") {
        event.preventDefault();
        const nodeBtn = target?.closest<HTMLElement>(".circuit-routes-node");
        const nodeId = nodeBtn?.dataset.nodeId ?? current.focusNodeId;
        const next = selectNode(current, nodeId);
        apply(next, current);
        focusNode(next.focusNodeId);
        return;
      }

      if (key === "Backspace" || key === "u" || key === "U") {
        event.preventDefault();
        const next = undoStep(current);
        apply(next, current);
        focusNode(next.focusNodeId);
        return;
      }

      if (key === "r" || key === "R") {
        event.preventDefault();
        const next = resetRoute(current);
        apply(next, current);
        focusNode(next.focusNodeId);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [apply, focusNode]);

  const routeSummarySteps = useMemo(() => {
    return state.route.map((nodeId, index) => {
      if (index === 0) return { nodeId, weight: null };
      const edge = findEdge(board, state.route[index - 1], nodeId);
      return { nodeId, weight: edge?.weight ?? 0 };
    });
  }, [board, state.route]);

  return (
    <div
      ref={rootRef}
      className="circuit-routes"
      data-testid="circuit-routes"
      data-phase={state.phase}
      data-board={board.id}
      data-route={state.route.join(",")}
      data-cost={routeCost}
      data-optimal-cost={shortest.optimalCost}
      tabIndex={0}
      role="application"
      aria-label="Circuit Routes"
    >
      <div className="arcade-toolbar circuit-routes-toolbar">
        <button
          type="button"
          className="arcade-icon"
          aria-label="All games"
          title="All games"
          onClick={back}
        >
          <ArrowLeft />
        </button>
        <strong>Circuit Routes</strong>
        <button
          type="button"
          className="arcade-icon"
          aria-label="Game sound"
          aria-pressed={audio}
          title={audio ? "Mute" : "Enable sound"}
          onClick={toggleAudio}
        >
          {audio ? <Volume2 /> : <VolumeX />}
        </button>
        <button
          type="button"
          className="arcade-icon"
          aria-label="Restart round"
          title="Restart round"
          onClick={() => startNewRound(stateRef.current.boardIndex)}
        >
          <RotateCcw />
        </button>
      </div>

      <div className="circuit-routes-body">
        <header className="circuit-routes-header">
          <div className="circuit-routes-heading">
            <p className="circuit-routes-kicker">
              Board {state.boardIndex + 1} of {BOARDS.length} · {board.difficulty}
            </p>
            <h2>{board.title}</h2>
            <p className="circuit-routes-summary">{board.summary}</p>
          </div>
          <div
            className="circuit-routes-tabs"
            role="tablist"
            aria-label="Circuit boards"
            onKeyDown={(event) => {
              const tabs = Array.from(
                event.currentTarget.querySelectorAll<HTMLButtonElement>("[role='tab']"),
              );
              const currentIndex = tabs.findIndex((tab) => tab === event.target);
              if (currentIndex < 0) return;
              let nextIndex = currentIndex;
              if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                nextIndex = (currentIndex + 1) % tabs.length;
              } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
              } else if (event.key === "Home") {
                nextIndex = 0;
              } else if (event.key === "End") {
                nextIndex = tabs.length - 1;
              } else {
                return;
              }
              event.preventDefault();
              tabs[nextIndex]?.focus();
            }}
          >
            {BOARDS.map((item, index) => {
              const solved = state.completedBoards.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={index === state.boardIndex}
                  tabIndex={index === state.boardIndex ? 0 : -1}
                  className="circuit-routes-tab"
                  data-solved={solved || undefined}
                  onClick={() => startNewRound(index)}
                >
                  {solved && <Check size={12} aria-hidden="true" />}
                  <span>
                    {index + 1}. {item.difficulty}
                  </span>
                </button>
              );
            })}
          </div>
        </header>

        <div className="circuit-routes-hud">
          <div
            className="circuit-routes-metric"
            data-urgent={urgentTime || undefined}
            data-testid="circuit-routes-timer"
          >
            <Clock size={14} aria-hidden="true" />
            <span>Time</span>
            <strong>{formatTime(state.timeRemaining)}</strong>
          </div>
          <div className="circuit-routes-metric" data-testid="circuit-routes-cost">
            <span>Cost</span>
            <strong>{routeCost}</strong>
          </div>
          <div className="circuit-routes-metric">
            <span>Hops</span>
            <strong>{state.route.length - 1}</strong>
          </div>
          <div className="circuit-routes-metric" data-testid="circuit-routes-score">
            <span>Score</span>
            <strong>{state.totalScore}</strong>
          </div>
          <div className="circuit-routes-metric">
            <span>Cleared</span>
            <strong>
              {state.completedBoards.length}/{BOARDS.length}
            </strong>
          </div>
        </div>

        <p
          className="circuit-routes-message"
          data-tone={state.tone}
          data-testid="circuit-routes-message"
          role="status"
          aria-live="polite"
        >
          {state.message}
        </p>

        <div className="circuit-routes-stage">
          <div
            className="circuit-routes-board"
            data-testid="circuit-routes-board"
            style={{ aspectRatio: `${board.viewBox.width} / ${board.viewBox.height}` }}
          >
            <svg
              className="circuit-routes-svg"
              viewBox={`0 0 ${board.viewBox.width} ${board.viewBox.height}`}
              preserveAspectRatio="xMidYMid meet"
              aria-hidden="true"
            >
              <defs>
                <pattern
                  id="circuit-routes-grid"
                  width="32"
                  height="32"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="0.6"
                    opacity="0.16"
                  />
                </pattern>
                <marker
                  id="circuit-routes-arrow-selected"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" className="circuit-routes-arrow-fill" />
                </marker>
                <marker
                  id="circuit-routes-arrow-optimal"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" className="circuit-routes-arrow-optimal-fill" />
                </marker>
              </defs>

              <rect
                width={board.viewBox.width}
                height={board.viewBox.height}
                fill="url(#circuit-routes-grid)"
              />

              {/* Base edge traces */}
              {board.edges.map((edge) => {
                const selectedStep = selectedEdgeSteps.get(edge.id);
                const isSelected = selectedStep !== undefined;
                const isOptimalShown = state.revealOptimal && optimalEdgeIds.has(edge.id);
                const d = edgePathData(
                  board,
                  edge,
                  isSelected ? selectedEdgeReversed.get(edge.id) : false,
                );
                return (
                  <g
                    key={edge.id}
                    className="circuit-routes-edge"
                    data-edge={edge.id}
                    data-selected={isSelected || undefined}
                    data-optimal={isOptimalShown || undefined}
                  >
                    <path d={d} className="circuit-routes-edge-base" />
                    {isOptimalShown && (
                      <path
                        d={edgePathData(board, edge, false)}
                        className="circuit-routes-edge-optimal"
                        markerMid="url(#circuit-routes-arrow-optimal)"
                      />
                    )}
                    {isSelected && (
                      <>
                        <path d={d} className="circuit-routes-edge-casing" />
                        <path d={d} className="circuit-routes-edge-selected" />
                      </>
                    )}
                  </g>
                );
              })}

              {/* Directional chevrons along selected edges for non-color identification */}
              {board.edges.map((edge) => {
                const selectedStep = selectedEdgeSteps.get(edge.id);
                if (selectedStep === undefined) return null;
                const reverse = selectedEdgeReversed.get(edge.id) ?? false;
                const from = getBoardNode(board, reverse ? edge.to : edge.from);
                const to = getBoardNode(board, reverse ? edge.from : edge.to);
                if (!from || !to) return null;
                const mid = getEdgeMidpoint(board, edge);
                const dx = to.x - from.x;
                const dy = to.y - from.y;
                const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                return (
                  <g
                    key={`dir-${edge.id}`}
                    transform={`translate(${mid.x}, ${mid.y}) rotate(${angle})`}
                    className="circuit-routes-chevron"
                  >
                    <path d="M -26 -5 L -18 0 L -26 5" />
                    <path d="M 18 -5 L 26 0 L 18 5" />
                  </g>
                );
              })}

              {/* Edge weight pills rendered as crisp high-contrast text */}
              {board.edges.map((edge) => {
                const mid = getEdgeMidpoint(board, edge);
                const x = mid.x + (edge.labelOffset?.x ?? 0);
                const y = mid.y + (edge.labelOffset?.y ?? 0);
                const selectedStep = selectedEdgeSteps.get(edge.id);
                const isSelected = selectedStep !== undefined;
                const isOptimalShown = state.revealOptimal && optimalEdgeIds.has(edge.id);
                const labelText = isSelected ? `#${selectedStep}:${edge.weight}` : `${edge.weight}`;
                const pillWidth = isSelected ? 48 : 30;
                return (
                  <g
                    key={`weight-${edge.id}`}
                    className="circuit-routes-weight"
                    data-edge-weight={edge.id}
                    data-selected={isSelected || undefined}
                    data-optimal={isOptimalShown || undefined}
                  >
                    <rect
                      x={x - pillWidth / 2}
                      y={y - 12}
                      width={pillWidth}
                      height={24}
                      rx={isSelected ? 6 : 12}
                      className="circuit-routes-weight-bg"
                    />
                    <text
                      x={x}
                      y={y + 1}
                      textAnchor="middle"
                      dominantBaseline="central"
                      className="circuit-routes-weight-text"
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Accessible interactive node buttons positioned over the exact graph coordinates */}
            {board.nodes.map((node) => {
              const stepIndex = state.route.indexOf(node.id);
              const isSelected = stepIndex >= 0;
              const isTip = node.id === tipNodeId;
              const isStart = node.id === board.startId;
              const isEnd = node.id === board.endId;
              const isAvailable = adjacentToTip.has(node.id);
              const isFocused = state.focusNodeId === node.id;
              const isOptimalNode = state.revealOptimal && canonicalOptimalPath.includes(node.id);
              const connectingEdge = isAvailable ? findEdge(board, tipNodeId, node.id) : undefined;

              const roleText = isStart ? "start relay" : isEnd ? "destination relay" : "relay";
              const statusParts = [
                isSelected ? `selected step ${stepIndex + 1}` : undefined,
                isTip ? "current position" : undefined,
                connectingEdge ? `connected edge weight ${connectingEdge.weight}` : undefined,
                isOptimalNode ? "on shortest route" : undefined,
              ].filter(Boolean);

              return (
                <button
                  key={node.id}
                  type="button"
                  className="circuit-routes-node"
                  data-node-id={node.id}
                  data-start={isStart || undefined}
                  data-end={isEnd || undefined}
                  data-selected={isSelected || undefined}
                  data-tip={isTip || undefined}
                  data-available={isAvailable || undefined}
                  data-focused={isFocused || undefined}
                  data-optimal={isOptimalNode || undefined}
                  aria-pressed={isSelected}
                  aria-label={`Node ${node.label}, ${roleText}${statusParts.length ? `, ${statusParts.join(", ")}` : ""}`}
                  style={{
                    left: `${(node.x / board.viewBox.width) * 100}%`,
                    top: `${(node.y / board.viewBox.height) * 100}%`,
                  }}
                  onFocus={() => {
                    if (stateRef.current.focusNodeId !== node.id) {
                      setState((prev) => ({ ...prev, focusNodeId: node.id }));
                    }
                  }}
                  onClick={() => {
                    const current = stateRef.current;
                    const next = selectNode(current, node.id);
                    apply(next, current);
                    if (next.focusNodeId !== node.id) {
                      focusNode(next.focusNodeId);
                    }
                  }}
                >
                  <span className="circuit-routes-node-label">{node.label}</span>
                  {isSelected && (
                    <span className="circuit-routes-node-step" aria-hidden="true">
                      {stepIndex + 1}
                    </span>
                  )}
                  {(isStart || isEnd) && (
                    <span className="circuit-routes-node-role" aria-hidden="true">
                      {isStart ? "START" : "END"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="circuit-routes-legend" aria-hidden="true">
          <span className="circuit-routes-legend-item">
            <span className="cr-swatch cr-swatch-start" /> Start
          </span>
          <span className="circuit-routes-legend-item">
            <span className="cr-swatch cr-swatch-end" /> End
          </span>
          <span className="circuit-routes-legend-item">
            <span className="cr-swatch cr-swatch-selected" /> Selected (double rail + #step)
          </span>
          <span className="circuit-routes-legend-item">
            <span className="cr-swatch cr-swatch-next" /> Next hop
          </span>
          {state.revealOptimal && (
            <span className="circuit-routes-legend-item">
              <span className="cr-swatch cr-swatch-optimal" /> Shortest route
            </span>
          )}
        </div>

        <div className="circuit-routes-trail" data-testid="circuit-routes-trail">
          <span className="circuit-routes-trail-label">Route:</span>
          <div className="circuit-routes-trail-items">
            {routeSummarySteps.map((step, index) => (
              <span key={`${step.nodeId}-${index}`} className="circuit-routes-trail-step">
                {index > 0 && (
                  <span className="circuit-routes-trail-edge" aria-hidden="true">
                    → ({step.weight}) →
                  </span>
                )}
                <strong>{step.nodeId}</strong>
              </span>
            ))}
          </div>
          {state.revealOptimal && (
            <span className="circuit-routes-optimal-note" data-testid="circuit-routes-optimal-note">
              Shortest: {canonicalOptimalPath.join(" → ")} (cost {shortest.optimalCost}
              {shortest.optimalPaths.length > 1
                ? ` · ${shortest.optimalPaths.length} equal-cost routes`
                : ""}
              )
            </span>
          )}
        </div>

        <div className="circuit-routes-actions">
          <button
            type="button"
            className="circuit-routes-btn"
            data-testid="circuit-routes-undo"
            disabled={!canUndo}
            onClick={() => apply(undoStep(stateRef.current), stateRef.current)}
          >
            <Undo2 size={15} aria-hidden="true" />
            Undo
          </button>
          <button
            type="button"
            className="circuit-routes-btn"
            data-testid="circuit-routes-reset"
            onClick={() => {
              const current = stateRef.current;
              const restarting = current.phase === "solved" || current.phase === "timeout";
              apply(resetRoute(current), current);
              if (restarting) {
                setRoundId((id) => id + 1);
              }
            }}
          >
            <RotateCcw size={15} aria-hidden="true" />
            {state.phase === "solved" || state.phase === "timeout" ? "Retry board" : "Reset"}
          </button>
          <button
            type="button"
            className="circuit-routes-btn circuit-routes-btn-primary"
            data-testid="circuit-routes-submit"
            disabled={!canSubmit}
            onClick={() => apply(submitRoute(stateRef.current), stateRef.current)}
          >
            <Send size={15} aria-hidden="true" />
            Submit route
          </button>
          <button
            type="button"
            className="circuit-routes-btn"
            data-testid="circuit-routes-hint-toggle"
            aria-pressed={showHint}
            onClick={() => setShowHint((prev) => !prev)}
          >
            <Lightbulb size={15} aria-hidden="true" />
            {showHint ? "Hide hint" : "Hint"}
          </button>
          {(state.phase === "suboptimal" || state.phase === "timeout") && (
            <button
              type="button"
              className="circuit-routes-btn"
              data-testid="circuit-routes-reveal"
              aria-pressed={state.revealOptimal}
              onClick={() => apply(toggleRevealOptimal(stateRef.current), stateRef.current)}
            >
              {state.revealOptimal ? (
                <EyeOff size={15} aria-hidden="true" />
              ) : (
                <Eye size={15} aria-hidden="true" />
              )}
              {state.revealOptimal ? "Hide best" : "Show best"}
            </button>
          )}
          {(state.phase === "solved" || state.phase === "timeout") && (
            <button
              type="button"
              className="circuit-routes-btn circuit-routes-btn-primary"
              data-testid="circuit-routes-next"
              onClick={() => {
                const current = stateRef.current;
                apply(nextBoard(current), current);
                setRoundId((id) => id + 1);
              }}
            >
              {allBoardsSolved && state.phase === "solved" ? "Replay board 1" : "Next board"}
            </button>
          )}
        </div>

        {showHint && (
          <p className="circuit-routes-hint" data-testid="circuit-routes-hint">
            <strong>Hint:</strong> {board.hint}
          </p>
        )}
      </div>

      <footer className="arcade-controls circuit-routes-footer">
        Tap or click adjacent nodes to build your route. Arrows move · Enter/Space selects ·
        Backspace undoes · R resets · S submits at the destination.
      </footer>
    </div>
  );
}

export default CircuitRoutes;
