import type { ProgressEntry, ProgressMap } from "../progress-store";

/**
 * Guest progress persistence in IndexedDB (#38).
 *
 * Guest problem progress historically lives in the localStorage key
 * `dsa-sheet-progress-v1`. This module moves the source of truth to a
 * dedicated IndexedDB database while keeping the legacy localStorage value as
 * a recovery copy (it is never deleted here).
 *
 * Layout (database `dsa-studio-guest-progress`, separate from the personal
 * Notes Library database `dsa-studio-personal-notes`):
 * - `progress`: one record per problem id, so concurrent tabs only overwrite
 *   the problems they actually changed.
 * - `meta`: a migration marker and the list of problem ids that belong to the
 *   current guest progress (so removals such as reset/replace are recorded).
 */

export const GUEST_PROGRESS_DB_NAME = "dsa-studio-guest-progress";

export const GUEST_PROGRESS_DB_VERSION = 1;

const PROGRESS_STORE = "progress";

const META_STORE = "meta";

const META_KEY = "guest";

/**
 * Coarse localStorage flag set while any guest IndexedDB recovery operation is
 * outstanding. Other tabs watch this key so they can switch to recovered state.
 */
export const GUEST_IDB_STALE_KEY = "dsa-studio:guest-progress-idb-stale";

/**
 * Durable journal of guest writes that have been accepted locally but whose
 * IndexedDB transaction has not yet committed. Each operation records only the
 * records it owns so recovery never replays an unrelated full snapshot.
 */
export const GUEST_IDB_RECOVERY_KEY = "dsa-studio:guest-progress-idb-recovery";

export interface GuestProgressMarker {
  version: 1;
  migratedAt: string;
  ids: string[];
}

export interface GuestProgressRecord {
  problemId: string;
  entry: ProgressEntry;
}

export function defaultGuestEntry(): ProgressEntry {
  return {
    completed: false,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    whiteboard: "",
    completedAt: null,
    lastRevisedAt: null,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeId(id: string): boolean {
  return id.trim() !== "" && !id.includes("\0") && !Object.hasOwn(Object.prototype, id);
}

/**
 * Normalize one stored entry. Returns null when the value is unusable.
 * Missing fields fall back to defaults; wrongly typed fields are repaired
 * individually so the remaining fields of a partially valid entry survive.
 */
export function normalizeGuestEntry(value: unknown): ProgressEntry | null {
  if (!isPlainObject(value)) {
    return null;
  }

  const base = defaultGuestEntry();

  const timestamp = (input: unknown): string | null =>
    typeof input === "string" || input === null ? input : null;

  return {
    completed: typeof value.completed === "boolean" ? value.completed : base.completed,
    needsRevision:
      typeof value.needsRevision === "boolean" ? value.needsRevision : base.needsRevision,
    bookmarked: typeof value.bookmarked === "boolean" ? value.bookmarked : base.bookmarked,
    notes: typeof value.notes === "string" ? value.notes : base.notes,
    whiteboard:
      typeof value.whiteboard === "string" && value.whiteboard.length <= 250_000
        ? value.whiteboard
        : base.whiteboard,
    completedAt: "completedAt" in value ? timestamp(value.completedAt) : base.completedAt,
    lastRevisedAt: "lastRevisedAt" in value ? timestamp(value.lastRevisedAt) : base.lastRevisedAt,
    ...normalizeSchedule(value),
  };
}

function normalizeSchedule(value: Record<string, unknown>): {
  nextReviewAt?: string | null;
  interval?: number;
  easeFactor?: number;
} {
  const schedule: {
    nextReviewAt?: string | null;
    interval?: number;
    easeFactor?: number;
  } = {};

  if ("nextReviewAt" in value) {
    schedule.nextReviewAt =
      typeof value.nextReviewAt === "string" || value.nextReviewAt === null
        ? value.nextReviewAt
        : undefined;
  }

  if (typeof value.interval === "number" && Number.isFinite(value.interval)) {
    schedule.interval = value.interval;
  }

  if (typeof value.easeFactor === "number" && Number.isFinite(value.easeFactor)) {
    schedule.easeFactor = value.easeFactor;
  }

  return schedule;
}

export interface LegacyReadResult {
  /** Whether the legacy key exists at all. */
  present: boolean;
  /** Whether the legacy value parsed into a progress object. */
  valid: boolean;
  progress: ProgressMap;
}

/**
 * Parse and normalize the legacy localStorage value without modifying it.
 */
export function parseLegacyGuestProgress(raw: string | null): LegacyReadResult {
  if (raw === null) {
    return { present: false, valid: false, progress: {} };
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(raw);
  } catch {
    return { present: true, valid: false, progress: {} };
  }

  if (!isPlainObject(parsed)) {
    return { present: true, valid: false, progress: {} };
  }

  const progress: ProgressMap = {};

  for (const [id, entry] of Object.entries(parsed)) {
    if (!safeId(id)) continue;

    const normalized = normalizeGuestEntry(entry);

    if (normalized) {
      progress[id] = normalized;
    }
  }

  return { present: true, valid: true, progress };
}

export function getGuestIndexedDb(): IDBFactory | null {
  try {
    if (typeof indexedDB === "undefined" || !indexedDB) {
      return null;
    }

    return indexedDB;
  } catch {
    return null;
  }
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed."));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted."));
  });
}

