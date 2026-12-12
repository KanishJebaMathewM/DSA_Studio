import { useContext, type ReactNode } from "react";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../src/lib/auth/AuthProvider";
import { AuthContext } from "../src/lib/auth/auth-context";
import type { AuthUser } from "../src/lib/auth/types";

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  signInWithOAuth: vi.fn(),
  onAuthStateChange: vi.fn(),
  unsubscribe: vi.fn(),
  invalidate: vi.fn(),
  redirectAfterSignOut: vi.fn(),
}));

vi.mock("../src/lib/auth/config", () => ({
  isAuthConfigured: true,
}));

vi.mock("../src/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      signOut: mocks.signOut,
      signInWithOAuth: mocks.signInWithOAuth,
      onAuthStateChange: mocks.onAuthStateChange,
    },
  }),
}));

vi.mock("@tanstack/react-router", () => {
  const router = {
    invalidate: mocks.invalidate,
  };

  return {
    useRouter: () => router,
  };
});

vi.mock("../src/lib/auth/navigation", () => ({
  redirectAfterSignOut: mocks.redirectAfterSignOut,
}));

const testUser: AuthUser = {
  id: "test-user-001",
  email: "developer@example.com",
  name: "Test Developer",
  username: "testdeveloper",
  avatarUrl: null,
};

function createWrapper(initialUser: AuthUser | null) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AuthProvider initialUser={initialUser}>{children}</AuthProvider>;
  };
}

function useTestAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("AuthContext is unavailable");
  }

  return context;
}

beforeEach(() => {
  mocks.signOut.mockReset();

  mocks.onAuthStateChange.mockReturnValue({
    data: {
      subscription: {
        unsubscribe: mocks.unsubscribe,
      },
    },
  });

  mocks.invalidate.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
});

describe("AuthProvider", () => {
  it.each(["google", "github"] as const)(
    "starts %s OAuth with a safe callback",
    async (provider) => {
      mocks.signInWithOAuth.mockResolvedValue({ error: null });
      const { result } = renderHook(useTestAuth, { wrapper: createWrapper(null) });

      await act(async () => {
        await result.current.signInWithOAuth(provider, "/visualizations/array-operations");
      });

      const callback = new URL("/auth/callback", window.location.origin);
      callback.searchParams.set("next", "/visualizations/array-operations");
      expect(mocks.signInWithOAuth).toHaveBeenLastCalledWith({
        provider,
        options: { redirectTo: callback.href },
      });
    },
  );

  it("initializes a guest without a loading state", () => {
    const { result } = renderHook(useTestAuth, {
      wrapper: createWrapper(null),
    });

    expect(result.current.user).toBeNull();
    expect(result.current.status).toBe("unauthenticated");
    expect(result.current.isLoading).toBe(false);
    expect(result.current.isAuthenticated).toBe(false);
  });

  it("initializes an authenticated user", () => {
    const { result } = renderHook(useTestAuth, {
      wrapper: createWrapper(testUser),
    });

    expect(result.current.user).toEqual(testUser);
    expect(result.current.status).toBe("authenticated");
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it("clears authentication state after successful sign-out", async () => {
    mocks.signOut.mockResolvedValue({
      error: null,
    });

    const { result } = renderHook(useTestAuth, {
      wrapper: createWrapper(testUser),
    });

    await act(async () => {
      await result.current.signOut();
    });

    expect(mocks.signOut).toHaveBeenCalledWith({
      scope: "local",
    });

    expect(result.current.user).toBeNull();
    expect(result.current.status).toBe("unauthenticated");
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.error).toBeNull();
    expect(mocks.redirectAfterSignOut).toHaveBeenCalledTimes(1);
  });

  it("preserves the user when sign-out fails", async () => {
    mocks.signOut.mockResolvedValue({
      error: new Error("Network failure"),
    });

    const { result } = renderHook(useTestAuth, {
      wrapper: createWrapper(testUser),
    });

    await act(async () => {
      await expect(result.current.signOut()).rejects.toThrow("Network failure");
    });

    expect(result.current.user).toEqual(testUser);
    expect(result.current.status).toBe("authenticated");

    expect(result.current.error).toBe("Unable to sign out. Please try again.");

    expect(mocks.redirectAfterSignOut).not.toHaveBeenCalled();
  });

  it("removes the auth subscription on unmount", () => {
    const { unmount } = renderHook(useTestAuth, {
      wrapper: createWrapper(null),
    });

    unmount();

    expect(mocks.unsubscribe).toHaveBeenCalledTimes(1);
  });
});
