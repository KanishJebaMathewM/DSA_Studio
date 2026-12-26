import { rateRevision, type Rating } from "@/lib/revision-schedule";

export interface IntroSceneMeta {
  id: string;
  step: string;
  label: string;
  caption: string;
  durationMs: number;
}

export const INTRO_SCENES: readonly IntroSceneMeta[] = [
  {
    id: "workspace",
    step: "01",
    label: "WORKSPACE",
    caption:
      "A quick launch tour following one demo problem — from scattered nodes into your complete DSA Studio workspace.",
    durationMs: 6500,
  },
  {
    id: "lab",
    step: "02",
    label: "LAB",
    caption:
      "Step through Shortest Route to Harbor in the Visualization Lab and toggle between 2D, 3D, and 3D + time views.",
    durationMs: 7500,
  },
  {
    id: "library",
    step: "03",
    label: "LIBRARY",
    caption:
      "Carry the same problem into structured Topic Tracks and the Problem Library with difficulty, status, and quick actions.",
    durationMs: 6500,
  },
  {
    id: "whiteboard",
    step: "04",
    label: "WHITEBOARD",
    caption:
      "Sketch annotations and shortcut notes right on the problem before you write code. Guest ready locally; sync needs sign-in.",
    durationMs: 6500,
  },
  {
    id: "study",
    step: "05",
    label: "STUDY & REVISION",
    caption:
      "Solve inside a focused Study Session, watch progress update, and rate recall to schedule the next SM-2 review.",
    durationMs: 7500,
  },
  {
    id: "extras",
    step: "06",
    label: "EXTRAS",
    caption:
      "Keep notes, bookmarks, themes, and Arcade breaks as a guest. Sign in for custom Sheets, sharing, Studio Cards, and sync.",
    durationMs: 7000,
  },
  {
    id: "start",
    step: "07",
    label: "START",
    caption:
      "Jump straight into the workspace as a guest — or sign in anytime to sync across devices and share custom Sheets.",
    durationMs: 9000,
  },
] as const;

export const DEMO_PROBLEM = {
  id: "demo-shortest-route-harbor",
  title: "Shortest Route to Harbor",
  topic: "Graphs — Shortest Path",
  level: "Level 2 · Weighted Relaxation",
  difficulty: "Medium" as const,
  platform: "Demo" as const,
  noteSnippet: "Relax B→A (2 + 1 = 3) before committing A→H (3 + 3 = 6).",
};

export interface DemoNode {
  id: string;
  label: string;
  x: number;
  y: number;
  scatterX: number;
  scatterY: number;
  scatterRotate: number;
}

export interface DemoEdge {
  from: string;
  to: string;
  weight: number;
  labelX: number;
  labelY: number;
  onShortestPath: boolean;
}

export const DEMO_NODES: readonly DemoNode[] = [
  { id: "S", label: "S", x: 96, y: 120, scatterX: -48, scatterY: -36, scatterRotate: -18 },
  { id: "A", label: "A", x: 268, y: 58, scatterX: 28, scatterY: -42, scatterRotate: 14 },
  { id: "B", label: "B", x: 268, y: 184, scatterX: -22, scatterY: 38, scatterRotate: -12 },
  { id: "H", label: "H", x: 444, y: 120, scatterX: 52, scatterY: 28, scatterRotate: 20 },
];

export const DEMO_EDGES: readonly DemoEdge[] = [
  { from: "S", to: "A", weight: 4, labelX: 176, labelY: 74, onShortestPath: false },
  { from: "S", to: "B", weight: 2, labelX: 176, labelY: 168, onShortestPath: true },
  { from: "B", to: "A", weight: 1, labelX: 284, labelY: 120, onShortestPath: true },
  { from: "B", to: "H", weight: 7, labelX: 360, labelY: 168, onShortestPath: false },
  { from: "A", to: "H", weight: 3, labelX: 360, labelY: 74, onShortestPath: true },
];

export interface TraceFrame {
  id: string;
  title: string;
  summary: string;
  frontier: string;
  activeNode: string;
  settled: readonly string[];
  activeEdges: readonly string[];
  bestEdges: readonly string[];
  distances: Record<string, string>;
}

// Edges: S-A (4), S-B (2), B-A (1), B-H (7), A-H (3)
// Optimal route: S -> B -> A -> H (total 6)
export const DEMO_TRACE_FRAMES: readonly TraceFrame[] = [
  {
    id: "init",
    title: "Initialize distances",
    summary: "Start at source S with cost 0. Every other node begins at infinity.",
    frontier: "{ S: 0 }",
    activeNode: "S",
    settled: [],
    activeEdges: [],
    bestEdges: [],
    distances: { S: "0", A: "∞", B: "∞", H: "∞" },
  },
  {
    id: "relax-s",
    title: "Relax edges from S",
    summary: "Settle S(0). Discover A(4) and B(2); B is closest in the min-heap.",
    frontier: "{ B: 2, A: 4 }",
    activeNode: "S",
    settled: ["S"],
    activeEdges: ["S-A", "S-B"],
    bestEdges: ["S-B"],
    distances: { S: "0", A: "4", B: "2", H: "∞" },
  },
  {
    id: "relax-b",
    title: "Improve A through B",
    summary: "Settle B(2). Going S→B→A costs 2 + 1 = 3, beating 4. Reach H at 9.",
    frontier: "{ A: 3, H: 9 }",
    activeNode: "B",
    settled: ["S", "B"],
    activeEdges: ["B-A", "B-H"],
    bestEdges: ["S-B", "B-A"],
    distances: { S: "0", A: "3", B: "2", H: "9" },
  },
  {
    id: "relax-a",
    title: "Discover shorter path to H",
    summary: "Settle A(3). Relax A→H for 3 + 3 = 6, replacing the old cost of 9.",
    frontier: "{ H: 6 }",
    activeNode: "A",
    settled: ["S", "B", "A"],
    activeEdges: ["A-H"],
    bestEdges: ["S-B", "B-A", "A-H"],
    distances: { S: "0", A: "3", B: "2", H: "6" },
  },
  {
    id: "done",
    title: "Settle Harbor H",
    summary: "Shortest route confirmed: S → B → A → H with total cost 6.",
    frontier: "{ }",
    activeNode: "H",
    settled: ["S", "B", "A", "H"],
    activeEdges: [],
    bestEdges: ["S-B", "B-A", "A-H"],
    distances: { S: "0", A: "3", B: "2", H: "6" },
  },
];

