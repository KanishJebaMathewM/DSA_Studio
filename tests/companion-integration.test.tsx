import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DSAPet } from "@/components/pet/DSAPet";
import { ExperienceSettings } from "@/components/settings/ExperienceSettings";
import { AppHeader } from "@/components/AppHeader";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import { CompanionProvider } from "@/lib/pet/companion-context";
import { PetActivityProvider } from "@/lib/pet/pet-context";
import { getCompanionPrefsStorageKey } from "@/lib/pet/companion-preferences";
import { ProgressAccessContext } from "@/lib/progress-store";
import { SearchProvider } from "@/lib/search-context";
import {
  SOUNDSCAPE_STORAGE_KEY,
  SOUNDSCAPE_VOLUME_STORAGE_KEY,
  SoundscapeProvider,
} from "@/lib/soundscape";
import { ThemeProvider } from "@/lib/theme";
import { SidebarProvider } from "@/components/ui/sidebar";

const mockAudioPlay = vi.fn(async () => {});
const mockAudioPause = vi.fn();
const mockAudioInstances: MockAudio[] = [];

class MockAudio {
  src: string;
  loop = false;
  volume = 0.35;
  preload = "none";
  play = mockAudioPlay;
  pause = mockAudioPause;
  constructor(src: string) {
    this.src = src;
    mockAudioInstances.push(this);
  }
}

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string; href: string } }) => unknown;
  }) => select({ location: { pathname: "/settings", href: "/settings" } }),
  useNavigate: () => vi.fn(),
  Link: ({
    children,
    to,
    ...rest
  }: {
    children: React.ReactNode;
    to: string;
    [key: string]: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/pet/pet.functions", () => ({
  syncPetState: vi.fn(),
  updatePetCosmetic: vi.fn(),
}));

const GUEST_AUTH: AuthContextType = {
  user: null,
  status: "unauthenticated",
  error: null,
  isAuthenticated: false,
  isLoading: false,
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
};

