import { describe, expect, it } from "vitest";
import {
  LEVELS,
  applyLink,
  countComponents,
  createGame,
  findRoot,
  nextLevel,
  restartLevel,
  selectTower,
  startLevel,
  undoMove,
} from "@/components/arcade/lantern-links/engine";

describe("Lantern Links DSU engine", () => {
  it("starts on the guided 3-move untimed tutorial board", () => {
    const state = createGame();
    expect(LEVELS[0].tutorial).toBe(true);
    expect(LEVELS[0].linkBudget).toBe(3);
    expect(state.phase).toBe("playing");
    expect(state.linksUsed).toBe(0);
    expect(countComponents(state.parent)).toBe(4);
    expect(state.message).toMatch(/Hearth.*Mill/);
  });

  it("merges components by size, highlights redundant paths without mutating board, and wins", () => {
    let state = createGame();

    // Move 1: 0-1 -> size 2 anchored at root 0
    state = applyLink(state, "0-1");
    expect(state.linksUsed).toBe(1);
    expect(state.tone).toBe("good");
    expect(countComponents(state.parent)).toBe(3);
    expect(findRoot(state.parent, 1)).toBe(0);
    expect(state.size[0]).toBe(2);

    // Move 2: 1-2 -> union by size merges tower 2 (size 1) into root 0 (size 2)
    state = applyLink(state, "1-2");
    expect(state.linksUsed).toBe(2);
    expect(state.lastUnion?.survivingRoot).toBe(0);
    expect(state.lastUnion?.attachedRoot).toBe(2);
    expect(state.lastUnion?.newSize).toBe(3);
    expect(state.size[0]).toBe(3);

    // Redundant loop: 0-2 already shares root 0 via 0 -> 1 -> 2
    const redundant = applyLink(state, "0-2");
    expect(redundant.tone).toBe("warn");
    expect(redundant.redundantAttempts).toBe(1);
    expect(redundant.linksUsed).toBe(2);
    expect(redundant.builtEdgeIds).toEqual(["0-1", "1-2"]);
    expect(redundant.highlightedPath).toEqual([0, 1, 2]);
    expect(redundant.highlightedEdgeIds).toEqual(["0-1", "1-2"]);
    expect(redundant.message).toMatch(/Already linked/);

    // Move 3: 2-3 completes the tutorial
    state = applyLink(redundant, "2-3");
    expect(state.phase).toBe("won");
    expect(state.linksUsed).toBe(3);
    expect(countComponents(state.parent)).toBe(1);
    expect(state.message).toMatch(/Village illuminated/);
  });

  it("supports two-tower selection, undo, restart, and advancing levels", () => {
    let state = startLevel(1);
    state = selectTower(state, 0);
    expect(state.selectedTowerId).toBe(0);

    // Clicking a non-adjacent tower switches selection gracefully
    state = selectTower(state, 3);
    expect(state.selectedTowerId).toBe(3);
    expect(state.linksUsed).toBe(0);

    state = selectTower(state, 1);
    expect(state.linksUsed).toBe(1);
    expect(state.builtEdgeIds).toEqual(["1-3"]);

    const undone = undoMove(state);
    expect(undone.linksUsed).toBe(0);
    expect(undone.builtEdgeIds).toEqual([]);
    expect(countComponents(undone.parent)).toBe(LEVELS[1].towers.length);

    const reset = restartLevel(state);
    expect(reset.linksUsed).toBe(0);
    expect(reset.levelIndex).toBe(1);

    const advanced = nextLevel(state);
    expect(advanced.levelIndex).toBe(2);
    expect(advanced.linksUsed).toBe(0);
  });
});
