export interface Point {
  x: number;
  y: number;
}

export interface BoardNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface BoardEdge {
  id: string;
  from: string;
  to: string;
  weight: number;
  /** Optional quadratic Bezier control point to keep circuit traces cleanly separated. */
  curve?: Point;
  /** Optional pixel offset for the edge-weight text pill relative to its midpoint. */
  labelOffset?: Point;
}

export interface BoardDef {
  id: string;
  title: string;
  difficulty: "Easy" | "Easy+" | "Medium" | "Medium+" | "Hard";
  tier: number;
  summary: string;
  hint: string;
  durationSeconds: number;
  viewBox: { width: number; height: number };
  startId: string;
  endId: string;
  nodes: readonly BoardNode[];
  edges: readonly BoardEdge[];
}

export interface ShortestPathResult {
  distances: Map<string, number>;
  predecessors: Map<string, string[]>;
  optimalCost: number;
  optimalPaths: string[][];
}

export interface RouteEvaluation {
  valid: boolean;
  reachesDestination: boolean;
  cost: number;
  optimalCost: number;
  delta: number;
  hops: number;
  isOptimal: boolean;
  isAlternativeOptimal: boolean;
  optimalPathCount: number;
  reason?: string;
}

export type RoundPhase = "playing" | "solved" | "suboptimal" | "timeout";
export type FeedbackTone = "info" | "good" | "warn";
export type FocusDir = "up" | "down" | "left" | "right";

export interface CircuitState {
  boardIndex: number;
  route: string[];
  focusNodeId: string;
  phase: RoundPhase;
  timeRemaining: number;
  completedBoards: string[];
  totalScore: number;
  streak: number;
  revealOptimal: boolean;
  message: string;
  tone: FeedbackTone;
  lastEvaluation: RouteEvaluation | null;
}

export const ROUND_DURATION_SECONDS = 60;
const MAX_ENUMERATED_PATHS = 16;

