import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, Bot, RotateCcw, Users, Volume2, VolumeX } from "lucide-react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import {
  BOARD_SIZE,
  CELL_WEIGHTS,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  applyMove,
  chooseComputerMove,
  createInitialState,
  type DifficultyId,
  type OpponentMode,
  type SignalGridState,
} from "./engine";
import "./signal-grid.css";

export interface SignalGridProps {
  audio: boolean;
  toggleAudio: () => void;
  back: () => void;
  initialState?: SignalGridState;
  initialDifficulty?: DifficultyId;
  thinkDelayMs?: number;
}

function createSound() {
  let context: AudioContext | null = null;
  let enabled = false;

  function beep(frequency: number, duration: number, type: OscillatorType = "triangle") {
    if (!enabled || typeof window === "undefined" || typeof window.AudioContext !== "function") {
      return;
    }
    try {
      context ??= new window.AudioContext();
      if (context.state === "suspended") void context.resume();
      const start = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.04, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain).connect(context.destination);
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
    claim(isPlayer: boolean) {
      beep(isPlayer ? 520 : 390, 0.09);
    },
    win() {
      beep(660, 0.14);
    },
    warn() {
      beep(210, 0.12, "square");
    },
    dispose() {
      if (context) {
        void context.close();
        context = null;
      }
    },
  };
}

