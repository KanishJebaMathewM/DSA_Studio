export const BOARD_SIZE = 4;
export const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;

// Symmetric node weights (total = 32): center = 3, edges = 2, corners = 1.
export const CELL_WEIGHTS: readonly number[] = [1, 2, 2, 1, 2, 3, 3, 2, 2, 3, 3, 2, 1, 2, 2, 1];

export type PlayerMark = "player" | "computer";
export type DifficultyId = "casual" | "tactical";
export type OpponentMode = "computer" | "local";
export type GameStatus = "playing" | "player-win" | "computer-win" | "tie";
export type WinReason = "line" | "tie" | null;

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  description: string;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  casual: {
    id: "casual",
    label: "Casual",
    description:
      "Takes open 3-in-a-row wins and favors high-value nodes without looking ahead for blocks.",
  },
  tactical: {
    id: "tactical",
    label: "Tactical",
    description: "Searches ahead locally to block threats, create forks, and claim stronger nodes.",
  },
};

export const DIFFICULTY_ORDER: readonly DifficultyId[] = ["casual", "tactical"];

export interface SignalGridState {
  board: readonly (PlayerMark | null)[];
  turn: PlayerMark;
  status: GameStatus;
  winReason: WinReason;
  winningLine: readonly number[] | null;
  scores: { player: number; computer: number };
  lastMove: number | null;
  moveCount: number;
}

export type MoveResult =
  | { ok: true; state: SignalGridState }
  | { ok: false; reason: "game-over" | "out-of-bounds" | "occupied"; state: SignalGridState };

// All 24 length-3 lines on a 4x4 grid (horizontal, vertical, and diagonal).
export const WIN_LINES: readonly (readonly [number, number, number])[] = (() => {
  const lines: [number, number, number][] = [];
  const dirs: [number, number][] = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      for (const [dr, dc] of dirs) {
        const r2 = r + dr * 2;
        const c2 = c + dc * 2;
        if (r2 >= 0 && r2 < BOARD_SIZE && c2 >= 0 && c2 < BOARD_SIZE) {
          lines.push([r * BOARD_SIZE + c, (r + dr) * BOARD_SIZE + (c + dc), r2 * BOARD_SIZE + c2]);
        }
      }
    }
  }
  return lines;
})();

export function otherPlayer(mark: PlayerMark): PlayerMark {
  return mark === "player" ? "computer" : "player";
}

export function findWinningLine(
  board: readonly (PlayerMark | null)[],
  mark: PlayerMark,
): readonly number[] | null {
  for (const line of WIN_LINES) {
    if (board[line[0]] === mark && board[line[1]] === mark && board[line[2]] === mark) {
      return line;
    }
  }
  return null;
}

export function computeScores(board: readonly (PlayerMark | null)[]): {
  player: number;
  computer: number;
} {
  let player = 0;
  let computer = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    if (board[i] === "player") player += CELL_WEIGHTS[i];
    else if (board[i] === "computer") computer += CELL_WEIGHTS[i];
  }
  return { player, computer };
}

export function createInitialState(startingTurn: PlayerMark = "player"): SignalGridState {
  return {
    board: Array<PlayerMark | null>(CELL_COUNT).fill(null),
    turn: startingTurn,
    status: "playing",
    winReason: null,
    winningLine: null,
    scores: { player: 0, computer: 0 },
    lastMove: null,
    moveCount: 0,
  };
}

export function createStateFromBoard(
  board: readonly (PlayerMark | null)[],
  turn: PlayerMark = "player",
): SignalGridState {
  if (board.length !== CELL_COUNT) {
    throw new Error(`Expected ${CELL_COUNT} cells, received ${board.length}`);
  }
  const copy = board.slice();
  const scores = computeScores(copy);
  const moveCount = copy.filter((cell) => cell !== null).length;

  const playerLine = findWinningLine(copy, "player");
  if (playerLine) {
    return {
      board: copy,
      turn,
      status: "player-win",
      winReason: "line",
      winningLine: playerLine,
      scores,
      lastMove: null,
      moveCount,
    };
  }
  const computerLine = findWinningLine(copy, "computer");
  if (computerLine) {
    return {
      board: copy,
      turn,
      status: "computer-win",
      winReason: "line",
      winningLine: computerLine,
      scores,
      lastMove: null,
      moveCount,
    };
  }
  if (moveCount === CELL_COUNT) {
    return {
      board: copy,
      turn,
      status: "tie",
      winReason: "tie",
      winningLine: null,
      scores,
      lastMove: null,
      moveCount,
    };
  }
  return {
    board: copy,
    turn,
    status: "playing",
    winReason: null,
    winningLine: null,
    scores,
    lastMove: null,
    moveCount,
  };
}

