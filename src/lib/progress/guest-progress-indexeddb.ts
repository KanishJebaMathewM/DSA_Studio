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
  // Attach a handler immediately so a later request failure cannot leave
  // the completion promise rejected without a listener.
  done.catch(() => {});

  let markerValue: unknown;
  let records: unknown[];

  try {
    [markerValue, records] = await Promise.all([
      requestToPromise(tx.objectStore(META_STORE).get(META_KEY)),
      requestToPromise(tx.objectStore(PROGRESS_STORE).getAll() as IDBRequest<unknown[]>),
    ]);
    await done;
  } catch (error) {
    await done.catch(() => {});
    throw error;
  }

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
  /**
   * First-migration guard: if another tab already wrote the marker, leave the
   * authoritative IndexedDB snapshot untouched.
   */
  onlyIfUnmarked?: boolean;
}

/**
 * Persist guest progress in one readwrite transaction and verify the result
 * before reporting success. Rejects if the transaction fails or aborts.
 */
export async function writeGuestIndexedDb(
  db: IDBDatabase,
  plan: GuestWritePlan,
  now: () => Date = () => new Date(),
): Promise<boolean> {
  const tx = db.transaction([PROGRESS_STORE, META_STORE], "readwrite");
  const done = transactionDone(tx);
  // Attach a handler early so an abort is never reported as unhandled.
  done.catch(() => {});

  const progressStore = tx.objectStore(PROGRESS_STORE);
  const metaStore = tx.objectStore(META_STORE);

  const ownedWrites = new Set<string>();
  const ownedDeletes = new Set<string>();
  let replaceWrite = Boolean(plan.replace);
  let skipped = false;

  try {
    const marker = parseMarker(await requestToPromise(metaStore.get(META_KEY)));

    if (plan.onlyIfUnmarked && marker) {
      skipped = true;
    }

    const nextIds = Object.keys(plan.next).filter(safeId);

    let ids: string[];

    if (!skipped && (plan.replace || !marker)) {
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
    } else if (!skipped) {
      const idSet = new Set(marker?.ids ?? []);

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
        } else if (!sameEntry(before, after)) {
          // Ownership comes only from changes between base and next. An
          // unchanged id missing from the marker was removed by another tab
          // and must not be restored by this incremental write.
          progressStore.put({ problemId: id, entry: after } satisfies GuestProgressRecord);
          idSet.add(id);
          ownedWrites.add(id);
        }
      }

      ids = [...idSet];
    } else {
      ids = marker?.ids ?? [];
    }

    if (!skipped) {
      metaStore.put(
        {
          version: 1,
          migratedAt: marker?.migratedAt || now().toISOString(),
          ids,
        } satisfies GuestProgressMarker,
        META_KEY,
      );
    }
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

  if (skipped) return false;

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

    return true;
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

  return true;
}

export function guestEntriesEqual(a: ProgressEntry | undefined, b: ProgressEntry | undefined) {
  return sameEntry(a, b);
}

export interface GuestRecoveryOp {
  id: string;
  replace: boolean;
  /** Full entries used by replace ops and legacy journal blobs. */
  upserts: ProgressMap;
  /** Per-field patches so replay keeps IndexedDB values the edit did not change. */
  patches: Record<string, Partial<ProgressEntry>>;
  deletes: string[];
  createdAt: number;
  seq: number;
  /** Cross-tab causal order. Higher means later. Not derived from tab-local seq. */
  order: number;
}

interface GuestRecoveryJournal {
  version: 1;
  ops: GuestRecoveryOp[];
}

const RECOVERY_OP_PREFIX = `${GUEST_IDB_RECOVERY_KEY}:`;
const RECOVERY_ORDER_KEY = `${GUEST_IDB_RECOVERY_KEY}-order`;

const ENTRY_FIELDS = [
  "completed",
  "needsRevision",
  "bookmarked",
  "notes",
  "whiteboard",
  "completedAt",
  "lastRevisedAt",
  "nextReviewAt",
  "interval",
  "easeFactor",
] as const;

let recoverySeq = 0;

const recoveryTabId =
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

function canUseLocalStorage(): boolean {
  try {
    return typeof localStorage !== "undefined";
  } catch {
    return false;
  }
}

export function guestRecoveryOpKey(id: string): string {
  return `${RECOVERY_OP_PREFIX}${id}`;
}

export function isGuestRecoveryStorageKey(key: string | null): boolean {
  return (
    key === GUEST_IDB_RECOVERY_KEY ||
    (typeof key === "string" && key.startsWith(RECOVERY_OP_PREFIX))
  );
}

