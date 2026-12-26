export interface Tower {
  id: number;
  name: string;
  code: string;
  x: number;
  y: number;
}

export interface BridgeEdge {
  id: string;
  a: number;
  b: number;
}

export interface LanternLevel {
  id: string;
  name: string;
  subtitle: string;
  tutorial?: boolean;
  linkBudget: number;
  towers: readonly Tower[];
  edges: readonly BridgeEdge[];
  guidedMoves?: readonly string[];
}

export interface GroupBadge {
  color: string;
  symbol: string;
  label: string;
}

export interface UnionSummary {
  edgeId: string;
  a: number;
  b: number;
  rootA: number;
  rootB: number;
  survivingRoot: number;
  attachedRoot: number;
  survivingSizeBefore: number;
  attachedSizeBefore: number;
  newSize: number;
}

export interface LanternSnapshot {
  parent: number[];
  size: number[];
  builtEdgeIds: string[];
  linksUsed: number;
  redundantAttempts: number;
  phase: "playing" | "won";
  tone: "neutral" | "good" | "warn" | "win";
  message: string;
  lastUnion: UnionSummary | null;
  litWave: number[];
  selectedTowerId: number | null;
  focusedEdgeId: string | null;
  highlightedPath: number[];
  highlightedEdgeIds: string[];
}

export interface LanternState extends LanternSnapshot {
  levelIndex: number;
  undoStack: LanternSnapshot[];
}

export const GROUP_BADGES: readonly GroupBadge[] = [
  { color: "#f59e0b", symbol: "●", label: "Amber" },
  { color: "#2dd4bf", symbol: "▲", label: "Teal" },
  { color: "#fb7185", symbol: "■", label: "Coral" },
  { color: "#a78bfa", symbol: "◆", label: "Violet" },
  { color: "#38bdf8", symbol: "★", label: "Sky" },
  { color: "#4ade80", symbol: "✚", label: "Mint" },
  { color: "#f472b6", symbol: "◉", label: "Rose" },
  { color: "#facc15", symbol: "⬢", label: "Gold" },
];