export const BOARDS: readonly BoardDef[] = [
  {
    id: "relay-check",
    title: "Relay Check",
    difficulty: "Easy",
    tier: 1,
    summary: "Find the lowest-cost route from A to E. Fewer hops does not always mean cheaper.",
    hint: "Compare the middle link B–C (1) against the heavy upper bridge B–D (7).",
    durationSeconds: ROUND_DURATION_SECONDS,
    viewBox: { width: 640, height: 360 },
    startId: "A",
    endId: "E",
    nodes: [
      { id: "A", label: "A", x: 80, y: 180 },
      { id: "B", label: "B", x: 255, y: 78 },
      { id: "C", label: "C", x: 255, y: 282 },
      { id: "D", label: "D", x: 430, y: 180 },
      { id: "E", label: "E", x: 560, y: 180 },
    ],
    edges: [
      { id: "A-B", from: "A", to: "B", weight: 2, labelOffset: { x: -10, y: -12 } },
      { id: "A-C", from: "A", to: "C", weight: 5, labelOffset: { x: -10, y: 14 } },
      { id: "B-C", from: "B", to: "C", weight: 1, labelOffset: { x: -24, y: 0 } },
      { id: "B-D", from: "B", to: "D", weight: 7, labelOffset: { x: 10, y: -14 } },
      { id: "C-D", from: "C", to: "D", weight: 2, labelOffset: { x: 10, y: 14 } },
      { id: "D-E", from: "D", to: "E", weight: 3, labelOffset: { x: 0, y: -22 } },
    ],
  },
  {
    id: "dual-bus",
    title: "Dual Bus",
    difficulty: "Easy+",
    tier: 2,
    summary: "Route power from A to F. Two different paths tie for the minimum cost.",
    hint: "Any shortest route matching the exact minimum cost is accepted.",
    durationSeconds: ROUND_DURATION_SECONDS,
    viewBox: { width: 640, height: 360 },
    startId: "A",
    endId: "F",
    nodes: [
      { id: "A", label: "A", x: 75, y: 180 },
      { id: "B", label: "B", x: 230, y: 82 },
      { id: "C", label: "C", x: 230, y: 278 },
      { id: "D", label: "D", x: 410, y: 82 },
      { id: "E", label: "E", x: 410, y: 278 },
      { id: "F", label: "F", x: 565, y: 180 },
    ],
    edges: [
      { id: "A-B", from: "A", to: "B", weight: 3, labelOffset: { x: -10, y: -14 } },
      { id: "A-C", from: "A", to: "C", weight: 4, labelOffset: { x: -10, y: 14 } },
      { id: "B-C", from: "B", to: "C", weight: 2, labelOffset: { x: -24, y: 0 } },
      { id: "B-D", from: "B", to: "D", weight: 4, labelOffset: { x: 0, y: -20 } },
      { id: "C-E", from: "C", to: "E", weight: 3, labelOffset: { x: 0, y: 20 } },
      { id: "D-E", from: "D", to: "E", weight: 2, labelOffset: { x: 24, y: 0 } },
      { id: "D-F", from: "D", to: "F", weight: 3, labelOffset: { x: 10, y: -14 } },
      { id: "E-F", from: "E", to: "F", weight: 3, labelOffset: { x: 10, y: 14 } },
    ],
  },
  {
    id: "greedy-trap",
    title: "Greedy Trap",
    difficulty: "Medium",
    tier: 3,
    summary: "The cheapest first edge lures greedy routers into a heavier detour.",
    hint: "Weigh total path cost all the way to F before trusting edge A–B (1).",
    durationSeconds: ROUND_DURATION_SECONDS,
    viewBox: { width: 640, height: 360 },
    startId: "A",
    endId: "F",
    nodes: [
      { id: "A", label: "A", x: 75, y: 180 },
      { id: "B", label: "B", x: 225, y: 80 },
      { id: "C", label: "C", x: 225, y: 280 },
      { id: "D", label: "D", x: 405, y: 80 },
      { id: "E", label: "E", x: 405, y: 280 },
      { id: "F", label: "F", x: 565, y: 180 },
    ],
    edges: [
      { id: "A-B", from: "A", to: "B", weight: 1, labelOffset: { x: -10, y: -14 } },
      { id: "A-C", from: "A", to: "C", weight: 4, labelOffset: { x: -10, y: 14 } },
      { id: "B-D", from: "B", to: "D", weight: 9, labelOffset: { x: 0, y: -20 } },
      { id: "B-E", from: "B", to: "E", weight: 6, labelOffset: { x: -6, y: -16 } },
      { id: "C-E", from: "C", to: "E", weight: 2, labelOffset: { x: 0, y: 20 } },
      { id: "D-E", from: "D", to: "E", weight: 2, labelOffset: { x: 24, y: 0 } },
      { id: "D-F", from: "D", to: "F", weight: 2, labelOffset: { x: 12, y: -14 } },
      { id: "E-F", from: "E", to: "F", weight: 3, labelOffset: { x: 12, y: 14 } },
    ],
  },
  {
    id: "bridge-grid",
    title: "Bridge Grid",
    difficulty: "Medium+",
    tier: 4,
    summary: "Cross the central hub D wisely to reach G at the lowest possible load.",
    hint: "Compute the cheapest way to reach D first, then extend outward to G.",
    durationSeconds: ROUND_DURATION_SECONDS,
    viewBox: { width: 640, height: 360 },
    startId: "A",
    endId: "G",
    nodes: [
      { id: "A", label: "A", x: 68, y: 180 },
      { id: "B", label: "B", x: 196, y: 74 },
      { id: "C", label: "C", x: 196, y: 286 },
      { id: "D", label: "D", x: 320, y: 180 },
      { id: "E", label: "E", x: 444, y: 74 },
      { id: "F", label: "F", x: 444, y: 286 },
      { id: "G", label: "G", x: 572, y: 180 },
    ],
    edges: [
      { id: "A-B", from: "A", to: "B", weight: 4, labelOffset: { x: -12, y: -12 } },
      { id: "A-C", from: "A", to: "C", weight: 6, labelOffset: { x: -12, y: 12 } },
      { id: "A-D", from: "A", to: "D", weight: 8, labelOffset: { x: -10, y: -19 } },
      { id: "B-D", from: "B", to: "D", weight: 2, labelOffset: { x: -14, y: 8 } },
      { id: "B-E", from: "B", to: "E", weight: 7, labelOffset: { x: 0, y: -20 } },
      { id: "C-D", from: "C", to: "D", weight: 1, labelOffset: { x: -14, y: -8 } },
      { id: "C-F", from: "C", to: "F", weight: 5, labelOffset: { x: 0, y: 20 } },
      { id: "D-E", from: "D", to: "E", weight: 3, labelOffset: { x: 14, y: 8 } },
      { id: "D-F", from: "D", to: "F", weight: 2, labelOffset: { x: 14, y: -8 } },
      { id: "E-G", from: "E", to: "G", weight: 4, labelOffset: { x: 12, y: -12 } },
      { id: "F-G", from: "F", to: "G", weight: 3, labelOffset: { x: 12, y: 12 } },
    ],
  },
  {
    id: "core-overload",
    title: "Core Overload",
    difficulty: "Hard",
    tier: 5,
    summary: "Balance eight relays across curved bypass rails. Two distinct routes tie for best.",
    hint: "Watch both the upper 5-hop chain and the lower 4-hop rail into G.",
    durationSeconds: ROUND_DURATION_SECONDS,
    viewBox: { width: 640, height: 360 },
    startId: "A",
    endId: "H",
    nodes: [
      { id: "A", label: "A", x: 64, y: 180 },
      { id: "B", label: "B", x: 184, y: 74 },
      { id: "C", label: "C", x: 184, y: 180 },
      { id: "D", label: "D", x: 184, y: 286 },
      { id: "E", label: "E", x: 350, y: 98 },
      { id: "F", label: "F", x: 350, y: 262 },
      { id: "G", label: "G", x: 474, y: 180 },
      { id: "H", label: "H", x: 576, y: 180 },
    ],
    edges: [
      { id: "A-B", from: "A", to: "B", weight: 2, labelOffset: { x: -12, y: -12 } },
      { id: "A-C", from: "A", to: "C", weight: 4, labelOffset: { x: 0, y: -19 } },
      { id: "A-D", from: "A", to: "D", weight: 3, labelOffset: { x: -12, y: 12 } },
      { id: "B-C", from: "B", to: "C", weight: 1, labelOffset: { x: -24, y: 0 } },
      { id: "B-E", from: "B", to: "E", weight: 6, labelOffset: { x: 0, y: -19 } },
      { id: "C-D", from: "C", to: "D", weight: 2, labelOffset: { x: -24, y: 0 } },
      { id: "C-E", from: "C", to: "E", weight: 3, labelOffset: { x: -10, y: -10 } },
      { id: "C-F", from: "C", to: "F", weight: 4, labelOffset: { x: -10, y: 10 } },
      { id: "D-F", from: "D", to: "F", weight: 3, labelOffset: { x: 0, y: 20 } },
      { id: "E-F", from: "E", to: "F", weight: 2, labelOffset: { x: 22, y: 0 } },
      { id: "E-G", from: "E", to: "G", weight: 2, labelOffset: { x: -8, y: 14 } },
      { id: "F-G", from: "F", to: "G", weight: 2, labelOffset: { x: -8, y: -14 } },
      {
        id: "E-H",
        from: "E",
        to: "H",
        weight: 5,
        curve: { x: 492, y: 54 },
        labelOffset: { x: 6, y: -14 },
      },
      {
        id: "F-H",
        from: "F",
        to: "H",
        weight: 5,
        curve: { x: 492, y: 306 },
        labelOffset: { x: 6, y: 14 },
      },
      { id: "G-H", from: "G", to: "H", weight: 2, labelOffset: { x: 0, y: -20 } },
    ],
  },
];

