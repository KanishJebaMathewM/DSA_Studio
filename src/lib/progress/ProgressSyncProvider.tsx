import { useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { AuthContext } from "../auth/auth-context";

import { attachCloudProgress } from "../progress-store";

import {
  createBrowserProgressRepository,
  type BrowserProgressRepository,
} from "./browser-repository";

import { supabaseProgressTransport } from "./progress-transport";

interface Binding {
  userId: string;
  repository: BrowserProgressRepository;
}

interface ProgressSyncProviderProps {
  children: ReactNode;
}

interface AccountProgressProps {
  repository: BrowserProgressRepository;
  children: ReactNode;
}

// ==========================================
// LOADING STATE
// ==========================================

function LoadingProgress() {
  return (
    <p role="status" className="p-4 text-sm text-muted-foreground">
      Loading account progress…
    </p>
  );
}

// ==========================================
// AUTHENTICATED PROGRESS UI
// ==========================================

function AccountProgress({ repository, children }: AccountProgressProps) {
  const auth = useContext(AuthContext);

  const state = useSyncExternalStore(
    repository.subscribe,
    repository.getSnapshot,
    repository.getSnapshot,
  );

  const [signOutError, setSignOutError] = useState<string | null>(null);

  const busy = state.status === "syncing";

  async function signOut() {
    setSignOutError(null);

    try {
      await auth?.signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Unable to sign out.");
    }
  }

  // Avoid editing unknown progress before the
  // first successful server read or cache restore.

  if (!state.ready) {
    return (
      <section className="mx-auto max-w-lg space-y-3 p-6" aria-label="Account progress">
        <p role="status">
          {state.offline
            ? "Offline: no saved account progress is available on this device."
            : (state.error ?? "Loading account progress…")}
        </p>

        {state.storageWarning && <p role="alert">{state.storageWarning}</p>}

        <div className="flex gap-2">
          <button
            type="button"
            className="rounded border px-3 py-2 text-sm"
            disabled={busy || state.offline}
            onClick={() => void repository.sync()}
          >
            Retry sync
          </button>

          <button
            type="button"
            className="rounded border px-3 py-2 text-sm"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>

        {signOutError && <p role="alert">{signOutError}</p>}
      </section>
    );
  }

  // ==========================================
  // SYNCHRONIZATION STATUS
  // ==========================================

  const message =
    state.error ??
    (state.offline
      ? "Offline: changes will sync when you reconnect."
      : state.pending > 0
        ? `${state.pending} pending progress change(s).`
        : busy
          ? "Synchronizing progress…"
          : null);

  return (
    <>
      {(message || state.storageWarning) && (
        <section
          aria-label="Progress synchronization"
          className="border-b bg-background px-4 py-2 text-sm"
        >
          {message && <p role="status">{message}</p>}

          {state.storageWarning && <p role="alert">{state.storageWarning}</p>}

          {(state.error || state.pending > 0 || state.storageWarning) && (
            <button
              type="button"
              className="mt-2 rounded border px-2 py-1"
              disabled={busy || state.offline}
              onClick={() => void repository.sync()}
            >
              Retry sync
            </button>
          )}
        </section>
      )}

      {children}
    </>
  );
}

// ==========================================
// AUTHENTICATION LIFECYCLE
// ==========================================

export function ProgressSyncProvider({ children }: ProgressSyncProviderProps) {
  const auth = useContext(AuthContext);

  if (!auth) {
    throw new Error("ProgressSyncProvider requires AuthProvider.");
  }

  const userId = auth.status === "authenticated" ? (auth.user?.id ?? null) : null;

  const [binding, setBinding] = useState<Binding | null>(null);

  useEffect(() => {
    // Guests must continue using the existing
    // localStorage progress repository.

    if (!userId) {
      setBinding(null);

      return;
    }

    // Create an account-specific repository.

    const repository = createBrowserProgressRepository({
      userId,

      transport: supabaseProgressTransport,
    });

    const detach = attachCloudProgress(repository);

    repository.start();

    setBinding({
      userId,
      repository,
    });

    // Clean up when the user signs out,
    // changes accounts or unmounts.

    return () => {
      detach();

      repository.dispose();
    };
  }, [userId]);

  // Never render old account progress while
  // switching to a different account.

  if (auth.status === "loading" || (binding?.userId ?? null) !== userId) {
    return <LoadingProgress />;
  }

  // Guest mode: render the original UI.

  if (!binding) {
    return <>{children}</>;
  }

  // Authenticated mode: render synchronized UI.

  return (
    <AccountProgress key={binding.userId} repository={binding.repository}>
      {children}
    </AccountProgress>
  );
}
