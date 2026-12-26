import { StrictMode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import {
  INTRO_SEEN_STORAGE_KEY,
  MAX_GUEST_INTRO_VIEWS,
  MAX_SIGNED_IN_INTRO_VIEWS,
  claimIntroView,
  createIntroSeenRecord,
  decideAccountReconciliation,
  getAccountIntroStorageKey,
  parseIntroSeenRecord,
  readLocalIntroSeen,
  serializeIntroSeenRecord,
  shouldAutoShowIntroForLocation,
  updateLocalIntroOutcome,
  type LockLike,
  type StorageLike,
} from "@/lib/intro/intro-state";

const introServerMocks = vi.hoisted(() => ({
  getIntroSeenState: vi.fn(),
  markIntroSeen: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("@/lib/intro/intro.functions", () => ({
  getIntroSeenState: introServerMocks.getIntroSeenState,
  markIntroSeen: introServerMocks.markIntroSeen,
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => introServerMocks.navigate,
}));

import ProductShowcase from "@/components/intro/ProductShowcase";
import { IntroAccountReconciler, IntroGate } from "@/components/intro/IntroGate";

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

function mockMatchMedia(reduced: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: reduced && query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function createAuthValue(overrides: Partial<AuthContextType> = {}): AuthContextType {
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

beforeEach(() => {
  localStorage.clear();
  mockMatchMedia(false);
  introServerMocks.getIntroSeenState.mockReset();
  introServerMocks.markIntroSeen.mockReset();
  introServerMocks.navigate.mockReset();
  window.history.replaceState({}, "", "/");
});

afterEach(() => {
  cleanup();
});

describe("intro eligibility and view-count helpers", () => {
  it("allows only clean home visits and bypasses deep links, queries, and auth hashes", () => {
    expect(shouldAutoShowIntroForLocation({ pathname: "/" })).toBe(true);
    expect(shouldAutoShowIntroForLocation({ pathname: "/", search: "", hash: "" })).toBe(true);
    expect(shouldAutoShowIntroForLocation({ pathname: "/s/demo-token" })).toBe(false);
    expect(shouldAutoShowIntroForLocation({ pathname: "/problems" })).toBe(false);
    expect(shouldAutoShowIntroForLocation({ pathname: "/visualizations/binary-search" })).toBe(
      false,
    );
    expect(shouldAutoShowIntroForLocation({ pathname: "/auth/callback" })).toBe(false);
    expect(shouldAutoShowIntroForLocation({ pathname: "/", search: "?code=oauth" })).toBe(false);
    expect(
      shouldAutoShowIntroForLocation({ pathname: "/", search: "?problem=palindrome-number" }),
    ).toBe(false);
    expect(shouldAutoShowIntroForLocation({ pathname: "/", hash: "#access_token=xyz" })).toBe(
      false,
    );
  });

  it("shows guests up to 5 times, persisting each increment before resolving", async () => {
    const storage = createMemoryStorage();
    for (let visit = 1; visit <= MAX_GUEST_INTRO_VIEWS; visit++) {
      const result = await claimIntroView({
        storage,
        locks: null,
        ownerId: `tab:${visit}`,
        now: () => `2026-12-25T10:0${visit}:00.000Z`,
      });
      expect(result.shouldShow).toBe(true);
      const saved = readLocalIntroSeen(storage);
      expect(saved?.viewCount).toBe(visit);
      expect(saved?.seenAt).toBe("2026-12-25T10:01:00.000Z");
    }

    const sixth = await claimIntroView({ storage, locks: null, ownerId: "tab:6" });
    expect(sixth.shouldShow).toBe(false);
    if (!sixth.shouldShow) {
      expect(sixth.reason).toBe("limit-reached");
    }
  });

  it("treats legacy v1 records without viewCount as already finished", () => {
    const parsed = parseIntroSeenRecord(
      JSON.stringify({
        version: 1,
        seenAt: "2026-12-20T09:00:00.000Z",
        outcome: "completed",
        owner: "legacy-tab",
      }),
    );
    expect(parsed?.viewCount).toBe(MAX_GUEST_INTRO_VIEWS);
  });

  it("preserves original seenAt and viewCount when recording Skip or Complete", () => {
    const storage = createMemoryStorage();
    storage.setItem(
      INTRO_SEEN_STORAGE_KEY,
      serializeIntroSeenRecord(
        createIntroSeenRecord("tab:1", "presented", "2026-12-25T09:00:00.000Z", 2),
      ),
    );
    const updated = updateLocalIntroOutcome("skipped", storage);
    expect(updated?.seenAt).toBe("2026-12-25T09:00:00.000Z");
    expect(updated?.viewCount).toBe(2);
    expect(updated?.outcome).toBe("skipped");
  });

  it("skips intro when storage is missing, throws, or silently drops writes", async () => {
    const missing = await claimIntroView({ storage: null, locks: null });
    expect(missing).toEqual({
      shouldShow: false,
      reason: "storage-unavailable",
      record: null,
    });

    const throwing: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    const throwingResult = await claimIntroView({ storage: throwing, locks: null });
    expect(throwingResult.shouldShow).toBe(false);
    if (!throwingResult.shouldShow) {
      expect(throwingResult.reason).toBe("storage-unavailable");
    }

    const silentDrop: StorageLike = {
      getItem: () => null,
      setItem: () => {
        // Pretends to succeed without persisting.
      },
    };
    const silentResult = await claimIntroView({ storage: silentDrop, locks: null });
    expect(silentResult.shouldShow).toBe(false);
    if (!silentResult.shouldShow) {
      expect(silentResult.reason).toBe("storage-unavailable");
    }
  });

  it("coordinates concurrent tabs so at most one claims and increments via Web Locks", async () => {
    const storage = createMemoryStorage();
    let held = false;
    const locks: LockLike = {
      async request(_name, _options, callback) {
        if (held) return callback(null);
        held = true;
        try {
          return await callback({});
        } finally {
          held = false;
        }
      },
    };

    const [a, b] = await Promise.all([
      claimIntroView({ storage, locks, ownerId: "tab:a" }),
      claimIntroView({ storage, locks, ownerId: "tab:b" }),
    ]);

    const winners = [a, b].filter((item) => item.shouldShow);
    expect(winners).toHaveLength(1);
    expect(readLocalIntroSeen(storage)?.viewCount).toBe(1);
    expect(readLocalIntroSeen(storage)?.owner).toBe(winners[0].record?.owner);
    if (winners[0].shouldShow) {
      winners[0].release();
    }
  });

  it("reconciles guest and signed-in view counts monotonically", () => {
    const localPartial = createIntroSeenRecord("tab:1", "completed", "2026-12-25T10:00:00.000Z", 2);
    expect(
      decideAccountReconciliation({
        localRecord: localPartial,
        accountSeenAt: null,
        accountViewCount: 0,
      }),
    ).toEqual({
      action: "push-local-to-account",
      seenAt: "2026-12-25T10:00:00.000Z",
      viewCount: 2,
    });

    expect(
      decideAccountReconciliation({
        localRecord: null,
        accountSeenAt: "2026-12-24T08:00:00.000Z",
        accountViewCount: MAX_SIGNED_IN_INTRO_VIEWS,
      }),
    ).toEqual({
      action: "save-account-to-local",
      seenAt: "2026-12-24T08:00:00.000Z",
      viewCount: MAX_SIGNED_IN_INTRO_VIEWS,
    });

    expect(
      decideAccountReconciliation({
        localRecord: localPartial,
        accountSeenAt: "2026-12-24T08:00:00.000Z",
        accountViewCount: 2,
      }),
    ).toEqual({ action: "none" });
  });
});

describe("ProductShowcase UI tour", () => {
  it("walks through Workspace, Dashboard, Topics, Lab modes, Study tools, Extras, and Launch", () => {
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    render(<ProductShowcase onSkip={onSkip} onComplete={onComplete} />);

    const dialog = screen.getByRole("dialog", { name: "DSA Studio product showcase" });
    expect(dialog.getAttribute("data-reduced-motion")).toBe("false");
    expect(screen.queryByText(/demo data/i)).toBeNull();

    // Audio starts muted and toggles cleanly on click.
    const soundButton = screen.getByRole("button", { name: "Unmute tour audio" });
    expect(soundButton.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(soundButton);
    expect(
      screen.getByRole("button", { name: "Mute tour audio" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Mute tour audio" }));
    expect(
      screen.getByRole("button", { name: "Unmute tour audio" }).getAttribute("aria-pressed"),
    ).toBe("false");

    expect(screen.getByText("Your entire DSA workspace.")).toBeTruthy();

    // Dashboard scene: tap Reviews due stat card.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    expect(dialog.getAttribute("data-scene-id")).toBe("dashboard");
    fireEvent.click(screen.getByRole("button", { name: /Reviews due/ }));
    expect(screen.getByText(/Scheduled revisions surface here automatically/)).toBeTruthy();

    // Topics scene: switch to Arrays track.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    expect(dialog.getAttribute("data-scene-id")).toBe("topics");
    fireEvent.click(screen.getByRole("button", { name: /Arrays/ }));
    expect(screen.getByText("Arrays · Level 1")).toBeTruthy();

    // Lab scene: toggle 3D and 3D + time modes.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    expect(dialog.getAttribute("data-scene-id")).toBe("lab");
    fireEvent.click(screen.getByRole("button", { name: "3D + time" }));
    expect(screen.getByText("Pinned comparison frame")).toBeTruthy();

    // Study tools scene.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    expect(dialog.getAttribute("data-scene-id")).toBe("tools");
    expect(screen.getByRole("heading", { name: "Study Sessions" })).toBeTruthy();

    // Extras scene explicitly marks sign-in required features.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    expect(dialog.getAttribute("data-scene-id")).toBe("extras");
    expect(screen.getAllByText("Sign-in required").length).toBe(2);

    // Launch scene completes cleanly.
    fireEvent.click(screen.getByRole("button", { name: /^Continue/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue to Workspace" }));
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(onSkip).not.toHaveBeenCalled();
  });

  it("handles keyboard navigation and starts paused under reduced motion", () => {
    mockMatchMedia(true);
    const onSkip = vi.fn();
    const onComplete = vi.fn();
    render(<ProductShowcase onSkip={onSkip} onComplete={onComplete} />);

    const dialog = screen.getByRole("dialog", { name: "DSA Studio product showcase" });
    expect(dialog.getAttribute("data-reduced-motion")).toBe("true");
    expect(screen.getByRole("button", { name: "Play showcase" })).toBeTruthy();

    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(dialog.getAttribute("data-scene-id")).toBe("dashboard");
    fireEvent.keyDown(dialog, { key: "End" });
    expect(dialog.getAttribute("data-scene-id")).toBe("launch");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(dialog.getAttribute("data-scene-id")).toBe("extras");
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});

describe("IntroGate and IntroAccountReconciler", () => {
  it("skips for a returning signed-in account at 3 views and caches locally", async () => {
    introServerMocks.getIntroSeenState.mockResolvedValue({
      seenAt: "2026-12-20T12:00:00.000Z",
      viewCount: MAX_SIGNED_IN_INTRO_VIEWS,
    });

    const auth = createAuthValue({
      status: "authenticated",
      isAuthenticated: true,
      user: { id: "user-1", email: null, name: null, avatarUrl: null, username: null },
    });

    render(
      <AuthContext.Provider value={auth}>
        <IntroGate />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(readLocalIntroSeen(undefined, getAccountIntroStorageKey("user-1"))?.viewCount).toBe(
        MAX_SIGNED_IN_INTRO_VIEWS,
      );
    });
    expect(screen.queryByRole("dialog", { name: "DSA Studio product showcase" })).toBeNull();
  });

  it("shows remaining view for signed-in user below limit and increments account count", async () => {
    introServerMocks.getIntroSeenState.mockResolvedValue({
      seenAt: "2026-12-20T12:00:00.000Z",
      viewCount: 1,
    });
    introServerMocks.markIntroSeen.mockResolvedValue({
      seenAt: "2026-12-20T12:00:00.000Z",
      viewCount: 2,
    });

    const auth = createAuthValue({
      status: "authenticated",
      isAuthenticated: true,
      user: { id: "user-2", email: null, name: null, avatarUrl: null, username: null },
    });

    render(
      <AuthContext.Provider value={auth}>
        <IntroGate />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "DSA Studio product showcase" })).toBeTruthy();
    });
    expect(introServerMocks.markIntroSeen).toHaveBeenCalledWith({
      data: { seenAt: "2026-12-20T12:00:00.000Z", minCount: 2 },
    });
  });

  it("reconciles a guest view count to the signed-in account from any route", async () => {
    localStorage.setItem(
      INTRO_SEEN_STORAGE_KEY,
      serializeIntroSeenRecord(
        createIntroSeenRecord("tab:guest", "completed", "2026-12-25T08:00:00.000Z", 2),
      ),
    );
    introServerMocks.getIntroSeenState.mockResolvedValue({ seenAt: null, viewCount: 0 });
    introServerMocks.markIntroSeen.mockResolvedValue({
      seenAt: "2026-12-25T08:00:00.000Z",
      viewCount: 2,
    });

    const auth = createAuthValue({
      status: "authenticated",
      isAuthenticated: true,
      user: { id: "user-guest-login", email: null, name: null, avatarUrl: null, username: null },
    });

    render(
      <AuthContext.Provider value={auth}>
        <IntroAccountReconciler />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(introServerMocks.markIntroSeen).toHaveBeenCalledWith({
        data: { seenAt: "2026-12-25T08:00:00.000Z", minCount: 2 },
      });
    });
  });

  it("still presents on a fresh visit under React StrictMode", async () => {
    const auth = createAuthValue();
    render(
      <StrictMode>
        <AuthContext.Provider value={auth}>
          <IntroGate />
        </AuthContext.Provider>
      </StrictMode>,
    );

    await waitFor(() => {
      expect(screen.getByRole("dialog", { name: "DSA Studio product showcase" })).toBeTruthy();
    });
    expect(readLocalIntroSeen()?.viewCount).toBe(1);
  });
});