function renderWithProviders(node: React.ReactNode) {
  return render(
    <AuthContext.Provider value={GUEST_AUTH}>
      <ProgressAccessContext.Provider value={{ owner: "guest", ready: true, repository: null }}>
        <ThemeProvider>
          <SoundscapeProvider>
            <SearchProvider>
              <SidebarProvider>
                <CompanionProvider>
                  <PetActivityProvider>{node}</PetActivityProvider>
                </CompanionProvider>
              </SidebarProvider>
            </SearchProvider>
          </SoundscapeProvider>
        </ThemeProvider>
      </ProgressAccessContext.Provider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  mockAudioPlay.mockClear();
  mockAudioPlay.mockResolvedValue(undefined);
  mockAudioPause.mockClear();
  mockAudioInstances.length = 0;
  vi.stubGlobal("Audio", MockAudio);
  vi.stubGlobal(
    "ResizeObserver",
    class MockResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  localStorage.setItem(
    "dsa-sheet-progress-v1",
    JSON.stringify({
      "fizz-buzz": {
        completed: true,
        bookmarked: false,
        needsRevision: false,
        notes: "",
        whiteboard: "",
        completedAt: new Date().toISOString(),
        lastRevisedAt: null,
      },
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Personal companion system & Experience Settings", () => {
  it("switches characters while preserving progress, previews without mutating selection, and toggles visibility cleanly", async () => {
    renderWithProviders(
      <>
        <ExperienceSettings />
        <DSAPet />
      </>,
    );

    // Default is Gizmo.
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-companion-id")).toBe("gizmo");

    // Preview Mochi without changing the saved selection.
    fireEvent.click(screen.getByRole("button", { name: "Preview Mochi" }));
    expect(screen.getByTestId("companion-preview-dialog")).toBeTruthy();
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-companion-id")).toBe("gizmo");

    // Close preview without confirming.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-companion-id")).toBe("gizmo");

    // Choose Pixel directly.
    fireEvent.click(screen.getByRole("button", { name: "Select Pixel" }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-companion-id")).toBe("pixel");

    // Open Pixel panel and verify XP from solved problem is preserved.
    fireEvent.click(screen.getByRole("button", { name: /Open Pixel/ }));
    expect(await screen.findByText("10 XP total", {}, { timeout: 10_000 })).toBeTruthy();
    expect(screen.getByText("Pixel is Level 1!")).toBeTruthy();

    // Disable coding companion completely — widget unmounts, preference keeps Pixel.
    fireEvent.click(screen.getByRole("switch", { name: "Enable coding companion" }));
    expect(screen.queryByTestId("dsa-pet-widget")).toBeNull();
    const saved = JSON.parse(localStorage.getItem(getCompanionPrefsStorageKey("guest")) ?? "{}");
    expect(saved.enabled).toBe(false);
    expect(saved.characterId).toBe("pixel");

    // Re-enable restores Pixel and its preserved XP.
    fireEvent.click(screen.getByRole("switch", { name: "Enable coding companion" }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-companion-id")).toBe("pixel");
    fireEvent.click(screen.getByRole("button", { name: /Open Pixel/ }));
    expect(await screen.findByText("10 XP total")).toBeTruthy();
  }, 15_000);

  it("removes music control from the navbar, manages single-instance audio & volume in settings, and applies reduced animations", async () => {
    renderWithProviders(
      <>
        <AppHeader title="Settings" />
        <ExperienceSettings />
        <DSAPet />
      </>,
    );

    // Confirm NO music toggle remains in the navbar while companion quick control stays.
    expect(screen.queryByRole("button", { name: /background music/i })).toBeNull();
    const navbarPetButton = screen.getByRole("button", { name: /Coding companion:/i });
    expect(navbarPetButton).toBeTruthy();
    fireEvent.click(navbarPetButton);
    expect(screen.getByTestId("pet-navbar-popover")).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Show coding companion" }));
    expect(screen.queryByTestId("dsa-pet-widget")).toBeNull();
    fireEvent.click(screen.getByRole("switch", { name: "Show coding companion" }));
    expect(screen.getByTestId("dsa-pet-widget")).toBeTruthy();
    fireEvent.click(navbarPetButton);

    // Single audio instance only (no duplicate player).
    expect(mockAudioInstances.length).toBe(1);
    const audio = mockAudioInstances[0];

    // Settings music switch enables playback and persists preference.
    const musicSwitch = screen.getByRole("switch", { name: "Toggle background music" });
    expect(musicSwitch.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(musicSwitch);

    await waitFor(() => {
      expect(mockAudioPlay).toHaveBeenCalledTimes(1);
      expect(musicSwitch.getAttribute("aria-checked")).toBe("true");
      expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("true");
    });

    // Adjusting volume slider updates audio.volume immediately and persists.
    const volumeSlider = screen.getByRole("slider", { name: "Background music volume" });
    expect(screen.getByTestId("music-volume-value").textContent).toBe("35%");
    fireEvent.keyDown(volumeSlider, { key: "ArrowRight" });
    await waitFor(() => {
      expect(screen.getByTestId("music-volume-value").textContent).toBe("36%");
      expect(audio.volume).toBe(0.36);
      expect(localStorage.getItem(SOUNDSCAPE_VOLUME_STORAGE_KEY)).toBe("0.36");
    });

    // Switching music off pauses playback cleanly and keeps the single instance.
    fireEvent.click(musicSwitch);
    await waitFor(() => {
      expect(mockAudioPause).toHaveBeenCalledTimes(1);
      expect(musicSwitch.getAttribute("aria-checked")).toBe("false");
      expect(localStorage.getItem(SOUNDSCAPE_STORAGE_KEY)).toBe("false");
    });
    expect(mockAudioInstances.length).toBe(1);

    // Motion preference applies reduced mode immediately to the companion.
    fireEvent.click(screen.getByRole("button", { name: /Reduced animations/i }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-motion-pref")).toBe("reduced");
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-movement-mode")).toBe("static");
  });

  it("shows playback error feedback and survives localStorage failures gracefully", async () => {
    mockAudioPlay.mockRejectedValueOnce(new Error("Autoplay blocked"));
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    try {
      renderWithProviders(<ExperienceSettings />);
      const musicSwitch = screen.getByRole("switch", { name: "Toggle background music" });
      fireEvent.click(musicSwitch);

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toMatch(/Playback couldn't start/i);
      expect(musicSwitch.getAttribute("aria-checked")).toBe("false");
    } finally {
      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });
});
