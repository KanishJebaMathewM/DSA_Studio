import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DSAPet } from "@/components/pet/DSAPet";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import { PetActivityProvider, useReportPetPracticing } from "@/lib/pet/pet-context";
import type { PetServerSnapshot } from "@/lib/pet/pet.functions";
import { ProgressAccessContext, type ProgressMap } from "@/lib/progress-store";
import type {
  BrowserProgressRepository,
  BrowserProgressSnapshot,
} from "@/lib/progress/browser-repository";

const mockState = {
  pathname: "/",
};

const syncPetStateMock =
  vi.fn<(input: { data: { expectedUserId: string } }) => Promise<PetServerSnapshot>>();
const updatePetCosmeticMock = vi.fn<
  (input: { data: { expectedUserId: string; cosmetic: string | null } }) => Promise<{
    equippedCosmetic: "none" | "star-pin" | "grad-cap" | null;
    persisted: boolean;
  }>
>();

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string } }) => unknown;
  }) => select({ location: { pathname: mockState.pathname } }),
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
  updatePetCosmetic: (input: { data: { expectedUserId: string; cosmetic: string | null } }) =>
    updatePetCosmeticMock(input),
}));

const USER_A = "00000000-0000-4000-8000-000000000001";
const USER_B = "00000000-0000-4000-8000-000000000002";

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

function StudyProbe({ active }: { active: boolean }) {
  useReportPetPracticing("study-test", active);
  return null;
}