export function getLegalMoves(state: SignalGridState): number[] {
  if (state.status !== "playing") return [];
  const moves: number[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    if (state.board[i] === null) moves.push(i);
  }
  return moves;
}

export function isLegalMove(state: SignalGridState, index: number): boolean {
  return (
    state.status === "playing" &&
    Number.isInteger(index) &&
    index >= 0 &&
    index < CELL_COUNT &&
    state.board[index] === null
  );
}

export function applyMove(state: SignalGridState, index: number): MoveResult {
  if (state.status !== "playing") {
    return { ok: false, reason: "game-over", state };
  }
  if (!Number.isInteger(index) || index < 0 || index >= CELL_COUNT) {
    return { ok: false, reason: "out-of-bounds", state };
  }
  if (state.board[index] !== null) {
    return { ok: false, reason: "occupied", state };
  }

  const mover = state.turn;
  const board = state.board.slice();
  board[index] = mover;
  const moveCount = state.moveCount + 1;
  const scores = {
    player: state.scores.player + (mover === "player" ? CELL_WEIGHTS[index] : 0),
    computer: state.scores.computer + (mover === "computer" ? CELL_WEIGHTS[index] : 0),
  };

  const line = findWinningLine(board, mover);
  if (line) {
    return {
      ok: true,
      state: {
        board,
        turn: mover,
        status: mover === "player" ? "player-win" : "computer-win",
        winReason: "line",
        winningLine: line,
        scores,
        lastMove: index,
        moveCount,
      },
    };
  }

  if (moveCount === CELL_COUNT) {
    return {
      ok: true,
      state: {
        board,
        turn: mover,
        status: "tie",
        winReason: "tie",
        winningLine: null,
        scores,
        lastMove: index,
        moveCount,
      },
    };
  }

  return {
    ok: true,
    state: {
      board,
      turn: otherPlayer(mover),
      status: "playing",
      winReason: null,
      winningLine: null,
      scores,
      lastMove: index,
      moveCount,
    },
  };
}

const WIN_MASKS: readonly number[] = WIN_LINES.map(([a, b, c]) => (1 << a) | (1 << b) | (1 << c));
const FULL_BOARD_MASK = (1 << CELL_COUNT) - 1;
// Centrality-first search order: 7-line centers, 4-line edges, 3-line corners.
const SEARCH_ORDER: readonly number[] = [5, 6, 9, 10, 1, 2, 4, 7, 8, 11, 13, 14, 0, 3, 12, 15];
const TACTICAL_SEARCH_DEPTH = 6;
const WIN_SCORE = 1000;
const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;

function toBitboards(board: readonly (PlayerMark | null)[], mover: PlayerMark): [number, number] {
  let my = 0;
  let opp = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    const cell = board[i];
    if (cell === mover) my |= 1 << i;
    else if (cell !== null) opp |= 1 << i;
  }
  return [my, opp];
}

function hasWinMask(mask: number): boolean {
  for (let i = 0; i < WIN_MASKS.length; i++) {
    const line = WIN_MASKS[i];
    if ((mask & line) === line) return true;
  }
  return false;
}

function findImmediateWinBit(my: number, occ: number): number | null {
  for (let i = 0; i < CELL_COUNT; i++) {
    const bit = 1 << i;
    if (occ & bit) continue;
    if (hasWinMask(my | bit)) return i;
  }
  return null;
}

function threatCount(my: number, occ: number): number {
  let threats = 0;
  for (let i = 0; i < WIN_MASKS.length; i++) {
    const line = WIN_MASKS[i];
    if ((occ & line) === (my & line)) {
      const rem = line & ~my;
      if (rem !== 0 && (rem & (rem - 1)) === 0) threats |= rem;
    }
  }
  let count = 0;
  for (let x = threats; x !== 0; x &= x - 1) count++;
  return count;
}

function countOpponentForks(opp: number, my: number): number {
  const occ = opp | my;
  let forks = 0;
  for (let i = 0; i < CELL_COUNT; i++) {
    const bit = 1 << i;
    if (occ & bit) continue;
    const nextOpp = opp | bit;
    if (hasWinMask(nextOpp) || threatCount(nextOpp, occ | bit) >= 2) forks++;
  }
  return forks;
}