export function getBoardNode(board: BoardDef, nodeId: string): BoardNode | undefined {
  return board.nodes.find((node) => node.id === nodeId);
}

export function buildAdjacencyList(
  board: BoardDef,
): Map<string, Array<{ to: string; weight: number; edgeId: string }>> {
  const adjacency = new Map<string, Array<{ to: string; weight: number; edgeId: string }>>();
  for (const node of board.nodes) adjacency.set(node.id, []);
  for (const edge of board.edges) {
    if (edge.weight < 0) {
      throw new Error(`Dijkstra requires non-negative edge weights (edge ${edge.id})`);
    }
    adjacency.get(edge.from)?.push({ to: edge.to, weight: edge.weight, edgeId: edge.id });
    adjacency.get(edge.to)?.push({ to: edge.from, weight: edge.weight, edgeId: edge.id });
  }
  return adjacency;
}

export function findEdge(board: BoardDef, a: string, b: string): BoardEdge | undefined {
  return board.edges.find(
    (edge) => (edge.from === a && edge.to === b) || (edge.from === b && edge.to === a),
  );
}

export function getEdgeMidpoint(board: BoardDef, edge: BoardEdge): Point {
  const from = getBoardNode(board, edge.from);
  const to = getBoardNode(board, edge.to);
  if (!from || !to) return { x: 0, y: 0 };
  if (edge.curve) {
    // Quadratic Bezier point at t = 0.5
    return {
      x: 0.25 * from.x + 0.5 * edge.curve.x + 0.25 * to.x,
      y: 0.25 * from.y + 0.5 * edge.curve.y + 0.25 * to.y,
    };
  }
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

/**
 * Standard Dijkstra's shortest-path algorithm with full predecessor tracking so
 * all equal-cost optimal routes are preserved and validated fairly.
 */
export function dijkstraShortestPaths(
  board: BoardDef,
  startId: string = board.startId,
  endId: string = board.endId,
): ShortestPathResult {
  const adjacency = buildAdjacencyList(board);
  const distances = new Map<string, number>();
  const predecessors = new Map<string, string[]>();
  const visited = new Set<string>();

  for (const node of board.nodes) {
    distances.set(node.id, Number.POSITIVE_INFINITY);
    predecessors.set(node.id, []);
  }
  distances.set(startId, 0);

  // Min-priority queue sorted by distance (simple binary heap kept local to keep zero deps).
  const queue: Array<{ id: string; dist: number }> = [{ id: startId, dist: 0 }];
  const push = (entry: { id: string; dist: number }) => {
    queue.push(entry);
    let idx = queue.length - 1;
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (queue[parent].dist <= queue[idx].dist) break;
      [queue[parent], queue[idx]] = [queue[idx], queue[parent]];
      idx = parent;
    }
  };
  const pop = (): { id: string; dist: number } | undefined => {
    if (queue.length === 0) return undefined;
    const top = queue[0];
    const last = queue.pop()!;
    if (queue.length > 0) {
      queue[0] = last;
      let idx = 0;
      while (true) {
        const left = idx * 2 + 1;
        const right = idx * 2 + 2;
        let smallest = idx;
        if (left < queue.length && queue[left].dist < queue[smallest].dist) smallest = left;
        if (right < queue.length && queue[right].dist < queue[smallest].dist) smallest = right;
        if (smallest === idx) break;
        [queue[idx], queue[smallest]] = [queue[smallest], queue[idx]];
        idx = smallest;
      }
    }
    return top;
  };

  while (queue.length > 0) {
    const current = pop()!;
    if (visited.has(current.id)) continue;
    visited.add(current.id);
    const currentDist = distances.get(current.id) ?? Number.POSITIVE_INFINITY;
    if (current.dist > currentDist) continue;

    for (const neighbor of adjacency.get(current.id) ?? []) {
      const candidate = currentDist + neighbor.weight;
      const known = distances.get(neighbor.to) ?? Number.POSITIVE_INFINITY;
      if (candidate < known) {
        distances.set(neighbor.to, candidate);
        predecessors.set(neighbor.to, [current.id]);
        push({ id: neighbor.to, dist: candidate });
      } else if (candidate === known) {
        const preds = predecessors.get(neighbor.to)!;
        if (!preds.includes(current.id)) preds.push(current.id);
      }
    }
  }

  const optimalCost = distances.get(endId) ?? Number.POSITIVE_INFINITY;
  const optimalPaths: string[][] = [];

  if (Number.isFinite(optimalCost)) {
    const stack: string[] = [endId];
    const backtrack = (nodeId: string) => {
      if (optimalPaths.length >= MAX_ENUMERATED_PATHS) return;
      if (nodeId === startId) {
        optimalPaths.push([...stack].reverse());
        return;
      }
      const preds = predecessors.get(nodeId) ?? [];
      for (const prev of preds) {
        if (stack.includes(prev)) continue;
        stack.push(prev);
        backtrack(prev);
        stack.pop();
      }
    };
    backtrack(endId);
    optimalPaths.sort((a, b) => a.join("-").localeCompare(b.join("-")));
  }

  return { distances, predecessors, optimalCost, optimalPaths };
}

