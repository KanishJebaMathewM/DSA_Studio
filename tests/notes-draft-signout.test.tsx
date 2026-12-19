/**
 * Integration tests for sign-out behavior with dirty note drafts.
 * The registry unit tests are in notes-draft-registry.test.tsx.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ==========================================
// MOCKS (hoisted before imports)
// ==========================================

const signOutMocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  hasVolatileProgress: vi.fn(),
  hasDirtyDrafts: vi.fn(),
  redirectAfterSignOut: vi.fn(),
  unsubscribe: vi.fn(),
  router: { invalidate: vi.fn() },
}));

vi.mock("../src/lib/auth/config", () => ({
  isAuthConfigured: true,
}));

vi.mock("../src/lib/progress-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/lib/progress-store")>();
  return {
    ...actual,
    hasVolatileProgress: signOutMocks.hasVolatileProgress,
    hasDirtyDrafts: signOutMocks.hasDirtyDrafts,
  };
});

vi.mock("../src/lib/auth/navigation", () => ({
  redirectAfterSignOut: signOutMocks.redirectAfterSignOut,
}));

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => signOutMocks.router,
}));

vi.mock("../src/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      signOut: signOutMocks.signOut,
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe: signOutMocks.unsubscribe } },
      }),
    },
  }),
}));

// ==========================================
// IMPORTS (after mocks)
// ==========================================

import { act, cleanup, renderHook } from "@testing-library/react";
import { useContext, type ReactNode } from "react";
import { AuthProvider } from "../src/lib/auth/AuthProvider";
import { AuthContext } from "../src/lib/auth/auth-context";
import type { AuthUser } from "../src/lib/auth/types";

const USER: AuthUser = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "user@example.com",
  name: "Test User",
  avatarUrl: null,
  username: "test-user",
};

function Wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider initialUser={USER}>{children}</AuthProvider>;
}

// ==========================================
// SIGN-OUT INTEGRATION TESTS
// ==========================================

describe("sign-out with dirty drafts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    signOutMocks.signOut.mockResolvedValue({ error: null });
    signOutMocks.hasDirtyDrafts.mockReturnValue(false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("cancelling sign-out when volatile progress exists does not remove draft or end session", async () => {
    signOutMocks.hasVolatileProgress.mockReturnValue(true);
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      expect(await result.current!.signOut()).toBe("cancelled");
    });

    expect(signOutMocks.signOut).not.toHaveBeenCalled();
    expect(signOutMocks.redirectAfterSignOut).not.toHaveBeenCalled();
    expect(result.current!.isAuthenticated).toBe(true);
    expect(result.current!.user).toEqual(USER);
    expect(result.current!.error).toBeNull();
  });

  it("sign-out proceeds after user confirms volatile data loss", async () => {
    signOutMocks.hasVolatileProgress.mockReturnValue(true);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await result.current!.signOut();
    });

    expect(signOutMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(signOutMocks.redirectAfterSignOut).toHaveBeenCalledOnce();
  });

  it("no confirmation dialog shown when no volatile data exists", async () => {
    signOutMocks.hasVolatileProgress.mockReturnValue(false);
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await result.current!.signOut();
    });

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(signOutMocks.signOut).toHaveBeenCalledOnce();
    expect(signOutMocks.redirectAfterSignOut).toHaveBeenCalledOnce();
  });

  it("dirty drafts trigger a second distinct confirm dialog after volatile-progress dialog", async () => {
    signOutMocks.hasVolatileProgress.mockReturnValue(true);
    signOutMocks.hasDirtyDrafts.mockReturnValue(true);
    // First confirm (volatile progress) → accept; second confirm (dirty drafts) → accept.
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await result.current!.signOut();
    });

    // Both dialogs fire because both conditions are true.
    expect(window.confirm).toHaveBeenCalledTimes(2);
    expect(signOutMocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(signOutMocks.redirectAfterSignOut).toHaveBeenCalledOnce();
  });

  it("cancelling at the dirty-drafts dialog does not sign out", async () => {
    // No queued cloud volatile data, but there is a dirty draft.
    signOutMocks.hasVolatileProgress.mockReturnValue(false);
    signOutMocks.hasDirtyDrafts.mockReturnValue(true);
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      expect(await result.current!.signOut()).toBe("cancelled");
    });

    expect(signOutMocks.signOut).not.toHaveBeenCalled();
    expect(signOutMocks.redirectAfterSignOut).not.toHaveBeenCalled();
    expect(result.current!.isAuthenticated).toBe(true);
  });
});