export const LEVELS: readonly LanternLevel[] = [
  {
    id: "tutorial",
    name: "Tutorial",
    subtitle: "Connect 4 village towers in 3 guided links. Loops keep the board intact.",
    tutorial: true,
    linkBudget: 3,
    towers: [
      { id: 0, name: "Hearth", code: "H", x: 18, y: 66 },
      { id: 1, name: "Mill", code: "M", x: 42, y: 30 },
      { id: 2, name: "Market", code: "K", x: 65, y: 66 },
      { id: 3, name: "Beacon", code: "B", x: 84, y: 32 },
    ],
    edges: [
      { id: "0-1", a: 0, b: 1 },
      { id: "1-2", a: 1, b: 2 },
      { id: "0-2", a: 0, b: 2 },
      { id: "2-3", a: 2, b: 3 },
    ],
    guidedMoves: ["0-1", "1-2", "2-3"],
  },
  {
    id: "ridge",
    name: "Village Ridge",
    subtitle: "Bridge 5 hillside lanterns into one grid without wasting links on cycles.",
    linkBudget: 4,
    towers: [
      { id: 0, name: "Oak", code: "O", x: 14, y: 64 },
      { id: 1, name: "Creek", code: "C", x: 34, y: 28 },
      { id: 2, name: "Bell", code: "L", x: 52, y: 68 },
      { id: 3, name: "Forge", code: "F", x: 70, y: 30 },
      { id: 4, name: "Watch", code: "W", x: 86, y: 60 },
    ],
    edges: [
      { id: "0-1", a: 0, b: 1 },
      { id: "1-2", a: 1, b: 2 },
      { id: "0-2", a: 0, b: 2 },
      { id: "1-3", a: 1, b: 3 },
      { id: "2-3", a: 2, b: 3 },
      { id: "3-4", a: 3, b: 4 },
      { id: "2-4", a: 2, b: 4 },
    ],
  },
  {
    id: "cove",
    name: "Harbor Cove",
    subtitle: "Join the west pier and east headland across 6 towers with 5 spanning links.",
    linkBudget: 5,
    towers: [
      { id: 0, name: "Pier", code: "P", x: 14, y: 34 },
      { id: 1, name: "Inn", code: "I", x: 18, y: 74 },
      { id: 2, name: "Square", code: "S", x: 40, y: 52 },
      { id: 3, name: "Quay", code: "Q", x: 62, y: 30 },
      { id: 4, name: "Vault", code: "V", x: 64, y: 76 },
      { id: 5, name: "Point", code: "T", x: 86, y: 50 },
    ],
    edges: [
      { id: "0-1", a: 0, b: 1 },
      { id: "0-2", a: 0, b: 2 },
      { id: "1-2", a: 1, b: 2 },
      { id: "2-3", a: 2, b: 3 },
      { id: "2-4", a: 2, b: 4 },
      { id: "3-4", a: 3, b: 4 },
      { id: "3-5", a: 3, b: 5 },
      { id: "4-5", a: 4, b: 5 },
    ],
  },
  {
    id: "switchback",
    name: "Switchback",
    subtitle: "Trace root representatives through 7 mountain lanterns in 6 clean merges.",
    linkBudget: 6,
    towers: [
      { id: 0, name: "Gate", code: "G", x: 12, y: 52 },
      { id: 1, name: "Pine", code: "P", x: 30, y: 24 },
      { id: 2, name: "Brook", code: "B", x: 32, y: 78 },
      { id: 3, name: "Pass", code: "A", x: 50, y: 50 },
      { id: 4, name: "Shrine", code: "S", x: 68, y: 24 },
      { id: 5, name: "Terrace", code: "T", x: 70, y: 78 },
      { id: 6, name: "Peak", code: "K", x: 88, y: 50 },
    ],
    edges: [
      { id: "0-1", a: 0, b: 1 },
      { id: "0-2", a: 0, b: 2 },
      { id: "1-2", a: 1, b: 2 },
      { id: "1-3", a: 1, b: 3 },
      { id: "2-3", a: 2, b: 3 },
      { id: "3-4", a: 3, b: 4 },
      { id: "3-5", a: 3, b: 5 },
      { id: "4-5", a: 4, b: 5 },
      { id: "4-6", a: 4, b: 6 },
      { id: "5-6", a: 5, b: 6 },
    ],
  },
  {
    id: "festival",
    name: "Festival Ring",
    subtitle: "Unite 8 festival towers across inner and outer loops using only 7 links.",
    linkBudget: 7,
    towers: [
      { id: 0, name: "North", code: "N", x: 50, y: 16 },
      { id: 1, name: "East", code: "E", x: 84, y: 36 },
      { id: 2, name: "Quay", code: "Q", x: 82, y: 72 },
      { id: 3, name: "South", code: "S", x: 50, y: 86 },
      { id: 4, name: "West", code: "W", x: 18, y: 72 },
      { id: 5, name: "Orchard", code: "O", x: 16, y: 36 },
      { id: 6, name: "Plaza", code: "P", x: 40, y: 48 },
      { id: 7, name: "Clock", code: "C", x: 60, y: 48 },
    ],
    edges: [
      { id: "0-1", a: 0, b: 1 },
      { id: "1-2", a: 1, b: 2 },
      { id: "2-3", a: 2, b: 3 },
      { id: "3-4", a: 3, b: 4 },
      { id: "4-5", a: 4, b: 5 },
      { id: "5-0", a: 5, b: 0 },
      { id: "0-6", a: 0, b: 6 },
      { id: "6-7", a: 6, b: 7 },
      { id: "7-1", a: 7, b: 1 },
      { id: "6-4", a: 6, b: 4 },
      { id: "7-2", a: 7, b: 2 },
      { id: "6-3", a: 6, b: 3 },
    ],
  },
];