function renderPet({
  userId,
  repo,
  ready = true,
  studying = false,
  guestProgress,
}: {
  userId: string | null;
  repo?: BrowserProgressRepository | null;
  ready?: boolean;
  studying?: boolean;
  guestProgress?: ProgressMap;
}) {
  if (!userId && guestProgress) {
    localStorage.setItem("dsa-sheet-progress-v1", JSON.stringify(guestProgress));
  }
  const owner = userId ? `account:${userId}` : "guest";
  return render(
    <AuthContext.Provider value={makeAuth(userId)}>
      <ProgressAccessContext.Provider value={{ owner, ready, repository: repo ?? null }}>
        <PetActivityProvider>
          <StudyProbe active={studying} />
          <DSAPet />
        </PetActivityProvider>
      </ProgressAccessContext.Provider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  mockState.pathname = "/";
  localStorage.clear();
  vi.useRealTimers();
  syncPetStateMock.mockReset();
  updatePetCosmeticMock.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("DSAPet integration", () => {
  it("hides Byte on the login route", () => {
    mockState.pathname = "/login";
    renderPet({ userId: null });
    expect(screen.queryByTestId("dsa-pet-widget")).toBeNull();
  });

  it("loads authenticated pet data without flashing fake 0 XP while loading", async () => {
    let resolveSync!: (value: PetServerSnapshot) => void;
    syncPetStateMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSync = resolve;
      }),
    );

    const { repository } = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    renderPet({ userId: USER_A, repo: repository });

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText(/Loading Gizmo's progress/i)).toBeTruthy();
    expect(screen.queryByText(/0 XP total/)).toBeNull();

    await act(async () => {
      resolveSync({
        persistenceMode: "ledger",
        xp: 220,
        awardedCount: 22,
        lastSolvedAt: new Date().toISOString(),
        unlockedCosmetics: ["star-pin", "grad-cap"],
        equippedCosmetic: "grad-cap",
        newlyAwardedIds: [],
        level: 3,
      });
    });

    expect(await screen.findByText("Gizmo is Level 3!")).toBeTruthy();
    expect(screen.getByText("220 XP total")).toBeTruthy();
    expect(screen.getByText("Happy")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Graduation Cap/ })).toBeTruthy();
  });

  it("awards XP and celebrates only after confirmed solve, ignoring pending and duplicate syncs", async () => {
    const nowIso = new Date().toISOString();
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 90,
      awardedCount: 9,
      lastSolvedAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    const controller = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    renderPet({ userId: USER_A, repo: controller.repository });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    // User was inactive 8 days → Missing you!
    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText("Missing you")).toBeTruthy();

    // Unconfirmed / pending or failed progress edit must NOT trigger XP sync.
    act(() => {
      controller.emit({
        progress: {
          "flood-fill": {
            completed: true,
            bookmarked: false,
            needsRevision: false,
            notes: "",
            whiteboard: "",
            completedAt: nowIso,
            lastRevisedAt: null,
          },
        },
        pending: 1,
        status: "error",
        error: "Network error",
      });
    });
    expect(syncPetStateMock).toHaveBeenCalledTimes(1);

    // Once server confirms the solve, syncPetState awards +10 XP & levels up to 2!
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 100,
      awardedCount: 10,
      lastSolvedAt: nowIso,
      unlockedCosmetics: ["star-pin"],
      equippedCosmetic: null,
      newlyAwardedIds: ["flood-fill"],
      level: 2,
    });

    act(() => {
      controller.emit({ pending: 0, status: "idle", error: null });
    });

    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Excited")).toBeTruthy();
    expect(screen.getByText("Connection restored! Hello friend!")).toBeTruthy();
    expect(screen.getByText("Gizmo is Level 2!")).toBeTruthy();

    // Repeated duplicate sync (empty newlyAwardedIds) must not increase XP.
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 100,
      awardedCount: 10,
      lastSolvedAt: nowIso,
      unlockedCosmetics: ["star-pin"],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 2,
    });

    act(() => {
      controller.emit({
        progress: {
          "flood-fill": {
            completed: true,
            bookmarked: true,
            needsRevision: false,
            notes: "",
            whiteboard: "",
            completedAt: nowIso,
            lastRevisedAt: null,
          },
        },
        pending: 0,
        status: "idle",
      });
    });

    expect(screen.getByText("100 XP total")).toBeTruthy();
  });

  it("shows Sleepy mood after 4 days of inactivity and switches to Thinking during active study", async () => {
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 40,
      awardedCount: 4,
      lastSolvedAt: new Date(Date.now() - 4 * 86_400_000).toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    const { repository } = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    const view = renderPet({ userId: USER_A, repo: repository, studying: false });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText("Sleepy")).toBeTruthy();
    expect(screen.getByText(/4 days quiet/)).toBeTruthy();

    view.rerender(
      <AuthContext.Provider value={makeAuth(USER_A)}>
        <ProgressAccessContext.Provider
          value={{ owner: `account:${USER_A}`, ready: true, repository }}
        >
          <PetActivityProvider>
            <StudyProbe active={true} />
            <DSAPet />
          </PetActivityProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );
    expect(await screen.findByText("Thinking")).toBeTruthy();
  });

  it("preserves previously displayed progress when a subsequent sync fails", async () => {
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 50,
      awardedCount: 5,
      lastSolvedAt: new Date().toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    const controller = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    renderPet({ userId: USER_A, repo: controller.repository });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText("50 XP total")).toBeTruthy();

    syncPetStateMock.mockRejectedValueOnce(new Error("Sync temporarily unavailable"));

    act(() => {
      controller.emit({
        progress: {
          "two-sum": {
            completed: true,
            bookmarked: false,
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

    expect(await screen.findByText("Sync temporarily unavailable")).toBeTruthy();
    expect(screen.getByText("50 XP total")).toBeTruthy();
  });

  it("isolates guest and authenticated accounts and ignores stale responses", async () => {
    let resolveUserA!: (value: PetServerSnapshot) => void;
    syncPetStateMock.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUserA = resolve;
      }),
    );

    const repoA = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    const view = renderPet({ userId: USER_A, repo: repoA.repository });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    // Switch immediately to User B before User A resolves.
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 30,
      awardedCount: 3,
      lastSolvedAt: new Date().toISOString(),
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });

    const repoB = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    view.rerender(
      <AuthContext.Provider value={makeAuth(USER_B)}>
        <ProgressAccessContext.Provider
          value={{ owner: `account:${USER_B}`, ready: true, repository: repoB.repository }}
        >
          <PetActivityProvider>
            <DSAPet />
          </PetActivityProvider>
        </ProgressAccessContext.Provider>
      </AuthContext.Provider>,
    );

    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(2));

    // Late User A response must NOT overwrite User B's state!
    await act(async () => {
      resolveUserA({
        persistenceMode: "ledger",
        xp: 990,
        awardedCount: 99,
        lastSolvedAt: new Date().toISOString(),
        unlockedCosmetics: ["star-pin", "grad-cap", "sparkle-burst"],
        equippedCosmetic: "grad-cap",
        newlyAwardedIds: [],
        level: 7,
      });
    });

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText("30 XP total")).toBeTruthy();
    expect(screen.queryByText("990 XP total")).toBeNull();
  });

  it("supports Escape to close with focus return, tapping Byte, and cosmetic rollback", async () => {
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 120,
      awardedCount: 12,
      lastSolvedAt: new Date().toISOString(),
      unlockedCosmetics: ["star-pin"],
      equippedCosmetic: "star-pin",
      newlyAwardedIds: [],
      level: 2,
    });
    updatePetCosmeticMock.mockRejectedValueOnce(new Error("Offline"));

    const { repository } = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });

    renderPet({ userId: USER_A, repo: repository });
    await waitFor(() => expect(syncPetStateMock).toHaveBeenCalledTimes(1));

    const trigger = screen.getByRole("button", { name: /Open Gizmo/ });
    fireEvent.click(trigger);

    expect(await screen.findByText("120 XP total")).toBeTruthy();

    // Tapping Gizmo cycles playful dialogue without changing XP.
    fireEvent.click(screen.getByRole("button", { name: "Tap Gizmo to say hi" }));
    expect(screen.getByText("Have you tried turning O(n²) off and on again?")).toBeTruthy();
    expect(screen.getByText("120 XP total")).toBeTruthy();

    // Failed cosmetic update rolls back cleanly.
    const starBtn = screen.getByRole("button", { name: "Star Pin" });
    expect(starBtn.getAttribute("aria-pressed")).toBe("true");
    await act(async () => {
      fireEvent.click(starBtn);
    });
    expect(updatePetCosmeticMock).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(starBtn.getAttribute("aria-pressed")).toBe("true"));

    // Escape closes the panel and restores focus to the trigger.
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Gizmo companion panel" })).toBeNull(),
    );
    expect(document.activeElement).toBe(trigger);
  });

  it("shows honest guest preview note without making server requests", async () => {
    renderPet({ userId: null });
    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    expect(await screen.findByText(/Guest preview based on this browser/i)).toBeTruthy();
    expect(syncPetStateMock).not.toHaveBeenCalled();
  });

  it("defaults to Static mode, persists Roaming per owner, and pauses while panel is open", async () => {
    const view = renderPet({ userId: null });
    const widget = screen.getByTestId("dsa-pet-widget");
    expect(widget.getAttribute("data-movement-mode")).toBe("static");

    fireEvent.click(screen.getByRole("button", { name: /Open Gizmo/ }));
    const staticBtn = await screen.findByRole("button", { name: /Static/ });
    const roamingBtn = screen.getByRole("button", { name: /Roaming/ });

    expect(staticBtn.getAttribute("aria-pressed")).toBe("true");
    expect(roamingBtn.getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Gizmo hovers calmly where you place it.")).toBeTruthy();
    expect(screen.getByText(/Drag Gizmo anywhere on screen/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reset position" }).hasAttribute("disabled")).toBe(
      true,
    );

    // Switch to Roaming — persists for guest and pauses while panel remains open.
    fireEvent.click(roamingBtn);
    expect(roamingBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText("Gizmo strolls and hovers softly near its home spot.")).toBeTruthy();
    expect(localStorage.getItem("dsa-studio:pet-movement-v1:guest")).toBe("roaming");
    expect(widget.getAttribute("data-movement-mode")).toBe("roaming");
    expect(widget.getAttribute("data-roaming-paused")).toBe("true");

    // Remounting guest preserves Roaming; switching to authenticated user starts Static (isolated).
    view.unmount();
    const remount = renderPet({ userId: null });
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-movement-mode")).toBe("roaming");

    remount.unmount();
    syncPetStateMock.mockResolvedValueOnce({
      persistenceMode: "ledger",
      xp: 0,
      awardedCount: 0,
      lastSolvedAt: null,
      unlockedCosmetics: [],
      equippedCosmetic: null,
      newlyAwardedIds: [],
      level: 1,
    });
    const repo = makeRepo({
      progress: {},
      pending: 0,
      status: "idle",
      error: null,
      ready: true,
      offline: false,
      storageWarning: null,
    });
    renderPet({ userId: USER_A, repo: repo.repository });
    expect(screen.getByTestId("dsa-pet-widget").getAttribute("data-movement-mode")).toBe("static");
  });
});
