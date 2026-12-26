import { z } from "zod";

export const INTRO_SEEN_STORAGE_KEY = "dsa-studio:intro-seen-v1";
export const INTRO_ACCOUNT_STORAGE_PREFIX = "dsa-studio:intro-account-v1:";
export const INTRO_SYNCED_USERS_STORAGE_KEY = "dsa-studio:intro-synced-users-v1";
export const INTRO_LOCK_NAME = "dsa-studio-intro-v1";

/** Maximum number of automatic home-page intro presentations per visitor type. */
export const MAX_GUEST_INTRO_VIEWS = 5;
export const MAX_SIGNED_IN_INTRO_VIEWS = 3;

export type IntroOutcome = "presented" | "skipped" | "completed" | "account-sync";

export interface IntroSeenRecord {
  version: 1;
  seenAt: string;
  viewCount: number;
  outcome: IntroOutcome;
  owner: string;
}

const introSeenRecordSchema = z.object({
  version: z.literal(1),
  seenAt: z.string().min(1),
  viewCount: z.number().int().min(0).optional(),
  outcome: z.enum(["presented", "skipped", "completed", "account-sync"]),
  owner: z.string().min(1),
});

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface LockLike {
  request<T>(
    name: string,
    options: { ifAvailable: true },
    callback: (lock: object | null) => Promise<T> | T,
  ): Promise<T>;
}

const AUTH_HASH_TOKENS =
  /(?:^|[&#])(?:access_token|refresh_token|provider_token|error|error_code|error_description|code|token_hash|type)=/i;

export function getAccountIntroStorageKey(userId: string): string {
  return `${INTRO_ACCOUNT_STORAGE_PREFIX}${userId}`;
}

export function createIntroSeenRecord(
  owner: string,
  outcome: IntroOutcome = "presented",
  seenAt: string = new Date().toISOString(),
  viewCount: number = 1,
): IntroSeenRecord {
  return {
    version: 1,
    seenAt,
    viewCount,
    outcome,
    owner,
  };
}

export function serializeIntroSeenRecord(record: IntroSeenRecord): string {
  return JSON.stringify(record);
}

/**
 * Parse a stored intro record. Legacy v1 records created before viewCount existed
 * default to MAX_GUEST_INTRO_VIEWS so previously finished profiles stay dismissed.
 */
export function parseIntroSeenRecord(raw: string | null): IntroSeenRecord | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = introSeenRecordSchema.safeParse(parsed);
    if (!result.success) return null;
    return {
      ...result.data,
      viewCount: result.data.viewCount ?? MAX_GUEST_INTRO_VIEWS,
    };
  } catch {
    return null;
  }
}

export function getSafeLocalStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    // Touch length to detect SecurityError in restricted storage environments.
    void storage.length;
    return storage;
  } catch {
    return null;
  }
}

export function readLocalIntroSeen(
  storage: StorageLike | null = getSafeLocalStorage(),
  key: string = INTRO_SEEN_STORAGE_KEY,
): IntroSeenRecord | null {
  if (!storage) return null;
  try {
    return parseIntroSeenRecord(storage.getItem(key));
  } catch {
    return null;
  }
}

/**
 * Persist and verify read-back so silently failing or quota-exceeded storage
 * is treated as unavailable rather than replaying the showcase on every visit.
 */
export function writeLocalIntroSeen(
  record: IntroSeenRecord,
  storage: StorageLike | null = getSafeLocalStorage(),
  key: string = INTRO_SEEN_STORAGE_KEY,
): boolean {
  if (!storage) return false;
  try {
    const serialized = serializeIntroSeenRecord(record);
    storage.setItem(key, serialized);
    const verified = parseIntroSeenRecord(storage.getItem(key));
    return (
      verified !== null &&
      verified.owner === record.owner &&
      verified.seenAt === record.seenAt &&
      verified.viewCount === record.viewCount
    );
  } catch {
    return false;
  }
}

/**
 * Preserve the first seen timestamp and viewCount while recording whether the
 * visitor skipped or completed the showcase.
 */
export function updateLocalIntroOutcome(
  outcome: Extract<IntroOutcome, "skipped" | "completed">,
  storage: StorageLike | null = getSafeLocalStorage(),
  key: string = INTRO_SEEN_STORAGE_KEY,
): IntroSeenRecord | null {
  const existing = readLocalIntroSeen(storage, key);
  if (!existing || !storage) return null;
  const next: IntroSeenRecord = { ...existing, outcome };
  try {
    storage.setItem(key, serializeIntroSeenRecord(next));
    return next;
  } catch {
    return existing;
  }
}

