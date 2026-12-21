import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DSAPet } from "@/components/pet/DSAPet";
import { ExperienceSettings } from "@/components/settings/ExperienceSettings";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import { CompanionProvider } from "@/lib/pet/companion-context";
import { PetActivityProvider, useReportPetEvent } from "@/lib/pet/pet-context";
import { SESSION_SLEEP_MS, SESSION_SLEEPY_MS } from "@/lib/pet/pet-interactions";
import type { PetServerSnapshot } from "@/lib/pet/pet.functions";
import { ProgressAccessContext } from "@/lib/progress-store";
import type {
  BrowserProgressRepository,
  BrowserProgressSnapshot,
} from "@/lib/progress/browser-repository";
import { SoundscapeProvider } from "@/lib/soundscape";
import { ThemeProvider } from "@/lib/theme";

const syncPetStateMock =
  vi.fn<(input: { data: { expectedUserId: string } }) => Promise<PetServerSnapshot>>();
const updatePetCosmeticMock = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: "/" } }),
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
  syncPetState: (input: { data: { expectedUserId: string } }) => syncPetStateMock(input),
  updatePetCosmetic: (input: unknown) => updatePetCosmeticMock(input),
}));

const USER_A = "00000000-0000-4000-8000-000000000011";

function makeAuth(userId: string | null): AuthContextType {
  return {
    user: userId
      ? { id: userId, email: "test@example.com", name: "Coder", avatarUrl: null, username: "coder" }
      : null,
    status: userId ? "authenticated" : "unauthenticated",
    error: null,
    isAuthenticated: Boolean(userId),
    isLoading: false,
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
  };
}

function makeRepo(initial: BrowserProgressSnapshot) {
  let snapshot = initial;
  const listeners = new Set<() => void>();
  const repository = {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    getConfirmedProgress: () => snapshot.progress,
    hasVolatileData: () => false,
    start: vi.fn(),
    sync: vi.fn(async () => true),
    patch: vi.fn(() => true),
    saveNoteDraft: vi.fn(() => true),
    reset: vi.fn(() => true),
    dispose: vi.fn(),
  } as unknown as BrowserProgressRepository;

  return {
    repository,
    emit(next: Partial<BrowserProgressSnapshot>) {
      snapshot = { ...snapshot, ...next };
      listeners.forEach((listener) => listener());
    },
  };
}

function EventEmitterButton() {
  const report = useReportPetEvent();
  return (
    <button type="button" onClick={() => report("encourage")}>
      Emit Encourage
    </button>
  );
}

function stubMatchMedia() {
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
}

