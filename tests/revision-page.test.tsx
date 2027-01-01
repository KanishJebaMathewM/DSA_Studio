import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { STORAGE_KEY, progressRepo } from "@/lib/progress-store";

const searchState = vi.hoisted(() => ({
  query: "",
  routeSearch: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
  setQuery: vi.fn((next: string) => {
    searchState.query = next;
    searchState.listeners.forEach((fn) => fn());
  }),
  navigate: vi.fn(({ search }: { search: unknown }) => {
    searchState.routeSearch =
      typeof search === "function"
        ? (search as (prev: Record<string, unknown>) => Record<string, unknown>)(
            searchState.routeSearch,
          )
        : (search as Record<string, unknown>);
    searchState.listeners.forEach((fn) => fn());
    return Promise.resolve();
  }),
}));

vi.mock("@tanstack/react-router", async () => {
  const React = await import("react");
  return {
    ClientOnly: ({ children }: { children: ReactNode }) => <>{children}</>,
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: ReactNode;
      to: string;
      [k: string]: unknown;
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
    createFileRoute: () => (config: Record<string, unknown>) => ({
      ...config,
      useSearch: ({ select }: { select?: (s: Record<string, unknown>) => unknown }) => {
        const [, setTick] = React.useState(0);
        React.useEffect(() => {
          const listener = () => setTick((t) => t + 1);
          searchState.listeners.add(listener);
          return () => {
            searchState.listeners.delete(listener);
          };
        }, []);
        return select ? select(searchState.routeSearch) : searchState.routeSearch;
      },
      useNavigate: () => searchState.navigate,
    }),
  };
});

vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/lib/search-context", async () => {
  const React = await import("react");
  return {
    useGlobalSearch: () => {
      const [, setTick] = React.useState(0);
      React.useEffect(() => {
        const listener = () => setTick((t) => t + 1);
        searchState.listeners.add(listener);
        return () => {
          searchState.listeners.delete(listener);
        };
      }, []);
      return { query: searchState.query, setQuery: searchState.setQuery };
    },
  };
});

vi.mock("@/lib/visualizations/registry", () => ({
  getVisualizationForProblem: () => undefined,
}));

vi.mock("@/data/problems", () => {
  const problems = {
    "p-overdue": {
      id: "p-overdue",
      title: "Overdue Graph Problem",
      difficulty: "Medium",
      platform: "LeetCode",
      url: "https://leetcode.com/problems/overdue-graph/",
    },
    "p-today": {
      id: "p-today",
      title: "Due Today DP Problem",
      difficulty: "Hard",
      platform: "LeetCode",
      url: "https://leetcode.com/problems/today-dp/",
    },
    "p-legacy": {
      id: "p-legacy",
      title: "Legacy Flagged Array",
      difficulty: "Easy",
      platform: "LeetCode",
      url: "https://leetcode.com/problems/legacy-array/",
    },
    "p-upcoming": {
      id: "p-upcoming",
      title: "Upcoming Tree Problem",
      difficulty: "Medium",
      platform: "LeetCode",
      url: "https://leetcode.com/problems/upcoming-tree/",
    },
  };

  return {
    TOPICS: [
      { slug: "graphs", name: "Graphs" },
      { slug: "dp", name: "Dynamic Programming" },
      { slug: "arrays", name: "Arrays" },
      { slug: "trees", name: "Trees" },
    ],
    PROBLEM_MAP: problems,
    ALL_PLACEMENTS: [
      {
        problemId: "p-overdue",
        topicSlug: "graphs",
        topicName: "Graphs",
        levelTitle: "Level 1",
      },
      {
        problemId: "p-today",
        topicSlug: "dp",
        topicName: "Dynamic Programming",
        levelTitle: "Level 2",
      },
      {
        problemId: "p-legacy",
        topicSlug: "arrays",
        topicName: "Arrays",
        levelTitle: "Level 1",
      },
      {
        problemId: "p-upcoming",
        topicSlug: "trees",
        topicName: "Trees",
        levelTitle: "Level 1",
      },
    ],
  };
});

import { Route as RevisionRoute } from "@/routes/revision";

const RevisionPage = (RevisionRoute as unknown as { component: () => ReactNode }).component;

