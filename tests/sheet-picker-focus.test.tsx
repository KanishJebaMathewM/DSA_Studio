import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { Route } from "@/routes/_authenticated.sheets";

const OWNER = "00000000-0000-4000-8000-000000000101";
const sheetState = vi.hoisted(() => ({ problemIds: ["gfg-dfs"] }));
const VERSION = "2026-12-08T12:00:00+00:00";

vi.mock("@/lib/auth/auth.middleware", () => ({ authMiddleware: {} }));
vi.mock("@tanstack/react-start/server", () => ({ setResponseHeader: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (input: unknown) => input;
    const builder = {
      middleware: () => builder,
      validator: (schema: { parse: typeof parse }) => (
        (parse = (input) => schema.parse(input)),
        builder
      ),
      handler: (handler: (args: unknown) => unknown) => async (input?: { data: unknown }) =>
        handler({
          data: parse(input?.data),
          context: {
            user: { id: OWNER },
            supabase: {
              from: () => ({
                select: () => ({
                  eq: () => ({
                    order: async () => ({
                      data: [
                        {
                          id: "10000000-0000-4000-8000-000000000101",
                          owner_id: OWNER,
                          title: "Graph practice",
                          description: "",
                          draft_content: { problemIds: sheetState.problemIds },
                          updated_at: VERSION,
                          published_at: null,
                        },
                      ],
                      error: null,
                    }),
                  }),
                }),
              }),
            },
          },
        }),
    };
    return builder;
  },
}));
vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => children,
}));

async function openPicker(query: string) {
  const root = createRootRoute();
  const layout = createRoute({
    getParentRoute: () => root,
    id: "_authenticated",
    beforeLoad: () => ({ user: { id: OWNER } }),
  });
  const sheets = Route.update({
    id: "/sheets",
    path: "/sheets",
    getParentRoute: () => layout,
  } as never);
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([sheets as never])]),
    history: createMemoryHistory({ initialEntries: ["/sheets"] }),
  });
  render(<RouterProvider router={router as never} />);
  await screen.findByRole("heading", { name: "My Sheets" });

  const search = screen.getByPlaceholderText("Search the problem catalog");
  fireEvent.change(search, { target: { value: query } });
  return search;
}

// Pressing Enter on a focused button fires a click in the browser; jsdom does
// not synthesize that activation, so focus first and then fire the click.
function pressEnterOnFocused() {
  const focused = document.activeElement;
  expect(focused).not.toBe(document.body);
  fireEvent.click(focused as HTMLElement);
}

beforeEach(() => {
  window.scrollTo = vi.fn() as never;
  sheetState.problemIds = ["gfg-dfs"];
});

afterEach(cleanup);

describe("My Sheets problem picker focus", () => {
  it("moves focus to the next result so a second result can be added without tabbing again", async () => {
    await openPicker("word ladder");

    const first = screen.getByRole("button", { name: "Add Word Ladder" });
    const second = screen.getByRole("button", { name: "Add Word Ladder II" });
    first.focus();
    pressEnterOnFocused();

    expect(screen.getByRole("button", { name: "Remove Word Ladder" })).toBeTruthy();
    expect(document.activeElement).toBe(second);

    pressEnterOnFocused();
    expect(screen.getByRole("button", { name: "Remove Word Ladder II" })).toBeTruthy();
  });

  it("returns focus to the search field when the final result is added", async () => {
    const search = await openPicker("flood fill");

    const only = screen.getByRole("button", { name: "Add Flood Fill" });
    only.focus();
    pressEnterOnFocused();

    expect(screen.getByRole("button", { name: "Remove Flood Fill" })).toBeTruthy();
    expect(screen.getByText("No available problems match.")).toBeTruthy();
    expect(document.activeElement).toBe(search);
  });

  it("moves focus to the remaining result when the last listed result is added", async () => {
    await openPicker("word ladder");

    const first = screen.getByRole("button", { name: "Add Word Ladder" });
    const last = screen.getByRole("button", { name: "Add Word Ladder II" });
    last.focus();
    pressEnterOnFocused();

    expect(screen.getByRole("button", { name: "Remove Word Ladder II" })).toBeTruthy();
    expect(document.activeElement).toBe(first);
  });

  it("returns focus to the search field when adding the 80th problem", async () => {
    // Seed 79 problems, leaving both Word Ladder results unmatched, so one
    // match remains after the add and only the 80-problem limit can send
    // focus back to the search field.
    sheetState.problemIds = UNIQUE_PROBLEM_IDS.filter(
      (id) => id !== "word-ladder" && id !== "word-ladder-ii",
    ).slice(0, 79);
    expect(sheetState.problemIds).toHaveLength(79);

    const search = await openPicker("word ladder");

    const first = screen.getByRole("button", { name: "Add Word Ladder" });
    first.focus();
    pressEnterOnFocused();

    expect(screen.getByRole("button", { name: "Remove Word Ladder" })).toBeTruthy();
    expect(screen.getByText("Selected problems (80/80)")).toBeTruthy();
    const remaining = screen.getByRole("button", { name: "Add Word Ladder II" });
    expect((remaining as HTMLButtonElement).disabled).toBe(true);
    expect(document.activeElement).toBe(search);
  });
});
