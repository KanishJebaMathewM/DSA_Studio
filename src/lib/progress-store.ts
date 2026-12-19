// Local progress store. Keyed by canonical problem id so completion
// synchronizes across every track a problem appears in.
// Backed by localStorage but exposed through a repository so a Supabase
// implementation can replace it later without touching UI code.

import { useSyncExternalStore } from "react";
import {
  computeNextSchedule,
  isDueToday,
  isValidSchedule,
  type ReviewRating,
  type RevisionSchedule,
} from "./revision-scheduler.ts";

export type { ReviewRating, RevisionSchedule };

export interface ProgressEntry {
  completed: boolean;
  needsRevision: boolean;
  bookmarked: boolean;
  notes: string;
  completedAt: string | null;
  lastRevisedAt: string | null;
  revisionSchedule?: RevisionSchedule | null;
}

export type ProgressMap = Record<string, ProgressEntry>;

const GUEST_STORAGE_KEY = "dsa-sheet-progress-v1";

const EMPTY_MAP: ProgressMap = Object.freeze({});

function getServerSnapshot(): ProgressMap {
  return EMPTY_MAP;
}

export function getStorageKeyForUser(userId: string | null | undefined): string {
  return userId ? `${GUEST_STORAGE_KEY}:user:${userId}` : GUEST_STORAGE_KEY;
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
let activeKey = GUEST_STORAGE_KEY;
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

function isBrowser(): boolean {
  try {
    return typeof window !== "undefined" && typeof localStorage !== "undefined";
  } catch {
    // Accessing localStorage can throw in privacy-restricted browser contexts.
    return false;
  }
}

function readScope(scope: ScopeState): ProgressMap {
  if (typeof window === "undefined") return EMPTY_MAP;
  if (scope.cache) return scope.cache;
  if (!isBrowser()) return EMPTY_MAP;
  try {
    const raw = localStorage.getItem(scope.key);
    if (!raw) return (scope.cache = EMPTY_MAP);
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
    next[id] = { ...defaultEntry(), ...next[id], ...patch };
  }
  return next;
}

// What the UI sees: stored progress plus pending edits for the active scope.
// The result is reused until either changes, because useSyncExternalStore needs a stable reference.
function snapshot(): ProgressMap {
  const scope = getActiveScope();
  const stored = readScope(scope);
  if (!hasPending(scope)) return stored;
  if (!scope.view || scope.viewBase !== stored) {
    scope.view = applyPending(scope, stored);
    scope.viewBase = stored;
  }
  return scope.view;
}

function notify(): void {
  listeners.forEach((l) => l());
}

// Merge pending edits for a specific scope into its latest stored map and save.
// Synchronous, so nothing else in this tab can run between the read and the write.
function commitScope(scope: ScopeState): void {
  if (!hasPending(scope) || !isBrowser()) return;
  scope.cache = null;
  const next = applyPending(scope, readScope(scope));
  try {
    localStorage.setItem(scope.key, JSON.stringify(next));
  } catch {
    // Storage is full or blocked: keep the edits pending and retry later.
    if (scope.key === activeKey) notify();
    return;
  }
  scope.cache = next;
  scope.pending.clear();
  scope.pendingReset = false;
  scope.view = null;
  if (scope.key === activeKey) notify();
}

function commitAllPending(): void {
  for (const scope of scopes.values()) {
    commitScope(scope);
  }
}

// Browsers pass localStorage changes to other tabs asynchronously. Holding the
// lock briefly after a save lets the next tab see it before it reads.
const SETTLE_MS = 50;

// Save under a Web Lock keyed by the scope's storage key so that only one tab
// at a time runs commitScope() for that scope. Browsers without Web Locks save immediately.
function scheduleCommit(scope: ScopeState): void {
  if (!isBrowser()) return;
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
  if (scope.commitScheduled) return;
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
      if (scope.commitScheduled) run();
    });
}