function seedStorage(data: Record<string, unknown>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 23, 10, 0, 0)); // 2026-12-23 local
  localStorage.clear();
  progressRepo.resetAll();
  searchState.query = "";
  searchState.routeSearch = {};
  searchState.listeners.clear();
  searchState.setQuery.mockClear();
  if (!HTMLElement.prototype.scrollIntoView) {
    HTMLElement.prototype.scrollIntoView = () => {};
  }
  if (!HTMLElement.prototype.hasPointerCapture) {
    HTMLElement.prototype.hasPointerCapture = () => false;
  }
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("RevisionPage queue groups and rating preview", () => {
  it("partitions overdue, due today (including unscheduled), and upcoming into mutually exclusive sections", () => {
    seedStorage({
      "p-overdue": { needsRevision: true, nextReviewAt: "2026-12-21", interval: 2 },
      "p-today": { needsRevision: true, nextReviewAt: "2026-12-23", interval: 3 },
      "p-legacy": { needsRevision: true, nextReviewAt: null },
      "p-upcoming": { needsRevision: true, nextReviewAt: "2026-12-26", interval: 4 },
    });

    render(<RevisionPage />);

    const overdue = screen.getByRole("region", { name: /Overdue \(1\)/i });
    const dueToday = screen.getByRole("region", { name: /Due today \(2\)/i });
    const upcoming = screen.getByRole("region", { name: /Upcoming \(1\)/i });

    expect(within(overdue).getAllByText("Overdue Graph Problem").length).toBeGreaterThan(0);
    expect(within(overdue).queryByText("Due Today DP Problem")).toBeNull();

    expect(within(dueToday).getAllByText("Due Today DP Problem").length).toBeGreaterThan(0);
    expect(within(dueToday).getAllByText("Legacy Flagged Array").length).toBeGreaterThan(0);
    expect(within(dueToday).queryByText("Upcoming Tree Problem")).toBeNull();

    expect(within(upcoming).getAllByText("Upcoming Tree Problem").length).toBeGreaterThan(0);
  });

  it("shows empty queue state when no problems are flagged", () => {
    render(<RevisionPage />);
    expect(screen.getByText("No revision problems")).toBeTruthy();
  });

  it("shows caught-up message when only upcoming items exist", () => {
    seedStorage({
      "p-upcoming": { needsRevision: true, nextReviewAt: "2026-12-26", interval: 4 },
    });

    render(<RevisionPage />);

    expect(
      screen.getByText("You're caught up for today! Upcoming scheduled reviews are listed below."),
    ).toBeTruthy();
    expect(screen.getByRole("region", { name: /Upcoming \(1\)/i })).toBeTruthy();
  });

  it("filters across all three groups and supports group-by-topic view", () => {
    seedStorage({
      "p-overdue": { needsRevision: true, nextReviewAt: "2026-12-21" },
      "p-today": { needsRevision: true, nextReviewAt: "2026-12-23" },
      "p-upcoming": { needsRevision: true, nextReviewAt: "2026-12-26" },
    });

    render(<RevisionPage />);

    // Group by topic across sections
    fireEvent.click(screen.getByRole("combobox", { name: "View" }));
    fireEvent.click(screen.getByRole("option", { name: "Group by topic" }));

    expect(
      within(screen.getByRole("region", { name: /Overdue \(1\)/i })).getByText("Graphs (1)"),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: /Due today \(1\)/i })).getByText(
        "Dynamic Programming (1)",
      ),
    ).toBeTruthy();
    expect(
      within(screen.getByRole("region", { name: /Upcoming \(1\)/i })).getByText("Trees (1)"),
    ).toBeTruthy();

    // Search filters all three groups
    act(() => {
      searchState.setQuery("Upcoming");
    });
    expect(screen.queryByRole("region", { name: /Overdue/i })).toBeNull();
    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();
    expect(screen.getByRole("region", { name: /Upcoming \(1\)/i })).toBeTruthy();

    // Filtered empty state when no groups match
    act(() => {
      searchState.setQuery("NonExistentProblem");
    });
    expect(screen.getByText("No revision problems match your filters")).toBeTruthy();

    // Clear filters restores all three groups, and Topic dropdown filters consistently
    fireEvent.click(screen.getByRole("button", { name: /Clear filters/i }));
    fireEvent.click(screen.getByRole("combobox", { name: "Topic" }));
    fireEvent.click(screen.getByRole("option", { name: "Graphs" }));
    expect(screen.getByRole("region", { name: /Overdue \(1\)/i })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();
    expect(screen.queryByRole("region", { name: /Upcoming/i })).toBeNull();
  });

  it("moves a rated problem to Upcoming and persists the exact previewed calendar date", () => {
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    const goodBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    })[0];
    act(() => {
      fireEvent.click(goodBtn);
    });

    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();
    const upcoming = screen.getByRole("region", { name: /Upcoming \(1\)/i });
    expect(within(upcoming).getAllByText("Legacy Flagged Array").length).toBeGreaterThan(0);

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved["p-legacy"].nextReviewAt).toBe("2026-12-26");
  });

  it("refreshes stale pre-midnight preview on first click without saving, then saves refreshed date on confirm", () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    const goodBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    })[0];

    // Advance the clock past midnight without re-rendering before clicking
    const firstClickTime = new Date(2026, 11, 24, 0, 0, 1);
    vi.setSystemTime(firstClickTime);
    act(() => {
      fireEvent.click(goodBtn);
    });

    // First stale click must NOT save; it refreshes the preview and prompts for confirmation
    const afterFirstClick = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(afterFirstClick["p-legacy"].nextReviewAt).toBeNull();
    expect(afterFirstClick["p-legacy"].lastRevisedAt).toBeUndefined();
    const refreshedBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 27 December 2026/,
    })[0];
    expect(screen.getByText(/Day changed\. Good now schedules for 27 December 2026/)).toBeTruthy();

    // Confirming the refreshed preview saves the refreshed date and click-time lastRevisedAt
    const confirmTime = new Date(2026, 11, 24, 0, 0, 5);
    vi.setSystemTime(confirmTime);
    act(() => {
      fireEvent.click(refreshedBtn);
      fireEvent.click(refreshedBtn);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved["p-legacy"].nextReviewAt).toBe("2026-12-27");
    expect(saved["p-legacy"].lastRevisedAt).toBe(confirmTime.toISOString());
  });

  it("refreshes the visible rating preview automatically when local midnight passes", () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    expect(
      within(dueToday).getAllByRole("button", { name: /Good In 3 days · 26 December 2026/ }).length,
    ).toBeGreaterThan(0);

    // Advance timers across local midnight so useReviewDay() triggers a re-render
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(
      within(dueToday).getAllByRole("button", { name: /Good In 3 days · 27 December 2026/ }).length,
    ).toBeGreaterThan(0);
  });

  it("records click-time lastRevisedAt for a delayed click within the same day", () => {
    vi.setSystemTime(new Date(2026, 11, 23, 10, 0, 0));
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    const goodBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    })[0];

    const clickTime = new Date(2026, 11, 23, 14, 30, 0);
    vi.setSystemTime(clickTime);
    act(() => {
      fireEvent.click(goodBtn);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved["p-legacy"].nextReviewAt).toBe("2026-12-26");
    expect(saved["p-legacy"].lastRevisedAt).toBe(clickTime.toISOString());
  });

  it("renders and sorts safely when localStorage contains malformed or non-string nextReviewAt values", () => {
    seedStorage({
      "p-overdue": { needsRevision: true, nextReviewAt: 12345 },
      "p-today": { needsRevision: true, nextReviewAt: true },
      "p-legacy": { needsRevision: true, nextReviewAt: {} },
      "p-upcoming": { needsRevision: true, nextReviewAt: "2026-12-26" },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(3\)/i });
    expect(within(dueToday).getAllByText("Overdue Graph Problem").length).toBeGreaterThan(0);
    expect(within(dueToday).getAllByText("Due Today DP Problem").length).toBeGreaterThan(0);
    expect(within(dueToday).getAllByText("Legacy Flagged Array").length).toBeGreaterThan(0);

    const upcoming = screen.getByRole("region", { name: /Upcoming \(1\)/i });
    expect(within(upcoming).getAllByText("Upcoming Tree Problem").length).toBeGreaterThan(0);
  });

  it("allows switching to a different rating after stale midnight rollover and saves the newly selected rating", () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59, 59));
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    const goodBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    })[0];

    vi.setSystemTime(new Date(2026, 11, 24, 0, 0, 1));
    act(() => {
      fireEvent.click(goodBtn);
    });

    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}")["p-legacy"].nextReviewAt).toBeNull();
    expect(screen.getByText(/Day changed\. Good now schedules for 27 December 2026/)).toBeTruthy();

    // User switches to Hard (2 days from Dec 24 -> Dec 26) instead of confirming Good
    const hardBtn = within(dueToday).getAllByRole("button", {
      name: /Hard In 2 days · 26 December 2026/,
    })[0];
    const confirmTime = new Date(2026, 11, 24, 0, 0, 5);
    vi.setSystemTime(confirmTime);
    act(() => {
      fireEvent.click(hardBtn);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved["p-legacy"].nextReviewAt).toBe("2026-12-26");
    expect(saved["p-legacy"].lastRevisedAt).toBe(confirmTime.toISOString());
    expect(saved["p-legacy"].interval).toBe(2);
  });

  it("supports keyboard activation via Enter and Space without duplicate saves", () => {
    seedStorage({
      "p-legacy": { needsRevision: true, nextReviewAt: null },
    });

    render(<RevisionPage />);

    const dueToday = screen.getByRole("region", { name: /Due today \(1\)/i });
    const goodBtn = within(dueToday).getAllByRole("button", {
      name: /Good In 3 days · 26 December 2026/,
    })[0] as HTMLButtonElement;

    expect(goodBtn.tagName).toBe("BUTTON");
    expect(goodBtn.type).toBe("button");
    goodBtn.focus();
    expect(document.activeElement).toBe(goodBtn);

    act(() => {
      fireEvent.keyDown(goodBtn, { key: "Enter" });
      fireEvent.click(goodBtn);
      fireEvent.keyUp(goodBtn, { key: " " });
      fireEvent.click(goodBtn);
    });

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    expect(saved["p-legacy"].nextReviewAt).toBe("2026-12-26");
    expect(saved["p-legacy"].interval).toBe(3);
  });
});
