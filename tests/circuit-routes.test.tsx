import { describe, expect, it } from "vitest";
import {
  BOARDS,
  ROUND_DURATION_SECONDS,
  computeRouteCost,
  createGame,
  dijkstraShortestPaths,
  evaluateRoute,
  formatTime,
  moveFocusSpatial,
  resetRoute,
  selectNode,
  startBoard,
  submitRoute,
  tickTimer,
  undoStep,
  type BoardDef,
} from "@/components/arcade/circuit-routes/engine";

/** Independent brute-force simple-path enumerator to cross-check Dijkstra on every board. */
function bruteForceShortestPaths(board: BoardDef): { cost: number; paths: string[][] } {
  const adjacency = new Map<string, Array<{ to: string; weight: number }>>();
  for (const node of board.nodes) adjacency.set(node.id, []);
  for (const edge of board.edges) {
    adjacency.get(edge.from)!.push({ to: edge.to, weight: edge.weight });
    adjacency.get(edge.to)!.push({ to: edge.from, weight: edge.weight });
  }

  let bestCost = Number.POSITIVE_INFINITY;
  let bestPaths: string[][] = [];

  function dfs(current: string, cost: number, path: string[], visited: Set<string>) {
    if (cost > bestCost) return;
    if (current === board.endId) {
      if (cost < bestCost) {
        bestCost = cost;
        bestPaths = [[...path]];
      } else if (cost === bestCost) {
        bestPaths.push([...path]);
      }
      return;
    }
    for (const edge of adjacency.get(current) ?? []) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      path.push(edge.to);
      dfs(edge.to, cost + edge.weight, path, visited);
      path.pop();
      visited.delete(edge.to);
    }
  }

  dfs(board.startId, 0, [board.startId], new Set([board.startId]));
  bestPaths.sort((a, b) => a.join("-").localeCompare(b.join("-")));
  return { cost: bestCost, paths: bestPaths };
}

