import { parseWhiteboard } from "../whiteboard";
import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { AuthContext } from "../auth/auth-context";

import {
  attachCloudProgress,
  defaultEntry,
  ProgressAccessContext,
  readGuestProgress,
  STORAGE_KEY,
} from "../progress-store";

import type { ProgressEntry, ProgressMap, ProgressPatch } from "./progress.types";

import {
  createBrowserProgressRepository,
  type BrowserProgressRepository,
  type BrowserProgressSnapshot,
} from "./browser-repository";

import { supabaseProgressTransport } from "./progress-transport";

const GUEST_MIGRATED_KEY = "dsa-studio:guest-migrated-v1";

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

export function ProgressSyncProvider({ children }: ProgressSyncProviderProps) {
  const auth = useContext(AuthContext);

  if (!auth) {
    throw new Error("ProgressSyncProvider requires AuthProvider.");
  }

  const userId = auth.status === "authenticated" ? (auth.user?.id ?? null) : null;

  const [binding, setBinding] = useState<Binding | null>(null);
  const [failedMigration, setFailedMigration] = useState<Binding | null>(null);
  const migratedUsersRef = useRef(new Set<string>());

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

  useEffect(() => {
    if (
      !binding ||
      failedMigration === binding ||
      !state?.hasSynced ||
      state.offline ||
      state.status !== "idle"
    ) {
      return;
    }

    let cancelled = false;

    void (async () => {
      // Only migrate when cloud has zero records (first sign-in scenario).
      if (Object.keys(state.progress).length !== 0) {
        return;
      }

      const { userId: uid, repository: repo } = binding;

      // Skip if already migrated for this account.
      // The flag stores a JSON array of userIds so multiple accounts on the
      // same browser each get their own migration record.
      let migratedIds: string[] = [];
      try {
        const raw = localStorage.getItem(GUEST_MIGRATED_KEY);
        if (raw) migratedIds = JSON.parse(raw) as string[];
        if (!Array.isArray(migratedIds)) migratedIds = [];
      } catch {
        migratedIds = [];
      }
      if (migratedUsersRef.current.has(uid) || migratedIds.includes(uid)) return;

      let guestMap: ProgressMap;
      try {
        // Guest progress lives in IndexedDB after the #38 migration. The legacy
        // localStorage copy is retained for recovery but may be older.
        guestMap = await readGuestProgress();
        if (cancelled) return;
      } catch {
        try {
          const raw = localStorage.getItem(STORAGE_KEY);
          if (!raw) return;
          const parsed: unknown = JSON.parse(raw);
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
          guestMap = parsed as ProgressMap;
        } catch {
          return;
        }
      }

      if (cancelled) return;

      // Check marker storage before admitting work, without marking this user done.
      try {
        // A different tab may have finished while IndexedDB was loading.
        const current = localStorage.getItem(GUEST_MIGRATED_KEY) ?? "[]";
        const ids: unknown = JSON.parse(current);
        if (!Array.isArray(ids) || ids.includes(uid)) return;
        localStorage.setItem(GUEST_MIGRATED_KEY, current);
      } catch {
        return;
      }

      const transfer: ProgressMap = Object.create(null);
      for (const [problemId, entry] of Object.entries(guestMap)) {
        if (!entry || typeof entry !== "object") continue;
        const e = entry as ProgressEntry;
        const board = typeof e.whiteboard === "string" ? parseWhiteboard(e.whiteboard) : null;
        const hasDrawing = Boolean(board?.length);
        // Skip default/empty entries â€” nothing worth migrating.
        if (!e.completed && !e.bookmarked && !e.needsRevision && !e.notes?.trim() && !hasDrawing) {
          continue;
        }
        const patch: ProgressPatch = {};
        if (e.completed !== undefined) patch.completed = e.completed;
        if (e.bookmarked !== undefined) patch.bookmarked = e.bookmarked;
        if (e.needsRevision !== undefined) patch.needsRevision = e.needsRevision;
        if (e.notes !== undefined) patch.notes = e.notes;
        if (hasDrawing) patch.whiteboard = e.whiteboard;
        if (e.completedAt !== undefined) patch.completedAt = e.completedAt;
        if (e.nextReviewAt !== undefined) patch.nextReviewAt = e.nextReviewAt;
        if (e.interval !== undefined) patch.interval = e.interval;
        if (e.easeFactor !== undefined) patch.easeFactor = e.easeFactor;
        if (e.lastRevisedAt !== undefined) patch.lastRevisedAt = e.lastRevisedAt;
        transfer[problemId] = { ...defaultEntry(), ...patch };
      }

      // Validate and publish together. A partial transfer would make the account
      // nonempty and prevent the next sign-in from retrying the remaining rows.
      if (Object.keys(transfer).length && !repo.importProgress(transfer)) {
        setFailedMigration(binding);
        return;
      }
      migratedUsersRef.current.add(uid);
      try {
        const current = JSON.parse(localStorage.getItem(GUEST_MIGRATED_KEY) ?? "[]");
        if (Array.isArray(current) && !current.includes(uid)) {
          localStorage.setItem(GUEST_MIGRATED_KEY, JSON.stringify([...current, uid]));
        }
      } catch {
        // The accepted batch remains queued even if marker storage became unavailable.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [state, binding, failedMigration]);

  const isGuest = !userId && auth.status !== "loading" && auth.status !== "authenticated";

  const ready = isGuest || Boolean(repository && state?.ready);

  const failed = Boolean(!ready && repository && state?.status === "error");

  const owner = isGuest ? "guest" : userId ? `account:${userId}` : "loading";

  return (
    <ProgressAccessContext.Provider
      value={{
        owner,
        ready,
        failed,
        repository,
      }}
    >
      {repository && failedMigration === binding && (
        <div role="alert" className="relative z-10 bg-background p-3">
          Guest progress could not be transferred. Your data is still on this device. Sign out to
          export your guest backup and check its problem IDs before retrying.
        </div>
      )}
      {repository && state && state.skippedCount > 0 && (
        <div role="alert" className="relative z-10 bg-background p-3">
          {state.skippedCount} local change(s) have oversized problem IDs and cannot sync. Other
          changes can still sync.{" "}
          <button
            type="button"
            className="underline"
            onClick={() => {
              const data = JSON.stringify(repository.getSkipped(), null, 2);
              const link = document.createElement("a");
              link.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
              link.download = "unsynced-progress-changes.json";
              link.click();
              window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
            }}
          >
            Download skipped changes
          </button>
        </div>
      )}
      {children}
    </ProgressAccessContext.Provider>
  );
}
