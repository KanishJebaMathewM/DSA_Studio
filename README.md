<img width="1672" height="941" alt="dsa-studio-readme-hero" src="https://github.com/user-attachments/assets/f4b16a1b-b08c-4a18-90cc-00117cff487e" />

## Authentication Setup (Optional)

DSA Studio supports GitHub authentication using Supabase. Users can continue accessing core DSA learning features without signing in.

### Environment Variables

Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Configure the following environment variables:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

### GitHub OAuth Configuration

1. Create a Supabase project.
2. Create a GitHub OAuth application.
3. Enable the GitHub authentication provider in Supabase.
4. Configure the GitHub client ID and client secret in Supabase.
5. Set the GitHub OAuth authorization callback URL:

   `https://<project-ref>.supabase.co/auth/v1/callback`

6. Configure the allowed redirect URLs in Supabase:

   - Local: `http://localhost:8080/auth/callback`
   - Local with query parameters: `http://localhost:8080/auth/callback?**`
   - Production: `https://<your-domain>/auth/callback`

   The query-compatible local entry is required because the
   authentication flow includes a dynamic `next` query parameter
   to preserve the intended destination after sign-in.

7. Set the Supabase Site URL to the appropriate application origin.

### Database Requirements

Profile initialization requires the Supabase database schema and RLS policies. See the [Database Development Guide](docs/database.md) for setup instructions.

### Security

- Never commit `.env.local` or private credentials.
- Only use the public Supabase publishable key in the frontend.
- Keep GitHub client secrets and Supabase service-role keys private.
- Authentication remains optional when Supabase is not configured.

# 🚀 DSA Studio — Data Structures & Algorithms Practice Tracker