let openPromise: Promise<IDBDatabase> | null = null;

export function openGuestProgressDb(factory: IDBFactory): Promise<IDBDatabase> {
  if (openPromise) {
    return openPromise;
  }

  openPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;

    try {
      request = factory.open(GUEST_PROGRESS_DB_NAME, GUEST_PROGRESS_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(PROGRESS_STORE)) {
        db.createObjectStore(PROGRESS_STORE, { keyPath: "problemId" });
      }

      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE);
      }
    };

    request.onsuccess = () => {
      const db = request.result;

      db.onversionchange = () => {
        db.close();
        openPromise = null;
      };

      db.onclose = () => {
        openPromise = null;
      };

      resolve(db);
    };

    request.onerror = () => reject(request.error ?? new Error("Unable to open IndexedDB."));
    request.onblocked = () => reject(new Error("IndexedDB open request was blocked."));
  }).catch((error) => {
    openPromise = null;
    throw error;
  });

  return openPromise;
}

/** Test helper: forget the cached connection. */
export function resetGuestProgressDbConnection(): void {
  openPromise = null;
}

function parseMarker(value: unknown): GuestProgressMarker | null {
  if (!isPlainObject(value) || value.version !== 1 || !Array.isArray(value.ids)) {
    return null;
  }

  return {
    version: 1,
    migratedAt: typeof value.migratedAt === "string" ? value.migratedAt : "",
    ids: value.ids.filter((id): id is string => typeof id === "string" && safeId(id)),
  };
}

export interface GuestIndexedDbSnapshot {
  marker: GuestProgressMarker | null;
  progress: ProgressMap;
}

export async function readGuestIndexedDb(db: IDBDatabase): Promise<GuestIndexedDbSnapshot> {
  const tx = db.transaction([PROGRESS_STORE, META_STORE], "readonly");
  const done = transactionDone(tx);

  const [markerValue, records] = await Promise.all([
    requestToPromise(tx.objectStore(META_STORE).get(META_KEY)),
    requestToPromise(tx.objectStore(PROGRESS_STORE).getAll() as IDBRequest<unknown[]>),
  ]);

  await done;

  const marker = parseMarker(markerValue);
  const progress: ProgressMap = {};

  if (marker) {
    const byId = new Map<string, unknown>();

    for (const record of records) {
      if (isPlainObject(record) && typeof record.problemId === "string") {
        byId.set(record.problemId, record.entry);
      }
    }

    for (const id of marker.ids) {
      const normalized = normalizeGuestEntry(byId.get(id));

      if (normalized) {
        progress[id] = normalized;
      }
    }
  }

  return { marker, progress };
}

function sameEntry(a: ProgressEntry | undefined, b: ProgressEntry | undefined): boolean {
  if (!a || !b) return a === b;

  return (
    a.completed === b.completed &&
    a.needsRevision === b.needsRevision &&
    a.bookmarked === b.bookmarked &&
    a.notes === b.notes &&
    a.whiteboard === b.whiteboard &&
    a.completedAt === b.completedAt &&
    a.lastRevisedAt === b.lastRevisedAt &&
    a.nextReviewAt === b.nextReviewAt &&
    a.interval === b.interval &&
    a.easeFactor === b.easeFactor
  );
}

export interface GuestWritePlan {
  /** Full snapshot that should be stored after this write. */
  next: ProgressMap;
  /**
   * Snapshot this tab believed was stored before the change. Only ids whose
   * entry differs between `base` and `next` are written or deleted, so edits
   * made by other tabs to other problems are preserved.
   */
  base: ProgressMap;
  /** Replace the whole stored snapshot (reset / replace import). */
  replace?: boolean;
}

