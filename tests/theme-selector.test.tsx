import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeSelector } from "@/components/ThemeSelector";
import { THEME_PRESETS, ThemeProvider } from "@/lib/theme";

function renderThemeSelector() {
  return render(
    <ThemeProvider>
      <ThemeSelector />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-theme-artwork");

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

afterEach(cleanup);

describe("ThemeSelector", () => {
  it("opens the popover, shows active theme, mode, and artwork state, and closes on Escape", async () => {
    renderThemeSelector();

    const trigger = screen.getByRole("button", { name: "Open theme library" });
    fireEvent.click(trigger);

    expect(screen.getByRole("heading", { name: "Theme Library" })).toBeTruthy();

    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector("[data-slot='active-theme-summary']")?.textContent).toContain(
      "Clean Slate",
    );
    expect(dialog.querySelector("[data-slot='artwork-status']")?.textContent).toBe("No artwork");

    const modeGroup = within(dialog).getByRole("group", { name: "Color mode" });
    expect(
      within(modeGroup).getByRole("button", { name: "Light" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      within(modeGroup).getByRole("button", { name: "Dark" }).getAttribute("aria-pressed"),
    ).toBe("false");

    // Switch to Dark mode from inside the picker
    fireEvent.click(within(modeGroup).getByRole("button", { name: "Dark" }));
    expect(
      within(modeGroup).getByRole("button", { name: "Dark" }).getAttribute("aria-pressed"),
    ).toBe("true");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    // Escape closes the popover and returns focus to trigger
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("renders lazy thumbnail images only and never uses full-size background URLs", () => {
    renderThemeSelector();
    fireEvent.click(screen.getByRole("button", { name: "Open theme library" }));

    const dialog = screen.getByRole("dialog");
    const presetsGroup = within(dialog).getByRole("group", { name: "Theme presets" });
    const fullBackgrounds = THEME_PRESETS.filter((p) => p.background).flatMap((p) => [
      p.background!.light,
      p.background!.dark,
    ]);

    const checkThumbs = (expectedThumbs: string[]) => {
      const images = Array.from(presetsGroup.querySelectorAll("img"));
      expect(images.map((img) => img.getAttribute("src"))).toEqual(expectedThumbs);
      for (const img of images) {
        expect(img.getAttribute("loading")).toBe("lazy");
        expect(img.getAttribute("decoding")).toBe("async");
        expect(fullBackgrounds).not.toContain(img.getAttribute("src"));
      }
    };

    checkThumbs(THEME_PRESETS.filter((p) => p.thumb).map((p) => p.thumb!.light));

    fireEvent.click(within(dialog).getByRole("button", { name: "Dark" }));
    checkThumbs(THEME_PRESETS.filter((p) => p.thumb).map((p) => p.thumb!.dark));
  });

  it("supports keyboard navigation across preset buttons", () => {
    renderThemeSelector();
    fireEvent.click(screen.getByRole("button", { name: "Open theme library" }));

    const presetsGroup = screen.getByRole("group", { name: "Theme presets" });
    const buttons = within(presetsGroup).getAllByRole("button");
    expect(buttons.length).toBe(THEME_PRESETS.length);

    buttons[0].focus();
    fireEvent.keyDown(buttons[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(buttons[1]);

    fireEvent.keyDown(buttons[1], { key: "End" });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);

    // Wraps from last to first on ArrowDown
    fireEvent.keyDown(buttons[buttons.length - 1], { key: "ArrowDown" });
    expect(document.activeElement).toBe(buttons[0]);

    // Wraps from first to last on ArrowUp
    fireEvent.keyDown(buttons[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);

    fireEvent.keyDown(buttons[buttons.length - 1], { key: "Home" });
    expect(document.activeElement).toBe(buttons[0]);
  });

  it("keeps the effects section visible and updates artwork state across presets", () => {
    renderThemeSelector();
    fireEvent.click(screen.getByRole("button", { name: "Open theme library" }));

    const dialog = screen.getByRole("dialog");
    const artworkToggle = within(dialog).getByRole("switch", { name: "Background Artwork" });

    // On Clean Slate (default), section stays rendered and switch is disabled
    expect(dialog.querySelector("[data-slot='theme-effects-section']")).not.toBeNull();
    expect(artworkToggle.hasAttribute("disabled")).toBe(true);
    expect(artworkToggle.getAttribute("aria-checked")).toBe("false");

    // Select an artwork preset
    fireEvent.click(within(dialog).getByRole("button", { name: /Copper Canyon/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("cozy-room");
    expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("true");
    expect(within(dialog).getByText("Artwork on")).toBeTruthy();
    expect(artworkToggle.hasAttribute("disabled")).toBe(false);
    expect(artworkToggle.getAttribute("aria-checked")).toBe("true");

    // Toggle artwork off
    fireEvent.click(artworkToggle);
    expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("false");
    expect(within(dialog).getByText("Artwork off")).toBeTruthy();

    // Switch back to Clean Slate -> section stays visible, switch disabled
    fireEvent.click(within(dialog).getByRole("button", { name: /Clean Slate/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("clean-slate");
    expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("false");
    expect(dialog.querySelector("[data-slot='theme-effects-section']")).not.toBeNull();
    expect(artworkToggle.hasAttribute("disabled")).toBe(true);
    expect(within(dialog).getByText("No artwork")).toBeTruthy();

    // Reselecting an artwork preset preserves the saved artwork-off preference
    fireEvent.click(within(dialog).getByRole("button", { name: /Copper Canyon/ }));
    expect(document.documentElement.getAttribute("data-theme-artwork")).toBe("false");
    expect(within(dialog).getByText("Artwork off")).toBeTruthy();
    expect(artworkToggle.getAttribute("aria-checked")).toBe("false");
  });
});