export function computeRouteCost(board: BoardDef, route: readonly string[]): number | null {
  if (route.length === 0) return 0;
  let total = 0;
  for (let i = 1; i < route.length; i++) {
    const edge = findEdge(board, route[i - 1], route[i]);
    if (!edge) return null;
    total += edge.weight;
  }
  return total;
}

export function getRouteEdgeIds(board: BoardDef, route: readonly string[]): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 1; i < route.length; i++) {
    const edge = findEdge(board, route[i - 1], route[i]);
    if (edge) map.set(edge.id, i);
  }
  return map;
}

export function getNeighbors(board: BoardDef, nodeId: string): string[] {
  const neighbors: string[] = [];
  for (const edge of board.edges) {
    if (edge.from === nodeId) neighbors.push(edge.to);
    else if (edge.to === nodeId) neighbors.push(edge.from);
  }
  return neighbors;
}

export function evaluateRoute(board: BoardDef, route: readonly string[]): RouteEvaluation {
  const shortest = dijkstraShortestPaths(board);
  const optimalCost = shortest.optimalCost;
  const optimalPathCount = shortest.optimalPaths.length;

  if (route.length === 0 || route[0] !== board.startId) {
    return {
      valid: false,
      reachesDestination: false,
      cost: 0,
      optimalCost,
      delta: optimalCost,
      hops: 0,
      isOptimal: false,
      isAlternativeOptimal: false,
      optimalPathCount,
      reason: `Route must start at ${board.startId}.`,
    };
  }

  const seen = new Set<string>([route[0]]);
  let cost = 0;
  for (let i = 1; i < route.length; i++) {
    const prev = route[i - 1];
    const curr = route[i];
    if (seen.has(curr)) {
      return {
        valid: false,
        reachesDestination: false,
        cost,
        optimalCost,
        delta: Math.max(0, cost - optimalCost),
        hops: i - 1,
        isOptimal: false,
        isAlternativeOptimal: false,
        optimalPathCount,
        reason: `Route revisits relay ${curr}.`,
      };
    }
    const edge = findEdge(board, prev, curr);
    if (!edge) {
      return {
        valid: false,
        reachesDestination: false,
        cost,
        optimalCost,
        delta: Math.max(0, cost - optimalCost),
        hops: i - 1,
        isOptimal: false,
        isAlternativeOptimal: false,
        optimalPathCount,
        reason: `No direct trace connects ${prev} and ${curr}.`,
      };
    }
    cost += edge.weight;
    seen.add(curr);
  }

  const reachesDestination = route[route.length - 1] === board.endId;
  if (!reachesDestination) {
    return {
      valid: true,
      reachesDestination: false,
      cost,
      optimalCost,
      delta: Math.max(0, cost - optimalCost),
      hops: route.length - 1,
      isOptimal: false,
      isAlternativeOptimal: false,
      optimalPathCount,
      reason: `Reach destination ${board.endId} before submitting.`,
    };
  }

  const isOptimal = cost === optimalCost;
  const canonicalKey = shortest.optimalPaths[0]?.join("->");
  const routeKey = route.join("->");
  const isAlternativeOptimal = isOptimal && !!canonicalKey && routeKey !== canonicalKey;

  return {
    valid: true,
    reachesDestination: true,
    cost,
    optimalCost,
    delta: cost - optimalCost,
    hops: route.length - 1,
    isOptimal,
    isAlternativeOptimal,
    optimalPathCount,
  };
}

