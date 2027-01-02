import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";
import { SignalGrid } from "@/components/arcade/signal-grid/SignalGrid";
import {
  CELL_COUNT,
  applyMove,
  chooseComputerMove,
  createInitialState,
  createStateFromBoard,
  getLegalMoves,
  isLegalMove,
  type PlayerMark,
} from "@/components/arcade/signal-grid/engine";

function boardWith(entries: Record<number, PlayerMark>): (PlayerMark | null)[] {
  const board = Array<PlayerMark | null>(CELL_COUNT).fill(null);
  for (const [index, mark] of Object.entries(entries)) {
    board[Number(index)] = mark;
  }
  return board;
}

describe("Signal Grid engine", () => {
  it("validates legal moves and rejects invalid, occupied, and post-game moves", () => {
    const start = createInitialState();
    expect(getLegalMoves(start).length).toBe(CELL_COUNT);
    expect(isLegalMove(start, 0)).toBe(true);
    expect(isLegalMove(start, -1)).toBe(false);
    expect(isLegalMove(start, 16)).toBe(false);
    expect(isLegalMove(start, 1.5)).toBe(false);

    expect(applyMove(start, -1)).toMatchObject({ ok: false, reason: "out-of-bounds" });
    expect(applyMove(start, 16)).toMatchObject({ ok: false, reason: "out-of-bounds" });
    expect(applyMove(start, 2.5)).toMatchObject({ ok: false, reason: "out-of-bounds" });

    const after = applyMove(start, 5);
    expect(after.ok).toBe(true);
    if (!after.ok) return;
    expect(after.state.scores).toEqual({ player: 3, computer: 0 });
    expect(after.state.turn).toBe("computer");
    expect(applyMove(after.state, 5)).toMatchObject({ ok: false, reason: "occupied" });

    const won = createStateFromBoard(boardWith({ 0: "player", 1: "player", 2: "player" }));
    expect(won.status).toBe("player-win");
    expect(getLegalMoves(won)).toEqual([]);
    expect(applyMove(won, 3)).toMatchObject({ ok: false, reason: "game-over" });
  });

  it("detects horizontal, vertical, and diagonal 3-in-a-row wins", () => {
    // Horizontal
    const h = applyMove(createStateFromBoard(boardWith({ 4: "player", 5: "player" }), "player"), 6);
    expect(h.ok && h.state.status).toBe("player-win");
    expect(h.ok && h.state.winReason).toBe("line");
    expect(h.ok && h.state.winningLine).toEqual([4, 5, 6]);

    // Vertical
    const v = applyMove(
      createStateFromBoard(boardWith({ 1: "computer", 5: "computer" }), "computer"),
      9,
    );
    expect(v.ok && v.state.status).toBe("computer-win");
    expect(v.ok && v.state.winReason).toBe("line");
    expect(v.ok && v.state.winningLine).toEqual([1, 5, 9]);

    // Diagonal
    const d = applyMove(createStateFromBoard(boardWith({ 3: "player", 6: "player" }), "player"), 9);
    expect(d.ok && d.state.status).toBe("player-win");
    expect(d.ok && d.state.winReason).toBe("line");
    expect(d.ok && d.state.winningLine).toEqual([3, 6, 9]);
  });

  it("resolves a full board with no 3-in-a-row as a tie", () => {
    // Exhaustive check across all 65,536 4x4 boards shows all 18 line-free boards tie 16-16.
    const tieBoard: PlayerMark[] = [
      "player",
      "player",
      "computer",
      "computer",
      "computer",
      "computer",
      "player",
      "player",
      "player",
      "player",
      "computer",
      "computer",
      "computer",
      "computer",
      "player",
      "player",
    ];
    const tieState = createStateFromBoard(tieBoard);
    expect(tieState.status).toBe("tie");
    expect(tieState.winReason).toBe("tie");
    expect(tieState.scores).toEqual({ player: 16, computer: 16 });
  });

  it("distinguishes Casual and Tactical difficulties deterministically", () => {
    // Player threatens immediate 3-in-a-row at index 2 (has 0 and 1).
    const threatState = createStateFromBoard(boardWith({ 0: "player", 1: "player" }), "computer");
    expect(chooseComputerMove(threatState, "casual")).toBe(5); // favors weight-3 center, misses block
    expect(chooseComputerMove(threatState, "tactical")).toBe(2); // blocks immediate loss

    // Both take an immediate open winning move when available.
    const winState = createStateFromBoard(
      boardWith({ 0: "player", 1: "player", 8: "computer", 9: "computer" }),
      "computer",
    );
    expect(chooseComputerMove(winState, "casual")).toBe(10);
    expect(chooseComputerMove(winState, "tactical")).toBe(10);

    // Tactical defends corner opening with center (avoids 6-ply forced loss).
    const cornerOpening = createStateFromBoard(boardWith({ 0: "player" }), "computer");
    expect(chooseComputerMove(cornerOpening, "tactical")).toBe(5);

    // Tactical replies to center opening in the center with fewest opponent forks (not corner 0).
    const centerOpening = createStateFromBoard(boardWith({ 5: "player" }), "computer");
    expect(chooseComputerMove(centerOpening, "tactical")).toBe(6);

    // Tactical finds a forced multi-ply win from a tricky position.
    const forcedWin = createStateFromBoard(
      boardWith({ 0: "player", 6: "player", 5: "computer" }),
      "computer",
    );
    expect(chooseComputerMove(forcedWin, "tactical")).toBe(9);

    // Deterministic full match between Casual (player) and Tactical (computer).
    let current = createInitialState("player");
    while (current.status === "playing") {
      const move =
        current.turn === "player"
          ? chooseComputerMove(current, "casual")
          : chooseComputerMove(current, "tactical");
      expect(move).not.toBeNull();
      expect(isLegalMove(current, move!)).toBe(true);
      const next = applyMove(current, move!);
      expect(next.ok).toBe(true);
      if (!next.ok) break;
      current = next.state;
    }
    expect(current.status).not.toBe("playing");
  });
});