export function defaultEntry(): ProgressEntry {
  return {
    completed: false,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    completedAt: null,
    lastRevisedAt: null,
    revisionSchedule: null,
  };
}

export function getEntry(id: string): ProgressEntry {
  const entry = snapshot()[id];
  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}

export function isProblemDueToday(id: string, now: Date = new Date()): boolean {
  return isDueToday(getEntry(id), now);
}

/** True when a note contains more than whitespace. */
export function hasNotes(notes: string | undefined): boolean {
  return !!notes && notes.trim() !== "";
}

export function getAllProgress(): ProgressMap {
  return snapshot();
}

type EntryPatch = Partial<ProgressEntry> | ((entry: ProgressEntry) => Partial<ProgressEntry>);

function update(id: string, patch: EntryPatch): void {
  // Re-read from storage so we build on the latest data, not a stale
  // in-memory copy.
  const scope = getActiveScope();
  scope.cache = null;
  const current = snapshot();
  const existing = current[id] ? { ...defaultEntry(), ...current[id] } : defaultEntry();
  // Updater functions receive the freshly read entry, so toggles flip the
  // latest stored value rather than a stale cached one.
  const changes = typeof patch === "function" ? patch(existing) : patch;
  // Only the changed fields are queued, so saving can't revert other fields
  // or problems that another tab changed in the meantime.
  scope.pending.set(id, { ...scope.pending.get(id), ...changes });
  scope.view = null;
  notify();
  scheduleCommit(scope);
}

export const progressRepo = {
  toggleCompleted(id: string): void {
    update(id, (e) => ({
      completed: !e.completed,
      completedAt: !e.completed ? new Date().toISOString() : null,
    }));
  },
  toggleBookmarked(id: string): void {
    update(id, (e) => ({ bookmarked: !e.bookmarked }));
  },
  toggleNeedsRevision(id: string): void {
    update(id, (e) => ({
      needsRevision: !e.needsRevision,
      lastRevisedAt: !e.needsRevision ? null : new Date().toISOString(),
      revisionSchedule: null,
    }));
  },
  reviewProblem(id: string, rating: ReviewRating, now: Date = new Date()): void {
    update(id, (e) => ({
      needsRevision: true,
      lastRevisedAt: now.toISOString(),
      revisionSchedule: computeNextSchedule(e.revisionSchedule ?? null, rating, now),
    }));
  },
  setNotes(id: string, notes: string): void {
    update(id, { notes });
  },
  resetAll(): void {
    const scope = getActiveScope();
    scope.pending.clear();
    scope.pendingReset = true;
    scope.view = null;
    notify();
    scheduleCommit(scope);
  },
};

// The browser fires `storage` in every *other* tab of the same origin when
// localStorage changes. Drop our cache and re-render so this tab shows the
// new progress. `key === null` means the other tab called localStorage.clear().
function onStorage(e: StorageEvent): void {
  if (e.key === null) {
    for (const scope of scopes.values()) {
      scope.cache = null;
      if (hasPending(scope)) scheduleCommit(scope);
    }
    notify();
    return;
  }
  const scope = scopes.get(e.key);
  if (scope) {
    scope.cache = null;
    if (hasPending(scope)) scheduleCommit(scope);
  }
  if (e.key === activeKey) {
    notify();
  }
}

function subscribe(cb: () => void): () => void {
  if (listeners.size === 0 && isBrowser()) {
    // No listener was attached while there were no subscribers, so storage
    // events from other tabs may have been missed. Drop the cache so the
    // next read loads fresh data from localStorage.
    getActiveScope().cache = null;
    window.addEventListener("storage", onStorage);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0 && isBrowser()) {
      window.removeEventListener("storage", onStorage);
    }
  };
}

// Hook: subscribe components to progress changes.
export function useProgress(): ProgressMap {
  return useSyncExternalStore(subscribe, snapshot, getServerSnapshot);
}

export function useProgressEntry(id: string): ProgressEntry {
  const all = useProgress();
  const entry = all[id];
  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}
