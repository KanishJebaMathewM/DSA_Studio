import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";

let broken = true;
function Puzzle() {
  if (broken) throw new Error("Puzzle render failed");
  return <p>Recovered puzzle</p>;
}

vi.mock("@/components/arcade/signal-window/SignalWindow", () => ({ default: Puzzle }));
vi.mock("@/components/arcade/launch-order/LaunchOrder", () => ({ default: Puzzle }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  broken = true;
});

it.each(["Signal Window", "Launch Order"])(
  "recovers from %s render failures without closing Arcade",
  async (name) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MiniGames />);
    fireEvent.click(screen.getByRole("button", { name: "Mini games" }));
    const open = () => fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }));
    open();
    const alert = await screen.findByRole("alert");
    expect(screen.getByRole("dialog", { name })).toBeTruthy();
    fireEvent.click(within(alert).getByRole("button", { name: "All games" }));
    open();
    const retry = await screen.findByRole("button", { name: "Try again" });
    expect(document.activeElement).toBe(retry);
    broken = false;
    fireEvent.click(retry);
    expect(await screen.findByText("Recovered puzzle")).toBeTruthy();
  },
);
