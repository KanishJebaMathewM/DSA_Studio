import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

import { ThemeProvider, useTheme } from "@/lib/theme";
import { ThemeBackground } from "@/components/ThemeBackground";
import { AppSidebar } from "@/components/AppSidebar";
import { SidebarProvider } from "@/components/ui/sidebar";

const SNOWFALL_KEY = "dsa-studio-snowfall-enabled";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to }: { children: ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
    useRouterState: (opts: any) =>
      opts?.select ? opts.select({ location: { pathname: "/" } }) : { location: { pathname: "/" } },
  };
});

function stubMotion(matches: boolean) {
  const query = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal("matchMedia", () => query);
  return (value: boolean) => {
    query.matches = value;
    query.dispatchEvent(new Event("change"));
  };
}

function stubDefaultMotion() {
  const query = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => query);
}

function renderWithTheme(ui: ReactNode) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

function renderWithSidebar(ui: ReactNode) {
  return render(
    <ThemeProvider>
      <SidebarProvider defaultOpen>{ui}</SidebarProvider>
    </ThemeProvider>,
  );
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
      wrapper: ({ children }: { children: ReactNode }) => (
        <ThemeProvider>{children}</ThemeProvider>
      ),
    });
    expect(result.current.isSnowfallEnabled).toBe(false);

    renderWithSidebar(<AppSidebar />);
    const snow = screen.getByRole("button", { name: /Snow/i });
    expect(snow.getAttribute("aria-pressed")).toBe("false");
    expect(document.querySelector(".snowfall-layer")).toBeNull();
  });

  it("renders exactly 240 particles when snowfall is enabled", async () => {
    const { result } = renderHook(() => useTheme(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <ThemeProvider>{children}</ThemeProvider>
      ),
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
    renderWithSidebar(
      <>
        <AppSidebar />
        <ThemeBackground />
      </>,
    );

    const snow = screen.getByRole("button", { name: /Snow/i });
    expect(snow.getAttribute("aria-pressed")).toBe("false");

    act(() => {
      fireEvent.click(snow);
    });
    expect(snow.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");

    // Simulate a page reload: unmount everything, then remount.
    cleanup();
    renderWithSidebar(
      <>
        <AppSidebar />
        <ThemeBackground />
      </>,
    );

    const snowAgain = screen.getByRole("button", { name: /Snow/i });
    await waitFor(() => {
      expect(snowAgain.getAttribute("aria-pressed")).toBe("true");
    });
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).not.toBeNull();
    });
  });

  it("suppresses the snowfall animation under prefers-reduced-motion: reduce", async () => {
    stubMotion(true);

    renderWithSidebar(
      <>
        <AppSidebar />
        <ThemeBackground />
      </>,
    );

    const snow = screen.getByRole("button", { name: /Snow/i });
    await waitFor(() => {
      expect(snow.getAttribute("aria-pressed")).toBe("false");
    });

    // Enable snowfall through the actual preference mechanism (the sidebar toggle).
    act(() => {
      fireEvent.click(snow);
    });
    expect(snow.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem(SNOWFALL_KEY)).toBe("true");

    // Even though the preference is enabled, reduced motion suppresses the layer.
    // The assertion runs only after the preference is confirmed enabled, so a null
    // layer can no longer be mistaken for "preference not yet restored".
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).toBeNull();
    });

    // Normal-motion users are not affected by the reduced-motion path.
    cleanup();
    stubMotion(false);
    renderWithSidebar(
      <>
        <AppSidebar />
        <ThemeBackground />
      </>,
    );

    const snowNormal = screen.getByRole("button", { name: /Snow/i });
    await waitFor(() => {
      expect(snowNormal.getAttribute("aria-pressed")).toBe("true");
    });
    await waitFor(() => {
      expect(document.querySelector(".snowfall-layer")).not.toBeNull();
    });
  });
});