export function findRoot(parent: readonly number[], node: number): number {
  let curr = node;
  while (parent[curr] !== curr) {
    curr = parent[curr];
  }
  return curr;
}

export function countComponents(parent: readonly number[]): number {
  let count = 0;
  for (let i = 0; i < parent.length; i++) {
    if (parent[i] === i) count += 1;
  }
  return count;
}

export function badgeForRoot(root: number): GroupBadge {
  return GROUP_BADGES[root % GROUP_BADGES.length];
}

export function edgeBetween(level: LanternLevel, a: number, b: number): BridgeEdge | undefined {
  return level.edges.find(
    (edge) => (edge.a === a && edge.b === b) || (edge.a === b && edge.b === a),
  );
}

export function findConnectedPath(
  towerCount: number,
  builtEdgeIds: readonly string[],
  edges: readonly BridgeEdge[],
  start: number,
  target: number,
): number[] {
  if (start === target) return [start];
  const builtSet = new Set(builtEdgeIds);
  const adj: number[][] = Array.from({ length: towerCount }, () => []);
  for (const edge of edges) {
    if (!builtSet.has(edge.id)) continue;
    adj[edge.a].push(edge.b);
    adj[edge.b].push(edge.a);
  }
  const prev = new Array<number>(towerCount).fill(-1);
  const visited = new Array<boolean>(towerCount).fill(false);
  const queue: number[] = [start];
  visited[start] = true;

  for (let head = 0; head < queue.length; head++) {
    const curr = queue[head];
    if (curr === target) break;
    for (const next of adj[curr]) {
      if (!visited[next]) {
        visited[next] = true;
        prev[next] = curr;
        queue.push(next);
      }
    }
  }

  if (!visited[target]) return [];
  const path: number[] = [];
  for (let at = target; at !== -1; at = prev[at]) {
    path.push(at);
  }
  path.reverse();
  return path;
}

function buildWaveFromBridge(
  towerCount: number,
  builtEdgeIds: readonly string[],
  edges: readonly BridgeEdge[],
  seedA: number,
  seedB: number,
): number[] {
  const builtSet = new Set(builtEdgeIds);
  const adj: number[][] = Array.from({ length: towerCount }, () => []);
  for (const edge of edges) {
    if (!builtSet.has(edge.id)) continue;
    adj[edge.a].push(edge.b);
    adj[edge.b].push(edge.a);
  }
  const visited = new Array<boolean>(towerCount).fill(false);
  const order: number[] = [];
  const queue: number[] = [seedA, seedB];
  visited[seedA] = true;
  visited[seedB] = true;

  for (let head = 0; head < queue.length; head++) {
    const node = queue[head];
    order.push(node);
    for (const next of adj[node]) {
      if (!visited[next]) {
        visited[next] = true;
        queue.push(next);
      }
    }
  }
  return order;
}

function cloneSnapshot(state: LanternSnapshot): LanternSnapshot {
  return {
    parent: [...state.parent],
    size: [...state.size],
    builtEdgeIds: [...state.builtEdgeIds],
    linksUsed: state.linksUsed,
    redundantAttempts: state.redundantAttempts,
    phase: state.phase,
    tone: state.tone,
    message: state.message,
    lastUnion: state.lastUnion ? { ...state.lastUnion } : null,
    litWave: [...state.litWave],
    selectedTowerId: state.selectedTowerId,
    focusedEdgeId: state.focusedEdgeId,
    highlightedPath: [...state.highlightedPath],
    highlightedEdgeIds: [...state.highlightedEdgeIds],
  };
}

export function guidedNextEdgeId(state: LanternState): string | null {
  const level = LEVELS[state.levelIndex];
  if (!level.guidedMoves) return null;
  const builtSet = new Set(state.builtEdgeIds);
  return level.guidedMoves.find((id) => !builtSet.has(id)) ?? null;
}