export function readSyncedIntroUserIds(
  storage: StorageLike | null = getSafeLocalStorage(),
): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(INTRO_SYNCED_USERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function markIntroUserSynced(
  userId: string,
  storage: StorageLike | null = getSafeLocalStorage(),
): void {
  if (!storage || !userId) return;
  const current = readSyncedIntroUserIds(storage);
  if (current.includes(userId)) return;
  try {
    storage.setItem(INTRO_SYNCED_USERS_STORAGE_KEY, JSON.stringify([...current, userId]));
  } catch {
    // Best-effort local marker; account sync remains idempotent on the server.
  }
}

/**
 * Auto-show only on a clean, direct home visit.
 * Shared links, deep lesson/workspace URLs, query parameters, and auth
 * callbacks bypass the showcase straight to their intended destination.
 */
export function shouldAutoShowIntroForLocation(location: {
  pathname: string;
  search?: string;
  hash?: string;
}): boolean {
  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
  if (normalizedPath !== "/") return false;
  if (location.search && location.search.length > 0 && location.search !== "?") {
    return false;
  }
  if (location.hash && AUTH_HASH_TOKENS.test(location.hash)) {
    return false;
  }
  return true;
}

export function generateTabOwnerId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `tab:${crypto.randomUUID()}`;
  }
  return `tab:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export type ClaimIntroResult =
  | { shouldShow: true; record: IntroSeenRecord; release: () => void }
  | {
      shouldShow: false;
      reason: "limit-reached" | "storage-unavailable" | "locked-by-other-tab";
      record: IntroSeenRecord | null;
    };

/**
 * Atomically check, increment, and persist the view record BEFORE showing the intro.
 * Uses an exclusive Web Lock held while the intro is open so concurrent tabs always
 * serialize and at most one tab increments and presents at a time. Closing, skipping,
 * completing, or reloading releases the lock immediately for subsequent visits.
 * If persistent storage is unavailable or write verification fails, returns
 * shouldShow: false so the visitor enters the workspace cleanly.
 */
export async function claimIntroView(options?: {
  storage?: StorageLike | null;
  locks?: LockLike | null;
  key?: string;
  maxViews?: number;
  baseCount?: number;
  existingSeenAt?: string | null;
  ownerId?: string;
  now?: () => string;
}): Promise<ClaimIntroResult> {
  const storage = options?.storage === undefined ? getSafeLocalStorage() : options.storage;
  const locks =
    options?.locks === undefined
      ? typeof navigator !== "undefined" && navigator.locks
        ? (navigator.locks as LockLike)
        : null
      : options.locks;
  const key = options?.key ?? INTRO_SEEN_STORAGE_KEY;
  const maxViews = options?.maxViews ?? MAX_GUEST_INTRO_VIEWS;
  const ownerId = options?.ownerId ?? generateTabOwnerId();
  const nowIso = options?.now ? options.now() : new Date().toISOString();

  if (!storage) {
    return { shouldShow: false, reason: "storage-unavailable", record: null };
  }

  const runClaim = (release: () => void): ClaimIntroResult => {
    let currentRaw: string | null;
    try {
      currentRaw = storage.getItem(key);
    } catch {
      return { shouldShow: false, reason: "storage-unavailable", record: null };
    }
    const existing = parseIntroSeenRecord(currentRaw);
    const currentCount = Math.max(existing?.viewCount ?? 0, options?.baseCount ?? 0);

    if (currentCount >= maxViews) {
      return { shouldShow: false, reason: "limit-reached", record: existing };
    }

    const nextCount = currentCount + 1;
    const firstSeenAt = existing?.seenAt ?? options?.existingSeenAt ?? nowIso;
    const record = createIntroSeenRecord(ownerId, "presented", firstSeenAt, nextCount);
    const persisted = writeLocalIntroSeen(record, storage, key);
    if (!persisted) {
      const winner = readLocalIntroSeen(storage, key);
      if (winner && winner.viewCount >= maxViews) {
        return { shouldShow: false, reason: "limit-reached", record: winner };
      }
      return { shouldShow: false, reason: "storage-unavailable", record: null };
    }

    return { shouldShow: true, record, release };
  };

  if (locks) {
    return new Promise<ClaimIntroResult>((resolve) => {
      let settled = false;
      const settle = (result: ClaimIntroResult) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };

      void locks
        .request(INTRO_LOCK_NAME, { ifAvailable: true }, async (lock) => {
          if (!lock) {
            settle({ shouldShow: false, reason: "locked-by-other-tab", record: null });
            return;
          }

          let releaseLock = () => {};
          const holdPromise = new Promise<void>((release) => {
            releaseLock = release;
          });

          const result = runClaim(releaseLock);
          settle(result);

          // Hold the exclusive Web Lock while this tab displays the intro popup
          // so another tab opened concurrently never also claims and increments.
          if (result.shouldShow) {
            await holdPromise;
          } else {
            releaseLock();
          }
        })
        .catch(() => {
          // If Web Locks is blocked or throws, fall back to verified storage check.
          settle(runClaim(() => {}));
        });
    });
  }

  return runClaim(() => {});
}

export type ReconciliationDecision =
  | { action: "none" }
  | { action: "push-local-to-account"; seenAt: string; viewCount: number }
  | { action: "save-account-to-local"; seenAt: string; viewCount: number };

/**
 * Reconcile guest/local intro progress with signed-in account state using the
 * higher viewCount so watching as a guest and then signing in never resets
 * progress, and returning signed-in accounts carry their count across devices.
 */
export function decideAccountReconciliation(input: {
  localRecord: IntroSeenRecord | null;
  accountSeenAt: string | null;
  accountViewCount: number;
}): ReconciliationDecision {
  const { localRecord, accountSeenAt, accountViewCount } = input;
  const localCount = localRecord?.viewCount ?? 0;

  if (localRecord && localCount > accountViewCount) {
    return {
      action: "push-local-to-account",
      seenAt: accountSeenAt ?? localRecord.seenAt,
      viewCount: localCount,
    };
  }
  if (accountViewCount > localCount && accountSeenAt) {
    return {
      action: "save-account-to-local",
      seenAt: accountSeenAt,
      viewCount: accountViewCount,
    };
  }
  return { action: "none" };
}