export function SignalGrid({
  audio,
  toggleAudio,
  back,
  initialState,
  initialDifficulty = "tactical",
  thinkDelayMs,
}: SignalGridProps) {
  const reducedMotion = useReducedMotion();
  const [opponentMode, setOpponentMode] = useState<OpponentMode>("computer");
  const [difficulty, setDifficulty] = useState<DifficultyId>(initialDifficulty);
  const [state, setState] = useState<SignalGridState>(() => initialState ?? createInitialState());
  const [notice, setNotice] = useState<string | null>(null);
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const playAgainRef = useRef<HTMLButtonElement | null>(null);
  const shouldFocusBoardRef = useRef(false);
  const stateRef = useRef(state);
  const turnTokenRef = useRef(0);
  const soundRef = useRef<ReturnType<typeof createSound> | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const isComputerTurn =
    opponentMode === "computer" && state.status === "playing" && state.turn === "computer";
  const opponentLabel = opponentMode === "computer" ? "Computer" : "Player 2";
  const delay = thinkDelayMs ?? (reducedMotion ? 40 : 180);

  useEffect(() => {
    const sound = createSound();
    soundRef.current = sound;
    return () => sound.dispose();
  }, []);

  useEffect(() => {
    soundRef.current?.setEnabled(audio);
  }, [audio]);

  const cancelPendingTurn = useCallback(() => {
    turnTokenRef.current += 1;
  }, []);

  const resetMatch = useCallback(
    (focusBoard = false) => {
      cancelPendingTurn();
      if (focusBoard) shouldFocusBoardRef.current = true;
      setState(createInitialState());
      setNotice(null);
    },
    [cancelPendingTurn],
  );

  const handleBack = useCallback(() => {
    cancelPendingTurn();
    back();
  }, [back, cancelPendingTurn]);

  useEffect(() => {
    if (state.status !== "playing") {
      playAgainRef.current?.focus({ preventScroll: true });
    } else if (shouldFocusBoardRef.current) {
      shouldFocusBoardRef.current = false;
      cellRefs.current[0]?.focus({ preventScroll: true });
    }
  }, [state.status]);

  // Run the local computer move asynchronously so typing, animations, and navigation never block.
  useEffect(() => {
    if (!isComputerTurn) return;
    const token = ++turnTokenRef.current;
    const timer = window.setTimeout(() => {
      if (token !== turnTokenRef.current) return;
      const current = stateRef.current;
      if (current.status !== "playing" || current.turn !== "computer") return;
      const move = chooseComputerMove(current, difficulty);
      if (move === null) return;
      const result = applyMove(current, move);
      if (!result.ok) return;
      stateRef.current = result.state;
      setNotice(null);
      setState(result.state);
      if (result.state.status === "playing") soundRef.current?.claim(false);
      else soundRef.current?.win();
    }, delay);

    return () => {
      window.clearTimeout(timer);
      turnTokenRef.current += 1;
    };
  }, [isComputerTurn, difficulty, delay]);

  const handleCellSelect = (index: number) => {
    if (isComputerTurn) {
      setNotice("Wait for Computer to finish its turn.");
      soundRef.current?.warn();
      return;
    }
    const result = applyMove(state, index);
    if (!result.ok) {
      if (result.reason === "occupied") {
        setNotice("That node is already claimed. Pick an open node.");
        soundRef.current?.warn();
      }
      return;
    }
    setNotice(null);
    setState(result.state);
    if (result.state.status === "playing") {
      soundRef.current?.claim(state.turn === "player");
    } else {
      soundRef.current?.win();
    }
  };

  const handleCellKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const row = Math.floor(index / BOARD_SIZE);
    const col = index % BOARD_SIZE;
    let next: number | null = null;

    if (e.key === "ArrowRight") next = row * BOARD_SIZE + ((col + 1) % BOARD_SIZE);
    else if (e.key === "ArrowLeft") next = row * BOARD_SIZE + ((col - 1 + BOARD_SIZE) % BOARD_SIZE);
    else if (e.key === "ArrowDown") next = ((row + 1) % BOARD_SIZE) * BOARD_SIZE + col;
    else if (e.key === "ArrowUp") next = ((row - 1 + BOARD_SIZE) % BOARD_SIZE) * BOARD_SIZE + col;
    else if (e.key === "Home") next = row * BOARD_SIZE;
    else if (e.key === "End") next = row * BOARD_SIZE + (BOARD_SIZE - 1);

    if (next !== null) {
      e.preventDefault();
      cellRefs.current[next]?.focus();
    }
  };

  let statusText: string;
  let statusTone: "neutral" | "win" | "loss" | "warn" = "neutral";
  if (state.status === "player-win") {
    statusTone = "win";
    statusText = "You win — 3 in a row!";
  } else if (state.status === "computer-win") {
    statusTone = "loss";
    statusText = `${opponentLabel} wins — 3 in a row.`;
  } else if (state.status === "tie") {
    statusText = `Tie game (${state.scores.player}–${state.scores.computer}).`;
  } else if (notice) {
    statusTone = "warn";
    statusText = notice;
  } else if (isComputerTurn) {
    statusText = "Computer is choosing…";
  } else if (state.turn === "computer") {
    statusText = "Player 2's turn — claim an open node.";
  } else {
    statusText = "Your turn — claim an open node.";
  }

  return (
    <div
      className="signal-grid"
      data-testid="signal-grid"
      data-mode={opponentMode}
      data-difficulty={difficulty}
      data-status={state.status}
      data-turn={state.turn}
    >
      <div className="arcade-toolbar">
        <button
          type="button"
          className="arcade-icon"
          aria-label="All games"
          title="All games"
          onClick={handleBack}
        >
          <ArrowLeft />
        </button>
        <strong>Signal Grid</strong>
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
          aria-label="Restart"
          title="Restart match"
          onClick={() => resetMatch()}
        >
          <RotateCcw />
        </button>
      </div>

      <div className="signal-grid-body">
        <div className="signal-grid-controls">
          <div className="signal-grid-segmented" role="group" aria-label="Match mode">
            <button
              type="button"
              aria-pressed={opponentMode === "computer"}
              onClick={() => {
                if (opponentMode === "computer") return;
                setOpponentMode("computer");
                resetMatch();
              }}
            >
              <Bot className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Vs Computer
            </button>
            <button
              type="button"
              aria-pressed={opponentMode === "local"}
              onClick={() => {
                if (opponentMode === "local") return;
                setOpponentMode("local");
                resetMatch();
              }}
            >
              <Users className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Pass &amp; Play
            </button>
          </div>

          {opponentMode === "computer" && (
            <div className="signal-grid-segmented" role="group" aria-label="Computer difficulty">
              {DIFFICULTY_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={difficulty === id}
                  onClick={() => {
                    if (difficulty === id) return;
                    setDifficulty(id);
                    resetMatch();
                  }}
                >
                  {DIFFICULTIES[id].label}
                </button>
              ))}
            </div>
          )}
        </div>

        <p className="signal-grid-desc" data-testid="signal-grid-difficulty-desc">
          {opponentMode === "computer"
            ? `${DIFFICULTIES[difficulty].label}: ${DIFFICULTIES[difficulty].description}`
            : "Pass & Play: Two players share this screen. Claim 3 in a row to win."}
        </p>

        <div className="signal-grid-hud">
          <div
            className="signal-grid-score"
            data-side="player"
            data-active={state.status === "playing" && state.turn === "player"}
            data-testid="signal-grid-player-score"
          >
            <span aria-hidden="true">X</span>
            <span>You</span>
            <strong>{state.scores.player}</strong>
          </div>
          <div
            className="signal-grid-score"
            data-side="computer"
            data-active={state.status === "playing" && state.turn === "computer"}
            data-testid="signal-grid-computer-score"
          >
            <span aria-hidden="true">O</span>
            <span>{opponentLabel}</span>
            <strong>{state.scores.computer}</strong>
          </div>
        </div>

        <div
          className="signal-grid-status"
          data-tone={statusTone}
          data-testid="signal-grid-status"
          role="status"
          aria-live="polite"
        >
          <span>{statusText}</span>
          {state.status !== "playing" && (
            <button
              ref={playAgainRef}
              type="button"
              className="signal-grid-play-again"
              onClick={() => resetMatch(true)}
            >
              Play again
            </button>
          )}
        </div>

        <div
          className="signal-grid-board"
          role="group"
          aria-label="Signal Grid board"
          data-testid="signal-grid-board"
        >
          {state.board.map((owner, index) => {
            const row = Math.floor(index / BOARD_SIZE) + 1;
            const col = (index % BOARD_SIZE) + 1;
            const weight = CELL_WEIGHTS[index];
            const isWinning = state.winningLine?.includes(index) ?? false;
            const isLast = state.lastMove === index;
            const ownerText =
              owner === "player"
                ? "claimed by You"
                : owner === "computer"
                  ? `claimed by ${opponentLabel}`
                  : "open";

            return (
              <button
                key={index}
                ref={(el) => {
                  cellRefs.current[index] = el;
                }}
                type="button"
                className="signal-grid-cell"
                data-cell-index={index}
                data-owner={owner ?? "empty"}
                data-winning={isWinning || undefined}
                data-last-move={isLast || undefined}
                aria-label={`Row ${row}, Column ${col}, worth ${weight} points, ${ownerText}`}
                disabled={state.status !== "playing"}
                onClick={() => handleCellSelect(index)}
                onKeyDown={(e) => handleCellKeyDown(e, index)}
              >
                <span className="signal-grid-mark" aria-hidden="true">
                  {owner === "player" ? "X" : owner === "computer" ? "O" : "·"}
                </span>
                <span className="signal-grid-weight" aria-hidden="true">
                  +{weight}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <footer className="arcade-controls">
        Claim 3 in a row to win (full board without a line ties) · Arrows + Enter or tap
      </footer>
    </div>
  );
}

export default SignalGrid;
