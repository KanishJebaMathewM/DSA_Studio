import { act, cleanup, renderHook } from "@testing-library/react";
import { useContext, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../src/lib/auth/AuthProvider";
import { AuthContext } from "../src/lib/auth/auth-context";
import type { AuthUser } from "../src/lib/auth/types";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  hasVolatileProgress: vi.fn(),
  hasDirtyDrafts: vi.fn(),
  redirectAfterSignOut: vi.fn(),
  unsubscribe: vi.fn(),
  router: {
    invalidate: vi.fn(),
  },
}));

vi.mock("../src/lib/auth/config", () => ({
  isAuthConfigured: true,
}));

vi.mock("../src/lib/progress-store", () => ({
  hasVolatileProgress: mocks.hasVolatileProgress,
  hasDirtyDrafts: mocks.hasDirtyDrafts,
  setProgressScope: vi.fn(),
}));

vi.mock("../src/lib/auth/navigation", () => ({
  redirectAfterSignOut: mocks.redirectAfterSignOut,
}));

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => mocks.router,
}));

vi.mock("../src/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      signOut: mocks.signOut,
      onAuthStateChange: () => ({
        data: {
          subscription: {
            unsubscribe: mocks.unsubscribe,
          },
        },
      }),
    },
  }),
}));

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

describe("sign-out cancellation", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.hasVolatileProgress.mockReturnValue(true);
    mocks.hasDirtyDrafts.mockReturnValue(false);
    mocks.signOut.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("returns cancellation without signing out or reporting an error", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      expect(await result.current!.signOut()).toBe("cancelled");
    });

    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(mocks.redirectAfterSignOut).not.toHaveBeenCalled();

    expect(result.current!.isAuthenticated).toBe(true);
    expect(result.current!.user).toEqual(USER);
    expect(result.current!.error).toBeNull();
  });

  it("signs out when the user confirms", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await result.current!.signOut();
    });

    expect(mocks.signOut).toHaveBeenCalledWith({
      scope: "local",
    });

    expect(mocks.redirectAfterSignOut).toHaveBeenCalledOnce();
    expect(result.current!.status).toBe("unauthenticated");
  });

  it("preserves error handling for actual Supabase failures", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);

    const failure = new Error("Network unavailable");

    mocks.signOut.mockResolvedValue({
      error: failure,
    });

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await expect(result.current!.signOut()).rejects.toThrow("Network unavailable");
    });

    expect(result.current!.error).toBe("Unable to sign out. Please try again.");

    expect(result.current!.isAuthenticated).toBe(true);
    expect(mocks.redirectAfterSignOut).not.toHaveBeenCalled();
  });

  it("does not request confirmation when no volatile edits exist", async () => {
    mocks.hasVolatileProgress.mockReturnValue(false);

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    const { result } = renderHook(() => useContext(AuthContext), { wrapper: Wrapper });

    await act(async () => {
      await result.current!.signOut();
    });

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(mocks.signOut).toHaveBeenCalledOnce();
    expect(mocks.redirectAfterSignOut).toHaveBeenCalledOnce();
  });
});
