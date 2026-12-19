import { useContext, type ReactNode } from "react";
import { act, cleanup, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthProvider } from "../src/lib/auth/AuthProvider";
import { AuthContext } from "../src/lib/auth/auth-context";
import type { AuthUser } from "../src/lib/auth/types";
import { getActiveStorageKey, setProgressScope, useProgressEntry } from "../src/lib/progress-store";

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
  localStorage.clear();
  setProgressScope(null);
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

  it("sets guest and authenticated progress scopes on initialization and auth changes", async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    mocks.onAuthStateChange.mockImplementation((cb) => {
      authCallback = cb;
      return {
        data: {
          subscription: {
            unsubscribe: mocks.unsubscribe,
          },
        },
      };
    });

    renderHook(useTestAuth, {
      wrapper: createWrapper(null),
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1");

    // Sign in as user-1 via onAuthStateChange
    act(() => {
      authCallback?.("SIGNED_IN", {
        user: {
          id: "user-1",
          email: "u1@example.com",
          user_metadata: { user_name: "u1" },
        },
      });
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1:user:user-1");

    // Switch to user-2 via onAuthStateChange
    act(() => {
      authCallback?.("USER_UPDATED", {
        user: {
          id: "user-2",
          email: "u2@example.com",
          user_metadata: { user_name: "u2" },
        },
      });
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1:user:user-2");

    // Sign out via onAuthStateChange -> back to guest key
    act(() => {
      authCallback?.("SIGNED_OUT", null);
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1");
  });

  it("switches back to guest progress scope on signOut and preserves scope if signOut fails", async () => {
    mocks.signOut.mockResolvedValueOnce({ error: new Error("Network failure") });
    const { result, unmount } = renderHook(useTestAuth, {
      wrapper: createWrapper(testUser),
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1:user:test-user-001");

    await act(async () => {
      await expect(result.current.signOut()).rejects.toThrow("Network failure");
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1:user:test-user-001");

    mocks.signOut.mockResolvedValueOnce({ error: null });
    await act(async () => {
      await result.current.signOut();
    });
    expect(getActiveStorageKey()).toBe("dsa-sheet-progress-v1");
    unmount();
  });

  it("renders child progress for the active account across initial mount, auth transitions, and signOut", async () => {
    let authCallback: ((event: string, session: unknown) => void) | undefined;
    mocks.onAuthStateChange.mockImplementation((cb) => {
      authCallback = cb;
      return {
        data: {
          subscription: {
            unsubscribe: mocks.unsubscribe,
          },
        },
      };
    });
    mocks.signOut.mockResolvedValueOnce({ error: null });

    localStorage.setItem(
      "dsa-sheet-progress-v1",
      JSON.stringify({ "two-sum": { notes: "guest-note", completed: true } }),
    );
    localStorage.setItem(
      `dsa-sheet-progress-v1:user:${testUser.id}`,
      JSON.stringify({ "two-sum": { notes: "user-1-note", completed: false } }),
    );
    localStorage.setItem(
      "dsa-sheet-progress-v1:user:user-2",
      JSON.stringify({ "two-sum": { notes: "user-2-note", completed: true } }),
    );

    function ProgressChild() {
      const entry = useProgressEntry("two-sum");
      const auth = useTestAuth();
      return (
        <div>
          <span data-testid="note">{entry.notes || "empty"}</span>
          <button type="button" onClick={() => void auth.signOut()}>
            Sign out
          </button>
        </div>
      );
    }

    render(
      <AuthProvider initialUser={testUser}>
        <ProgressChild />
      </AuthProvider>,
    );

    // Frame-1 authenticated render uses testUser's progress, not guest
    expect(screen.getByTestId("note").textContent).toBe("user-1-note");

    // Auth transition to user-2 updates child immediately
    act(() => {
      authCallback?.("USER_UPDATED", {
        user: {
          id: "user-2",
          email: "u2@example.com",
          user_metadata: { user_name: "u2" },
        },
      });
    });
    expect(screen.getByTestId("note").textContent).toBe("user-2-note");

    // Sign-out returns child to guest progress
    await act(async () => {
      screen.getByRole("button", { name: "Sign out" }).click();
    });
    expect(screen.getByTestId("note").textContent).toBe("guest-note");
  });

  it("filters cross-tab storage events to the active account subscriber and handles clear()", () => {
    let renderCount = 0;

    function SubscribedChild() {
      renderCount++;
      const entry = useProgressEntry("two-sum");
      return <span data-testid="sub-note">{entry.notes || "empty"}</span>;
    }

    localStorage.setItem(
      `dsa-sheet-progress-v1:user:${testUser.id}`,
      JSON.stringify({ "two-sum": { notes: "initial-u1" } }),
    );

    render(
      <AuthProvider initialUser={testUser}>
        <SubscribedChild />
      </AuthProvider>,
    );
    expect(screen.getByTestId("sub-note").textContent).toBe("initial-u1");
    const rendersAfterMount = renderCount;

    // Inactive account storage event must NOT notify active subscriber
    localStorage.setItem(
      "dsa-sheet-progress-v1:user:other-user",
      JSON.stringify({ "two-sum": { notes: "other-user-note" } }),
    );
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: "dsa-sheet-progress-v1:user:other-user" }),
      );
    });
    expect(renderCount).toBe(rendersAfterMount);
    expect(screen.getByTestId("sub-note").textContent).toBe("initial-u1");

    // Active account storage event refreshes cache and notifies subscriber
    localStorage.setItem(
      `dsa-sheet-progress-v1:user:${testUser.id}`,
      JSON.stringify({ "two-sum": { notes: "updated-u1" } }),
    );
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: `dsa-sheet-progress-v1:user:${testUser.id}` }),
      );
    });
    expect(renderCount).toBeGreaterThan(rendersAfterMount);
    expect(screen.getByTestId("sub-note").textContent).toBe("updated-u1");

    // clear() event (key === null) refreshes active subscriber
    localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(screen.getByTestId("sub-note").textContent).toBe("empty");
  });
});
