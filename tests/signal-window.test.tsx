import { describe, expect, it } from "vitest";
import {
  ROUNDS,
  createWindow,
  isMatch,
  moveWindow,
  recommendedMove,
  type WindowState,
} from "@/components/arcade/signal-window/engine";

function reachable({ board, left, right }: WindowState) {
  for (let start = left; start < board.values.length; start++) {
    for (let end = Math.max(start + 1, right); end <= board.values.length; end++) {
      const sum = board.values.slice(start, end).reduce((a, b) => a + b, 0);
      if (sum === board.target) return true;
    }
  }
  return false;
}

describe("Signal Window", () => {
  it("tracks half-open bounds and accepts both tutorial solutions", () => {
    const start = Object.freeze(createWindow(ROUNDS[0]));
    const large = moveWindow(start, "extend");
    expect(start).toMatchObject({ left: 0, right: 2, sum: 6 });
    expect(large).toMatchObject({ left: 0, right: 3, sum: 11 });
    const win = moveWindow(large, "shrink");
    expect(win).toMatchObject({ left: 1, right: 3, sum: 9 });
    expect(isMatch(win)).toBe(true);
    expect(moveWindow(win, "extend")).toBe(win);
    expect(moveWindow(win, "shrink")).toBe(win);
    // Ignore both hints and take a different route to [5, 1, 3].
    const extended = moveWindow(large, "extend");
    const other = moveWindow(moveWindow(moveWindow(extended, "shrink"), "shrink"), "extend");
    expect(other).toMatchObject({ left: 2, right: 5, sum: 9 });
    expect(isMatch(other)).toBe(true);
    expect(createWindow(ROUNDS[0])).toEqual(start);
  });

  it("allows empty windows and stops at either boundary", () => {
    const start = createWindow({ values: [5, 2], target: 5, initialSize: 0 });
    expect(moveWindow(start, "shrink")).toBe(start);
    expect(isMatch(start)).toBe(false);
    const end = moveWindow(
      moveWindow(createWindow({ ...start.board, initialSize: 2 }), "shrink"),
      "shrink",
    );
    expect(end).toMatchObject({ left: 2, right: 2, sum: 0 });
    expect(moveWindow(end, "extend")).toBe(end);
    expect(recommendedMove(end)).toBeNull();
  });

  it("rejects invalid values, targets and bounds", () => {
    expect(() => createWindow({ ...ROUNDS[0], values: new Array(3) })).toThrow();
    for (const invalid of [0, -1, 0.5, NaN, Infinity]) {
      expect(() => createWindow({ ...ROUNDS[0], target: invalid })).toThrow();
      expect(() => createWindow({ ...ROUNDS[0], values: [1, invalid] })).toThrow();
    }
    for (const initialSize of [-1, 2.5, 7]) {
      expect(() => createWindow({ ...ROUNDS[0], initialSize })).toThrow();
    }
    expect(() => createWindow({ values: [], initialSize: 0, target: 1 })).toThrow();
  });

  it("solves every shipped round in at most two moves per element", () => {
    for (const board of ROUNDS) {
      let state = createWindow(board);
      for (let i = 0; i < 2 * board.values.length; i++) {
        const move = recommendedMove(state);
        if (!move) break;
        state = moveWindow(state, move);
      }
      expect(isMatch(state)).toBe(true);
    }
  });

  it("agrees with exhaustive ranges for all reachable states of small positive arrays", () => {
    for (let bits = 0; bits < 16; bits++) {
      const values = Object.freeze(Array.from({ length: 4 }, (_, i) => 1 + ((bits >> i) & 1)));
      for (let target = 1; target <= 9; target++) {
        const pending = [createWindow({ values, target, initialSize: 0 })];
        const seen = new Set<string>();
        while (pending.length) {
          const state = pending.pop()!;
          const { left, right, sum } = state;
          expect(left >= 0 && left <= right && right <= values.length).toBe(true);
          expect(sum).toBe(values.slice(left, right).reduce((a, b) => a + b, 0));
          const key = [left, right].join();
          if (seen.has(key)) continue;
          seen.add(key);
          const move = recommendedMove(state);
          expect(isMatch(state)).toBe(left < right && sum === target);
          expect(isMatch(state) || !!move).toBe(reachable(state));
          if (move) expect(reachable(moveWindow(state, move))).toBe(true);
          if (!isMatch(state))
            pending.push(moveWindow(state, "shrink"), moveWindow(state, "extend"));
        }
      }
    }
  });
});
