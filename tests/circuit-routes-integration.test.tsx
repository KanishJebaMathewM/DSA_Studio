import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";
import { CircuitRoutes } from "@/components/arcade/circuit-routes/CircuitRoutes";

const STUDY_KEY = "dsa-studio:study-session:v1";

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function gameRoot() {
  return screen.getByTestId("circuit-routes");
}

function clickNode(label: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^Node ${label},`) }));
}

describe("Circuit Routes component and Arcade integration", () => {
  it("loads lazily from the Arcade picker without WebGL and preserves study session on close", async () => {
    const sessionPayload = JSON.stringify({
      version: 1,
      mode: "mixed",
      items: [{ problemId: "two-sum", topicSlug: "arrays", kind: "new", status: "queued" }],
    });
    sessionStorage.setItem(STUDY_KEY, sessionPayload);

    render(
      <div>
        <main>
          <h1>Dashboard</h1>
          <p>Active study session stays mounted</p>
        </main>
        <MiniGames />
      </div>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByTestId("circuit-routes")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: /Circuit Routes/ }));
    const game = await within(dialog).findByTestId("circuit-routes");
    expect(game).toBeTruthy();
    expect(dialog.getAttribute("data-game")).toBe("circuit-routes");
    expect(dialog.querySelector("canvas")).toBeNull();
    expect(sessionStorage.getItem(STUDY_KEY)).toBe(sessionPayload);

    // Return to game picker.
    fireEvent.click(within(dialog).getByRole("button", { name: "All games" }));
    expect(within(dialog).getByRole("heading", { name: "Mini games" })).toBeTruthy();
    expect(within(dialog).queryByTestId("circuit-routes")).toBeNull();
    expect(sessionStorage.getItem(STUDY_KEY)).toBe(sessionPayload);
    expect(document.querySelector("main h1")?.textContent).toBe("Dashboard");

    // Close dialog completely.
    fireEvent.click(within(dialog).getByRole("button", { name: "Close mini games" }));
    expect(screen.getByRole("heading", { name: "Dashboard" })).toBeTruthy();
    expect(screen.getByText("Active study session stays mounted")).toBeTruthy();
    expect(sessionStorage.getItem(STUDY_KEY)).toBe(sessionPayload);
  });

  it("displays edge weights clearly as text and identifies selected route without relying only on color", () => {
    render(<CircuitRoutes audio={false} toggleAudio={() => undefined} back={() => undefined} />);
    const board = screen.getByTestId("circuit-routes-board");

    // Every edge weight on Relay Check (2, 5, 1, 7, 2, 3) is rendered as SVG text.
    const weightTexts = Array.from(board.querySelectorAll(".circuit-routes-weight-text")).map(
      (el) => el.textContent,
    );
    expect(weightTexts).toEqual(["2", "5", "1", "7", "2", "3"]);

    // Start and destination have explicit non-color text role markers.
    expect(board.querySelector('[data-node-id="A"] .circuit-routes-node-role')?.textContent).toBe(
      "START",
    );
    expect(board.querySelector('[data-node-id="E"] .circuit-routes-node-role')?.textContent).toBe(
      "END",
    );

    clickNode("B");
    clickNode("C");

    // Selected edges get data-selected, directional chevrons, and "#step:weight" text.
    expect(board.querySelector('[data-edge="A-B"]')?.getAttribute("data-selected")).toBe("true");
    expect(board.querySelector('[data-edge="B-C"]')?.getAttribute("data-selected")).toBe("true");
    expect(board.querySelectorAll(".circuit-routes-chevron")).toHaveLength(2);
    expect(
      board.querySelector('[data-edge-weight="A-B"] .circuit-routes-weight-text')?.textContent,
    ).toBe("#1:2");
    expect(
      board.querySelector('[data-edge-weight="B-C"] .circuit-routes-weight-text')?.textContent,
    ).toBe("#2:1");

    // Selected nodes display numbered step badges and textual route trail matches.
    expect(board.querySelector('[data-node-id="A"] .circuit-routes-node-step')?.textContent).toBe(
      "1",
    );
    expect(board.querySelector('[data-node-id="B"] .circuit-routes-node-step')?.textContent).toBe(
      "2",
    );
    expect(board.querySelector('[data-node-id="C"] .circuit-routes-node-step')?.textContent).toBe(
      "3",
    );
    expect(screen.getByTestId("circuit-routes-trail").textContent).toContain("A→ (2) →B→ (1) →C");
  });

  it("submits optimal route, accepts equal-cost alternatives, supports reset, and rejects suboptimal routes", () => {
    render(<CircuitRoutes audio={false} toggleAudio={() => undefined} back={() => undefined} />);

    // Suboptimal path A -> B -> D -> E (cost 12 vs optimal 8).
    clickNode("B");
    clickNode("D");
    clickNode("E");
    expect(screen.getByTestId("circuit-routes-cost").textContent).toContain("12");
    fireEvent.click(screen.getByTestId("circuit-routes-submit"));
    expect(gameRoot().getAttribute("data-phase")).toBe("suboptimal");
    expect(screen.getByTestId("circuit-routes-message").textContent).toMatch(/4 above the minimum/);

    // Reset clears back to A.
    fireEvent.click(screen.getByTestId("circuit-routes-reset"));
    expect(gameRoot().getAttribute("data-route")).toBe("A");
    expect(gameRoot().getAttribute("data-phase")).toBe("playing");

    // Switch to Dual Bus and submit the second equal-cost optimal route (A -> C -> E -> F, cost 10).
    fireEvent.click(screen.getByRole("tab", { name: /2\. Easy\+/ }));
    clickNode("C");
    clickNode("E");
    clickNode("F");
    expect(screen.getByTestId("circuit-routes-cost").textContent).toContain("10");
    fireEvent.click(screen.getByTestId("circuit-routes-submit"));
    expect(gameRoot().getAttribute("data-phase")).toBe("solved");
    expect(screen.getByTestId("circuit-routes-message").textContent).toMatch(
      /1 of 2 equal-cost optimal routes/,
    );
  });

  it("supports keyboard navigation, selection, undo, reset, submission, and ignores unrelated inputs", () => {
    render(
      <div>
        <input aria-label="Notes input" />
        <CircuitRoutes audio={false} toggleAudio={() => undefined} back={() => undefined} />
      </div>,
    );

    const root = gameRoot();
    // Typing in an input must not move or reset the route.
    const input = screen.getByLabelText("Notes input");
    fireEvent.keyDown(input, { key: "r" });
    fireEvent.keyDown(input, { key: "ArrowRight" });
    expect(root.getAttribute("data-route")).toBe("A");

    // Build optimal path A -> B -> C -> D -> E via keyboard.
    const nodeB = screen.getByRole("button", { name: /^Node B,/ });
    nodeB.focus();
    fireEvent.keyDown(nodeB, { key: "Enter" });
    expect(root.getAttribute("data-route")).toBe("A,B");

    fireEvent.keyDown(nodeB, { key: "ArrowDown" });
    fireEvent.keyDown(root, { key: " " });
    expect(root.getAttribute("data-route")).toBe("A,B,C");

    // Undo with Backspace and re-select.
    fireEvent.keyDown(root, { key: "Backspace" });
    expect(root.getAttribute("data-route")).toBe("A,B");
    const nodeC = screen.getByRole("button", { name: /^Node C,/ });
    nodeC.focus();
    fireEvent.keyDown(nodeC, { key: "Enter" });
    const nodeD = screen.getByRole("button", { name: /^Node D,/ });
    nodeD.focus();
    fireEvent.keyDown(nodeD, { key: "Enter" });
    const nodeE = screen.getByRole("button", { name: /^Node E,/ });
    nodeE.focus();
    fireEvent.keyDown(nodeE, { key: "Enter" });
    expect(root.getAttribute("data-route")).toBe("A,B,C,D,E");

    // Press S at destination to submit optimal route.
    fireEvent.keyDown(root, { key: "s" });
    expect(root.getAttribute("data-phase")).toBe("solved");

    // Arrow keys cycle board tab focus cleanly without switching prematurely.
    const tab1 = screen.getByRole("tab", { name: /1\. Easy/ });
    tab1.focus();
    fireEvent.keyDown(tab1, { key: "ArrowRight" });
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: /2\. Easy\+/ }));
  });

  it("counts down the ~1-minute round timer, pauses when hidden, and reveals optimal path on timeout", () => {
    vi.useFakeTimers();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);

    render(<CircuitRoutes audio={false} toggleAudio={() => undefined} back={() => undefined} />);
    expect(screen.getByTestId("circuit-routes-timer").textContent).toContain("1:00");

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId("circuit-routes-timer").textContent).toContain("0:55");

    // Pauses while tab is hidden.
    hidden.mockReturnValue(true);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId("circuit-routes-timer").textContent).toContain("0:55");

    hidden.mockReturnValue(false);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(55_000);
    });
    expect(gameRoot().getAttribute("data-phase")).toBe("timeout");
    expect(screen.getByTestId("circuit-routes-timer").textContent).toContain("0:00");
    expect(screen.getByTestId("circuit-routes-optimal-note").textContent).toContain("cost 8");
  });
});