export type LabViewMode = "2D" | "3D" | "3D + time";

export const LAB_VIEW_DESCRIPTIONS: Record<LabViewMode, string> = {
  "2D": "2D: Crisp graph diagram with live frontier distances and edge weights.",
  "3D": "3D: Elevated node planes you can inspect by depth as Dijkstra settles each vertex.",
  "3D + time": "3D + time: Compare earlier tentative distances against the settled shortcut.",
};

export interface DemoTrackRow {
  title: string;
  difficulty: "Easy" | "Medium" | "Hard";
  solved: boolean;
  highlighted?: boolean;
  bookmarked?: boolean;
  hasNote?: boolean;
  hasLab?: boolean;
}

export interface DemoTopicTrack {
  id: string;
  name: string;
  solved: number;
  total: number;
  subtitle: string;
  rows: readonly DemoTrackRow[];
}

export const DEMO_TOPIC_TRACKS: readonly DemoTopicTrack[] = [
  {
    id: "graphs",
    name: "Graphs — Shortest Path",
    solved: 4,
    total: 12,
    subtitle: "Weighted traversal & Dijkstra",
    rows: [
      {
        title: DEMO_PROBLEM.title,
        difficulty: "Medium",
        solved: false,
        highlighted: true,
        bookmarked: true,
        hasNote: true,
        hasLab: true,
      },
      { title: "Island Ferry Grid", difficulty: "Easy", solved: true, hasLab: true },
      { title: "Bridge Signal Check", difficulty: "Hard", solved: false, hasNote: true },
    ],
  },
  {
    id: "arrays",
    name: "Arrays & Two Pointers",
    solved: 15,
    total: 26,
    subtitle: "Pairs, partitions & windows",
    rows: [
      { title: "Pair Sum Window", difficulty: "Easy", solved: true, hasNote: true },
      { title: "Rain Basin Levels", difficulty: "Hard", solved: false, hasLab: true },
      { title: "Zero Shift Scan", difficulty: "Easy", solved: true },
    ],
  },
  {
    id: "search",
    name: "Binary Search",
    solved: 7,
    total: 18,
    subtitle: "Sorted ranges & search on answer",
    rows: [
      { title: "Beacon Capacity Cutoff", difficulty: "Medium", solved: true, hasLab: true },
      { title: "Rotated Dock Lookup", difficulty: "Medium", solved: false, bookmarked: true },
      { title: "Peak Signal Index", difficulty: "Easy", solved: true },
    ],
  },
  {
    id: "dp",
    name: "Dynamic Programming",
    solved: 3,
    total: 24,
    subtitle: "States, transitions & memoization",
    rows: [
      { title: "Relay Hop Budget", difficulty: "Medium", solved: false, hasNote: true },
      { title: "Coin Change Ledger", difficulty: "Medium", solved: true },
      { title: "Staircase Stride", difficulty: "Easy", solved: true },
    ],
  },
];

export const DEMO_BASE_STATS = {
  solvedBefore: 14,
  total: 42,
  weeklyBefore: 2,
  weeklyTarget: 5,
  mediumBefore: 5,
  mediumTotal: 18,
  reviewsDue: 2,
};

export const DEMO_RATING_PREVIEWS: ReadonlyArray<{
  rating: Rating;
  interval: number;
  easeFactor: number;
  hint: string;
}> = (["Again", "Hard", "Good", "Easy"] as const).map((rating) => {
  const scheduled = rateRevision({ interval: 1, easeFactor: 2.5 }, rating);
  const hints: Record<Rating, string> = {
    Again: "Retry tomorrow",
    Hard: "Keep close",
    Good: "Steady spacing",
    Easy: "Jump ahead",
  };
  return {
    rating,
    interval: scheduled.interval,
    easeFactor: scheduled.easeFactor,
    hint: hints[rating],
  };
});

export const DEMO_THEMES = [
  { name: "Cedar Vale", color: "#34d399" },
  { name: "Copper Canyon", color: "#2dd4bf" },
  { name: "Blue Hour City", color: "#81b6ec" },
  { name: "Clean Slate", color: "#818cf8" },
] as const;

export const DEMO_ARCADE_GAMES = [
  { name: "Pocket Earth", color: "#87deff" },
  { name: "Bubble Bloom", color: "#80f2e0" },
  { name: "Neon Rush", color: "#ffa4c9" },
  { name: "Sky Stack", color: "#ffcf8b" },
  { name: "2048", color: "#fbbf24" },
  { name: "Heap Harbor", color: "#5eead4" },
] as const;
