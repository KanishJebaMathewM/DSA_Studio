import { z } from "zod";
import { createContext, useContext, useMemo, useRef, useSyncExternalStore } from "react";
import {
  computeNextSchedule,
  isDueToday,
  isValidSchedule,
  type ReviewRating,
  type RevisionSchedule,
} from "./revision-scheduler.ts";
import type { BrowserProgressRepository } from "./progress/browser-repository";

export type { ReviewRating, RevisionSchedule };

export interface ProgressEntry {
  completed: boolean;
  needsRevision: boolean;
  bookmarked: boolean;
  notes: string;
  whiteboard: string;
  completedAt: string | null;
  lastRevisedAt: string | null;
  revisionSchedule?: RevisionSchedule | null;
}

export type ProgressMap = Record<string, ProgressEntry>;

const revisionScheduleSchema = z.object({
  dueDate: z.string(),
  intervalDays: z.number().int().min(0),
  repetitions: z.number().int().min(0),
  lastRating: z.enum(["again", "hard", "got_it"]).nullable(),
});

const exportEntrySchema = z.object({
  completed: z.boolean(),
  needsRevision: z.boolean(),
  bookmarked: z.boolean(),
  notes: z.string(),
  whiteboard: z.string().max(250_000).default(""),
  completedAt: z.string().nullable(),
  lastRevisedAt: z.string().nullable(),
  revisionSchedule: revisionScheduleSchema.nullable().optional(),
});

const exportProblemIdSchema = z
  .string()
  .refine((id) => id.trim() !== "" && !id.includes("\0") && !Object.hasOwn(Object.prototype, id));

export const progressExportSchema = z.object({
  version: z.literal(1),
  progress: z.record(exportProblemIdSchema, exportEntrySchema),
});

export const STORAGE_KEY = "dsa-sheet-progress-v1";

const EMPTY_MAP: ProgressMap = Object.freeze({});

function getServerSnapshot(): ProgressMap {
  return EMPTY_MAP;
}

export function getStorageKeyForUser(userId: string | null | undefined): string {
  return userId ? `${STORAGE_KEY}:user:${userId}` : STORAGE_KEY;
}

interface ScopeState {
  key: string;
  cache: ProgressMap | null;
  pending: Map<string, Partial<ProgressEntry>>;
  pendingReset: boolean;
  view: ProgressMap | null;
  viewBase: ProgressMap | null;
  commitScheduled: boolean;
}

const listeners = new Set<() => void>();
const scopes = new Map<string, ScopeState>();
let activeKey = STORAGE_KEY;
let unloadHooked = false;

function getScope(key: string): ScopeState {
  let scope = scopes.get(key);
  if (!scope) {
    scope = {
      key,
      cache: null,
      pending: new Map<string, Partial<ProgressEntry>>(),
      pendingReset: false,
      view: null,
      viewBase: null,
      commitScheduled: false,
    };
    scopes.set(key, scope);
  }
  return scope;
}

function getActiveScope(): ScopeState {
  return getScope(activeKey);
}

export function getActiveStorageKey(): string {
  return activeKey;
}

export function setProgressScope(userId: string | null): void {
  const nextKey = getStorageKeyForUser(userId);
  if (nextKey === activeKey) return;
  activeKey = nextKey;
  const nextScope = getScope(nextKey);
  nextScope.cache = null;
  nextScope.view = null;
  nextScope.viewBase = null;
  notify();
}

// ==========================================
// AUTHENTICATED CLOUD REPOSITORY
// ==========================================

let activeCloud: BrowserProgressRepository | null = null;
export interface ProgressAccess {
  owner: string;
  ready: boolean;
  repository: BrowserProgressRepository | null;
}

const GUEST_ACCESS: ProgressAccess = {
  owner: "guest",
  ready: true,
  repository: null,
};

export const ProgressAccessContext = createContext<ProgressAccess | undefined>(undefined);

export function useProgressAccess(): ProgressAccess {
  return useContext(ProgressAccessContext) ?? GUEST_ACCESS;
}
let unsubscribeCloud: (() => void) | undefined;

function cloudRepository(): BrowserProgressRepository | null {
  return typeof window === "undefined" ? null : activeCloud;
}

/**
 * Attach the repository belonging to the currently
 * authenticated account.
 */
