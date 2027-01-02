import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { ThemeProvider, useTheme } from "@/lib/theme";
import { ThemeBackground } from "@/components/ThemeBackground";
import { ThemeSelector } from "@/components/ThemeSelector";

const SNOWFALL_KEY = "dsa-studio-snowfall-enabled";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
    useRouterState: (opts: { select?: (state: { location: { pathname: string } }) => unknown }) =>
      opts?.select ? opts.select({ location: { pathname: "/" } }) : { location: { pathname: "/" } },
  };
});

function stubMotion(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => query);
  return {
    query,
    set: (value: boolean) => {
      query.matches = value;
      query.dispatchEvent(new Event("change"));
    },
  };
}

function stubDefaultMotion() {
  const query = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => query);
}

function renderWithTheme(ui: ReactNode) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

beforeEach(() => {
  localStorage.removeItem(SNOWFALL_KEY);
  stubDefaultMotion();
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(SNOWFALL_KEY);
  vi.unstubAllGlobals();
});

describe("snowfall preference regressions", () => {
  it("starts disabled in a fresh session: aria-pressed=false and no snowfall layer", () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>,
    });
    expect(result.current.isSnowfallEnabled).toBe(false);

    renderWithTheme(
      <>
        <ThemeSelector />
        <ThemeBackground />
      </>,
    );

    // Open the Theme Library so the Snowfall switch is in the DOM.
    fireEvent.click(screen.getByRole("button", { name: /Open theme library/i }));

    const snow = screen.getByRole("switch", { name: /Snowfall/i });
    expect(snow.getAttribute("aria-checked")).toBe("false");
    expect(document.querySelector(".snowfall-layer")).toBeNull();
  });

  it("pauses and resumes the snowfall layer on document visibility change", async () => {
    renderWithTheme(
      <>
        <ThemeSelector />
        <ThemeBackground />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Open theme library/i }));

    const snow = screen.getByRole("switch", { name: /Snowfall/i });
    await waitFor(() => {
      expect(snow.getAttribute("aria-checked")).toBe("false");
    });

    // Enable snowfall through the actual toggle.
    act(() => {
      fireEvent.click(snow);
    });
    expect(snow.getAttribute("aria-checked")).toBe("true");

    const layer = await waitFor(() => {
      const node = document.querySelector(".snowfall-layer");
      expect(node).not.toBeNull();
      return node!;
    });

    // jsdom does not run CSS animations, so we assert the visibility-event → CSS
    // variable contract, not actual playback.
    expect(layer.style.getPropertyValue("--play")).toBe("running");

    // Document becomes hidden: the visibilitychange handler pauses playback.
    act(() => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(layer.style.getPropertyValue("--play")).toBe("paused");

    // Document becomes visible again: playback resumes.
    act(() => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(layer.style.getPropertyValue("--play")).toBe("running");
  });

  it("renders exactly 240 particles when snowfall is enabled", async () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }: { children: ReactNode }) => <ThemeProvider>{children}</ThemeProvider>,
    });
    act(() => {
      result.current.setIsSnowfallEnabled(true);
    });
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");

    renderWithTheme(<ThemeBackground />);
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).not.toBeNull();
    });
    const particles = document.querySelectorAll(".snow-particle");
    expect(particles.length).toBe(240);
  });

  it("persists the enabled preference in localStorage and restores it after a reload", async () => {
    renderWithTheme(
      <>
        <ThemeSelector />
        <ThemeBackground />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Open theme library/i }));

    const snow = screen.getByRole("switch", { name: /Snowfall/i });
    expect(snow.getAttribute("aria-checked")).toBe("false");

    act(() => {
      fireEvent.click(snow);
    });
    expect(snow.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");

    // Simulate a page reload: unmount everything, then remount.
    cleanup();
    renderWithTheme(
      <>
        <ThemeSelector />
        <ThemeBackground />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Open theme library/i }));

    const snowAgain = screen.getByRole("switch", { name: /Snowfall/i });
    await waitFor(() => {
      expect(snowAgain.getAttribute("aria-checked")).toBe("true");
    });
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).not.toBeNull();
    });
  });

  it("suppresses the snowfall animation under prefers-reduced-motion: reduce", async () => {
    const { set } = stubMotion(true);

    renderWithTheme(
      <>
        <ThemeSelector />
        <ThemeBackground />
      </>,
    );

    fireEvent.click(screen.getByRole("button", { name: /Open theme library/i }));

    const snow = screen.getByRole("switch", { name: /Snowfall/i });
    await waitFor(() => {
      expect(snow.getAttribute("aria-checked")).toBe("false");
    });

    // Enable snowfall through the actual preference mechanism (the Theme Library switch).
    act(() => {
      fireEvent.click(snow);
    });
    expect(snow.getAttribute("aria-checked")).toBe("true");
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");

    // Even though the preference is enabled, reduced motion suppresses the layer.
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).toBeNull();
    });

    // Switch to normal motion WITHOUT unmounting or remounting, exercising the
    // live media-query subscription in useReducedMotion.
    set(false);
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).not.toBeNull();
    });

    // Switch back to reduced motion on the same mock object.
    set(true);
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).toBeNull();
    });
  });
});