function evaluateBits(my: number, opp: number): number {
  const occ = my | opp;
  const myThreats = threatCount(my, occ);
  if (myThreats >= 1) return 500 + myThreats * 20;
  const oppThreats = threatCount(opp, occ);
  if (oppThreats >= 2) return -450 - oppThreats * 20;

  let score = -oppThreats * 60;
  for (let i = 0; i < WIN_MASKS.length; i++) {
    const line = WIN_MASKS[i];
    const hasMy = (my & line) !== 0;
    const hasOpp = (opp & line) !== 0;
    if (hasMy && !hasOpp) score += 5;
    else if (hasOpp && !hasMy) score -= 6;
  }
  return score;
}

function alphaBeta(
  my: number,
  opp: number,
  depth: number,
  ply: number,
  alpha: number,
  beta: number,
  tt: Map<number, number>,
): number {
  const occ = my | opp;
  if (occ === FULL_BOARD_MASK) return 0;
  if (depth === 0) return evaluateBits(my, opp);

  const origAlpha = alpha;
  // Non-negative unique key: 32-bit board pair * 16 depth slots fits safely in IEEE-754 double.
  const key = (my * 65536 + opp) * 16 + depth;
  const cached = tt.get(key);
  if (cached !== undefined) {
    const flag = cached & 3;
    const val = cached >> 2;
    if (flag === TT_EXACT) return val;
    if (flag === TT_LOWER && val > alpha) alpha = val;
    else if (flag === TT_UPPER && val < beta) beta = val;
    if (alpha >= beta) return val;
  }

  let best = -Infinity;
  for (let i = 0; i < SEARCH_ORDER.length; i++) {
    const bit = 1 << SEARCH_ORDER[i];
    if (occ & bit) continue;
    const nextMy = my | bit;
    let value: number;
    if (hasWinMask(nextMy)) {
      value = WIN_SCORE - ply;
    } else if ((occ | bit) === FULL_BOARD_MASK) {
      value = 0;
    } else {
      value = -alphaBeta(opp, nextMy, depth - 1, ply + 1, -beta, -alpha, tt);
    }
    if (value > best) best = value;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }

  const flag = best <= origAlpha ? TT_UPPER : best >= beta ? TT_LOWER : TT_EXACT;
  tt.set(key, (best << 2) | flag);
  return best;
}

/**
 * Deterministically selects a legal move for `state.turn` using the chosen difficulty.
 * Always obeys the same legal-move rules as human players.
 */
export function chooseComputerMove(
  state: SignalGridState,
  difficulty: DifficultyId,
): number | null {
  const legal = getLegalMoves(state);
  if (legal.length === 0) return null;

  const [my, opp] = toBitboards(state.board, state.turn);
  const occ = my | opp;
  const immediateWin = findImmediateWinBit(my, occ);
  if (immediateWin !== null) return immediateWin;

  if (difficulty === "casual") {
    let bestMove = legal[0];
    for (const move of legal) {
      if (CELL_WEIGHTS[move] > CELL_WEIGHTS[bestMove]) {
        bestMove = move;
      }
    }
    return bestMove;
  }

  // Tactical: always block an opponent's immediate 3-in-a-row win first.
  const opponentWin = findImmediateWinBit(opp, occ);
  if (opponentWin !== null) return opponentWin;

  const tt = new Map<number, number>();
  let bestMove = SEARCH_ORDER.find((m) => (occ & (1 << m)) === 0) ?? legal[0];
  let bestScore = -Infinity;
  let bestForks = Infinity;
  let bestStatic = -Infinity;

  for (let i = 0; i < SEARCH_ORDER.length; i++) {
    const move = SEARCH_ORDER[i];
    const bit = 1 << move;
    if (occ & bit) continue;
    const nextMy = my | bit;
    const score =
      (occ | bit) === FULL_BOARD_MASK
        ? 0
        : -alphaBeta(opp, nextMy, TACTICAL_SEARCH_DEPTH - 1, 1, -Infinity, Infinity, tt);
    const forks = countOpponentForks(opp, nextMy);
    const stat = -evaluateBits(opp, nextMy);

    if (
      score > bestScore ||
      (score === bestScore &&
        (forks < bestForks ||
          (forks === bestForks &&
            (stat > bestStatic ||
              (stat === bestStatic && CELL_WEIGHTS[move] > CELL_WEIGHTS[bestMove])))))
    ) {
      bestMove = move;
      bestScore = score;
      bestForks = forks;
      bestStatic = stat;
    }
  }

  return bestMove;
}
