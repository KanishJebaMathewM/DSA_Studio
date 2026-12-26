import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";
import { LanternLinks } from "@/components/arcade/lantern-links/LanternLinks";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function matchMediaStub(matches: boolean) {
  return vi.fn().mockImplementation((query: string) => ({
    matches: query === "(prefers-reduced-motion: reduce)" ? matches : false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("Lantern Links in the Arcade", () => {
  it("loads lazily from Arcade without WebGL canvas and keeps audio muted cleanly", async () => {
    const audioCtor = vi.fn();
    Object.defineProperty(window, "AudioContext", { configurable: true, value: audioCtor });

    render(<MiniGames />);
    fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByTestId("lantern-links")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: /Lantern Links/ }));
    const game = await within(dialog).findByTestId("lantern-links");
    expect(game).toBeTruthy();
    expect(dialog.getAttribute("data-game")).toBe("lantern-links");
    expect(dialog.querySelector("canvas")).toBeNull();

    // Build a link while muted — AudioContext must remain untouched.
    fireEvent.click(within(game).getByRole("button", { name: /Link Hearth to Mill/ }));
    expect(game.getAttribute("data-links-used")).toBe("1");
    expect(audioCtor).not.toHaveBeenCalled();
  });

  it("finishes the tutorial with keyboard controls under reduced motion, detects redundant links, and supports undo/restart/algo view", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: matchMediaStub(true),
    });

    render(<LanternLinks audio={false} toggleAudio={() => undefined} back={() => undefined} />);
    const root = screen.getByTestId("lantern-links");
    expect(root.getAttribute("data-reduced-motion")).toBe("true");

    const algoToggle = screen.getByRole("button", { name: "Algorithm view" });
    fireEvent.keyDown(root, { key: "v" });
    expect(screen.getByTestId("lantern-links-algo")).toBeTruthy();
    expect(algoToggle.getAttribute("aria-pressed")).toBe("true");

    const edgeBar = screen.getByTestId("lantern-links-edges");
    const firstPath = within(edgeBar).getByRole("button", { name: /Link Hearth to Mill/ });
    firstPath.focus();
    expect(fireEvent.keyDown(firstPath, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(firstPath, { key: " " })).toBe(true);
    fireEvent.click(firstPath);
    expect(root.getAttribute("data-links-used")).toBe("1");
    expect(root.getAttribute("data-components")).toBe("3");

    // Arrow key navigation moves to next candidate edge
    fireEvent.keyDown(firstPath, { key: "ArrowRight" });
    const secondPath = document.activeElement as HTMLElement;
    expect(secondPath.textContent).toMatch(/Mill – Market/);
    expect(fireEvent.keyDown(secondPath, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(secondPath, { key: " " })).toBe(true);
    fireEvent.click(secondPath);
    expect(root.getAttribute("data-links-used")).toBe("2");

    // Redundant connection Hearth – Market highlights existing path and keeps budget at 2/3
    fireEvent.keyDown(secondPath, { key: "ArrowRight" });
    const loopPath = document.activeElement as HTMLElement;
    expect(loopPath.textContent).toMatch(/Hearth – Market/);
    expect(fireEvent.keyDown(loopPath, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(loopPath, { key: " " })).toBe(true);
    fireEvent.click(loopPath);
    expect(root.getAttribute("data-links-used")).toBe("2");
    expect(screen.getByTestId("lantern-links-message").textContent).toMatch(/Already linked/);
    const board = screen.getByTestId("lantern-links-board");
    expect(board.querySelectorAll('[data-cycle="true"]').length).toBeGreaterThan(0);

    // Undo and re-merge cleanly, then finish tutorial move 3
    fireEvent.keyDown(root, { key: "z" });
    expect(root.getAttribute("data-links-used")).toBe("1");
    const rebuildSecond = within(edgeBar).getByRole("button", { name: /Link Mill to Market/ });
    expect(fireEvent.keyDown(rebuildSecond, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(rebuildSecond, { key: " " })).toBe(true);
    fireEvent.click(rebuildSecond);
    fireEvent.keyDown(secondPath, { key: "ArrowRight" });
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowRight" });
    const finalPath = document.activeElement as HTMLElement;
    expect(finalPath.textContent).toMatch(/Market – Beacon/);
    expect(fireEvent.keyDown(finalPath, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(finalPath, { key: " " })).toBe(true);
    fireEvent.click(finalPath);

    expect(root.getAttribute("data-phase")).toBe("won");
    expect(screen.getByTestId("lantern-links-win")).toBeTruthy();

    // Restart shortcut resets the level
    fireEvent.keyDown(root, { key: "r" });
    expect(root.getAttribute("data-phase")).toBe("playing");
    expect(root.getAttribute("data-links-used")).toBe("0");
  });
});
