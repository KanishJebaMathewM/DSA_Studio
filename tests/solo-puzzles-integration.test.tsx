import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MiniGames } from "@/components/arcade/MiniGames";

afterEach(cleanup);

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const status = () => screen.getByRole("status").textContent;
const choose = (round: number) =>
  fireEvent.change(screen.getByRole("combobox", { name: "Choose round" }), {
    target: { value: String(round) },
  });

async function open(name: RegExp) {
  render(
    <>
      <main>Study session</main>
      <MiniGames />
    </>,
  );
  fireEvent.click(button("Mini games"));
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).queryByRole("combobox")).toBeNull();
  fireEvent.click(button(name));
  await within(dialog).findByRole("combobox");
  expect(dialog.querySelector("canvas")).toBeNull();
  return dialog;
}

describe("Solo puzzles in Arcade", () => {
  it("guides the exact Signal Window tutorial, advances and restarts", async () => {
    const dialog = await open(/Signal Window/);
    expect(dialog.getAttribute("data-game")).toBe("signal-window");
    expect(status()).toContain("Too small · 6 < 9");
    expect(status()).toContain("3 short. Extend right to add 5.");
    fireEvent.click(button("Extend right"));
    expect(status()).toContain("Too large · 11 > 9");
    expect(status()).toContain("2 over target. Shrink left to drop 2.");
    fireEvent.click(button("Shrink left"));
    expect(status()).toContain("Match · 9 = 9");
    expect(status()).toContain("Round complete");
    expect(screen.getByText(/Selected window · 4 \+ 5/)).toBeTruthy();
    expect(document.activeElement).toBe(button("Next round"));
    fireEvent.click(button("Next round"));
    expect(screen.getByRole("option", { selected: true }).textContent).toBe("Round 1");
    expect(status()).toContain("3 < 6");
    fireEvent.click(button("Extend right"));
    fireEvent.click(button("Restart"));
    expect(status()).toContain("3 < 6");
    expect(document.activeElement?.textContent).toBe("Match the energy target");
  });

  it("allows off-hint moves, explains a missed solution and never suggests an impossible move", async () => {
    await open(/Signal Window/);
    const shrink = button("Shrink left");
    const extend = button("Extend right");
    fireEvent.click(shrink);
    fireEvent.click(shrink);
    expect(screen.getByText(/Empty window/)).toBeTruthy();
    expect(shrink.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(shrink);
    expect(status()).toContain("9 short");
    fireEvent.click(extend);
    fireEvent.click(shrink);
    expect(status()).toContain("No match remains ahead. Restart");
    for (let i = 0; i < 4; i++) fireEvent.click(extend);
    expect(extend.getAttribute("aria-disabled")).toBe("true");
    expect(status()).toContain("6 < 9");
    expect(status()).not.toMatch(/Extend|undefined/);
    fireEvent.click(button("Restart"));
    expect(status()).toContain("Extend right to add 5");
    choose(4);
    expect(status()).toContain("8 < 16");
  });

  it("explains blocked tasks, preserves the sequence and accepts an alternate order", async () => {
    const dialog = await open(/Launch Order/);
    expect(dialog.getAttribute("data-game")).toBe("launch-order");
    const launch = button(/Launch/);
    const order = screen.getByRole("list", { name: "Completed order" });
    fireEvent.click(launch);
    expect(status()).toBe("Launch is blocked. Missing prerequisites: B (Power), C (Controls).");
    expect(within(order).queryAllByRole("listitem")).toHaveLength(0);
    fireEvent.click(button(/Blueprint/));
    fireEvent.click(button(/Power/));
    fireEvent.click(launch);
    expect(status()).toBe("Launch is blocked. Missing prerequisite: C (Controls).");
    expect(
      within(order)
        .getAllByRole("listitem")
        .map((el) => el.textContent),
    ).toEqual(["A", "B"]);
    expect(button(/Controls/).textContent).toContain("Ready");
    fireEvent.click(button("Restart"));
    expect(within(order).queryAllByRole("listitem")).toHaveLength(0);
    for (const task of [/Blueprint/, /Controls/, /Power/, /Launch/]) fireEvent.click(button(task));
    expect(order.textContent).toBe("ACBD");
    expect(status()).toContain("Round complete");
    expect(document.activeElement).toBe(button("Next round"));
    fireEvent.click(button("Next round"));
    expect(button(/Solar panels/)).toBeTruthy();
    choose(4);
    for (const task of [/Hull/, /Telemetry/, /Heat shield/, /Reentry/, /Landing gear/, /Touchdown/])
      fireEvent.click(button(task));
    fireEvent.click(button("Back to tutorial"));
    expect(status()).toContain("Blueprint");
  });

  it.each([/Launch Order/, /Signal Window/])(
    "returns to the selected card and reopens a fresh tutorial for %s",
    async (name) => {
      await open(name);
      choose(3);
      fireEvent.click(button("All games"));
      expect(document.activeElement).toBe(button(name));
      fireEvent.click(button(name));
      expect((await screen.findByRole("option", { selected: true })).textContent).toBe("Tutorial");
      fireEvent.click(button("Close mini games"));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.getByRole("main").textContent).toBe("Study session");
    },
  );
});
