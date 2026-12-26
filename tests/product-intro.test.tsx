import { cleanup, fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import {
  PRODUCT_INTRO_CLAIM_KEY,
  PRODUCT_INTRO_STORAGE_KEY,
  isNormalHomeVisit,
  persistIntroSeenBeforePresent,
  probePersistentStorage,
  readIntroSeenRecord,
  reconcileIntroWithAccount,
  updateIntroSeenStatus,
  withIntroGateLock,
  type StorageLike,
} from "@/lib/product-intro/product-intro-state";
import { ProductIntroShowcase } from "@/components/intro/ProductIntroShowcase";
import { ProductIntroGate } from "@/components/intro/ProductIntroGate";

const mockNavigate = vi.fn();
let mockLocation = { pathname: "/", searchStr: "", hash: "" };

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mockNavigate,
  useRouterState: ({ select }: { select: (s: { location: typeof mockLocation }) => unknown }) =>
    select({ location: mockLocation }),
}));

function createMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function createFailingStorage(): StorageLike {
  return {
    getItem: () => {
      throw new DOMException("Storage denied", "SecurityError");
    },
    setItem: () => {
      throw new DOMException("Storage denied", "SecurityError");
    },
    removeItem: () => {
      throw new DOMException("Storage denied", "SecurityError");
    },
  };
}

function createNoOpStorage(): StorageLike {
  return {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  };
}

function makeAuthValue(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    status: "unauthenticated",
    error: null,
    isAuthenticated: false,
    isLoading: false,
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
    ...overrides,
  };
}

function setWindowUrl(path: string) {
  window.history.replaceState({}, "", path);
  const url = new URL(window.location.href);
  mockLocation = {
    pathname: url.pathname,
    searchStr: url.search,
    hash: url.hash,
  };
}

