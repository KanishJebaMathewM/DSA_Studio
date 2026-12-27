import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { getThemePreset, ThemeProvider, useTheme, type ThemePresetId } from "../src/lib/theme";

const presetKey = "dsa-studio-theme-preset";
const artworkKey = "dsa-studio-theme-artwork";

function ThemeControls() {
  const { preset, mode, setPreset, toggle } = useTheme();
  return (
    <>
      <p>{preset}</p>
      <p>{mode}</p>
      <button onClick={() => setPreset("muted-plum")}>Muted Plum</button>
      <button onClick={() => setPreset("warm-paper")}>Warm Paper</button>
      <button onClick={() => setPreset("cozy-room")}>Copper Canyon</button>
      <button onClick={toggle}>Toggle mode</button>
    </>
  );
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-artwork");
});

describe("palette-only workspace themes", () => {
  it.each(["muted-plum", "warm-paper"] as ThemePresetId[])(
    "restores %s without enabling artwork",
    (preset) => {
      localStorage.setItem(presetKey, preset);
      localStorage.setItem(artworkKey, "true");
      localStorage.setItem("dsa-sheet-theme", "dark");
      render(
        <ThemeProvider>
          <ThemeControls />
        </ThemeProvider>,
      );

      expect(screen.getByText(preset)).toBeTruthy();
      expect(getThemePreset(preset).hasArtwork).toBe(false);
      expect(document.documentElement.getAttribute("data-theme")).toBe(preset);
      expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("false");
      expect(document.documentElement.classList.contains("dark")).toBe(true);
    },
  );

  it("persists selections and preserves the existing artwork preference", () => {
    localStorage.setItem(artworkKey, "true");
    render(
      <ThemeProvider>
        <ThemeControls />
      </ThemeProvider>,
    );
    for (const [name, id] of [
      ["Muted Plum", "muted-plum"],
      ["Warm Paper", "warm-paper"],
    ]) {
      fireEvent.click(screen.getByRole("button", { name }));
      expect(localStorage.getItem(presetKey)).toBe(id);
      expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("false");
    }
    fireEvent.click(screen.getByRole("button", { name: "Toggle mode" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("warm-paper");
    fireEvent.click(screen.getByRole("button", { name: "Copper Canyon" }));
    expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("true");
    expect(localStorage.getItem(artworkKey)).toBe("true");
  });
});
