import { act, cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Mesh, RingGeometry, Scene } from "three";
import { useBreakReminder } from "@/components/arcade/useBreakReminder";
import { bloom } from "@/components/arcade/bloom";
import { PRACTICE_SEQUENCE, PRACTICE_SPEED, rush } from "@/components/arcade/rush";
import { stack } from "@/components/arcade/stack";
import { MiniGames } from "@/components/arcade/MiniGames";
import type { Stats } from "@/components/arcade/catalog";

const mockPause = vi.fn();
const mockSound = vi.fn();
const mockDispose = vi.fn();
const mockRushModes: string[] = [];
let lastUpdate: ((stats: Stats) => void) | null = null;

vi.mock("@/components/arcade/engine", () => ({
  scenes: {
    bloom: vi.fn(),
    stack: vi.fn(),
    rush: (_world: unknown, options?: { mode?: string }) => {
      mockRushModes.push(options?.mode ?? "scored");
      return {};
    },
  },
  start: (
    _canvas: HTMLCanvasElement,
    createScene: (world: {
      scene: Scene;
      update: (stats: Stats) => void;
      tone: () => void;
      reduced: boolean;
    }) => unknown,
    update: (stats: Stats) => void,
  ) => {
    lastUpdate = update;
    createScene({ scene: new Scene(), update, tone: () => {}, reduced: false });
    return {
      action: vi.fn(),
      pause: mockPause,
      setVolume: vi.fn(),
      sound: mockSound,
      dispose: mockDispose,
    };
  },
}));

describe("break reminder", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval"] });
    sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  function useFor(minutes: number) {
    act(() => {
      for (let i = 0; i < minutes; i++) {
        window.dispatchEvent(new Event("pointerdown"));
        vi.advanceTimersByTime(60_000);
      }
    });
  }
  it("requires more than 30 minutes across reloads and remembers dismissal", () => {
    const first = renderHook(useBreakReminder);
    useFor(17);
    first.unmount();
    const next = renderHook(useBreakReminder);
    useFor(13);
    expect(next.result.current.show).toBe(false);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(next.result.current.show).toBe(true);
    act(() => next.result.current.dismiss());
    expect(next.result.current.show).toBe(false);
    next.unmount();
    const after = renderHook(useBreakReminder);
    useFor(35);
    expect(after.result.current.show).toBe(false);
  });
  it("excludes idle and background time", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const { result } = renderHook(useBreakReminder);
    act(() => {
      vi.advanceTimersByTime(60 * 60_000);
    });
    expect(result.current.show).toBe(false);
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    useFor(40);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    useFor(28);
    expect(result.current.show).toBe(false);
    useFor(1);
    expect(result.current.show).toBe(true);
  });
});

function world() {
  return { scene: new Scene(), tone: vi.fn(), reduced: false, update: vi.fn() };
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
});

it("rewards a centered placement and ends a missed stack", () => {
  const context = world();
  const game = stack(context);
  game.tick(Math.PI / (2 * 1.24), 1);
  game.key("Space");
  expect(context.update).toHaveBeenLastCalledWith({ score: 1, perfect: true });
  game.tap(0, 0, false);
  expect(context.update).toHaveBeenLastCalledWith({ score: 1, over: true });
});

it("lets the pilot collect a crystal and lose one shield per hit", () => {
  const context = world();
  const game = rush(context);
  for (let i = 1; i <= 24; i++) game.tick(0.05, i * 0.05);
  expect(context.update).toHaveBeenLastCalledWith({ score: 6, lives: 3, over: false });
  for (let i = 25; i <= 63; i++) game.tick(0.05, i * 0.05);
  expect(context.update).toHaveBeenLastCalledWith({ score: 6, lives: 2, over: false });
});