export function attachCloudProgress(repository: BrowserProgressRepository): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  unsubscribeCloud?.();

  activeCloud = repository;

  unsubscribeCloud = repository.subscribe(notify);

  notify();

  return () => {
    if (activeCloud !== repository) {
      return;
    }

    unsubscribeCloud?.();

    unsubscribeCloud = undefined;

    activeCloud = null;

    // Reload guest progress when returning to guest mode.
    getScope(STORAGE_KEY).cache = null;
    getActiveScope().cache = null;

    notify();
  };
}

// ==========================================
// DIRTY DRAFT REGISTRY
// ==========================================

/** Map of owner -> Set<problemId> for in-flight note drafts. */
const dirtyDraftRegistry = new Map<string, Set<string>>();

/**
 * Register that problemId has an unsaved draft.
 * Returns an unregister function.
 */
export function registerDirtyDraft(problemId: string, owner: string): () => void {
  let ids = dirtyDraftRegistry.get(owner);
  if (!ids) {
    ids = new Set();
    dirtyDraftRegistry.set(owner, ids);
  }
  ids.add(problemId);

  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    const set = dirtyDraftRegistry.get(owner);
    if (set) {
      set.delete(problemId);
      if (set.size === 0) {
        dirtyDraftRegistry.delete(owner);
      }
    }
  };
}

/** True when any registered draft is dirty. */
export function hasDirtyDrafts(): boolean {
  for (const ids of dirtyDraftRegistry.values()) {
    if (ids.size > 0) return true;
  }
  return false;
}

/**
 * Used before sign-out to prevent accidental loss
 * of progress that exists only in memory.
 */
export function hasVolatileProgress(): boolean {
  return (cloudRepository()?.hasVolatileData() ?? false) || hasDirtyDrafts();
}

function mergeCloudWithLocalSchedules(
  cloudProgress: ProgressMap,
  localProgress: ProgressMap,
): ProgressMap {
  let merged: ProgressMap | null = null;
  for (const [id, entry] of Object.entries(cloudProgress)) {
    if (!entry?.needsRevision) continue;
    const schedule = localProgress[id]?.revisionSchedule;
    if (schedule && isValidSchedule(schedule)) {
      if (!merged) merged = { ...cloudProgress };
      merged[id] = { ...entry, revisionSchedule: schedule };
    }
  }
  return merged ?? cloudProgress;
}

/**
 * Choose the correct progress source.
 */
function visibleSnapshot(): ProgressMap {
  const cloud = cloudRepository();
  if (cloud) {
    return mergeCloudWithLocalSchedules(cloud.getSnapshot().progress, snapshot());
  }
  return snapshot();
}

// ==========================================
// EXISTING GUEST & SCOPED LOCAL STORAGE
// ==========================================

function isBrowser(): boolean {
  try {
    return typeof window !== "undefined" && typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function readScope(scope: ScopeState): ProgressMap {
  if (typeof window === "undefined") {
    return EMPTY_MAP;
  }

  if (scope.cache) {
    return scope.cache;
  }

  if (!isBrowser()) {
    return EMPTY_MAP;
  }

  try {
    const raw = localStorage.getItem(scope.key);

    if (!raw) {
      return (scope.cache = EMPTY_MAP);
    }

    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return (scope.cache = EMPTY_MAP);
    }

    const normalized: ProgressMap = {};

    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && typeof entry === "object" && !Array.isArray(entry)) {
        const merged = { ...defaultEntry(), ...(entry as ProgressEntry) };
        if (merged.revisionSchedule !== null && !isValidSchedule(merged.revisionSchedule)) {
          merged.revisionSchedule = null;
        }
        normalized[id] = merged;
      }
    }

    scope.cache = normalized;
  } catch {
    scope.cache = EMPTY_MAP;
  }

  return scope.cache;
}

function hasPending(scope: ScopeState): boolean {
  return scope.pendingReset || scope.pending.size > 0;
}

function applyPending(scope: ScopeState, stored: ProgressMap): ProgressMap {
  const next: ProgressMap = scope.pendingReset ? {} : { ...stored };

  for (const [id, patch] of scope.pending) {
    next[id] = {
      ...defaultEntry(),
      ...next[id],
      ...patch,
    };
  }

  return next;
}

