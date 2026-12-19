import { useState, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const searchState = vi.hoisted(() => ({
  query: "",
  setQuery: vi.fn((next: string) => {
    searchState.query = next;
  }),
  routeSearch: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => () => ({
    useSearch: ({ select }: { select?: (s: Record<string, unknown>) => unknown } = {}) => {
      const [, forceUpdate] = useState(0);
      if (!searchState.listeners.size) {
        // subscribed via useNavigate below
      }
      void forceUpdate;
      return select ? select(searchState.routeSearch) : searchState.routeSearch;
    },
    useNavigate: () => {
      const [, setTick] = useState(0);
      const notify = () => setTick((n) => n + 1);
      searchState.listeners.add(notify);
      return async ({
        search,
      }: {
        search:
          Record<string, unknown> | ((prev: Record<string, unknown>) => Record<string, unknown>);
      }) => {
        searchState.routeSearch =
          typeof search === "function" ? search(searchState.routeSearch) : search;
        searchState.listeners.forEach((fn) => fn());
      };
    },
  }),
  ClientOnly: ({ children }: { children: ReactNode }) => <>{children}</>,
  Link: ({ children, to, ...props }: { children: ReactNode; to?: string }) => (
    <a href={to ?? "#"} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@/lib/search-context", () => ({
  useGlobalSearch: () => ({
    query: searchState.query,
    setQuery: searchState.setQuery,
  }),
}));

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

import { RevisionPage } from "../src/routes/revision";
import { getEntry, progressRepo } from "../src/lib/progress-store";

const STORAGE_KEY = "dsa-sheet-progress-v1";

function seedStorage(data: Record<string, unknown>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 15, 10, 0, 0)); // 2026-10-15 local
  localStorage.clear();
  progressRepo.resetAll();
  searchState.query = "";
  searchState.routeSearch = {};
  searchState.listeners.clear();
  searchState.setQuery.mockClear();
  Object.defineProperty(navigator, "locks", { value: undefined, configurable: true });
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

describe("RevisionPage due-today queue", () => {
  it("partitions overdue, due today (including legacy), and upcoming sections", () => {
    seedStorage({
      "p-overdue": {
        completed: true,
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-12",
          intervalDays: 2,
          repetitions: 1,
          lastRating: "got_it",
        },
      },
      "p-today": {
        completed: false,
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-15",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
      "p-legacy": {
        completed: true,
        needsRevision: true,
        notes: "Legacy note",
      },
      "p-upcoming": {
        completed: true,
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-18",
          intervalDays: 6,
          repetitions: 2,
          lastRating: "got_it",
        },
      },
    });

    render(<RevisionPage />);

    const overdueSection = screen.getByRole("region", { name: /Overdue \(1\)/i });
    const dueTodaySection = screen.getByRole("region", { name: /Due today \(2\)/i });
    const upcomingSection = screen.getByRole("region", { name: /Upcoming \(1\)/i });

    expect(within(overdueSection).getAllByText("Overdue Graph Problem").length).toBeGreaterThan(0);
    expect(within(overdueSection).getAllByText("Was due 2026-10-12").length).toBeGreaterThan(0);

    expect(within(dueTodaySection).getAllByText("Due Today DP Problem").length).toBeGreaterThan(0);
    expect(within(dueTodaySection).getAllByText("Legacy Flagged Array").length).toBeGreaterThan(0);

    expect(within(upcomingSection).getAllByText("Upcoming Tree Problem").length).toBeGreaterThan(0);
    expect(within(upcomingSection).getAllByText("Due 2026-10-18 • 6 days").length).toBeGreaterThan(
      0,
    );
    // Upcoming items should not show review rating buttons
    expect(within(upcomingSection).queryByRole("button", { name: /Got it/i })).toBeNull();
  });

  it("shows proposed next review date for Again, Hard, and Got it and cancels without saving", () => {
    seedStorage({
      "p-legacy": {
        completed: true,
        completedAt: "2026-10-01T08:00:00Z",
        bookmarked: true,
        notes: "Keep this note",
        needsRevision: true,
      },
    });

    render(<RevisionPage />);

    // Again -> Today (2026-10-15)
    fireEvent.click(screen.getAllByRole("button", { name: /Again/i })[0]);
    let dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Again")).toBeTruthy();
    expect(within(dialog).getByText("2026-10-15")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // Hard -> +1 day (2026-10-16)
    fireEvent.click(screen.getAllByRole("button", { name: /Hard/i })[0]);
    dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Hard")).toBeTruthy();
    expect(within(dialog).getByText("2026-10-16")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // Got it -> +2 days (2026-10-17)
    fireEvent.click(screen.getAllByRole("button", { name: /Got it/i })[0]);
    dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Got it")).toBeTruthy();
    expect(within(dialog).getByText("2026-10-17")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // Progress must remain untouched after cancelling
    const entry = getEntry("p-legacy");
    expect(entry.revisionSchedule).toBeNull();
    expect(entry.lastRevisedAt).toBeNull();
    expect(entry.notes).toBe("Keep this note");
    expect(entry.bookmarked).toBe(true);
    expect(entry.completed).toBe(true);
  });

  it("moves problem to Upcoming after confirming Got it and preserves unrelated fields", () => {
    seedStorage({
      "p-legacy": {
        completed: true,
        completedAt: "2026-10-01T08:00:00Z",
        bookmarked: true,
        notes: "Two pointers",
        needsRevision: true,
      },
    });

    render(<RevisionPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /Got it/i })[0]);
    const dialog = screen.getByRole("alertdialog");
    act(() => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Confirm review" }));
    });

    // Now caught up today and moved to Upcoming
    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();
    const upcomingSection = screen.getByRole("region", { name: /Upcoming \(1\)/i });
    expect(within(upcomingSection).getAllByText("Legacy Flagged Array").length).toBeGreaterThan(0);

    const updated = getEntry("p-legacy");
    expect(updated.needsRevision).toBe(true);
    expect(updated.revisionSchedule).toEqual({
      dueDate: "2026-10-17",
      intervalDays: 2,
      repetitions: 1,
      lastRating: "got_it",
    });
    expect(updated.notes).toBe("Two pointers");
    expect(updated.bookmarked).toBe(true);
    expect(updated.completed).toBe(true);
    expect(updated.completedAt).toBe("2026-10-01T08:00:00Z");
  });

  it("keeps problem in Due today after confirming Again", () => {
    seedStorage({
      "p-overdue": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-12",
          intervalDays: 2,
          repetitions: 1,
          lastRating: "got_it",
        },
      },
    });

    render(<RevisionPage />);

    fireEvent.click(screen.getAllByRole("button", { name: /Again/i })[0]);
    const dialog = screen.getByRole("alertdialog");
    act(() => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Confirm review" }));
    });

    // Moved from Overdue to Due today
    expect(screen.queryByRole("region", { name: /Overdue/i })).toBeNull();
    const dueTodaySection = screen.getByRole("region", { name: /Due today \(1\)/i });
    expect(within(dueTodaySection).getAllByText("Overdue Graph Problem").length).toBeGreaterThan(0);
    expect(getEntry("p-overdue").revisionSchedule?.repetitions).toBe(0);
  });

  it("preserves manual revision toggling, search filtering, and problem navigation links", () => {
    seedStorage({
      "p-legacy": { needsRevision: true },
      "p-today": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-15",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
    });

    searchState.query = "Legacy";
    render(<RevisionPage />);

    expect(screen.getByText(/Showing 1 of 2 revision problems \(1 due now\)/i)).toBeTruthy();
    const link = screen.getAllByRole("link", { name: "Legacy Flagged Array" })[0];
    expect(link.getAttribute("href")).toBe("https://leetcode.com/problems/legacy-array/");

    // Manual unflagging removes it from the revision queue
    const toggleBtn = screen.getAllByRole("button", {
      name: "Mark Legacy Flagged Array as needs revision",
    })[0];
    act(() => {
      fireEvent.click(toggleBtn);
    });
    expect(getEntry("p-legacy").needsRevision).toBe(false);
  });

  it("exposes accessible names for all three review buttons", () => {
    seedStorage({
      "p-legacy": { needsRevision: true },
    });

    render(<RevisionPage />);

    expect(
      screen.getAllByRole("button", { name: "Rate Legacy Flagged Array as Again" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("button", { name: "Rate Legacy Flagged Array as Hard" }).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("button", { name: "Rate Legacy Flagged Array as Got it" }).length,
    ).toBeGreaterThan(0);
  });

  it("supports Topic dropdown, Difficulty dropdown, and Group-by-topic view across all sections", () => {
    seedStorage({
      "p-overdue": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-12",
          intervalDays: 2,
          repetitions: 1,
          lastRating: "got_it",
        },
      },
      "p-today": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-15",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
      "p-upcoming": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-18",
          intervalDays: 6,
          repetitions: 2,
          lastRating: "got_it",
        },
      },
    });

    render(<RevisionPage />);

    // Switch View to Group by topic and verify topic headings in all 3 sections
    fireEvent.click(screen.getByRole("combobox", { name: "View" }));
    fireEvent.click(screen.getByRole("option", { name: "Group by topic" }));

    const overdueSection = screen.getByRole("region", { name: /Overdue \(1\)/i });
    const dueTodaySection = screen.getByRole("region", { name: /Due today \(1\)/i });
    const upcomingSection = screen.getByRole("region", { name: /Upcoming \(1\)/i });
    expect(within(overdueSection).getByRole("heading", { name: "Graphs (1)" })).toBeTruthy();
    expect(
      within(dueTodaySection).getByRole("heading", { name: "Dynamic Programming (1)" }),
    ).toBeTruthy();
    expect(within(upcomingSection).getByRole("heading", { name: "Trees (1)" })).toBeTruthy();

    // Topic dropdown filter
    fireEvent.click(screen.getByRole("combobox", { name: "Topic" }));
    fireEvent.click(screen.getByRole("option", { name: "Graphs" }));
    expect(screen.getByText(/Showing 1 of 3 revision problems \(1 due now\)/i)).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();

    // Clear filters then test Difficulty dropdown filter
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Difficulty" }));
    fireEvent.click(screen.getByRole("option", { name: "Hard" }));
    expect(screen.getByText(/Showing 1 of 3 revision problems \(1 due now\)/i)).toBeTruthy();
    expect(screen.getByRole("region", { name: /Due today \(1\)/i })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Overdue/i })).toBeNull();
  });

  it("confirms a Hard review and prevents stale state when switching problems", () => {
    seedStorage({
      "p-legacy": { needsRevision: true },
      "p-today": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-15",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
    });

    render(<RevisionPage />);

    // Open for Problem A (Due Today DP Problem) and cancel
    fireEvent.click(
      screen.getAllByRole("button", { name: "Rate Due Today DP Problem as Got it" })[0],
    );
    let dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Due Today DP Problem")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // Open Hard for Problem B (Legacy Flagged Array) and confirm
    fireEvent.click(
      screen.getAllByRole("button", { name: "Rate Legacy Flagged Array as Hard" })[0],
    );
    dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("Legacy Flagged Array")).toBeTruthy();
    expect(within(dialog).getByText("2026-10-16")).toBeTruthy();
    act(() => {
      fireEvent.click(within(dialog).getByRole("button", { name: "Confirm review" }));
    });

    // Problem A untouched, Problem B moved to Upcoming with Hard schedule
    expect(getEntry("p-today").revisionSchedule?.dueDate).toBe("2026-10-15");
    expect(getEntry("p-legacy").revisionSchedule).toEqual({
      dueDate: "2026-10-16",
      intervalDays: 1,
      repetitions: 1,
      lastRating: "hard",
    });
  });

  it("moves Upcoming item to Due today on local midnight rollover", () => {
    vi.setSystemTime(new Date(2026, 9, 15, 23, 59, 0));
    seedStorage({
      "p-upcoming": {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-10-16",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
    });

    render(<RevisionPage />);

    expect(screen.queryByRole("region", { name: /Due today/i })).toBeNull();
    expect(screen.getByRole("region", { name: /Upcoming \(1\)/i })).toBeTruthy();

    // Advance past local midnight (23:59:00 -> 00:00:01 on 2026-10-16)
    act(() => {
      vi.advanceTimersByTime(61_000);
    });

    expect(screen.queryByRole("region", { name: /Upcoming/i })).toBeNull();
    expect(screen.getByRole("region", { name: /Due today \(1\)/i })).toBeTruthy();
  });

  it("ignores rapid duplicate confirmation clicks for the same pending review", () => {
    seedStorage({
      "p-legacy": { needsRevision: true },
    });
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");

    render(<RevisionPage />);

    fireEvent.click(
      screen.getAllByRole("button", { name: "Rate Legacy Flagged Array as Hard" })[0],
    );
    const confirmBtn = within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Confirm review",
    });

    act(() => {
      fireEvent.click(confirmBtn);
      fireEvent.click(confirmBtn);
    });

    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(getEntry("p-legacy").revisionSchedule?.repetitions).toBe(1);
    setItemSpy.mockRestore();
  });
});
