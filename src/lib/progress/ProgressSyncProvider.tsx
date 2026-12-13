import { useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";

import { AuthContext } from "../auth/auth-context";

import {
  attachCloudProgress,
  ProgressAccessContext,
  STORAGE_KEY,
  type ProgressMap,
} from "../progress-store";

import {
  createBrowserProgressRepository,
  type BrowserProgressRepository,
  type BrowserProgressSnapshot,
} from "./browser-repository";

import { supabaseProgressTransport } from "./progress-transport";

import { GuestImportDialog } from "@/components/migration/GuestImportDialog";
import { planGuestImport, parseGuestProgress } from "./guest-migration";

const GUEST_SKIP_KEY = "dsa-studio:guest-import-skipped-v1";

interface Binding {
  userId: string;
  repository: BrowserProgressRepository;
}

interface ProgressSyncProviderProps {
  children: ReactNode;
}

function subscribeEmpty(): () => void {
  return () => {};
}

function getEmptySnapshot(): null {
  return null;
}

interface SyncStatusProps {
  repository: BrowserProgressRepository | null;
  state: BrowserProgressSnapshot | null;
}

function SyncStatus({ repository, state }: SyncStatusProps) {
  const auth = useContext(AuthContext);

  const [signOutError, setSignOutError] = useState<string | null>(null);

  const busy = state?.status === "syncing";

  async function signOut() {
    setSignOutError(null);

    try {
      await auth?.signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : "Unable to sign out.");
    }
  }

  const message = !state?.ready
    ? state?.offline
      ? "Offline: no saved account progress is available on this device."
      : (state?.error ?? "Loading account progress...")
    : (state.error ??
      (state.offline
        ? "Offline: changes will sync when you reconnect."
        : state.pending > 0
          ? `${state.pending} pending progress change(s).`
          : busy
            ? "Synchronizing progress..."
            : null));

  if (!message && !state?.storageWarning && !signOutError) {
    return null;
  }

  return (
    <section
      aria-label="Progress synchronization"
      className="border-b bg-background px-4 py-2 text-sm"
    >
      {message && <p role="status">{message}</p>}

      {!state?.ready && (
        <p className="mt-1 text-muted-foreground">
          Learning pages remain available. Progress editing will become available when account
          progress loads.
        </p>
      )}

      {state?.storageWarning && <p role="alert">{state.storageWarning}</p>}

      <div className="flex flex-wrap gap-2">
        {(!state?.ready || state.error || state.pending > 0 || state.storageWarning) && (
          <button
            type="button"
            className="mt-2 rounded border px-3 py-1"
            disabled={!repository || busy || state?.offline}
            onClick={() => void repository?.sync()}
          >
            Retry sync
          </button>
        )}

        {!state?.ready && (
          <button
            type="button"
            className="mt-2 rounded border px-3 py-1"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        )}
      </div>

      {signOutError && <p role="alert">{signOutError}</p>}
    </section>
  );
}

function GuestImportPrompt({
  userId,
  repository,
  state,
}: {
  userId: string;
  repository: BrowserProgressRepository;
  state: BrowserProgressSnapshot;
}) {
  const [guest, setGuest] = useState<ProgressMap>({});
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const skipped = localStorage.getItem(`${GUEST_SKIP_KEY}:${userId}`);

      if (skipped === "true") {
        setDismissed(true);
        return;
      }

      setGuest(parseGuestProgress(localStorage.getItem(STORAGE_KEY)));
    } catch {
      setGuest({});
    }
  }, [userId]);

  const total = Object.keys(guest).length;
  const { entries, excluded, existing } = planGuestImport(guest, state.progress, userId);

  function skip() {
    try {
      localStorage.setItem(`${GUEST_SKIP_KEY}:${userId}`, "true");
    } catch {
      // Dismiss for the current session if storage is unavailable.
    }

    setDismissed(true);
  }

  async function importProgress() {
    if (busy || state.offline) return;

    setBusy(true);
    setError(null);

    try {
      const refreshed = await repository.sync();

      if (!refreshed) {
        throw new Error("Unable to refresh account progress. Please retry.");
      }

      const latest = repository.getSnapshot();

      if (!latest.ready || latest.offline || latest.pending > 0) {
        throw new Error("Account progress is not ready. Please retry.");
      }

      const { entries: plan } = planGuestImport(guest, latest.progress, userId);

      let rejected = false;

      for (const { problemId, patch } of plan) {
        if (!repository.patch(problemId, patch)) {
          rejected = true;
          break;
        }
      }

      const synced = await repository.sync();
      const finalState = repository.getSnapshot();

      if (rejected || !synced || finalState.pending > 0 || finalState.error) {
        throw new Error(
          "Import could not be fully synchronized. Your guest data is retained. Please retry.",
        );
      }

      setDismissed(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to import guest progress.");
    } finally {
      setBusy(false);
    }
  }

  if (
    dismissed ||
    total === 0 ||
    (!busy && !error && entries.length === 0 && excluded.length === 0)
  ) {
    return null;
  }

  if (!busy && !error && (!state.ready || state.status !== "idle" || state.offline)) {
    return null;
  }

  return (
    <GuestImportDialog
      total={total}
      importable={entries.length}
      excluded={excluded.length}
      existing={existing}
      busy={busy}
      error={error}
      onImport={() => void importProgress()}
      onSkip={skip}
      onPostpone={() => setDismissed(true)}
    />
  );
}

export function ProgressSyncProvider({ children }: ProgressSyncProviderProps) {
  const auth = useContext(AuthContext);

  if (!auth) {
    throw new Error("ProgressSyncProvider requires AuthProvider.");
  }

  const userId = auth.status === "authenticated" ? (auth.user?.id ?? null) : null;

  const [binding, setBinding] = useState<Binding | null>(null);

  useEffect(() => {
    if (!userId) {
      setBinding(null);
      return;
    }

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

    return () => {
      detach();
      repository.dispose();
    };
  }, [userId]);

  // Do not expose the previous account's repository
  // during an authentication transition.
  const repository = userId && binding?.userId === userId ? binding.repository : null;

  const state = useSyncExternalStore<BrowserProgressSnapshot | null>(
    repository?.subscribe ?? subscribeEmpty,
    repository?.getSnapshot ?? getEmptySnapshot,
    getEmptySnapshot,
  );

  const isGuest = !userId && auth.status !== "loading" && auth.status !== "authenticated";

  const ready = isGuest || Boolean(repository && state?.ready);

  const owner = isGuest ? "guest" : userId ? `account:${userId}` : "loading";

  return (
    <ProgressAccessContext.Provider
      value={{
        owner,
        ready,
        repository,
      }}
    >
      {!isGuest && <SyncStatus key={owner} repository={repository} state={state} />}

      {userId && repository && state && (
        <GuestImportPrompt key={userId} userId={userId} repository={repository} state={state} />
      )}

      {children}
    </ProgressAccessContext.Provider>
  );
}