export function startBoard(
  boardIndex: number,
  previous?: Pick<CircuitState, "completedBoards" | "totalScore" | "streak">,
): CircuitState {
  const index = Math.max(0, Math.min(boardIndex, BOARDS.length - 1));
  const board = BOARDS[index];
  return {
    boardIndex: index,
    route: [board.startId],
    focusNodeId: board.startId,
    phase: "playing",
    timeRemaining: board.durationSeconds,
    completedBoards: previous?.completedBoards ?? [],
    totalScore: previous?.totalScore ?? 0,
    streak: previous?.streak ?? 0,
    revealOptimal: false,
    message: `Start at ${board.startId} and trace the lowest-cost route to ${board.endId}.`,
    tone: "info",
    lastEvaluation: null,
  };
}

export function createGame(): CircuitState {
  return startBoard(0);
}

export function resetRoute(state: CircuitState): CircuitState {
  const board = BOARDS[state.boardIndex];
  if (state.phase === "solved" || state.phase === "timeout") {
    return startBoard(state.boardIndex, state);
  }
  return {
    ...state,
    route: [board.startId],
    focusNodeId: board.startId,
    phase: "playing",
    revealOptimal: false,
    lastEvaluation: null,
    message: `Route cleared. Start again from ${board.startId} toward ${board.endId}.`,
    tone: "info",
  };
}

