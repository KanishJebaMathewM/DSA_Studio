// Regression tests for #17: pages must not paint 0 progress (or the wrong
// theme icon) before the browser has read localStorage.
//
// renderToString uses each store's server snapshot, exactly like the real
// server render, so its output is what the user sees before hydration.
import type { ComponentType, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual, // keeps the real ClientOnly
    createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
    Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
    useParams: () => ({ slug: "arrays" }),
  };
});

// The real shell needs the router and sidebar; the pages are what we test.
vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

import { UNIQUE_PROBLEM_IDS } from "../src/data/problems";
import { ThemeProvider } from "../src/lib/theme";
import { ThemeSelector } from "../src/components/ThemeSelector";
import { Route as DashboardRoute } from "../src/routes/index";
import { Route as PracticeRoute } from "../src/routes/practice";
import { Route as TopicRoute } from "../src/routes/topics.$slug";
import { Route as BookmarksRoute } from "../src/routes/bookmarks";
import { Route as RevisionRoute } from "../src/routes/revision";
import { Route as ProgressRoute } from "../src/routes/progress";

const PROGRESS_KEY = "dsa-sheet-progress-v1";
const SOLVED_IDS = UNIQUE_PROBLEM_IDS.slice(0, 5);

function pageOf(route: unknown): ComponentType {
  return (route as { options: { component: ComponentType } }).options.component;
}

beforeEach(() => {
  const now = new Date().toISOString();
  const saved = Object.fromEntries(
    SOLVED_IDS.map((id) => [
      id,
      {
        completed: true,
        needsRevision: true,
        bookmarked: true,
        notes: "",
        completedAt: now,
        lastRevisedAt: null,
      },
    ]),
  );
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(saved));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("server render shows skeletons, not empty progress", () => {
  it.each([
    ["Dashboard", DashboardRoute],
    ["Practice", PracticeRoute],
    ["Topic", TopicRoute],
    ["Bookmarks", BookmarksRoute],
    ["Revision", RevisionRoute],
    ["Progress", ProgressRoute],
  ])("%s", (_name, route) => {
    const Page = pageOf(route);
    const html = renderToString(<Page />);

    expect(html).toContain("animate-shimmer");
    expect(html).not.toContain("problems");
  });
});

describe("after hydration the saved progress is shown", () => {
  it("Dashboard shows the stored solved count", () => {
    const Page = pageOf(DashboardRoute);
    const { container } = render(<Page />);

    expect(container.textContent).toContain(
      `${SOLVED_IDS.length} / ${UNIQUE_PROBLEM_IDS.length} problems`,
    );
    expect(container.innerHTML).not.toContain("animate-shimmer");
  });
});

describe("theme toggle icon", () => {
  it("renders no sun or moon on the server", () => {
    localStorage.setItem("dsa-sheet-theme", "dark");
    const html = renderToString(
      <ThemeProvider>
        <ThemeSelector />
      </ThemeProvider>,
    );

    expect(html).not.toContain("lucide-sun");
    expect(html).not.toContain("lucide-moon");
  });

  it("shows the sun for a saved dark mode once restored", async () => {
    localStorage.setItem("dsa-sheet-theme", "dark");
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(
        <ThemeProvider>
          <ThemeSelector />
        </ThemeProvider>,
      ));
    });

    expect(container.innerHTML).toContain("lucide-sun");
    expect(container.innerHTML).not.toContain("lucide-moon");
  });
});