export function startLevel(levelIndex = 0): LanternState {
  const safeIndex = ((levelIndex % LEVELS.length) + LEVELS.length) % LEVELS.length;
  const level = LEVELS[safeIndex];
  const n = level.towers.length;
  const firstGuided = level.guidedMoves?.[0];
  const firstGuidedEdge = firstGuided
    ? level.edges.find((edge) => edge.id === firstGuided)
    : undefined;
  const initialMessage = firstGuidedEdge
    ? `Step 1 of 3: Link ${level.towers[firstGuidedEdge.a].name} and ${level.towers[firstGuidedEdge.b].name} to light the first lantern pair.`
    : `Untimed puzzle: connect all ${n} lantern towers using at most ${level.linkBudget} links.`;

  return {
    levelIndex: safeIndex,
    parent: Array.from({ length: n }, (_, i) => i),
    size: new Array<number>(n).fill(1),
    builtEdgeIds: [],
    linksUsed: 0,
    redundantAttempts: 0,
    phase: "playing",
    tone: "neutral",
    message: initialMessage,
    lastUnion: null,
    litWave: [],
    selectedTowerId: null,
    focusedEdgeId: level.edges[0]?.id ?? null,
    highlightedPath: [],
    highlightedEdgeIds: [],
    undoStack: [],
  };
}

export function createGame(): LanternState {
  return startLevel(0);
}

export function applyLink(state: LanternState, edgeId: string): LanternState {
  const level = LEVELS[state.levelIndex];
  if (state.phase === "won") return state;
  const edge = level.edges.find((item) => item.id === edgeId);
  if (!edge) return state;
  if (state.builtEdgeIds.includes(edgeId)) {
    return {
      ...state,
      selectedTowerId: null,
      focusedEdgeId: edgeId,
      tone: "neutral",
      message: `${level.towers[edge.a].name}–${level.towers[edge.b].name} is already powered.`,
    };
  }

  const rootA = findRoot(state.parent, edge.a);
  const rootB = findRoot(state.parent, edge.b);
  const towerA = level.towers[edge.a].name;
  const towerB = level.towers[edge.b].name;

  if (rootA === rootB) {
    const path = findConnectedPath(
      level.towers.length,
      state.builtEdgeIds,
      level.edges,
      edge.a,
      edge.b,
    );
    const pathEdgeIds: string[] = [];
    for (let i = 0; i < path.length - 1; i++) {
      const link = edgeBetween(level, path[i], path[i + 1]);
      if (link) pathEdgeIds.push(link.id);
    }
    const pathNames = path.map((id) => level.towers[id].name).join(" → ");
    return {
      ...state,
      redundantAttempts: state.redundantAttempts + 1,
      selectedTowerId: null,
      focusedEdgeId: edgeId,
      highlightedPath: path,
      highlightedEdgeIds: pathEdgeIds,
      litWave: [],
      lastUnion: null,
      tone: "warn",
      message: `Already linked — ${towerA} and ${towerB} share root ${level.towers[rootA].name} via ${pathNames}. Board and link budget (${state.linksUsed}/${level.linkBudget}) left intact.`,
    };
  }

  if (state.linksUsed >= level.linkBudget) {
    return {
      ...state,
      selectedTowerId: null,
      tone: "warn",
      message: `Link budget (${level.linkBudget}/${level.linkBudget}) reached. Undo or restart to try another spanning tree.`,
    };
  }

  const previous = cloneSnapshot(state);
  const parent = [...state.parent];
  const size = [...state.size];

  // Union by size; equal-size trees attach to the smaller tower ID deterministically.
  const keepA = size[rootA] > size[rootB] || (size[rootA] === size[rootB] && rootA <= rootB);
  const survivingRoot = keepA ? rootA : rootB;
  const attachedRoot = keepA ? rootB : rootA;
  const survivingSizeBefore = size[survivingRoot];
  const attachedSizeBefore = size[attachedRoot];

  parent[attachedRoot] = survivingRoot;
  size[survivingRoot] = survivingSizeBefore + attachedSizeBefore;

  const builtEdgeIds = [...state.builtEdgeIds, edgeId];
  const linksUsed = state.linksUsed + 1;
  const remaining = countComponents(parent);
  const won = remaining === 1 && linksUsed <= level.linkBudget;
  const litWave = buildWaveFromBridge(
    level.towers.length,
    builtEdgeIds,
    level.edges,
    edge.a,
    edge.b,
  );

  const unionSummary: UnionSummary = {
    edgeId,
    a: edge.a,
    b: edge.b,
    rootA,
    rootB,
    survivingRoot,
    attachedRoot,
    survivingSizeBefore,
    attachedSizeBefore,
    newSize: size[survivingRoot],
  };

  let message: string;
  if (won) {
    message = `Village illuminated! ${level.towers.length} towers united under root ${level.towers[survivingRoot].name} using ${linksUsed}/${level.linkBudget} links.`;
  } else {
    const nextGuidedId = level.guidedMoves?.find((id) => !builtEdgeIds.includes(id));
    const nextGuided = nextGuidedId ? level.edges.find((e) => e.id === nextGuidedId) : undefined;
    const baseText = `Linked ${towerA}–${towerB}: merged ${level.towers[attachedRoot].name} (size ${attachedSizeBefore}) into ${level.towers[survivingRoot].name} (size ${survivingSizeBefore}) -> size ${size[survivingRoot]}.`;
    message = nextGuided
      ? `${baseText} Next: link ${level.towers[nextGuided.a].name}–${level.towers[nextGuided.b].name}.`
      : `${baseText} ${remaining} ${remaining === 1 ? "group" : "groups"} remaining.`;
  }

  return {
    ...state,
    parent,
    size,
    builtEdgeIds,
    linksUsed,
    phase: won ? "won" : "playing",
    tone: won ? "win" : "good",
    message,
    lastUnion: unionSummary,
    litWave,
    selectedTowerId: null,
    focusedEdgeId: edgeId,
    highlightedPath: [],
    highlightedEdgeIds: [],
    undoStack: [...state.undoStack, previous],
  };
}