function normalizeGuestPatch(value: unknown): Partial<ProgressEntry> | null {
  if (!isPlainObject(value)) return null;

  const patch: Partial<ProgressEntry> = {};

  if (typeof value.completed === "boolean") patch.completed = value.completed;
  if (typeof value.needsRevision === "boolean") patch.needsRevision = value.needsRevision;
  if (typeof value.bookmarked === "boolean") patch.bookmarked = value.bookmarked;
  if (typeof value.notes === "string") patch.notes = value.notes;
  if (typeof value.whiteboard === "string" && value.whiteboard.length <= 250_000) {
    patch.whiteboard = value.whiteboard;
  }
  if (typeof value.completedAt === "string" || value.completedAt === null) {
    patch.completedAt = value.completedAt;
  }
  if (typeof value.lastRevisedAt === "string" || value.lastRevisedAt === null) {
    patch.lastRevisedAt = value.lastRevisedAt;
  }
  if (typeof value.nextReviewAt === "string" || value.nextReviewAt === null) {
    patch.nextReviewAt = value.nextReviewAt;
  }
  if (typeof value.interval === "number" && Number.isFinite(value.interval)) {
    patch.interval = value.interval;
  }
  if (typeof value.easeFactor === "number" && Number.isFinite(value.easeFactor)) {
    patch.easeFactor = value.easeFactor;
  }

  return patch;
}

function diffGuestEntry(
  before: ProgressEntry | undefined,
  after: ProgressEntry,
): Partial<ProgressEntry> {
  const baseline = before ?? defaultGuestEntry();
  const patch: Partial<ProgressEntry> = {};

  for (const field of ENTRY_FIELDS) {
    if (after[field] !== baseline[field]) {
      (patch as Record<string, unknown>)[field] = after[field];
    }
  }

  return patch;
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

  const patches: Record<string, Partial<ProgressEntry>> = {};
  if (isPlainObject(value.patches)) {
    for (const [id, patch] of Object.entries(value.patches)) {
      if (!safeId(id)) continue;
      const normalized = normalizeGuestPatch(patch);
      if (normalized) patches[id] = normalized;
    }
  }

  const deletes = Array.isArray(value.deletes)
    ? value.deletes.filter((id): id is string => typeof id === "string" && safeId(id))
    : [];

  return {
    id: value.id,
    replace: value.replace === true,
    upserts,
    patches,
    deletes,
    createdAt: typeof value.createdAt === "number" ? value.createdAt : 0,
    seq: typeof value.seq === "number" ? value.seq : 0,
    order: typeof value.order === "number" ? value.order : 0,
  };
}

export function compareGuestRecoveryOps(a: GuestRecoveryOp, b: GuestRecoveryOp): number {
  if (a.order !== b.order) return a.order - b.order;
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  // Operation IDs only break remaining ties for stability, not chronology.
  return a.id.localeCompare(b.id);
}

export function isGuestRecoveryOpNewer(op: GuestRecoveryOp, committed: GuestRecoveryOp): boolean {
  if (op.order !== committed.order) return op.order > committed.order;
  return op.createdAt > committed.createdAt;
}

function nextRecoveryOrder(): number {
  let maxOrder = 0;
  for (const op of readGuestRecoveryOps()) {
    if (op.order > maxOrder) maxOrder = op.order;
  }

  try {
    const stored = Number(localStorage.getItem(RECOVERY_ORDER_KEY) ?? "0");
    if (Number.isFinite(stored) && stored > maxOrder) maxOrder = stored;
  } catch {
    // Fall back to the journal maximum.
  }

  const next = maxOrder + 1;
  try {
    localStorage.setItem(RECOVERY_ORDER_KEY, String(next));
  } catch {
    // The in-memory op still carries this order for the current page.
  }
  return next;
}

function readLegacyRecoveryBlob(): GuestRecoveryOp[] {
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

function listRecoveryOpKeys(): string[] {
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(RECOVERY_OP_PREFIX)) keys.push(key);
  }
  return keys;
}

export function readGuestRecoveryOps(): GuestRecoveryOp[] {
  if (!canUseLocalStorage()) return [];

  const byId = new Map<string, GuestRecoveryOp>();

  for (const op of readLegacyRecoveryBlob()) {
    byId.set(op.id, op);
  }

  try {
    for (const key of listRecoveryOpKeys()) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = parseRecoveryOp(JSON.parse(raw) as unknown);
      if (parsed) byId.set(parsed.id, parsed);
    }
  } catch {
    // Keep whatever ops were already parsed.
  }

  return [...byId.values()].sort(compareGuestRecoveryOps);
}

function writeRecoveryOp(op: GuestRecoveryOp): boolean {
  if (!canUseLocalStorage()) return false;

  try {
    localStorage.setItem(guestRecoveryOpKey(op.id), JSON.stringify(op));
    return true;
  } catch {
    return false;
  }
}

function removeRecoveryOpKey(id: string): void {
  if (!canUseLocalStorage()) return;
  try {
    localStorage.removeItem(guestRecoveryOpKey(id));
  } catch {
    // Best-effort cleanup.
  }
}

