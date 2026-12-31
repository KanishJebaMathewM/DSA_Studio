export interface SignalBoard {
  readonly values: readonly number[];
  readonly target: number;
  readonly initialSize: number;
}

export const ROUNDS: readonly SignalBoard[] = [
  { values: [2, 4, 5, 1, 3, 2], target: 9, initialSize: 2 },
  { values: [3, 1, 2, 4, 2, 1], target: 6, initialSize: 1 },
  { values: [2, 2, 2, 5, 1, 4, 2], target: 5, initialSize: 2 },
  { values: [8, 3, 2, 1, 5, 3, 4, 1], target: 7, initialSize: 1 },
  { values: [5, 3, 7, 2, 6, 1, 4, 3, 2], target: 16, initialSize: 2 },
];

export type Move = "extend" | "shrink";

export interface WindowState {
  readonly board: SignalBoard;
  // The selected range is [left, right). Equal bounds mean an empty window.
  readonly left: number;
  readonly right: number;
  readonly sum: number;
}

export function createWindow(board: SignalBoard): WindowState {
  const { values, initialSize, target } = board;
  if (
    !Array.isArray(values) ||
    !Number.isSafeInteger(target) ||
    target <= 0 ||
    !Number.isInteger(initialSize) ||
    initialSize < 0 ||
    initialSize > values.length ||
    !values.length ||
    ![...values].every((value) => Number.isSafeInteger(value) && value > 0) ||
    !Number.isSafeInteger(values.reduce((sum, value) => sum + value, 0))
  ) {
    throw new Error("Invalid signal board");
  }
  const sum = values.slice(0, initialSize).reduce((total, value) => total + value, 0);
  return { board, left: 0, right: initialSize, sum };
}

export function isMatch({ board, sum, left, right }: WindowState) {
  return left < right && sum === board.target;
}

export function moveWindow(state: WindowState, move: Move): WindowState {
  if (isMatch(state)) return state;
  const { board, left, right, sum } = state;
  if (move === "extend") {
    if (right === board.values.length) return state;
    return { ...state, right: right + 1, sum: sum + board.values[right] };
  }
  if (left === right) return state;
  return { ...state, left: left + 1, sum: sum - board.values[left] };
}

// With positive values, shrinking a short window or growing a large one
// cannot help at the current opposite boundary. Scan forward to see whether
// a solution is still reachable, even after a player ignored an earlier hint.
export function recommendedMove(state: WindowState): Move | null {
  let cursor = state;
  const first = state.sum < state.board.target ? "extend" : "shrink";
  while (!isMatch(cursor)) {
    const next = moveWindow(cursor, cursor.sum < cursor.board.target ? "extend" : "shrink");
    if (next === cursor) return null;
    cursor = next;
  }
  return isMatch(state) ? null : first;
}