beforeEach(() => {
  mockNavigate.mockReset();
  setWindowUrl("/");
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("product intro eligibility & storage", () => {
  it("only treats clean root visits as normal home visits", () => {
    expect(isNormalHomeVisit({ pathname: "/", search: "", hash: "" })).toBe(true);
    expect(isNormalHomeVisit({ pathname: "/" })).toBe(true);
    expect(isNormalHomeVisit({ pathname: "/problems", search: "" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/s/demo-token" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/visualizations/binary-search" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/auth/callback" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/", search: "?problem=two-sum" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/", search: "?ref=abc" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/", search: "?code=123" })).toBe(false);
    expect(isNormalHomeVisit({ pathname: "/", hash: "#workspace-main" })).toBe(false);
  });

  it("rejects unavailable, throwing, or silent no-op storage", () => {
    expect(probePersistentStorage(null)).toBe(false);
    expect(probePersistentStorage(createFailingStorage())).toBe(false);
    expect(probePersistentStorage(createNoOpStorage())).toBe(false);
    expect(probePersistentStorage(createMemoryStorage())).toBe(true);
  });

  it("persists seen before presenting and preserves seen across status updates", () => {
    const storage = createMemoryStorage();
    expect(persistIntroSeenBeforePresent(storage)).toBe(true);
    expect(readIntroSeenRecord(storage)).toMatchObject({
      version: 1,
      seen: true,
      status: "presenting",
      syncedUserIds: [],
    });
    expect(updateIntroSeenStatus(storage, "skipped")).toBe(true);
    expect(readIntroSeenRecord(storage)?.status).toBe("skipped");
    expect(updateIntroSeenStatus(storage, "completed")).toBe(true);
    expect(readIntroSeenRecord(storage)?.status).toBe("completed");
    // Completed stays completed even if skipped is called later.
    expect(updateIntroSeenStatus(storage, "skipped")).toBe(true);
    expect(readIntroSeenRecord(storage)?.status).toBe("completed");
  });

  it("refuses to report persisted when storage cannot write", () => {
    expect(persistIntroSeenBeforePresent(createFailingStorage())).toBe(false);
    expect(persistIntroSeenBeforePresent(createNoOpStorage())).toBe(false);
  });
});

describe("concurrent tab coordination", () => {
  it("grants only one lock when Web Locks reports the lock unavailable", async () => {
    const storage = createMemoryStorage();
    const request = vi
      .fn()
      .mockImplementationOnce(
        async (_name: string, _opts: unknown, cb: (lock: Lock | null) => Promise<unknown>) =>
          cb({} as Lock),
      )
      .mockImplementationOnce(
        async (_name: string, _opts: unknown, cb: (lock: Lock | null) => Promise<unknown>) =>
          cb(null),
      );
    const locks = { request } as unknown as LockManager;

    const [first, second] = await Promise.all([
      withIntroGateLock(storage, async () => "winner", { locks }),
      withIntroGateLock(storage, async () => "loser", { locks }),
    ]);

    expect(first).toEqual({ acquired: true, value: "winner" });
    expect(second).toEqual({ acquired: false });
  });

  it("allows at most one winner in the localStorage lease fallback", async () => {
    const storage = createMemoryStorage();
    const [first, second] = await Promise.all([
      withIntroGateLock(storage, async () => "tab-1", {
        locks: null,
        tabId: "tab-1",
        claimSettleMs: 15,
        channelFactory: () => null,
      }),
      withIntroGateLock(storage, async () => "tab-2", {
        locks: null,
        tabId: "tab-2",
        claimSettleMs: 15,
        channelFactory: () => null,
      }),
    ]);

    const winners = [first, second].filter((result) => result.acquired);
    expect(winners).toHaveLength(1);
    expect(storage.getItem(PRODUCT_INTRO_CLAIM_KEY)).toBeNull();
  });
});

describe("account reconciliation", () => {
  it("never replays after guest watches and signs in, syncing account state", async () => {
    const storage = createMemoryStorage();
    persistIntroSeenBeforePresent(storage);
    const getAccountState = vi.fn().mockResolvedValue({ seen: false, seenAt: null });
    const markAccountSeen = vi
      .fn()
      .mockResolvedValue({ seen: true, seenAt: "2026-12-26T10:00:00.000Z" });

    const decision = await reconcileIntroWithAccount({
      storage,
      userId: "user-1",
      getAccountState,
      markAccountSeen,
    });

    expect(decision).toEqual({ action: "skip", reason: "already-seen-local" });
    expect(getAccountState).not.toHaveBeenCalled();
    expect(markAccountSeen).toHaveBeenCalledWith("user-1");
    expect(readIntroSeenRecord(storage)?.syncedUserIds).toContain("user-1");
  });

  it("skips intro and mirrors locally for a returning account on a fresh browser", async () => {
    const storage = createMemoryStorage();
    const getAccountState = vi
      .fn()
      .mockResolvedValue({ seen: true, seenAt: "2026-12-20T09:00:00.000Z" });
    const markAccountSeen = vi.fn();

    const decision = await reconcileIntroWithAccount({
      storage,
      userId: "user-2",
      getAccountState,
      markAccountSeen,
    });

    expect(decision).toEqual({ action: "skip", reason: "already-seen-account" });
    expect(markAccountSeen).not.toHaveBeenCalled();
    expect(readIntroSeenRecord(storage)).toMatchObject({
      seen: true,
      syncedUserIds: ["user-2"],
    });
  });

  it("fails closed without replaying when account state cannot be fetched", async () => {
    const storage = createMemoryStorage();
    const decision = await reconcileIntroWithAccount({
      storage,
      userId: "user-3",
      getAccountState: vi.fn().mockRejectedValue(new Error("offline")),
      markAccountSeen: vi.fn(),
    });

    expect(decision).toEqual({ action: "skip", reason: "unavailable" });
    expect(readIntroSeenRecord(storage)).toBeNull();
  });
});

describe("ProductIntroGate", () => {
  it("persists seen before mounting on a normal first home visit", async () => {
    const storage = createMemoryStorage();
    let seenWhenRendered = false;

    const FakeShowcase = () => {
      seenWhenRendered = readIntroSeenRecord(storage)?.seen === true;
      return <div role="dialog">Intro running</div>;
    };

    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <ProductIntroGate getStorage={() => storage} loadShowcase={async () => FakeShowcase} />
      </AuthContext.Provider>,
    );

    await screen.findByRole("dialog");
    expect(seenWhenRendered).toBe(true);
    expect(storage.getItem(PRODUCT_INTRO_STORAGE_KEY)).toBeTruthy();
  });

  it("continues into the app when storage is unavailable", async () => {
    const loadShowcase = vi.fn();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <ProductIntroGate getStorage={() => createFailingStorage()} loadShowcase={loadShowcase} />
      </AuthContext.Provider>,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadShowcase).not.toHaveBeenCalled();
  });

  it("continues into the app when the animation bundle fails to load", async () => {
    const storage = createMemoryStorage();
    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <ProductIntroGate
          getStorage={() => storage}
          loadShowcase={async () => {
            throw new Error("ChunkLoadError");
          }}
        />
      </AuthContext.Provider>,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(readIntroSeenRecord(storage)).toBeNull();
  });

  it("bypasses auto-show on deep links", async () => {
    setWindowUrl("/problems?problem=binary-search");
    const storage = createMemoryStorage();
    const loadShowcase = vi.fn();

    render(
      <AuthContext.Provider value={makeAuthValue()}>
        <ProductIntroGate getStorage={() => storage} loadShowcase={loadShowcase} />
      </AuthContext.Provider>,
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(loadShowcase).not.toHaveBeenCalled();
  });

  it("reconciles guest-seen record on login from any route without replaying", async () => {
    setWindowUrl("/problems");
    const storage = createMemoryStorage();
    persistIntroSeenBeforePresent(storage);
    const markAccountSeen = vi
      .fn()
      .mockResolvedValue({ seen: true, seenAt: "2026-12-26T12:00:00.000Z" });
    const auth = makeAuthValue({
      status: "authenticated",
      isAuthenticated: true,
      user: {
        id: "11111111-1111-4111-8111-111111111111",
        email: "dev@example.test",
        name: "Dev",
        avatarUrl: null,
        username: "dev",
      },
    });

    render(
      <AuthContext.Provider value={auth}>
        <ProductIntroGate getStorage={() => storage} markAccountSeen={markAccountSeen} />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(markAccountSeen).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
    });
    expect(readIntroSeenRecord(storage)?.syncedUserIds).toContain(
      "11111111-1111-4111-8111-111111111111",
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("ProductIntroShowcase", () => {
  it("starts muted, navigates scenes via keyboard, and supports interactive moments", () => {
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    const onSignIn = vi.fn();

    render(
      <ProductIntroShowcase
        onSkip={onSkip}
        onComplete={onComplete}
        onSignIn={onSignIn}
        initialReducedMotion={false}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(
      screen.getByRole("button", { name: "Unmute sound effects" }).getAttribute("aria-pressed"),
    ).toBe("false");
    expect(screen.getByText("Your entire DSA workspace.")).toBeTruthy();

    // Advance to Lab scene
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("lab");
    expect(screen.getByText(/Step 3 \/ 5/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Next step/ }));
    expect(screen.getByText(/Step 4 \/ 5/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "2D" }));
    expect(screen.getByRole("button", { name: "2D" }).getAttribute("aria-pressed")).toBe("true");

    // Library scene
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("library");
    expect(screen.getByText("Shortest Route to Harbor")).toBeTruthy();

    // Whiteboard scene
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("whiteboard");
    fireEvent.click(screen.getByRole("button", { name: "Hide annotations" }));
    expect(screen.getByRole("button", { name: "Show annotations" })).toBeTruthy();

    // Study & Revision scene
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("study");
    fireEvent.click(screen.getByRole("button", { name: "Mark solved" }));
    expect(screen.getByText("15 / 42")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Easy/ }));
    expect(screen.getByText(/Next review in 4 days/)).toBeTruthy();

    // Extras scene labels sign-in required features
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("extras");
    expect(screen.getAllByText("Sign-in required")).toHaveLength(2);
    expect(screen.getByText(/Mini-Game Arcade/)).toBeTruthy();

    // Start scene
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("start");
    fireEvent.click(screen.getByRole("button", { name: "Replay" }));
    expect(dialog.getAttribute("data-scene-id")).toBe("workspace");

    // Back to Start and complete
    fireEvent.click(screen.getByRole("button", { name: "Scene 07: START" }));
    fireEvent.click(screen.getByRole("button", { name: /Continue to Workspace/ }));
    expect(onComplete).toHaveBeenCalledTimes(1);

    // Escape triggers skip
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("pauses auto-advance under reduced motion", () => {
    vi.useFakeTimers();
    render(
      <ProductIntroShowcase
        onSkip={vi.fn()}
        onComplete={vi.fn()}
        onSignIn={vi.fn()}
        initialReducedMotion={true}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(screen.getByTestId("product-intro-overlay").getAttribute("data-reduced-motion")).toBe(
      "true",
    );
    expect(
      (
        screen.getByRole("button", {
          name: "Auto-advance paused for reduced motion",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(dialog.getAttribute("data-scene-id")).toBe("workspace");
  });
});