describe("Neon Rush practice mode", () => {
  it("runs a slower, deterministic sequence via keyboard and touch with score isolated", () => {
    expect(PRACTICE_SPEED).toBeLessThan(9);
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.99);
    try {
      const context = world();
      const game = rush(context, { mode: "practice" });
      expect(context.update).toHaveBeenLastCalledWith({
        score: 0,
        practice: {
          step: 1,
          total: PRACTICE_SEQUENCE.length,
          crystals: 0,
          hits: 0,
          complete: false,
          targetLane: PRACTICE_SEQUENCE[0].crystalLane,
          lane: 0,
        },
      });

      let time = 0;
      const dt = 0.05;
      let lane: -1 | 0 | 1 = 0;
      const advanceUntil = (targetTime: number) => {
        while (time + 1e-9 < targetTime) {
          time += dt;
          game.tick(dt, time);
        }
      };

      PRACTICE_SEQUENCE.forEach((step, index) => {
        const useTouch = index % 2 === 1;
        while (lane < step.crystalLane) {
          if (useTouch) game.tap(0.5, 0, false);
          else game.key(index === 0 ? "ArrowRight" : "KeyD");
          lane = (lane + 1) as -1 | 0 | 1;
        }
        while (lane > step.crystalLane) {
          if (useTouch) game.tap(-0.5, 0, false);
          else game.key(index % 4 === 2 ? "ArrowLeft" : "KeyA");
          lane = (lane - 1) as -1 | 0 | 1;
        }
        const passTime = (14 + index * 16) / PRACTICE_SPEED + 0.15;
        advanceUntil(passTime);
      });

      expect(context.update).toHaveBeenLastCalledWith({
        score: 0,
        over: true,
        practice: {
          step: PRACTICE_SEQUENCE.length,
          total: PRACTICE_SEQUENCE.length,
          crystals: PRACTICE_SEQUENCE.length,
          hits: 0,
          complete: true,
          targetLane: PRACTICE_SEQUENCE[PRACTICE_SEQUENCE.length - 1].crystalLane,
          lane,
          feedback: {
            kind: "good",
            message: "Sequence complete",
          },
        },
      });
      // Practice never reports lives or non-zero score.
      for (const [stats] of (context.update as ReturnType<typeof vi.fn>).mock.calls) {
        expect(stats.score).toBe(0);
        expect(stats.lives).toBeUndefined();
      }
      // Fresh scored run starts completely isolated.
      const scored = world();
      rush(scored);
      expect(scored.update).toHaveBeenCalledWith({ score: 0, lives: 3 });
      game.dispose?.();
    } finally {
      randomSpy.mockRestore();
    }
  });

  it("does not end early on barrier collisions in practice mode", () => {
    const context = world();
    const game = rush(context, { mode: "practice" });
    const dt = 0.05;
    let time = 0;
    const passFirst = 14 / PRACTICE_SPEED + 0.15;
    while (time + 1e-9 < passFirst) {
      time += dt;
      game.tick(dt, time);
    }
    expect(context.update).toHaveBeenLastCalledWith({
      score: 0,
      practice: expect.objectContaining({
        step: 2,
        hits: 1,
        crystals: 0,
        complete: false,
        feedback: {
          kind: "warn",
          message: "Barrier hit",
        },
      }),
    });
    const finishTime = (14 + (PRACTICE_SEQUENCE.length - 1) * 16) / PRACTICE_SPEED + 0.15;
    while (time + 1e-9 < finishTime) {
      time += dt;
      game.tick(dt, time);
    }
    expect(context.update).toHaveBeenLastCalledWith({
      score: 0,
      over: true,
      practice: expect.objectContaining({
        complete: true,
        hits: 2,
        crystals: 2,
      }),
    });
    game.dispose?.();
  });

  it("switches cleanly between practice and scored runs and pauses on tab hide", async () => {
    mockRushModes.length = 0;
    mockPause.mockClear();
    mockDispose.mockClear();
    lastUpdate = null;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      render(<MiniGames />);
      fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
      fireEvent.click(screen.getByRole("button", { name: /Neon Rush/ }));

      expect(await screen.findByRole("button", { name: "Start scored run" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Practice mode" })).toBeTruthy();
      expect(screen.getByText("Barrier · Dodge")).toBeTruthy();
      expect(screen.getByText("Crystal · Collect")).toBeTruthy();
      expect(screen.getByText("Tap left / right")).toBeTruthy();

      // Enter practice mode.
      fireEvent.click(screen.getByRole("button", { name: "Practice mode" }));
      await act(async () => {
        await Promise.resolve();
      });
      act(() => {
        lastUpdate?.({
          score: 0,
          practice: {
            step: 1,
            total: PRACTICE_SEQUENCE.length,
            crystals: 2,
            hits: 1,
            complete: false,
            targetLane: 1,
            lane: 0,
            feedback: {
              kind: "good",
              message: "Crystal collected",
            },
          },
        });
      });
      expect(mockRushModes.at(-1)).toBe("practice");
      expect(screen.getByText("Practice")).toBeTruthy();
      expect(
        screen.getByText(
          `Practice progress: step 1 of ${PRACTICE_SEQUENCE.length}, 2 crystals collected, 1 barrier bumped`,
        ),
      ).toBeTruthy();
      expect(screen.getByRole("status", { name: "Move right" })).toBeTruthy();
      expect(screen.getByRole("status", { name: "Crystal collected" })).toBeTruthy();
      expect(screen.queryByText("Barrier · Dodge")).toBeNull();

      // Aligned lane replaces directional arrow with compact check indicator.
      act(() => {
        lastUpdate?.({
          score: 0,
          practice: {
            step: 1,
            total: PRACTICE_SEQUENCE.length,
            crystals: 2,
            hits: 1,
            complete: false,
            targetLane: 1,
            lane: 1,
          },
        });
      });
      expect(screen.queryByRole("status", { name: "Move right" })).toBeNull();
      expect(screen.getByRole("status", { name: "In safe lane" })).toBeTruthy();

      // Visibility loss pauses cleanly and stays paused on return.
      hidden.mockReturnValue(true);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(screen.getByText("Paused")).toBeTruthy();
      hidden.mockReturnValue(false);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(screen.getByText("Paused")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Resume" }));
      expect(screen.queryByText("Paused")).toBeNull();

      // Switch directly to a scored run inside the arcade.
      mockDispose.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Start scored run" }));
      await act(async () => {
        await Promise.resolve();
      });
      act(() => {
        lastUpdate?.({ score: 0, lives: 3 });
      });
      expect(mockDispose).toHaveBeenCalledTimes(1);
      expect(mockRushModes.at(-1)).toBe("scored");
      expect(screen.getByText("Score")).toBeTruthy();
      expect(screen.queryByText("Practice")).toBeNull();
      expect(screen.queryByText("Barrier · Dodge")).toBeNull();
      expect(screen.queryByText("Crystal · Collect")).toBeNull();
      expect(screen.queryByText("Crystal · +5")).toBeNull();
    } finally {
      cleanup();
      hidden.mockRestore();
    }
  });

  it("latches pause when hidden during load and waits for Resume", async () => {
    mockRushModes.length = 0;
    mockPause.mockClear();
    mockDispose.mockClear();
    lastUpdate = null;
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      render(<MiniGames />);
      fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
      fireEvent.click(screen.getByRole("button", { name: /Neon Rush/ }));

      expect(await screen.findByRole("button", { name: "Practice mode" })).toBeTruthy();

      // Hide the tab right after launching practice, while the scene is still loading.
      mockPause.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Practice mode" }));
      expect(screen.getByText("Loading game…")).toBeTruthy();
      hidden.mockReturnValue(true);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      // Still shows loading overlay until scene finishes resolving.
      expect(screen.getByText("Loading game…")).toBeTruthy();

      // Let the scene finish loading while hidden.
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByText("Paused")).toBeTruthy();
      expect(mockPause).toHaveBeenCalledWith(true);
      expect(mockPause).not.toHaveBeenCalledWith(false);

      // Returning to the tab keeps the run paused until the user clicks Resume.
      hidden.mockReturnValue(false);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect(screen.getByText("Paused")).toBeTruthy();
      expect(mockPause).not.toHaveBeenCalledWith(false);

      // Clicking Resume unpauses the run.
      fireEvent.click(screen.getByRole("button", { name: "Resume" }));
      expect(screen.queryByText("Paused")).toBeNull();
      expect(mockPause).toHaveBeenLastCalledWith(false);
    } finally {
      cleanup();
      hidden.mockRestore();
    }
  });
});

it("clears existing ripples and keeps popping in calm mode", () => {
  const context = world();
  const game = bloom(context);
  const hasRipple = () =>
    context.scene.children.some(
      (mesh) => mesh instanceof Mesh && mesh.geometry instanceof RingGeometry && mesh.visible,
    );
  game.tick(0, 0);
  game.key("Space");
  expect(hasRipple()).toBe(true);
  game.setCalm?.(true);
  expect(hasRipple()).toBe(false);
  game.key("Space");
  expect(hasRipple()).toBe(false);
  expect(context.update).toHaveBeenLastCalledWith({ score: 2 });
});
