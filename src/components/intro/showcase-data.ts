export interface ShowcaseScene {
  id: "welcome" | "dashboard" | "topics" | "lab" | "tools" | "extras" | "launch";
  label: string;
  caption: string;
  /** Auto-advance duration in ms when playing in standard motion (0 = holds on scene). */
  durationMs: number;
}

export const SHOWCASE_SCENES: readonly ShowcaseScene[] = [
  {
    id: "welcome",
    label: "Workspace",
    caption:
      "A quick look around DSA Studio — sidebar navigation, Dashboard, Topics, Study tools, and Lab.",
    durationMs: 6000,
  },
  {
    id: "dashboard",
    label: "Dashboard",
    caption:
      "Track your weekly goal, difficulty split, reviews due, and jump straight into your next problem.",
    durationMs: 7000,
  },
  {
    id: "topics",
    label: "Topics",
    caption:
      "Browse structured Topic Tracks and drill into level-by-level problem lists with quick actions.",
    durationMs: 6500,
  },
  {
    id: "lab",
    label: "Lab",
    caption:
      "Explore algorithms in the Visualization Lab with 2D, 3D, and 3D + time playback controls.",
    durationMs: 7000,
  },
  {
    id: "tools",
    label: "Study Tools",
    caption:
      "Build focused Study Sessions, review with spaced repetition, and keep notes, boards, and bookmarks.",
    durationMs: 7000,
  },
  {
    id: "extras",
    label: "Extras",
    caption:
      "Switch themes and take Arcade breaks as a guest. Sign in for custom Sheets, sharing, and sync.",
    durationMs: 6500,
  },
  {
    id: "launch",
    label: "Start",
    caption:
      "Jump straight into the workspace as a guest — or sign in later to sync across devices.",
    durationMs: 0,
  },
] as const;

export const DEMO_DASHBOARD_HIGHLIGHTS = [
  {
    id: "goal",
    label: "Weekly goal",
    value: "3 / 5",
    note: "Adjust your weekly target anytime right from the top of the Dashboard.",
  },
  {
    id: "solved",
    label: "Solved",
    value: "15",
    note: "Every checked problem updates your overall progress and difficulty breakdown.",
  },
  {
    id: "remaining",
    label: "Remaining",
    value: "820",
    note: "See how much of the catalog is still ahead across Easy, Medium, and Hard.",
  },
  {
    id: "reviews",
    label: "Reviews due",
    value: "2",
    note: "Scheduled revisions surface here automatically when they are ready to recall.",
  },
] as const;

export const DEMO_TOPIC_CARDS = [
  {
    id: "math",
    name: "Math & Number Theory",
    solved: "4 / 27",
    pct: 15,
    rows: [
      { title: "Fizz Buzz", difficulty: "Easy", platform: "LC", done: true },
      { title: "Palindrome Number", difficulty: "Easy", platform: "LC", done: true },
      { title: "Happy Number", difficulty: "Easy", platform: "LC", done: false },
    ],
  },
  {
    id: "arrays",
    name: "Arrays",
    solved: "15 / 26",
    pct: 58,
    rows: [
      { title: "Two Sum", difficulty: "Easy", platform: "LC", done: true },
      { title: "Maximum Subarray", difficulty: "Medium", platform: "LC", done: true },
      { title: "Product of Array Except Self", difficulty: "Medium", platform: "LC", done: false },
    ],
  },
  {
    id: "strings",
    name: "Strings",
    solved: "6 / 24",
    pct: 25,
    rows: [
      { title: "Valid Anagram", difficulty: "Easy", platform: "LC", done: true },
      { title: "Longest Substring", difficulty: "Medium", platform: "LC", done: false },
      { title: "Group Anagrams", difficulty: "Medium", platform: "LC", done: false },
    ],
  },
  {
    id: "graphs",
    name: "Graphs — BFS & DFS",
    solved: "3 / 31",
    pct: 10,
    rows: [
      { title: "Number of Islands", difficulty: "Medium", platform: "LC", done: true },
      { title: "Flood Fill", difficulty: "Easy", platform: "LC", done: false },
      { title: "Rotten Oranges", difficulty: "Medium", platform: "LC", done: false },
    ],
  },
] as const;

export const DEMO_LAB_MODES = [
  {
    id: "2d",
    label: "2D",
    summary: "Clean step-by-step board with pseudocode and walkthrough notes.",
  },
  {
    id: "3d",
    label: "3D",
    summary: "Orbitable 3D pieces you can inspect, drag, and customize.",
  },
  {
    id: "time",
    label: "3D + time",
    summary: "Compare past steps side-by-side and pin key states on the timeline.",
  },
] as const;

export const DEMO_STUDY_TOOLS = [
  {
    id: "study",
    title: "Study Sessions",
    detail: "Pick a topic, size, and mode — solve with a built-in focus timer.",
    preview: "Queue: 5 problems · Focus 25:00",
    badge: "Guest ready",
  },
  {
    id: "revision",
    title: "Revision Queue",
    detail: "Spaced repetition schedules each problem based on how recall felt.",
    preview: "Again · Hard · Good · Easy",
    badge: "Guest ready",
  },
  {
    id: "notes",
    title: "Notes & Blackboards",
    detail: "Attach rich notes and quick sketches directly to any problem.",
    preview: "Personal library + problem notes",
    badge: "Guest ready · Sync needs sign-in",
  },
  {
    id: "bookmarks",
    title: "Bookmarks & Progress",
    detail: "Pin tricky problems, view difficulty stats, and export JSON backups.",
    preview: "Bookmarks · Stats · Backup",
    badge: "Guest ready · Sync needs sign-in",
  },
] as const;

export const DEMO_THEMES = [
  { name: "Cedar Vale", color: "#34d399" },
  { name: "Copper Canyon", color: "#78d8c0" },
  { name: "Blue Hour City", color: "#81b6ec" },
  { name: "Clean Slate", color: "#818cf8" },
] as const;