describe("Circuit Routes engine", () => {
  it("defines curated weighted boards with increasing tiers and ~1-minute rounds", () => {
    expect(BOARDS.length).toBeGreaterThanOrEqual(5);
    expect(ROUND_DURATION_SECONDS).toBe(60);

    for (let i = 0; i < BOARDS.length; i++) {
      const board = BOARDS[i];
      expect(board.durationSeconds).toBe(60);
      expect(board.tier).toBe(i + 1);
      const nodeIds = new Set(board.nodes.map((node) => node.id));
      expect(nodeIds.size).toBe(board.nodes.length);
      expect(nodeIds.has(board.startId)).toBe(true);
      expect(nodeIds.has(board.endId)).toBe(true);
      for (const edge of board.edges) {
        expect(nodeIds.has(edge.from)).toBe(true);
        expect(nodeIds.has(edge.to)).toBe(true);
        expect(edge.weight).toBeGreaterThan(0);
      }
    }
  });

  it("matches brute-force shortest paths on every curated board with Dijkstra's algorithm", () => {
    for (const board of BOARDS) {
      const expected = bruteForceShortestPaths(board);
      const actual = dijkstraShortestPaths(board);
      expect(actual.optimalCost).toBe(expected.cost);
      expect(actual.optimalPaths).toEqual(expected.paths);
      expect(actual.optimalPaths.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("accepts the minimum-cost route and rejects suboptimal routes with exact delta", () => {
    const relayCheck = BOARDS[0];
    expect(computeRouteCost(relayCheck, ["A", "B", "C", "D", "E"])).toBe(8);
    expect(evaluateRoute(relayCheck, ["A", "B", "C", "D", "E"])).toMatchObject({
      valid: true,
      reachesDestination: true,
      cost: 8,
      optimalCost: 8,
      delta: 0,
      hops: 4,
      isOptimal: true,
      isAlternativeOptimal: false,
    });

    // Fewer hops (A -> B -> D -> E) is heavier (12 vs 8).
    const suboptimal = evaluateRoute(relayCheck, ["A", "B", "D", "E"]);
    expect(suboptimal).toMatchObject({
      valid: true,
      reachesDestination: true,
      cost: 12,
      optimalCost: 8,
      delta: 4,
      isOptimal: false,
    });

    // Greedy Trap: tempting A -> B (1) leads to cost 10 instead of optimal 9.
    const greedyTrap = BOARDS[2];
    expect(evaluateRoute(greedyTrap, ["A", "B", "E", "F"])).toMatchObject({
      cost: 10,
      optimalCost: 9,
      delta: 1,
      isOptimal: false,
    });
    expect(evaluateRoute(greedyTrap, ["A", "C", "E", "F"])).toMatchObject({
      cost: 9,
      optimalCost: 9,
      delta: 0,
      isOptimal: true,
    });
  });

  it("accepts equal-cost alternative optimal routes on tied boards", () => {
    // Dual Bus has two shortest routes of cost 10: A-B-D-F and A-C-E-F.
    const dualBusIndex = BOARDS.findIndex((board) => board.id === "dual-bus");
    const dualBus = BOARDS[dualBusIndex];
    const shortest = dijkstraShortestPaths(dualBus);
    expect(shortest.optimalCost).toBe(10);
    expect(shortest.optimalPaths).toEqual([
      ["A", "B", "D", "F"],
      ["A", "C", "E", "F"],
    ]);

    const evalTop = evaluateRoute(dualBus, ["A", "B", "D", "F"]);
    const evalBottom = evaluateRoute(dualBus, ["A", "C", "E", "F"]);
    expect(evalTop.isOptimal).toBe(true);
    expect(evalBottom.isOptimal).toBe(true);
    expect(evalBottom.isAlternativeOptimal).toBe(true);

    // Playing and submitting the alternative route marks the board solved with full score.
    let state = startBoard(dualBusIndex);
    state = selectNode(state, "C");
    state = selectNode(state, "E");
    state = selectNode(state, "F");
    state = submitRoute(state);
    expect(state.phase).toBe("solved");
    expect(state.tone).toBe("good");
    expect(state.completedBoards).toContain("dual-bus");
    expect(state.message).toMatch(/1 of 2 equal-cost optimal routes/);

    // Core Overload also accepts both equal-cost optimal paths (cost 10).
    const overload = BOARDS.find((board) => board.id === "core-overload")!;
    expect(dijkstraShortestPaths(overload).optimalPaths).toEqual([
      ["A", "B", "C", "E", "G", "H"],
      ["A", "D", "F", "G", "H"],
    ]);
    expect(evaluateRoute(overload, ["A", "B", "C", "E", "G", "H"]).isOptimal).toBe(true);
    expect(evaluateRoute(overload, ["A", "D", "F", "G", "H"]).isOptimal).toBe(true);
  });

  it("rejects non-adjacent edges, cycles, wrong starts, and incomplete submissions", () => {
    const board = BOARDS[0];
    expect(evaluateRoute(board, ["B", "D", "E"]).valid).toBe(false);
    expect(evaluateRoute(board, ["A", "E"]).valid).toBe(false);
    expect(evaluateRoute(board, ["A", "B", "C", "B"]).valid).toBe(false);
    expect(evaluateRoute(board, ["A", "B"]).reachesDestination).toBe(false);

    let state = createGame();
    state = selectNode(state, "E");
    expect(state.route).toEqual(["A"]);
    expect(state.tone).toBe("warn");
    state = submitRoute(state);
    expect(state.phase).toBe("playing");
    expect(state.tone).toBe("warn");
  });

  it("supports backtracking, rewinding, resetting, spatial focus, and timer expiry", () => {
    let state = createGame();
    state = selectNode(state, "B");
    state = selectNode(state, "D");
    expect(state.route).toEqual(["A", "B", "D"]);

    // Selecting an earlier node rewinds cleanly to that node.
    state = selectNode(state, "B");
    expect(state.route).toEqual(["A", "B"]);

    // Undo steps back one more node to start.
    state = undoStep(state);
    expect(state.route).toEqual(["A"]);

    // Spatial keyboard navigation moves rightward from A to B or C.
    const movedRight = moveFocusSpatial(state, "right");
    expect(["B", "C"]).toContain(movedRight.focusNodeId);

    // Reset clears extended route back to start.
    state = selectNode(state, "C");
    state = resetRoute(state);
    expect(state.route).toEqual(["A"]);
    expect(state.phase).toBe("playing");

    // Timer counts down and reveals the shortest route on expiry.
    for (let i = 0; i < 60; i++) {
      state = tickTimer(state);
    }
    expect(state.timeRemaining).toBe(0);
    expect(state.phase).toBe("timeout");
    expect(state.revealOptimal).toBe(true);
    expect(formatTime(60)).toBe("1:00");
    expect(formatTime(9)).toBe("0:09");
  });

  it("throws if a graph contains a negative edge weight", () => {
    const invalidBoard: BoardDef = {
      ...BOARDS[0],
      edges: [{ id: "A-E", from: "A", to: "E", weight: -2 }],
    };
    expect(() => dijkstraShortestPaths(invalidBoard)).toThrow(/non-negative/);
  });
});