function rewriteLegacyRecoveryBlob(ops: GuestRecoveryOp[]): void {
  if (!canUseLocalStorage()) return;

  try {
    if (ops.length === 0) localStorage.removeItem(GUEST_IDB_RECOVERY_KEY);
    else {
      const journal: GuestRecoveryJournal = { version: 1, ops };
      localStorage.setItem(GUEST_IDB_RECOVERY_KEY, JSON.stringify(journal));
    }
  } catch {
    // Per-op keys remain the source of truth for new writes.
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
  const id = `guest-op-${recoveryTabId}-${Date.now()}-${recoverySeq}`;
  const createdAt = Date.now();
  const order = nextRecoveryOrder();

  if (replace) {
    const upserts: ProgressMap = {};
    for (const [problemId, entry] of Object.entries(next)) {
      if (!safeId(problemId)) continue;
      const normalized = normalizeGuestEntry(entry);
      if (normalized) upserts[problemId] = normalized;
    }
    return {
      id,
      replace: true,
      upserts,
      patches: {},
      deletes: [],
      createdAt,
      seq: recoverySeq,
      order,
    };
  }

  const patches: Record<string, Partial<ProgressEntry>> = {};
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
      if (normalized) patches[problemId] = diffGuestEntry(before, normalized);
    }
  }

  return {
    id,
    replace: false,
    upserts: {},
    patches,
    deletes,
    createdAt,
    seq: recoverySeq,
    order,
  };
}

export function appendGuestRecoveryOp(op: GuestRecoveryOp): boolean {
  if (readGuestRecoveryOps().some((existing) => existing.id === op.id)) {
    syncGuestStaleFlag();
    return true;
  }

  const written = writeRecoveryOp(op) || writeRecoveryOp(op);
  syncGuestStaleFlag();
  return written;
}

export function clearGuestRecoveryOp(id: string): void {
  removeRecoveryOpKey(id);
  rewriteLegacyRecoveryBlob(readLegacyRecoveryBlob().filter((op) => op.id !== id));
  syncGuestStaleFlag();
}

export function clearGuestRecoveryOps(ids: Iterable<string>): void {
  const remove = new Set(ids);
  for (const id of remove) removeRecoveryOpKey(id);
  rewriteLegacyRecoveryBlob(readLegacyRecoveryBlob().filter((op) => !remove.has(op.id)));
  syncGuestStaleFlag();
}

function recoveryOpRecordIds(op: GuestRecoveryOp): string[] {
  return [...new Set([...Object.keys(op.upserts), ...Object.keys(op.patches), ...op.deletes])];
}

export function foldCommittedIntoReplacement(
  replacement: GuestRecoveryOp,
  committed: GuestRecoveryOp,
): GuestRecoveryOp {
  const upserts: ProgressMap = { ...replacement.upserts };

  if (committed.replace) {
    return { ...replacement, upserts: { ...committed.upserts }, patches: {}, deletes: [] };
  }

  for (const id of committed.deletes) {
    delete upserts[id];
  }

  for (const [id, patch] of Object.entries(committed.patches)) {
    upserts[id] = {
      ...defaultGuestEntry(),
      ...upserts[id],
      ...patch,
    };
  }

  for (const [id, entry] of Object.entries(committed.upserts)) {
    if (committed.patches[id]) continue;
    upserts[id] = entry;
  }

  return { ...replacement, upserts, patches: {}, deletes: [] };
}

function stripRecoveryRecords(op: GuestRecoveryOp, ids: Set<string>): GuestRecoveryOp | null {
  if (op.replace) return op;

  const upserts: ProgressMap = {};
  for (const [id, entry] of Object.entries(op.upserts)) {
    if (!ids.has(id)) upserts[id] = entry;
  }

  const patches: Record<string, Partial<ProgressEntry>> = {};
  for (const [id, patch] of Object.entries(op.patches)) {
    if (!ids.has(id)) patches[id] = patch;
  }

  const deletes = op.deletes.filter((id) => !ids.has(id));

  if (
    Object.keys(upserts).length === 0 &&
    Object.keys(patches).length === 0 &&
    deletes.length === 0
  ) {
    return null;
  }

  return { ...op, upserts, patches, deletes };
}

export function retireSupersededRecoveryOps(committed: GuestRecoveryOp): void {
  const owned = committed.replace ? null : new Set(recoveryOpRecordIds(committed));

  for (const op of readGuestRecoveryOps()) {
    if (op.id === committed.id) continue;
    if (isGuestRecoveryOpNewer(op, committed)) {
      continue;
    }

    if (committed.replace || owned === null) {
      clearGuestRecoveryOp(op.id);
      continue;
    }

    if (op.replace) {
      writeRecoveryOp(foldCommittedIntoReplacement(op, committed));
      continue;
    }

    const next = stripRecoveryRecords(op, owned);
    if (!next) clearGuestRecoveryOp(op.id);
    else writeRecoveryOp(next);
  }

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

    for (const [id, patch] of Object.entries(op.patches)) {
      current[id] = {
        ...defaultGuestEntry(),
        ...current[id],
        ...patch,
      };
    }

    // Legacy journal blobs stored full entries and had no patches.
    for (const [id, entry] of Object.entries(op.upserts)) {
      if (op.patches[id]) continue;
      current[id] = entry;
    }
  }

  return current;
}
