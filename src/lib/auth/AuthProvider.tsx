import { useEffect, useRef, useState, type ReactNode } from "react";

import { AuthContext } from "./auth-context";
import { isAuthConfigured } from "./config";
import { getSafeRedirect } from "./redirect";
import { mapAuthUser } from "./user";

import type { AuthStatus, AuthUser } from "./types";

import { getSupabaseBrowserClient } from "../supabase/client";
import { useRouter } from "@tanstack/react-router";
import { resolveSessionState } from "./session-state";
import { redirectAfterSignOut } from "./navigation";
import { hasDirtyDrafts, hasVolatileProgress, setProgressScope } from "../progress-store";

interface AuthProviderProps {
  children: ReactNode;
  initialUser: AuthUser | null;
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);

  const [status, setStatus] = useState<AuthStatus>(
    !isAuthConfigured ? "unavailable" : initialUser ? "authenticated" : "unauthenticated",
  );

  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const previousUserId = useRef<string | null>(initialUser?.id ?? null);
  const initializedScope = useRef(false);
  if (!initializedScope.current) {
    initializedScope.current = true;
    setProgressScope(initialUser?.id ?? null);
  }

  useEffect(() => {
    setProgressScope(user?.id ?? null);
  }, [user?.id]);

  useEffect(() => {
    if (!isAuthConfigured) {
      return;
    }

    const supabase = getSupabaseBrowserClient();

    let invalidationTimer: ReturnType<typeof setTimeout> | undefined;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ? mapAuthUser(session.user) : null;

      const currentUserId = currentUser?.id ?? null;

      const identityChanged = previousUserId.current !== currentUserId;

      previousUserId.current = currentUserId;

      const state = resolveSessionState(currentUser);

      if (identityChanged) {
        setProgressScope(currentUserId);
      }

      setUser(state.user);
      setStatus(state.status);

      setError(null);

      if (identityChanged) {
        clearTimeout(invalidationTimer);

        invalidationTimer = setTimeout(() => {
          void router.invalidate();
        }, 0);
      }
    });

    return () => {
      clearTimeout(invalidationTimer);
      subscription.unsubscribe();
    };
  }, [router]);

  async function signInWithOAuth(provider: "github" | "google", next = "/") {
    setError(null);

    if (!isAuthConfigured) {
      const message = "Authentication is not configured.";

      setError(message);
      throw new Error(message);
    }

    try {
      const supabase = getSupabaseBrowserClient();

      const callback = new URL("/auth/callback", window.location.origin);

      callback.searchParams.set("next", getSafeRedirect(next));

      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: callback.toString(),
        },
      });

      if (authError) {
        throw authError;
      }
    } catch (err) {
      setError("Unable to start sign-in.");
      throw err;
    }
  }

  async function signOut(): Promise<void | "cancelled"> {
    setError(null);

    // Warn before losing memory-only pending edits (queued operations not yet synced).
    if (hasVolatileProgress()) {
      const confirmed = window.confirm(
        "Some progress is only stored in memory. Signing out may lose these changes. Sign out anyway?",
      );

      if (!confirmed) {
        return "cancelled";
      }
    }

    // Separately warn if there are note drafts that have not yet been flushed
    // to the account (i.e. the debounce window is still open).
    if (hasDirtyDrafts()) {
      const confirmedLoss = window.confirm(
        "Some notes may not have been saved to your account. They will be lost on sign-out. Continue?",
      );

      if (!confirmedLoss) {
        return "cancelled";
      }
    }

    try {
      const supabase = getSupabaseBrowserClient();

      const { error: authError } = await supabase.auth.signOut({
        scope: "local",
      });

      if (authError) {
        throw authError;
      }

      previousUserId.current = null;
      setProgressScope(null);
      setUser(null);

      setStatus("unauthenticated");

      // Preserve the existing logout behavior.
      // Reload the public route and discard private
      // in-memory application state.

      redirectAfterSignOut();
    } catch (err) {
      setError("Unable to sign out. Please try again.");

      throw err;
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        status,
        error,
        isAuthenticated: status === "authenticated",
        isLoading: status === "loading",
        signInWithOAuth,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