describe("Signal Grid component and Arcade integration", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("lazy-loads inside Arcade without WebGL canvas and stays clean on mid-turn leave", async () => {
    vi.useRealTimers();
    render(<MiniGames />);
    fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).queryByTestId("signal-grid")).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: /Signal Grid/ }));
    const game = await within(dialog).findByTestId("signal-grid");
    expect(game).toBeTruthy();
    expect(dialog.getAttribute("data-game")).toBe("signal-grid");
    expect(dialog.querySelector("canvas")).toBeNull();

    // Start a turn, leave immediately while computer turn is pending.
    fireEvent.click(within(game).getByRole("button", { name: /Row 1, Column 1,/ }));
    expect(within(game).getByTestId("signal-grid-status").textContent).toMatch(
      /Computer is choosing/,
    );
    fireEvent.click(within(game).getByRole("button", { name: "All games" }));

    await waitFor(() => expect(within(dialog).queryByTestId("signal-grid")).toBeNull());
    expect(within(dialog).getByRole("heading", { name: "Mini games" })).toBeTruthy();
  });

  it("completes computer turn asynchronously and cancels stale move on mid-turn restart", () => {
    const audioCtor = vi.fn();
    vi.stubGlobal("AudioContext", audioCtor);

    render(<SignalGrid audio={false} toggleAudio={vi.fn()} back={vi.fn()} thinkDelayMs={150} />);

    const game = screen.getByTestId("signal-grid");
    const cell0 = screen.getByRole("button", { name: /Row 1, Column 1,/ });
    fireEvent.click(cell0);

    expect(cell0.getAttribute("data-owner")).toBe("player");
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/Computer is choosing/);
    // Clicking while computer is thinking is blocked gracefully.
    fireEvent.click(screen.getByRole("button", { name: /Row 1, Column 2,/ }));
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/Wait for Computer/);

    // Complete computer turn and verify the transient wait notice clears.
    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(game.querySelectorAll("[data-owner='computer']").length).toBe(1);
    expect(game.getAttribute("data-turn")).toBe("player");
    expect(screen.getByTestId("signal-grid-status").textContent).toBe(
      "Your turn — claim an open node.",
    );
    expect(audioCtor).not.toHaveBeenCalled();

    // Clicking an occupied cell warns without changing turn.
    fireEvent.click(cell0);
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(
      /That node is already claimed/,
    );
    expect(game.getAttribute("data-turn")).toBe("player");

    // Mid-turn Restart cancels the pending computer turn cleanly.
    fireEvent.click(screen.getByRole("button", { name: /Row 1, Column 4,/ }));
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/Computer is choosing/);
    fireEvent.click(screen.getByRole("button", { name: "Restart" }));
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(game.querySelectorAll("[data-owner='player']").length).toBe(0);
    expect(game.querySelectorAll("[data-owner='computer']").length).toBe(0);
    expect(screen.getByTestId("signal-grid-player-score").textContent).toContain("0");
    expect(screen.getByTestId("signal-grid-computer-score").textContent).toContain("0");
  });

  it("supports difficulty switching, Pass & Play mode, and keyboard grid navigation", () => {
    render(<SignalGrid audio={false} toggleAudio={vi.fn()} back={vi.fn()} thinkDelayMs={50} />);

    // Difficulty switch updates description.
    expect(screen.getByTestId("signal-grid-difficulty-desc").textContent).toMatch(/^Tactical:/);
    fireEvent.click(screen.getByRole("button", { name: "Casual" }));
    expect(screen.getByTestId("signal-grid-difficulty-desc").textContent).toMatch(/^Casual:/);

    // Keyboard navigation moves focus across grid cells with wrapping.
    const board = screen.getByTestId("signal-grid-board");
    const cells = within(board).getAllByRole("button");
    cells[0].focus();
    fireEvent.keyDown(cells[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(cells[1]);
    fireEvent.keyDown(cells[1], { key: "ArrowDown" });
    expect(document.activeElement).toBe(cells[5]);
    fireEvent.keyDown(cells[5], { key: "End" });
    expect(document.activeElement).toBe(cells[7]);
    fireEvent.keyDown(cells[7], { key: "Home" });
    expect(document.activeElement).toBe(cells[4]);
    fireEvent.keyDown(cells[4], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(cells[7]);
    fireEvent.keyDown(cells[7], { key: "ArrowUp" });
    expect(document.activeElement).toBe(cells[3]);

    // Pass & Play mode alternates human turns without scheduling a computer timer.
    fireEvent.click(screen.getByRole("button", { name: "Pass & Play" }));
    fireEvent.click(cells[0]);
    expect(cells[0].getAttribute("data-owner")).toBe("player");
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/Player 2's turn/);
    fireEvent.click(cells[1]);
    expect(cells[1].getAttribute("data-owner")).toBe("computer");
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/Your turn/);
  });

  it("focuses Play again on win and resets the board cleanly", () => {
    const almostWon = createStateFromBoard(boardWith({ 0: "player", 1: "player" }), "player");
    render(
      <SignalGrid
        audio={false}
        toggleAudio={vi.fn()}
        back={vi.fn()}
        initialState={almostWon}
        thinkDelayMs={50}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Row 1, Column 3,/ }));
    expect(screen.getByTestId("signal-grid-status").textContent).toMatch(/You win — 3 in a row!/);
    const playAgain = screen.getByRole("button", { name: "Play again" });
    expect(document.activeElement).toBe(playAgain);

    fireEvent.click(playAgain);
    const game = screen.getByTestId("signal-grid");
    expect(game.querySelectorAll("[data-owner='player']").length).toBe(0);
    expect(game.querySelectorAll("[data-owner='computer']").length).toBe(0);

    const cells = within(screen.getByTestId("signal-grid-board")).getAllByRole("button");
    expect(document.activeElement).toBe(cells[0]);
    fireEvent.keyDown(cells[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(cells[1]);
  });
});