<div align="center">

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg?style=for-the-badge)](https://www.gnu.org/licenses/agpl-3.0.html)
[![Discord](https://img.shields.io/badge/Discord-Join%20Community-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/7MhyE48Au)
[![GitHub Stars](https://img.shields.io/github/stars/KanishJebaMathewM/DSA_Studio?style=for-the-badge&logo=github&color=blue)](https://github.com/KanishJebaMathewM/DSA_Studio/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/KanishJebaMathewM/DSA_Studio?style=for-the-badge&logo=github&color=blue)](https://github.com/KanishJebaMathewM/DSA_Studio/network/members)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React%2019-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TanStack Start](https://img.shields.io/badge/TanStack%20Start-FF4154?style=for-the-badge&logo=react-query&logoColor=white)](https://tanstack.com/start)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)

**A modern, structured zero-to-hero Data Structures & Algorithms practice platform, tracker, and revision system.**

[Explore Problems](#-detailed-learning-roadmap) • [Features](#-core-features) • [Quickstart](#-getting-started) • [Contributing](#-contributing) • [Community](#-community--discussion) • [Contributors](#-contributors)

</div>

---

## 📢 Join Our Community

We have an active Discord server for discussing **DSA Studio**, sharing interview preparation strategies, collaborating on open-source projects, and helping each other grow!

<div align="center">

### 👉 **[Join the DSA Studio & Open Source Discord](https://discord.gg/7MhyE48Au)** 👈

[![Join Discord](https://img.shields.io/badge/Discord-Join%20Server-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/7MhyE48Au)

</div>

**Why join?**

- 💬 **DSA Discussions:** Ask questions, share problem solutions, and explore optimal time/space complexity approaches.
- 🤝 **Open-Source Collaboration:** Discuss issues, feature requests, and contribute to DSA Studio alongside fellow developers.
- 🚀 **Explore Other Projects:** Brainstorm, share, and collaborate on other exciting open-source initiatives and developer tools.
- 🎯 **Interview & Contest Prep:** Discuss contests on LeetCode, Codeforces, and AtCoder with a supportive peer group.

---

## 📖 Table of Contents

- [Overview & Mission](#-overview--mission)
- [System Architecture](#-system-architecture)
- [Core Features](#-core-features)
- [Detailed Learning Roadmap](#-detailed-learning-roadmap)
  - [Phase 1: Foundation Tier](#phase-1-foundation-tier)
  - [Phase 2: Intermediate Tier](#phase-2-intermediate-tier)
  - [Phase 3: Advanced Tier](#phase-3-advanced-tier)
- [Classical Algorithm Coverage](#-classical-algorithm-coverage)
- [Tech Stack](#-tech-stack)
- [Project Structure](#-project-structure)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation & Local Run](#installation--local-run)
  - [Available Scripts](#available-scripts)
- [Deployment](#-deployment)
- [Contributing](#-contributing)
- [Community & Discussion](#-community--discussion)
- [Contributors](#-contributors)
- [License](#-license)

---

## 🎯 Overview & Mission

When preparing for technical interviews or competitive programming, learners often face common hurdles:

- **Overwhelming volume:** Thousands of scattered problems without clear logical prerequisites.
- **Lack of continuity:** Jumping haphazardly between unrelated topics without solidifying core mental models.
- **Retention loss:** Forgetting solved problems due to the absence of spaced repetition and targeted revision.

**DSA Studio** solves this by providing a carefully curated, zero-to-hero learning progression across **23 foundational, intermediate, and advanced topic modules**. It unifies curated challenges from **LeetCode**, **GeeksforGeeks**, **CSES**, and **AtCoder**, paired with a persistent tracking and revision workflow.

---

## 🏗️ System Architecture

```
+-------------------------------------------------------------------------------+
|                             LEARNING PROGRESSION                              |
+-------------------------------------------------------------------------------+
|  1. FOUNDATION            |  2. INTERMEDIATE          |  3. ADVANCED          |
|  - Math & Number Theory   |  - Linked Lists           |  - Graphs (BFS/DFS)   |
|  - Arrays & Strings       |  - Stacks & Queues        |  - Dynamic Prog. (DP) |
|  - Hashing                |  - Binary Search          |  - Trie (Prefix Tree) |
|  - Two Pointers           |  - Recursion & Backtrack  |  - Bit Manipulation   |
|  - Sliding Window         |  - Trees & BST            |  - String Algorithms  |
|  - Prefix Sum & Diff Arr  |  - Heaps & Greedy         |  - Segment & Fenwick  |
|  - Sorting Algorithms     |                           |                       |
+---------------------------+---------------------------+-----------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                          MULTI-PLATFORM INTEGRATION                           |
|                                                                               |
|       [ LeetCode ]   +   [ GeeksforGeeks ]   +   [ CSES ]   +   [ AtCoder ]   |
+-------------------------------------------------------------------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                          PROGRESS & REVISION ENGINE                           |
|                                                                               |
|   [ Checklist / Solved ]   |    [ Bookmarks ]    |    [ Revision Queue ]      |
|   [ Topic Breakdown % ]    |    [ Difficulty ]   |    [ Local Persistence ]   |
+-------------------------------------------------------------------------------+
```

---

## ✨ Core Features

- **Structured 23-Topic Progression**: Progressive roadmap starting from elementary mathematics and two-pointer basics up to complex graph theory, dynamic programming, and range query trees.
- **Multi-Platform Integration**: Direct links to vetted problems on LeetCode and GeeksforGeeks, plus CSES and AtCoder challenge suites.
- **Revision Queue & Bookmarks**: Flag problems you want to revisit and work through them from a dedicated revision list. Maintain a custom list of bookmarked questions for quick reference before interview rounds.
- **Instant Search & Topic Filters**: Search problems by name, topic, or pattern from any page, then narrow each topic by difficulty, platform, and status (solved, unsolved, revision, bookmarked).
- **Local-First Privacy**: Your progress is stored only in your browser — no account or login required. The hosted site uses Vercel Web Analytics for anonymous page-view counts, and a single cookie remembers whether the sidebar is collapsed; your progress data never leaves your device.
- **Responsive & Modern UI**: Built with React 19, Tailwind CSS v4, Lucide icons, and Radix UI components with complete Dark/Light mode support.

---

## 🗺️ Detailed Learning Roadmap

The curriculum is structured into 3 comprehensive tiers:

```
Foundation (Phases 1–8)  ──►  Intermediate (Phases 9–15)  ──►  Advanced (Phases 16–23)
```

### Phase 1: Foundation Tier

```
[Math & Number Theory] ──► [Arrays & Strings] ──► [Hashing]
                                                    │
                                                    ▼
[Sorting] ◄── [Prefix Sum] ◄── [Sliding Window] ◄── [Two Pointers]
```

1. **Math & Number Theory**: Prime factorization, Greatest Common Divisor (GCD/Euclidean), Modular Exponentiation, Sieve of Eratosthenes, and digit manipulation.
2. **Arrays**: In-place rotations, Kadane's algorithm, Dutch National Flag, interval manipulation, and missing number techniques.
3. **Strings**: Palindromes, anagrams, frequency arrays, character parsing, and string transformations.
4. **Hashing**: HashMap & HashSet internals, two-sum variations, subarray sum equals K, frequency counting, and cache patterns.
5. **Two Pointers**: Opposite-end pointers, fast & slow pointer strategy (Floyd's cycle), and sorted pair/triplet discovery.
6. **Sliding Window**: Fixed and dynamic window techniques, sliding window minimum/maximum, and hashmap-based variable windows.
7. **Prefix Sum & Difference Arrays**: 1D/2D range sum queries, difference array interval updates, and subsegment matching.
8. **Sorting**: Bubble, Selection, Insertion, Merge, Quick, Heap, and Counting Sort, custom comparators, and QuickSelect.

---

### Phase 2: Intermediate Tier

```
[Linked Lists] ──► [Stack & Queue] ──► [Binary Search]
                                              │
                                              ▼
[Greedy] ◄── [Heaps / Priority Queue] ◄── [Trees & BST] ◄── [Backtracking]
```

9. **Linked Lists**: Singly, doubly, and circular linked lists, cycle detection, in-place reversal, and K-group reversal.
10. **Stack & Queue**: Monotonic stack pattern (Next Greater Element), histogram max rectangle, min stack, and circular queue design.
11. **Binary Search**: Lower/upper bound, rotated array search, search on answer space (allocating pages, painter's partition).
12. **Recursion & Backtracking**: Recursion tree tracing, subsets, permutations, combinations, N-Queens, Sudoku solver, and grid exploration.
13. **Trees & Binary Search Trees**: Pre/In/Post/Level order traversals, height & diameter, view algorithms (top, bottom, left, right), LCA, BST validation, and balanced BST operations.
14. **Heap / Priority Queue**: Min-heap and max-heap implementations, Top-K elements, Median from Data Stream (two heaps), and K-way merge.
15. **Greedy Algorithms**: Interval scheduling, activity selection, fractional knapsack, gas station tour, and exchange argument reasoning.

---

### Phase 3: Advanced Tier

```
[Graphs] ──► [Dynamic Programming] ──► [Trie (Prefix Tree)]
                                             │
                                             ▼
[Segment & Fenwick Trees] ◄── [String Algorithms] ◄── [Matrix / Bitmasking]
```

16. **Graphs (BFS, DFS, & Connectivity)**: Adjacency structures, bipartite testing, topological sort (Kahn's), cycle detection, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim & Kruskal MST, Disjoint Set Union (DSU), and Tarjan's Strongly Connected Components (SCC).
17. **Dynamic Programming (DP)**: 1D linear DP, 2D Grid DP, 0/1 Knapsack, Unbounded Knapsack, Longest Common Subsequence (LCS), Longest Increasing Subsequence (LIS), Matrix Chain Multiplication (MCM), Palindromic DP, Tree DP, Bitmask DP, and Digit DP.
18. **Trie (Prefix Tree)**: Prefix matching, autocomplete, wildcards, bitwise XOR maximum pair search.
19. **Bit Manipulation**: Bitwise operations, single number extraction, subset generation via bitmasks, counting set bits (Kernighan's), and state compression.
20. **Matrix / 2D Grid**: In-place rotations, spiral matrix, word search in grid, flood fill, and island counting.
21. **Advanced String Algorithms**: Knuth-Morris-Pratt (KMP), Z-Algorithm, Rabin-Karp rolling hash, and Manacher's algorithm.
22. **Segment Tree & Fenwick Tree (BIT)**: Point updates, range sum/min/max queries, and lazy propagation.
23. **Graphs — Node-Based**: Adjacency-list graphs built from node references — graph cloning, Disjoint Set Union, weighted shortest paths, and strongly connected components. Complements the grid-focused Graphs track.

---

## Progress Synchronization

DSA Studio supports cloud-based progress synchronization for authenticated users while preserving the existing localStorage-based experience for guests.

### Features

- Persistent completion status, bookmarks, revision flags and personal notes.
- Progress synchronization across authenticated browser sessions and devices.
- Optimistic UI updates with an offline operation queue.
- Automatic synchronization when connectivity is restored.
- Account-specific local caching.
- Idempotent mutation retries to prevent duplicate operations.
- Row Level Security (RLS) for account-level data isolation.

### Guest and Authenticated Behavior

| Feature                      | Guest              | Authenticated User                   |
| ---------------------------- | ------------------ | ------------------------------------ |
| Progress storage             | localStorage       | Supabase PostgreSQL                  |
| Offline updates              | Supported          | Supported through pending operations |
| Cross-device synchronization | Not supported      | Supported                            |
| Account-specific cache       | Not applicable     | Supported                            |
| Automatic synchronization    | Local browser only | Cloud synchronization                |

Guest progress remains under the original `dsa-sheet-progress-v1` localStorage key. Signing in does not automatically import guest progress into the authenticated account.

### Database Schema

Progress synchronization uses two additional database tables.

#### `user_progress`

Stores progress for each authenticated user and problem.

| Column          | Type        | Description                                 |
| --------------- | ----------- | ------------------------------------------- |
| user_id         | UUID        | References the authenticated user           |
| problem_id      | TEXT        | Unique problem identifier within an account |
| completed       | BOOLEAN     | Problem completion status                   |
| bookmarked      | BOOLEAN     | Bookmark status                             |
| needs_revision  | BOOLEAN     | Revision flag                               |
| notes           | TEXT        | Personal problem notes                      |
| completed_at    | TIMESTAMPTZ | Completion timestamp                        |
| last_revised_at | TIMESTAMPTZ | Last revision timestamp                     |
| created_at      | TIMESTAMPTZ | Record creation timestamp                   |
| updated_at      | TIMESTAMPTZ | Last modification timestamp                 |

The composite primary key `(user_id, problem_id)` prevents duplicate progress records for the same problem and account.

#### `user_progress_operations`

Stores operation identifiers and request hashes to support safe mutation retries.

Each operation is identified by `(user_id, operation_id)`. Replaying an already-applied operation does not repeat its database mutation.

### Synchronization Strategy

Authenticated progress changes are first recorded in an account-specific local operation queue and immediately reflected in the UI.

The synchronization engine processes pending operations sequentially and submits authenticated requests to Supabase through server functions.

The database RPC `apply_user_progress_operation` applies field-level updates and records operation identifiers within a transaction.

Successfully processed operations are acknowledged and removed from the pending queue. Failed operations remain available for subsequent retries.

Confirmed cloud progress is cached separately from pending optimistic changes.

Synchronization is triggered by:

- Initial application load.
- Progress modifications.
- Network reconnection.
- Window focus.
- Browser visibility changes.
- Periodic refresh while the application is visible.

Web Locks are used where available to coordinate synchronization between browser tabs.

### Security

- Server functions verify the authenticated session before accessing progress records.
- Row Level Security restricts progress access to the owning account.
- Expected account identifiers are validated against the authenticated user.
- Database mutations use validated field-level patches.
- Anonymous access to authenticated progress tables and the synchronization RPC is restricted.
- Account switching disposes the previous account's active repository.
- Guest data is kept separate from authenticated progress data.

### Offline Behavior

Previously confirmed progress is available from the account-specific local cache when the application is running offline.

Pending changes are retained locally and retried when connectivity returns.

If persistent browser storage is unavailable, new operations may be retained temporarily in memory. A warning is displayed because memory-only operations cannot survive a page reload.

### Local Development

Start the local Supabase environment and apply pending migrations:

```bash
npx supabase@3.5.0 start
npx supabase@3.5.0 db push --local
```

Configure the application's Supabase environment variables using the appropriate development project URL and publishable key.

Start the application:

```bash
npm install
npm run dev
```

Use the existing GitHub OAuth setup to test authenticated progress synchronization.

### Testing

Run the progress synchronization regression tests:

```bash
npx vitest run --config vitest.config.ts progress-
```

Run database tests and schema validation:

```bash
npx supabase@3.5.0 test db
npx supabase@3.5.0 db lint --schema public --level warning --fail-on warning
```

Run TypeScript verification, application tests and production build:

```bash
npx tsc --noEmit
npm run test
npm run build
```

### Current Limitations

- Cross-device synchronization uses periodic refresh rather than Supabase Realtime.
- Memory-only pending operations cannot survive browser restarts.
- Cross-tab ordering guarantees are weaker in browsers without Web Locks.
- Account-specific local caching does not provide encrypted local storage.
- Cached progress does not make the entire application available offline.
- The operation deduplication ledger currently has no automatic retention policy.
  For implementation details, see the
  [Progress Synchronization Architecture](docs/progress-sync.md).

## 🏛️ Classical Algorithm Coverage

| Category                  | Classical Algorithms Included                                                                         |
| :------------------------ | :---------------------------------------------------------------------------------------------------- |
| **Shortest Path**         | Dijkstra's Algorithm, Bellman-Ford, Floyd-Warshall                                                    |
| **Minimum Spanning Tree** | Kruskal's Algorithm, Prim's Algorithm, Disjoint Set Union (DSU)                                       |
| **Graph Traversal & SCC** | Breadth-First Search, Depth-First Search, Kahn's Topological Sort, Tarjan's SCC, Kosaraju's Algorithm |
| **String Matching**       | Knuth-Morris-Pratt (KMP), Rabin-Karp Rolling Hash, Z-Algorithm, Manacher's Algorithm                  |
| **Optimization & DP**     | Kadane's Algorithm, 0/1 Knapsack, Unbounded Knapsack, LIS, LCS, MCM, Bitmask DP                       |
| **Range Queries**         | Fenwick Tree (Binary Indexed Tree), Segment Tree with Lazy Propagation                                |

---

## 💻 Tech Stack

- **Framework**: [TanStack Start](https://tanstack.com/start) with Nitro server runtime
- **Routing**: [TanStack Router](https://tanstack.com/router) (file-based, type-safe routes)
- **Library**: [React 19](https://react.dev/)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **UI Components**: [Radix UI](https://www.radix-ui.com/) & [Lucide Icons](https://lucide.dev/)
- **Bundler & Build Tool**: [Vite](https://vitejs.dev/)

---

## 📁 Project Structure

```
DSA_Studio/
├── .github/
│   └── workflows/              # CI (typecheck, tests, build) & community bot
├── public/                     # Static assets & icons
├── src/
│   ├── components/             # Reusable UI components
│   │   ├── ui/                 # Radix-based UI building blocks (shadcn/ui)
│   │   ├── AppHeader.tsx       # Top navigation header & search bar
│   │   ├── AppShell.tsx        # Responsive shell layout
│   │   ├── AppSidebar.tsx      # Topic navigation sidebar
│   │   ├── DifficultyBadge.tsx # Easy / Medium / Hard badge
│   │   ├── EmptyState.tsx      # Placeholder for empty lists & no search results
│   │   ├── LevelAccordion.tsx  # Collapsible level with its problem table
│   │   ├── PlatformBadge.tsx   # LeetCode / GFG / CSES / AtCoder badge
│   │   ├── ProblemNotes.tsx    # Per-problem notes popover / sheet
│   │   ├── ProblemTable.tsx    # Problem rows with solve, bookmark & revision toggles
│   │   └── ProgressBar.tsx
│   ├── data/                   # Curated DSA problem catalogs
│   │   ├── problems.ts         # Main dataset & types
│   │   ├── dsa-topics.ts       # Core topic definitions
│   │   ├── remaining-topics.ts
│   │   ├── roadmap.ts          # Topic roadmap hierarchy
│   │   └── roadmap-additions.ts
│   ├── hooks/                  # Custom React hooks
│   ├── lib/                    # Contexts, stores, theme, & utilities
│   │   ├── progress-store.ts   # LocalStorage progress sync
│   │   ├── search-context.tsx  # Global search state
│   │   ├── theme.ts            # Light / dark mode
│   │   ├── error-*.ts          # Server error capture & fallback error page
│   │   └── utils.ts
│   ├── routes/                 # TanStack file-based routes
│   │   ├── README.md           # Routing conventions — read before adding routes
│   │   ├── __root.tsx          # App shell layout route
│   │   ├── index.tsx           # Dashboard
│   │   ├── practice.tsx        # Practice catalog
│   │   ├── bookmarks.tsx       # Saved problems
│   │   ├── revision.tsx        # Problems flagged for revision
│   │   ├── progress.tsx        # Analytics & completion stats
│   │   └── topics.$slug.tsx    # Individual topic view
│   ├── routeTree.gen.ts        # ⚠️ Auto-generated by TanStack Router — do not edit
│   ├── router.tsx              # Router instantiation
│   ├── server.ts               # SSR server entry (wraps requests with error handling)
│   ├── start.ts                # TanStack Start setup & server middleware
│   └── styles.css              # Global styling & Tailwind rules
├── tests/
│   └── data-safety.test.mjs    # Progress-store regression tests
├── package.json
├── tsconfig.json
└── vite.config.ts
```

---

## ⚡ Getting Started

## Database Development

DSA Studio uses Supabase PostgreSQL with version-controlled
database migrations and ownership-based Row-Level Security.

See the [Database Development Guide](docs/database.md)
for local setup, database architecture, migration instructions,
environment configuration, and security testing.

### Prerequisites

- **Node.js**: `^20.19.0 || >=22.12.0`
- **Package manager**: npm (official)

### Installation & Local Run

1. **Clone the repository:**

   ```bash
   git clone https://github.com/KanishJebaMathewM/DSA_Studio.git
   cd DSA_Studio
   ```

2. **Install dependencies:**

   ```bash
   npm ci
   ```

3. **Start the development server:**

   ```bash
   npm run dev
   ```

4. **Open in your browser:**
   Open the local URL printed in your terminal.

### Available Scripts

| Script            | Purpose                                            |
| :---------------- | :------------------------------------------------- |
| `npm run dev`     | Starts the Vite development server with hot-reload |
| `npm run build`   | Builds the client and server output for production |
| `npm run preview` | Previews the production build locally              |
| `npm test`        | Runs data-safety regression tests                  |
| `npm run lint`    | Runs ESLint across the codebase                    |
| `npm run format`  | Formats all files using Prettier                   |

**Note:** The data-safety tests require Node.js `v22.6.0` or later, or Bun, because they import TypeScript files directly.

---

## 🚀 Deployment

### Vercel Deployment

1. Import the repository into your Vercel Dashboard.
2. Configure project settings:
   - **Framework Preset**: Other / Vite
   - **Root Directory**: `./`
   - **Build Command**: `npm run build`
   - **Output Directory**: `.output/public`
3. Click **Deploy**.

---

## 🤝 Contributing

Contributions are warmly welcomed! Whether you want to add new curated problems, fix broken problem links, enhance problem descriptions, or improve the UI, here is how you can get started:

### Adding New Problems

1. **Fork the repository** on GitHub.
2. **Clone your fork** locally:
   ```bash
   git clone https://github.com/YOUR_USERNAME/DSA_Studio.git
   cd DSA_Studio
   ```
3. **Edit the problem catalogs** in `src/data/problems.ts` or `src/data/dsa-topics.ts`:
   ```typescript
   p(
     "unique-problem-slug",
     "Problem Title",
     "https://leetcode.com/problems/your-problem-slug/",
     "LeetCode", // or "GFG" / "CSES" / "AtCoder"
     "Medium", // "Easy" | "Medium" | "Hard"
   );
   ```
4. **Test your changes** locally:
   ```bash
   npm run build
   npm run lint
   ```
5. **Commit and push** to your fork:
   ```bash
   git checkout -b feat/add-topic-problems
   git commit -m "feat: add [Problem Name] to [Topic]"
   git push origin feat/add-topic-problems
   ```
6. **Open a Pull Request** to the `main` branch of `https://github.com/KanishJebaMathewM/DSA_Studio`.

> 💡 **Tip:** Have questions or want to discuss an idea before opening a PR? Join our [Discord community](https://discord.gg/7MhyE48Au) and talk directly with the maintainers and contributors!

---

## 💬 Community & Discussion

Join our growing community of developers, competitive programmers, and open-source contributors!

<div align="center">

[![Discord Banner](https://img.shields.io/badge/Discord-Connect%20on%20Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/7MhyE48Au)

</div>

- **Discord Server:** [https://discord.gg/7MhyE48Au](https://discord.gg/7MhyE48Au)
- **What we do on Discord:**
  - 💬 **DSA & Algorithm Discussion:** Clarify algorithmic intuition, discuss time/space complexity, and solve tricky edge cases together.
  - 🛠️ **Project Collaboration:** Discuss DSA Studio's roadmap, request new features, report bugs, and coordinate pull requests.
  - 🌐 **Open-Source Networking:** Share, discuss, and collaborate on other open-source projects, developer tools, and portfolios.
  - 💼 **Interview & Coding Contest Prep:** Discuss active LeetCode, Codeforces, and AtCoder contests and share technical interview experiences.
- **GitHub Discussions & Issues:** [GitHub Issues](https://github.com/KanishJebaMathewM/DSA_Studio/issues)
- **Repository:** [https://github.com/KanishJebaMathewM/DSA_Studio](https://github.com/KanishJebaMathewM/DSA_Studio)

---

## 👥 Contributors

A huge thank you to everyone contributing to DSA Studio! ❤️

[![Contributors](https://contrib.rocks/image?repo=KanishJebaMathewM/DSA_Studio&max=500)](https://github.com/KanishJebaMathewM/DSA_Studio/graphs/contributors)

---

## 📄 License

DSA Studio is licensed under the [GNU Affero General Public License v3.0 only](LICENSE) (`AGPL-3.0-only`).

Previous releases and copies distributed under the original MIT licence retain the permissions granted by the [original MIT License](LICENSE-MIT). Moving forward, newly published project releases and contributions are covered by AGPL-3.0-only.

Forking, modifying, redistributing, commercial use and network deployment are permitted subject to the licence terms. If you modify DSA Studio and make the modified version available to users through a network service, Section 13 requires you to provide the Corresponding Source of your modified version to those users through a standard, accessible mechanism.

For deployed modified versions, configure `VITE_SOURCE_URL` to a public location containing the exact Corresponding Source offered by that deployment. The application otherwise links to this repository as the source for the unmodified project.

The licence does not require contributors to submit improvements back to this repository. Contributors retain copyright in their contributions unless they enter a separate agreement otherwise. Third-party dependencies and copied components remain subject to their own licences and notices.