/**
 * Stable local snapshot containing saved progress
 * and pending local edits for the active scope.
 */
function snapshot(): ProgressMap {
  const scope = getActiveScope();
  const stored = readScope(scope);

  if (!hasPending(scope)) {
    return stored;
  }

  if (!scope.view || scope.viewBase !== stored) {
    scope.view = applyPending(scope, stored);
    scope.viewBase = stored;
  }

  return scope.view;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

// ==========================================
// LOCAL PERSISTENCE
// ==========================================

function commitScope(
  scope: ScopeState,
  whiteboardChange?: { id: string; whiteboard: string },
): boolean {
  if (!isBrowser()) return false;
  if (!whiteboardChange && !hasPending(scope)) return true;

  scope.cache = null;
  const updated = applyPending(scope, readScope(scope));
  const next = whiteboardChange
    ? {
        ...updated,
        [whiteboardChange.id]: {
          ...defaultEntry(),
          ...updated[whiteboardChange.id],
          whiteboard: whiteboardChange.whiteboard,
        },
      }
    : updated;

  try {
    localStorage.setItem(scope.key, JSON.stringify(next));
  } catch {
    // Preserve other pending edits. The whiteboard editor retains its own unsaved draft.
    if (scope.key === activeKey) notify();
    return false;
  }

  scope.cache = next;
  scope.pending.clear();
  scope.pendingReset = false;
  scope.view = null;
  if (scope.key === activeKey) notify();
  return true;
}

function commitAllPending(): void {
  for (const scope of scopes.values()) {
    commitScope(scope);
  }
}

async function saveGuestWhiteboard(id: string, whiteboard: string): Promise<boolean> {
  const scope = getActiveScope();
  const write = () => commitScope(scope, { id, whiteboard });
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  return locks ? locks.request(scope.key, write).catch(() => false) : write();
}

const SETTLE_MS = 50;

function scheduleCommit(scope: ScopeState): void {
  if (!isBrowser()) {
    return;
  }

  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;

  if (!locks) {
    commitScope(scope);
    return;
  }

  if (!unloadHooked) {
    unloadHooked = true;
    // Last chance to save: flush each scope to its own key before page exit.
    window.addEventListener("pagehide", commitAllPending);
  }

  if (scope.commitScheduled) {
    return;
  }

  scope.commitScheduled = true;

  const run = () => {
    scope.commitScheduled = false;
    commitScope(scope);
  };

  locks
    .request(scope.key, async () => {
      run();
      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    })
    .catch(() => {
      if (scope.commitScheduled) {
        run();
      }
    });
}

// ==========================================
// PUBLIC PROGRESS INTERFACE
// ==========================================

export function defaultEntry(): ProgressEntry {
  return {
    completed: false,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    whiteboard: "",
    completedAt: null,
    lastRevisedAt: null,
    revisionSchedule: null,
  };
}

export function getEntry(id: string): ProgressEntry {
  const entry = visibleSnapshot()[id];

  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}

export function isProblemDueToday(id: string, now: Date = new Date()): boolean {
  return isDueToday(getEntry(id), now);
}

export function hasNotes(notes: string | undefined): boolean {
  return typeof notes === "string" && notes.trim() !== "";
}

export function getAllProgress(): ProgressMap {
  return visibleSnapshot();
}

type EntryPatch = Partial<ProgressEntry> | ((entry: ProgressEntry) => Partial<ProgressEntry>);

function setLocalRevisionSchedule(id: string, revisionSchedule: RevisionSchedule | null): void {
  const scope = getActiveScope();
  scope.cache = null;
  scope.pending.set(id, { ...scope.pending.get(id), revisionSchedule });
  scope.view = null;
  notify();
  scheduleCommit(scope);
}

/**
 * Route authenticated mutations to Supabase.
 * Preserve the original localStorage path for guests.
 */
function update(
  id: string,
  patch: EntryPatch,
  cloud: BrowserProgressRepository | null = cloudRepository(),
): void {
  if (cloud) {
    const current = cloud.getSnapshot().progress[id];

    const existing = current ? { ...defaultEntry(), ...current } : defaultEntry();

    const changes = typeof patch === "function" ? patch(existing) : patch;

    const { revisionSchedule, ...cloudChanges } = changes;
    if (Object.keys(cloudChanges).length > 0) {
      cloud.patch(id, cloudChanges);
    }
    if (revisionSchedule !== undefined) {
      setLocalRevisionSchedule(id, revisionSchedule ?? null);
    }

    return;
  }

  // Original scoped localStorage update behavior.
  const scope = getActiveScope();
  scope.cache = null;

  const current = snapshot();

  const existing = current[id] ? { ...defaultEntry(), ...current[id] } : defaultEntry();

  const changes = typeof patch === "function" ? patch(existing) : patch;

  scope.pending.set(id, {
    ...scope.pending.get(id),
    ...changes,
  });

  scope.view = null;

  notify();

  scheduleCommit(scope);
}

function recordReview(
  id: string,
  rating: ReviewRating,
  now: Date,
  cloud: BrowserProgressRepository | null,
): void {
  if (cloud) {
    const localSchedule = snapshot()[id]?.revisionSchedule ?? null;
    const nextSchedule = computeNextSchedule(localSchedule, rating, now);
    cloud.patch(id, {
      needsRevision: true,
      lastRevisedAt: now.toISOString(),
    });
    setLocalRevisionSchedule(id, nextSchedule);
    return;
  }

  update(
    id,
    (entry) => ({
      needsRevision: true,
      lastRevisedAt: now.toISOString(),
      revisionSchedule: computeNextSchedule(entry.revisionSchedule ?? null, rating, now),
    }),
    null,
  );
}

export const progressRepo = {
  toggleCompleted(id: string): void {
    update(id, (entry) => ({
      completed: !entry.completed,
      completedAt: !entry.completed ? new Date().toISOString() : null,
    }));
  },

  toggleBookmarked(id: string): void {
    update(id, (entry) => ({
      bookmarked: !entry.bookmarked,
    }));
  },

  toggleNeedsRevision(id: string): void {
    update(id, (entry) => ({
      needsRevision: !entry.needsRevision,
      lastRevisedAt: !entry.needsRevision ? null : new Date().toISOString(),
      revisionSchedule: null,
    }));
  },

  reviewProblem(id: string, rating: ReviewRating, now: Date = new Date()): void {
    recordReview(id, rating, now, cloudRepository());
  },

  setNotes(id: string, notes: string): void {
    update(id, { notes });
  },

  async setWhiteboard(id: string, whiteboard: string): Promise<boolean> {
    if (whiteboard.length > 250_000) return false;
    const cloud = cloudRepository();
    return cloud ? cloud.patch(id, { whiteboard }) : saveGuestWhiteboard(id, whiteboard);
  },

  importProgress(imported: ProgressMap, mode: "merge" | "replace"): boolean {
    if (cloudRepository()) return false;

    const scope = getActiveScope();
    if (mode === "replace") {
      scope.pending.clear();
      scope.pendingReset = true;
    }
    // Apply these entries to the latest guest snapshot after acquiring the lock.
    for (const [id, entry] of Object.entries(imported)) {
      const normalized =
        entry.revisionSchedule !== undefined &&
        entry.revisionSchedule !== null &&
        !isValidSchedule(entry.revisionSchedule)
          ? { ...entry, revisionSchedule: null }
          : entry;
      scope.pending.set(id, normalized);
    }
    scope.view = null;
    notify();
    scheduleCommit(scope);
    return true;
  },

  resetAll(): void {
    const cloud = cloudRepository();

    if (cloud) {
      cloud.reset();
      const scope = getActiveScope();
      scope.pending.clear();
      scope.pendingReset = true;
      scope.view = null;
      notify();
      scheduleCommit(scope);
      return;
    }

    // Original guest reset behavior.
    const scope = getActiveScope();
    scope.pending.clear();
    scope.pendingReset = true;
    scope.view = null;
    notify();
    scheduleCommit(scope);
  },
};

// ==========================================
// GUEST CROSS-TAB SYNCHRONIZATION
// ==========================================

function onStorage(event: StorageEvent): void {
  if (event.key === null) {
    for (const scope of scopes.values()) {
      scope.cache = null;
      if (hasPending(scope)) scheduleCommit(scope);
    }
    notify();
    return;
  }

  const scope = scopes.get(event.key);
  if (scope) {
    scope.cache = null;
    if (hasPending(scope)) scheduleCommit(scope);
  }
  if (event.key === activeKey) {
    notify();
  }
}

function subscribe(callback: () => void): () => void {
  if (listeners.size === 0 && isBrowser()) {
    getActiveScope().cache = null;
    window.addEventListener("storage", onStorage);
  }

  listeners.add(callback);

  return () => {
    listeners.delete(callback);

    if (listeners.size === 0 && isBrowser()) {
      window.removeEventListener("storage", onStorage);
    }
  };
}

// ==========================================
// REACT HOOKS
// ==========================================

export function useProgressActions() {
  const { repository, ready } = useProgressAccess();

  return useMemo(() => {
    function apply(id: string, patch: EntryPatch): void {
      if (!ready) return;

      update(id, patch, repository);
    }

    return {
      toggleCompleted(id: string): void {
        apply(id, (entry) => ({
          completed: !entry.completed,
          completedAt: !entry.completed ? new Date().toISOString() : null,
        }));
      },

      toggleBookmarked(id: string): void {
        apply(id, (entry) => ({
          bookmarked: !entry.bookmarked,
        }));
      },

      toggleNeedsRevision(id: string): void {
        apply(id, (entry) => ({
          needsRevision: !entry.needsRevision,
          lastRevisedAt: !entry.needsRevision ? null : new Date().toISOString(),
          revisionSchedule: null,
        }));
      },

      markCompleted(id: string): void {
        apply(id, (entry) => ({
          completed: true,
          completedAt: entry.completedAt ?? new Date().toISOString(),
        }));
      },
      flagForRevision(id: string): void {
        apply(id, { needsRevision: true });
      },
      markReviewed(id: string): void {
        apply(id, {
          needsRevision: false,
          lastRevisedAt: new Date().toISOString(),
          revisionSchedule: null,
        });
      },
      reviewProblem(id: string, rating: ReviewRating, now: Date = new Date()): void {
        if (!ready) return;
        recordReview(id, rating, now, repository);
      },
      setNotes(id: string, notes: string): void {
        if (!ready) return;

        if (repository) {
          const saved = repository.saveNoteDraft(id, notes);
          if (!saved) {
            window.dispatchEvent(
              new CustomEvent("dsa:save-error", {
                detail: {
                  message:
                    "Note could not be saved. Your draft is preserved — sync will retry automatically.",
                },
              }),
            );
          }
          return;
        }

        update(id, { notes }, null);
      },
      async setWhiteboard(id: string, whiteboard: string): Promise<boolean> {
        if (!ready || whiteboard.length > 250_000) return false;
        if (repository) {
          return repository.patch(id, { whiteboard });
        }
        return saveGuestWhiteboard(id, whiteboard);
      },
    };
  }, [repository, ready]);
}

export function useProgress(): ProgressMap {
  const access = useContext(ProgressAccessContext);
  const mergeCacheRef = useRef<{
    cloud: ProgressMap;
    local: ProgressMap;
    merged: ProgressMap;
  } | null>(null);

  const subscribeFn = useMemo(() => {
    const repo = access?.repository;
    if (!repo) return subscribe;
    return (cb: () => void) => {
      const unsubRepo = repo.subscribe(cb);
      const unsubLocal = subscribe(cb);
      return () => {
        unsubRepo();
        unsubLocal();
      };
    };
  }, [access?.repository]);

  return useSyncExternalStore(
    subscribeFn,
    () => {
      if (!access) {
        return visibleSnapshot();
      }

      if (!access.ready) {
        return EMPTY_MAP;
      }

      if (access.repository) {
        const cloudProgress = access.repository.getSnapshot().progress;
        const localProgress = snapshot();
        const cached = mergeCacheRef.current;
        if (cached && cached.cloud === cloudProgress && cached.local === localProgress) {
          return cached.merged;
        }
        const merged = mergeCloudWithLocalSchedules(cloudProgress, localProgress);
        mergeCacheRef.current = { cloud: cloudProgress, local: localProgress, merged };
        return merged;
      }

      return snapshot();
    },
    getServerSnapshot,
  );
}

export function useProgressEntry(id: string): ProgressEntry {
  const all = useProgress();

  const entry = all[id];

  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}
