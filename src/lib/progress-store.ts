import { useSyncExternalStore } from "react";

import type { BrowserProgressRepository } from "./progress/browser-repository";

export interface ProgressEntry {
  completed: boolean;
  needsRevision: boolean;
  bookmarked: boolean;
  notes: string;
  completedAt: string | null;
  lastRevisedAt: string | null;
}

export type ProgressMap = Record<string, ProgressEntry>;

const STORAGE_KEY = "dsa-sheet-progress-v1";

const EMPTY_MAP: ProgressMap = Object.freeze({});

function getServerSnapshot(): ProgressMap {
  return EMPTY_MAP;
}

const listeners = new Set<() => void>();

let cache: ProgressMap | null = null;

// ==========================================
// AUTHENTICATED CLOUD REPOSITORY
// ==========================================

let activeCloud: BrowserProgressRepository | null = null;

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
    cache = null;

    notify();
  };
}

/**
 * Used before sign-out to prevent accidental loss
 * of progress that exists only in memory.
 */
export function hasVolatileProgress(): boolean {
  return cloudRepository()?.hasVolatileData() ?? false;
}

/**
 * Choose the correct progress source.
 */
function visibleSnapshot(): ProgressMap {
  return cloudRepository()?.getSnapshot().progress ?? snapshot();
}

// ==========================================
// EXISTING GUEST LOCAL STORAGE
// ==========================================

function isBrowser(): boolean {
  try {
    return typeof window !== "undefined" && typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function read(): ProgressMap {
  if (typeof window === "undefined") {
    return EMPTY_MAP;
  }

  if (cache) {
    return cache;
  }

  if (!isBrowser()) {
    return EMPTY_MAP;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return (cache = EMPTY_MAP);
    }

    const parsed = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return (cache = EMPTY_MAP);
    }

    const normalized: ProgressMap = {};

    for (const [id, entry] of Object.entries(parsed)) {
      if (entry && typeof entry === "object" && !Array.isArray(entry)) {
        normalized[id] = {
          ...defaultEntry(),
          ...(entry as ProgressEntry),
        };
      }
    }

    cache = normalized;
  } catch {
    cache = EMPTY_MAP;
  }

  return cache;
}

// ==========================================
// GUEST PENDING EDITS
// ==========================================

const pending = new Map<string, Partial<ProgressEntry>>();

let pendingReset = false;

let view: ProgressMap | null = null;

let viewBase: ProgressMap | null = null;

function hasPending(): boolean {
  return pendingReset || pending.size > 0;
}

function applyPending(stored: ProgressMap): ProgressMap {
  const next: ProgressMap = pendingReset ? {} : { ...stored };

  for (const [id, patch] of pending) {
    next[id] = {
      ...defaultEntry(),
      ...next[id],
      ...patch,
    };
  }

  return next;
}

/**
 * Stable guest snapshot containing saved progress
 * and pending local edits.
 */
function snapshot(): ProgressMap {
  const stored = read();

  if (!hasPending()) {
    return stored;
  }

  if (!view || viewBase !== stored) {
    view = applyPending(stored);

    viewBase = stored;
  }

  return view;
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

// ==========================================
// GUEST PERSISTENCE
// ==========================================

function commit(): void {
  if (!hasPending() || !isBrowser()) {
    return;
  }

  cache = null;

  const next = applyPending(read());

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Preserve pending guest edits if storage fails.
    notify();

    return;
  }

  cache = next;

  pending.clear();

  pendingReset = false;

  view = null;

  notify();
}

const SETTLE_MS = 50;

let commitScheduled = false;

let unloadHooked = false;

function scheduleCommit(): void {
  if (!isBrowser()) {
    return;
  }

  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;

  if (!locks) {
    commit();

    return;
  }

  if (!unloadHooked) {
    unloadHooked = true;

    window.addEventListener("pagehide", commit);
  }

  if (commitScheduled) {
    return;
  }

  commitScheduled = true;

  const run = () => {
    commitScheduled = false;

    commit();
  };

  locks
    .request(STORAGE_KEY, async () => {
      run();

      await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
    })
    .catch(() => {
      if (commitScheduled) {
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
    completedAt: null,
    lastRevisedAt: null,
  };
}

export function getEntry(id: string): ProgressEntry {
  const entry = visibleSnapshot()[id];

  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}

export function hasNotes(notes: string | undefined): boolean {
  return !!notes && notes.trim() !== "";
}

export function getAllProgress(): ProgressMap {
  return visibleSnapshot();
}

type EntryPatch = Partial<ProgressEntry> | ((entry: ProgressEntry) => Partial<ProgressEntry>);

/**
 * Route authenticated mutations to Supabase.
 * Preserve the original localStorage path for guests.
 */
function update(id: string, patch: EntryPatch): void {
  const cloud = cloudRepository();

  if (cloud) {
    const current = cloud.getSnapshot().progress[id];

    const existing = current ? { ...defaultEntry(), ...current } : defaultEntry();

    const changes = typeof patch === "function" ? patch(existing) : patch;

    cloud.patch(id, changes);

    return;
  }

  // Original guest update behavior.

  cache = null;

  const current = snapshot();

  const existing = current[id] ? { ...defaultEntry(), ...current[id] } : defaultEntry();

  const changes = typeof patch === "function" ? patch(existing) : patch;

  pending.set(id, {
    ...pending.get(id),
    ...changes,
  });

  view = null;

  notify();

  scheduleCommit();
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
    }));
  },

  setNotes(id: string, notes: string): void {
    update(id, { notes });
  },

  resetAll(): void {
    const cloud = cloudRepository();

    if (cloud) {
      cloud.reset();

      return;
    }

    // Original guest reset behavior.

    pending.clear();

    pendingReset = true;

    view = null;

    notify();

    scheduleCommit();
  },
};

// ==========================================
// GUEST CROSS-TAB SYNCHRONIZATION
// ==========================================

function onStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== STORAGE_KEY) {
    return;
  }

  cache = null;

  notify();

  if (hasPending()) {
    scheduleCommit();
  }
}

function subscribe(callback: () => void): () => void {
  if (listeners.size === 0 && isBrowser()) {
    cache = null;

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

export function useProgress(): ProgressMap {
  return useSyncExternalStore(subscribe, visibleSnapshot, getServerSnapshot);
}

export function useProgressEntry(id: string): ProgressEntry {
  const all = useProgress();

  const entry = all[id];

  return entry ? { ...defaultEntry(), ...entry } : defaultEntry();
}
