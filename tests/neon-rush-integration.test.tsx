import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";
import type { Stats } from "@/components/arcade/catalog";

const mockPause = vi.fn();
const mockSetPractice = vi.fn();
const mockDispose = vi.fn();
let capturedUpdate: ((stats: Stats) => void) | null = null;
let capturedKey: ((code: string) => void) | null = null;
let capturedTap: ((x: number, y: number, drag: boolean) => void) | null = null;

vi.mock("@/components/arcade/engine", () => ({
  scenes: {
    bloom: vi.fn(),
    stack: vi.fn(),
    rush: vi.fn((world: { update: (stats: Stats) => void }) => {
      capturedUpdate = world.update;
      return {
        camera: {},
        resize: vi.fn(),
        tick: vi.fn(),
        tap: vi.fn((x: number, y: number, drag: boolean) => capturedTap?.(x, y, drag)),
        key: vi.fn((code: string) => capturedKey?.(code)),
        setPractice: mockSetPractice,
      };
    }),
  },
  start: vi.fn(
    (
      _canvas: HTMLCanvasElement,
      _createScene: (world: { update: (stats: Stats) => void }) => unknown,
      update: (stats: Stats) => void,
    ) => {
      capturedUpdate = update;
      update({ score: 0, lives: 3 });
      return {
        action: vi.fn(),
        pause: mockPause,
        setPractice: (value: boolean) => {
          mockSetPractice(value);
          if (value) {
            capturedUpdate?.({
              score: 0,
              lives: 3,
              over: false,
              practice: true,
              practiceClears: 0,
              practiceHits: 0,
            });
          } else {
            capturedUpdate?.({ score: 0, lives: 3, over: false });
          }
        },
        setVolume: vi.fn(),
        sound: vi.fn(),
        dispose: mockDispose,
      };
    },
  ),
}));

describe("Neon Rush practice mode and Arcade UI integration", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    capturedUpdate = null;
    capturedKey = null;
    capturedTap = null;
  });

  it("switches between untimed practice and scored run, displays shape cues and phone hints, and pauses on hidden tab", async () => {
    let hidden = false;
    vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);

    render(<MiniGames />);
    fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
    fireEvent.click(await screen.findByRole("button", { name: /Neon Rush/i }));

    await waitFor(() => {
      expect(screen.getByRole("region", { name: "Neon Rush mode and cues" })).toBeTruthy();
    });

    // Clear shape+symbol cues and visible mobile/keyboard control hint remain rendered
    expect(screen.getByText(/Barrier: dodge/i)).toBeTruthy();
    expect(screen.getByText(/Crystal: \+5 pts/i)).toBeTruthy();
    const controlHints = screen.getAllByText(/Tap left or right to switch lanes/i);
    expect(controlHints.some((el) => el.classList.contains("arcade-controls"))).toBe(true);

    // Switch to untimed practice mode without leaving the arcade
    const practiceBtn = screen.getByRole("button", { name: "Practice (untimed)" });
    fireEvent.click(practiceBtn);
    expect(mockSetPractice).toHaveBeenCalledWith(true);
    expect(practiceBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Practice · Untimed/i)).toBeTruthy();

    // Restart practice keeps practice mode active
    fireEvent.click(screen.getByRole("button", { name: "Restart practice" }));
    expect(mockSetPractice).toHaveBeenLastCalledWith(true);

    // Tab losing visibility pauses cleanly
    hidden = true;
    fireEvent(document, new Event("visibilitychange"));
    expect(await screen.findByText("Paused")).toBeTruthy();
    expect(mockPause).toHaveBeenCalledWith(true);

    // Resume and switch directly into a scored run without leaving the arcade
    hidden = false;
    fireEvent.click(screen.getByRole("button", { name: "Scored run" }));
    expect(mockSetPractice).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Scored run" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.queryByText(/Practice · Untimed/i)).toBeNull();
  });
});