export function undoStep(state: CircuitState): CircuitState {
  if (state.phase !== "playing" && state.phase !== "suboptimal") return state;
  if (state.route.length <= 1) {
    return {
      ...state,
      message: `Already at start relay ${state.route[0]}. Choose a connected neighbor.`,
      tone: "info",
    };
  }
  const removed = state.route[state.route.length - 1];
  const nextRoute = state.route.slice(0, -1);
  const tip = nextRoute[nextRoute.length - 1];
  return {
    ...state,
    route: nextRoute,
    focusNodeId: tip,
    phase: "playing",
    lastEvaluation: null,
    message: `Stepped back from ${removed} to ${tip}.`,
    tone: "info",
  };
}

export function selectNode(state: CircuitState, nodeId: string): CircuitState {
  const board = BOARDS[state.boardIndex];
  if (!getBoardNode(board, nodeId)) return state;
  if (state.phase === "solved" || state.phase === "timeout") {
    return { ...state, focusNodeId: nodeId };
  }

  const route = state.route;
  const tip = route[route.length - 1];

  // Selecting the current tip when extended undoes the last hop.
  if (nodeId === tip) {
    if (route.length > 1) return undoStep(state);
    return {
      ...state,
      focusNodeId: nodeId,
      message: `At start relay ${board.startId}. Select a connected relay to extend your route.`,
      tone: "info",
    };
  }

  // Selecting an earlier node in the route rewinds cleanly to that node.
  const existingIndex = route.indexOf(nodeId);
  if (existingIndex >= 0) {
    const trimmed = route.slice(0, existingIndex + 1);
    return {
      ...state,
      route: trimmed,
      focusNodeId: nodeId,
      phase: "playing",
      lastEvaluation: null,
      message: `Rewound route back to ${nodeId}.`,
      tone: "info",
    };
  }

  const edge = findEdge(board, tip, nodeId);
  if (!edge) {
    return {
      ...state,
      focusNodeId: nodeId,
      message: `No direct trace from ${tip} to ${nodeId}. Follow a connected edge.`,
      tone: "warn",
    };
  }

  const nextRoute = [...route, nodeId];
  const cost = computeRouteCost(board, nextRoute) ?? 0;
  const atEnd = nodeId === board.endId;

  return {
    ...state,
    route: nextRoute,
    focusNodeId: nodeId,
    phase: "playing",
    lastEvaluation: null,
    message: atEnd
      ? `Reached ${board.endId} with total cost ${cost}. Submit when ready, or backtrack to check cheaper routes.`
      : `Added ${tip} → ${nodeId} (weight ${edge.weight}). Running cost: ${cost}.`,
    tone: atEnd ? "good" : "info",
  };
}