/**
 * Persist guest progress in one readwrite transaction and verify the result
 * before reporting success. Rejects if the transaction fails or aborts.
 */
export async function writeGuestIndexedDb(
  db: IDBDatabase,
  plan: GuestWritePlan,
  now: () => Date = () => new Date(),
): Promise<void> {
  const tx = db.transaction([PROGRESS_STORE, META_STORE], "readwrite");
  const done = transactionDone(tx);
  // Attach a handler early so an abort is never reported as unhandled.
  done.catch(() => {});

  const progressStore = tx.objectStore(PROGRESS_STORE);
  const metaStore = tx.objectStore(META_STORE);

  const ownedWrites = new Set<string>();
  const ownedDeletes = new Set<string>();
  let replaceWrite = Boolean(plan.replace);

  try {
    const marker = parseMarker(await requestToPromise(metaStore.get(META_KEY)));

    const nextIds = Object.keys(plan.next).filter(safeId);

    let ids: string[];

    if (plan.replace || !marker) {
      replaceWrite = true;
      const existing = await requestToPromise(progressStore.getAllKeys());

      for (const key of existing) {
        if (typeof key === "string" && !nextIds.includes(key)) {
          progressStore.delete(key);
          ownedDeletes.add(key);
        }
      }

      for (const id of nextIds) {
        progressStore.put({ problemId: id, entry: plan.next[id] } satisfies GuestProgressRecord);
        ownedWrites.add(id);
      }

      ids = nextIds;
    } else {
      const idSet = new Set(marker.ids);

      for (const id of new Set([...Object.keys(plan.base), ...nextIds])) {
        if (!safeId(id)) continue;

        const before = plan.base[id];
        const after = plan.next[id];

        if (after === undefined) {
          if (before !== undefined) {
            progressStore.delete(id);
            idSet.delete(id);
            ownedDeletes.add(id);
          }
        } else if (!sameEntry(before, after) || !idSet.has(id)) {
          progressStore.put({ problemId: id, entry: after } satisfies GuestProgressRecord);
          idSet.add(id);
          ownedWrites.add(id);
        }
      }

      ids = [...idSet];
    }

    metaStore.put(
      {
        version: 1,
        migratedAt: marker?.migratedAt || now().toISOString(),
        ids,
      } satisfies GuestProgressMarker,
      META_KEY,
    );
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Transaction already finished.
    }

    await done.catch(() => {});
    throw error;
  }

  await done;

  // Verify only the records this transaction owned. Unchanged ids may have
  // been updated by another tab and must not fail this write.
  const snapshot = await readGuestIndexedDb(db);

  if (replaceWrite) {
    for (const id of Object.keys(plan.next)) {
      if (!safeId(id)) continue;

      if (
        !snapshot.progress[id] ||
        !sameEntry(snapshot.progress[id], normalizeGuestEntry(plan.next[id]) ?? undefined)
      ) {
        throw new Error("Guest progress IndexedDB verification failed.");
      }
    }

    const expected = Object.keys(plan.next).filter(safeId).length;

    if (Object.keys(snapshot.progress).length !== expected) {
      throw new Error("Guest progress IndexedDB verification failed.");
    }

    return;
  }

  for (const id of ownedWrites) {
    if (
      !snapshot.progress[id] ||
      !sameEntry(snapshot.progress[id], normalizeGuestEntry(plan.next[id]) ?? undefined)
    ) {
      throw new Error("Guest progress IndexedDB verification failed.");
    }
  }

  for (const id of ownedDeletes) {
    if (snapshot.progress[id] !== undefined) {
      throw new Error("Guest progress IndexedDB verification failed.");
    }
  }
}

export function guestEntriesEqual(a: ProgressEntry | undefined, b: ProgressEntry | undefined) {
  return sameEntry(a, b);
}

export interface GuestRecoveryOp {
  id: string;
  replace: boolean;
  upserts: ProgressMap;
  deletes: string[];
}

interface GuestRecoveryJournal {
  version: 1;
  ops: GuestRecoveryOp[];
}

let recoverySeq = 0;

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