function stubResizeObserver() {
  if (typeof globalThis.ResizeObserver === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
}

beforeEach(() => {
  localStorage.clear();
  syncPetStateMock.mockReset();
  updatePetCosmeticMock.mockReset();
  stubMatchMedia();
  stubResizeObserver();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Interactive companion behaviours", () => {
  it("supports petting, feeding, duplicate-sync protection, and empty treat handling", async () => {
    const controller = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 20,
      awardedCount: 2,
      lastSolvedAt: new Date().toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    render(
      <AuthContext.Provider value={makeAuth(USER_A)}>
        <ProgressAccessContext.Provider
          value={{ owner: `account:${USER_A}`, ready: true, repository: controller.repository }}
        >
          <CompanionProvider>
            <PetActivityProvider>
              <EventEmitterButton />
              <DSAPet />
            </PetActivityProvider>
          </CompanionProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );

    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));

    expect(await screen.findByTestId("pet-treat-balance")).toBeTruthy();
    expect(screen.getByTestId("pet-treat-balance").textContent).toBe("×2");

    // Petting sets petting interaction state and displays affectionate text.
    fireEvent.click(screen.getByRole("button", { name: "Pet Gizmo" }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-interaction")).toBe("petting");
    expect(screen.getByText(/tickles/i)).toBeTruthy();

    // Feeding deducts exactly 1 treat and persists it under the user's owner key.
    fireEvent.click(screen.getByRole("button", { name: /Feed Gizmo Microchip Cookie/ }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-interaction")).toBe("eating");
    expect(screen.getByTestId("pet-treat-balance").textContent).toBe("×1");
    expect(
      JSON.parse(localStorage.getItem(`dsa-studio:pet-interactions-v1:account:${USER_A}`) ?? "{}")
        .spentTreats,
    ).toBe(1);

    // Duplicate server sync with unchanged awardedCount must NOT mint extra treats.
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 20,
      awardedCount: 2,
      lastSolvedAt: new Date().toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });
    act(() => {
      controller.emit({
        progress: {
          "two-sum": {
            completed: true,
            bookmarked: true,
            needsRevision: false,
            notes: "",
            whiteboard: "",
            completedAt: new Date().toISOString(),
            lastRevisedAt: null,
          },
        },
        pending: 0,
        status: "idle",
      });
    });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("pet-treat-balance").textContent).toBe("×1");

    // Feed second treat after cooldown window expires -> 0 left -> friendly empty message.
    const realNow = Date.now();
    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(realNow + 2000);
    fireEvent.click(screen.getByRole("button", { name: /Feed Gizmo Microchip Cookie/ }));
    expect(screen.getByTestId("pet-treat-balance").textContent).toBe("×0");

    nowSpy.mockReturnValue(realNow + 4000);
    fireEvent.click(screen.getByRole("button", { name: /Feed Gizmo Microchip Cookie/ }));
    expect(screen.getByTestId("pet-treat-balance").textContent).toBe("×0");
    expect(screen.getByText(/Out of Microchip Cookies/i)).toBeTruthy();

    // Encouraging event shows supportive zero-shame reaction without touching XP or treats.
    fireEvent.click(screen.getByRole("button", { name: "Emit Encourage" }));
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-interaction")).toBe(
      "encouraging",
    );
    expect(screen.getByText(/Don't worry, try again!/i)).toBeTruthy();
    expect(screen.getByText("20 XP total")).toBeTruthy();
    nowSpy.mockRestore();
  });

  it("celebrates a 3-day streak milestone only once per owner", async () => {
    const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString();
    const entry = (completedAt: string) => ({
      completed: true,
      bookmarked: false,
      needsRevision: false,
      notes: "",
      whiteboard: "",
      completedAt,
      lastRevisedAt: null,
    });

    const controller = makeRepo({
      progress: {
        "two-sum": entry(day(2)),
        "flood-fill": entry(day(1)),
      },
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 20,
      awardedCount: 2,
      lastSolvedAt: day(1),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    render(
      <AuthContext.Provider value={makeAuth(USER_A)}>
        <ProgressAccessContext.Provider
          value={{ owner: `account:${USER_A}`, ready: true, repository: controller.repository }}
        >
          <CompanionProvider>
            <PetActivityProvider>
              <DSAPet />
            </PetActivityProvider>
          </CompanionProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 30,
      awardedCount: 3,
      lastSolvedAt: day(0),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: ["01-matrix"],
      level: 1,
    });
    act(() => {
      controller.emit({
        progress: {
          "two-sum": entry(day(2)),
          "flood-fill": entry(day(1)),
          "01-matrix": entry(day(0)),
        },
        pending: 0,
        status: "idle",
      });
    });

    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText("3-day streak! Streak firmware upgraded!")).toBeTruthy();
    expect(screen.getByText("Problem solved! +10 XP. 3-day streak!")).toBeTruthy();
    expect(
      JSON.parse(localStorage.getItem(`dsa-studio:pet-interactions-v1:account:${USER_A}`) ?? "{}")
        .celebratedStreaks,
    ).toEqual([3]);

    // Next solve on the same 3-day streak must NOT celebrate the 3-day milestone again.
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 40,
      awardedCount: 4,
      lastSolvedAt: day(0),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: ["3sum"],
      level: 1,
    });
    act(() => {
      controller.emit({
        progress: {
          "two-sum": entry(day(2)),
          "flood-fill": entry(day(1)),
          "01-matrix": entry(day(0)),
          "3sum": entry(day(0)),
        },
        pending: 0,
        status: "idle",
      });
    });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(3));
    expect(screen.queryByText(/3-day streak!/i)).toBeNull();
  });

  it("falls asleep after inactivity and wakes smoothly on user interaction", async () => {
    vi.useFakeTimers();
    const { unmount } = render(
      <AuthContext.Provider value={makeAuth(null)}>
        <ProgressAccessContext.Provider value={{ owner: "guest", ready: true, repository: null }}>
          <CompanionProvider>
            <PetActivityProvider>
              <DSAPet />
            </PetActivityProvider>
          </CompanionProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );

    const widget = screen.getByTestId("dsa-pet-widget");
    expect(widget.getAttribute("data-interaction")).toBe("none");

    act(() => {
      vi.advanceTimersByTime(SESSION_SLEEPY_MS + 100);
    });
    expect(widget.getAttribute("data-interaction")).toBe("none");

    act(() => {
      vi.advanceTimersByTime(SESSION_SLEEP_MS - SESSION_SLEEPY_MS + 100);
    });
    expect(widget.getAttribute("data-interaction")).toBe("sleeping");
    expect(screen.getByText("Zzz")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(widget.getAttribute("data-interaction")).toBe("waking");
    unmount();
  });

  it("persists companion sound effects toggle & volume independently of background music", async () => {
    const audioPlay = vi.fn(async () => {});
    const audioPause = vi.fn();
    vi.stubGlobal(
      "Audio",
      class {
        public loop = false;
        public volume = 1;
        public preload = "none";
        public src = "";
        public play = audioPlay;
        public pause = audioPause;
      },
    );

    render(
      <AuthContext.Provider value={makeAuth(null)}>
        <ProgressAccessContext.Provider value={{ owner: "guest", ready: true, repository: null }}>
          <ThemeProvider>
            <SoundscapeProvider>
              <CompanionProvider>
                <ExperienceSettings />
              </CompanionProvider>
            </SoundscapeProvider>
          </ThemeProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );

    const sfxToggle = screen.getByRole("switch", { name: "Toggle companion sound effects" });
    const bgmToggle = screen.getByRole("switch", { name: "Toggle background music" });
    expect(sfxToggle.getAttribute("aria-checked")).toBe("true");
    expect(bgmToggle.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(sfxToggle);
    expect(sfxToggle.getAttribute("aria-checked")).toBe("false");
    expect(bgmToggle.getAttribute("aria-checked")).toBe("false");
    expect(JSON.parse(localStorage.getItem("dsa-studio:pet-sfx-v1:guest") ?? "{}").enabled).toBe(
      false,
    );
    expect(audioPlay).not.toHaveBeenCalled();

    vi.unstubAllGlobals();
  });
});