export function selectTower(state: LanternState, towerId: number): LanternState {
  const level = LEVELS[state.levelIndex];
  if (state.phase === "won") return state;
  if (towerId < 0 || towerId >= level.towers.length) return state;

  if (state.selectedTowerId === null) {
    return {
      ...state,
      selectedTowerId: towerId,
      highlightedPath: [],
      highlightedEdgeIds: [],
      tone: "neutral",
      message: `Selected ${level.towers[towerId].name}. Choose a connected neighbor tower to lay a lantern link.`,
    };
  }

  if (state.selectedTowerId === towerId) {
    return {
      ...state,
      selectedTowerId: null,
      tone: "neutral",
      message: `Deselected ${level.towers[towerId].name}.`,
    };
  }

  const edge = edgeBetween(level, state.selectedTowerId, towerId);
  if (!edge) {
    return {
      ...state,
      selectedTowerId: towerId,
      tone: "warn",
      message: `No direct lantern span between ${level.towers[state.selectedTowerId].name} and ${level.towers[towerId].name}. Selected ${level.towers[towerId].name} instead.`,
    };
  }

  return applyLink(state, edge.id);
}

export function undoMove(state: LanternState): LanternState {
  if (state.undoStack.length === 0) return state;
  const previous = state.undoStack[state.undoStack.length - 1];
  return {
    ...cloneSnapshot(previous),
    levelIndex: state.levelIndex,
    undoStack: state.undoStack.slice(0, -1),
    tone: "neutral",
    message: "Undid last merge. DSU roots and link budget restored.",
    highlightedPath: [],
    highlightedEdgeIds: [],
    litWave: [],
  };
}

export function restartLevel(state: LanternState): LanternState {
  return startLevel(state.levelIndex);
}

export function nextLevel(state: LanternState): LanternState {
  return startLevel(state.levelIndex + 1);
}