function parseRecoveryOp(value: unknown): GuestRecoveryOp | null {
  if (!isPlainObject(value) || typeof value.id !== "string" || value.id.trim() === "") {
    return null;
  }

  const upserts: ProgressMap = {};
  if (isPlainObject(value.upserts)) {
    for (const [id, entry] of Object.entries(value.upserts)) {
      if (!safeId(id)) continue;
      const normalized = normalizeGuestEntry(entry);
      if (normalized) upserts[id] = normalized;
    }
  }

  const deletes = Array.isArray(value.deletes)
    ? value.deletes.filter((id): id is string => typeof id === "string" && safeId(id))
    : [];

  return {
    id: value.id,
    replace: value.replace === true,
    upserts,
    deletes,
  };
}

export function readGuestRecoveryOps(): GuestRecoveryOp[] {
  if (!canUseLocalStorage()) return [];

  try {
    const raw = localStorage.getItem(GUEST_IDB_RECOVERY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainObject(parsed) || parsed.version !== 1 || !Array.isArray(parsed.ops)) {
      return [];
    }
    return parsed.ops.map(parseRecoveryOp).filter((op): op is GuestRecoveryOp => op !== null);
  } catch {
    return [];
  }
}

function writeGuestRecoveryOps(ops: GuestRecoveryOp[]): boolean {
  if (!canUseLocalStorage()) return false;

  try {
    if (ops.length === 0) {
      localStorage.removeItem(GUEST_IDB_RECOVERY_KEY);
    } else {
      const journal: GuestRecoveryJournal = { version: 1, ops };
      localStorage.setItem(GUEST_IDB_RECOVERY_KEY, JSON.stringify(journal));
    }
    return true;
  } catch {
    return false;
  }
}

export function guestRecoveryPending(): boolean {
  return readGuestRecoveryOps().length > 0;
}

export function syncGuestStaleFlag(): void {
  if (!canUseLocalStorage()) return;

  try {
    if (guestRecoveryPending()) localStorage.setItem(GUEST_IDB_STALE_KEY, "1");
    else localStorage.removeItem(GUEST_IDB_STALE_KEY);
  } catch {
    // Recovery still proceeds from the journal or in-memory ops.
  }
}

export function makeGuestRecoveryOp(
  base: ProgressMap,
  next: ProgressMap,
  replace: boolean,
): GuestRecoveryOp {
  recoverySeq += 1;
  const id = `guest-op-${Date.now()}-${recoverySeq}`;

  if (replace) {
    const upserts: ProgressMap = {};
    for (const [problemId, entry] of Object.entries(next)) {
      if (!safeId(problemId)) continue;
      const normalized = normalizeGuestEntry(entry);
      if (normalized) upserts[problemId] = normalized;
    }
    return { id, replace: true, upserts, deletes: [] };
  }

  const upserts: ProgressMap = {};
  const deletes: string[] = [];

  for (const problemId of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (!safeId(problemId)) continue;
    const before = base[problemId];
    const after = next[problemId];

    if (after === undefined) {
      if (before !== undefined) deletes.push(problemId);
      continue;
    }

    if (!sameEntry(before, after)) {
      const normalized = normalizeGuestEntry(after);
      if (normalized) upserts[problemId] = normalized;
    }
  }

  return { id, replace: false, upserts, deletes };
}

export function appendGuestRecoveryOp(op: GuestRecoveryOp): boolean {
  const ops = readGuestRecoveryOps();
  if (ops.some((existing) => existing.id === op.id)) {
    syncGuestStaleFlag();
    return true;
  }
  const written = writeGuestRecoveryOps([...ops, op]);
  syncGuestStaleFlag();
  return written;
}

export function clearGuestRecoveryOp(id: string): void {
  writeGuestRecoveryOps(readGuestRecoveryOps().filter((op) => op.id !== id));
  syncGuestStaleFlag();
}

export function clearGuestRecoveryOps(ids: Iterable<string>): void {
  const remove = new Set(ids);
  writeGuestRecoveryOps(readGuestRecoveryOps().filter((op) => !remove.has(op.id)));
  syncGuestStaleFlag();
}

export function applyGuestRecoveryOps(base: ProgressMap, ops: GuestRecoveryOp[]): ProgressMap {
  let current: ProgressMap = { ...base };

  for (const op of ops) {
    if (op.replace) {
      current = { ...op.upserts };
      continue;
    }

    current = { ...current };
    for (const id of op.deletes) {
      delete current[id];
    }
    for (const [id, entry] of Object.entries(op.upserts)) {
      current[id] = entry;
    }
  }

  return current;
}