export function submitRoute(state: CircuitState): CircuitState {
  if (state.phase === "solved" || state.phase === "timeout") return state;
  const board = BOARDS[state.boardIndex];
  const evaluation = evaluateRoute(board, state.route);

  if (!evaluation.valid || !evaluation.reachesDestination) {
    return {
      ...state,
      lastEvaluation: evaluation,
      message: evaluation.reason ?? `Reach destination ${board.endId} before submitting.`,
      tone: "warn",
    };
  }

  if (evaluation.isOptimal) {
    const alreadySolved = state.completedBoards.includes(board.id);
    const timeBonus = Math.max(0, state.timeRemaining) * 2;
    const roundPoints = alreadySolved ? 0 : 100 * board.tier + timeBonus;
    const nextCompleted = alreadySolved
      ? state.completedBoards
      : [...state.completedBoards, board.id];
    const tieNote =
      evaluation.optimalPathCount > 1
        ? ` Matches 1 of ${evaluation.optimalPathCount} equal-cost optimal routes.`
        : "";
    return {
      ...state,
      phase: "solved",
      lastEvaluation: evaluation,
      completedBoards: nextCompleted,
      totalScore: state.totalScore + roundPoints,
      streak: state.streak + 1,
      revealOptimal: false,
      message: `Optimal route! Total cost ${evaluation.cost} matches the minimum.${tieNote}`,
      tone: "good",
    };
  }

  return {
    ...state,
    phase: "suboptimal",
    lastEvaluation: evaluation,
    streak: 0,
    message: `Cost ${evaluation.cost} is ${evaluation.delta} above the minimum (${evaluation.optimalCost}). Backtrack, reset, or reveal the shortest route.`,
    tone: "warn",
  };
}

export function toggleRevealOptimal(state: CircuitState): CircuitState {
  if (state.phase === "playing") return state;
  return {
    ...state,
    revealOptimal: !state.revealOptimal,
  };
}

export function tickTimer(state: CircuitState): CircuitState {
  if (state.phase !== "playing" && state.phase !== "suboptimal") return state;
  const next = Math.max(0, state.timeRemaining - 1);
  if (next === 0) {
    const board = BOARDS[state.boardIndex];
    const shortest = dijkstraShortestPaths(board);
    return {
      ...state,
      timeRemaining: 0,
      phase: "timeout",
      streak: 0,
      revealOptimal: true,
      message: `Time is up! Minimum cost from ${board.startId} to ${board.endId} is ${shortest.optimalCost}. Retry or try the next board.`,
      tone: "warn",
    };
  }
  return { ...state, timeRemaining: next };
}

export function moveFocusSpatial(state: CircuitState, dir: FocusDir): CircuitState {
  const board = BOARDS[state.boardIndex];
  const current = getBoardNode(board, state.focusNodeId) ?? board.nodes[0];
  const neighbors = new Set(getNeighbors(board, current.id));

  let best: BoardNode | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const node of board.nodes) {
    if (node.id === current.id) continue;
    const dx = node.x - current.x;
    const dy = node.y - current.y;
    const primary = dir === "right" ? dx : dir === "left" ? -dx : dir === "down" ? dy : -dy;
    if (primary <= 12) continue;
    const perp = dir === "right" || dir === "left" ? Math.abs(dy) : Math.abs(dx);
    // Favor directly aligned nodes and connected neighbors for effortless keyboard play.
    const neighborBias = neighbors.has(node.id) ? 0.85 : 1;
    const score = (primary + perp * 1.35) * neighborBias;
    if (score < bestScore) {
      bestScore = score;
      best = node;
    }
  }

  return best ? { ...state, focusNodeId: best.id } : state;
}

export function nextBoard(state: CircuitState): CircuitState {
  const nextIndex = (state.boardIndex + 1) % BOARDS.length;
  return startBoard(nextIndex, state);
}

export function formatTime(seconds: number): string {
  const clamped = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
