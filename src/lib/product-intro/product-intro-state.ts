export const PRODUCT_INTRO_STORAGE_KEY = "dsa-studio:product-intro-v1";
export const PRODUCT_INTRO_CLAIM_KEY = "dsa-studio:product-intro-claim";
export const PRODUCT_INTRO_PROBE_KEY = "dsa-studio:product-intro-probe";
export const PRODUCT_INTRO_CHANNEL = "dsa-studio-product-intro";
export const PRODUCT_INTRO_LOCK = "dsa-studio-product-intro-gate";

export type IntroStatus = "presenting" | "skipped" | "completed";

export interface IntroSeenRecord {
  version: 1;
  seen: true;
  seenAt: string;
  status: IntroStatus;
  syncedUserIds: string[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LocationLike {
  pathname: string;
  search?: string;
  hash?: string;
}

const CLAIM_TTL_MS = 15_000;
const CLAIM_SETTLE_MS = 35;

/**
 * Only auto-show on a clean, direct visit to `/`.
 * Shared links, deep links, query params, hashes, and auth callbacks bypass the intro.
 */
export function isNormalHomeVisit(location: LocationLike): boolean {
  if (location.pathname !== "/") return false;
  const search = (location.search ?? "").replace(/^\?/, "");
  if (search.length > 0) return false;
  const hash = (location.hash ?? "").replace(/^#/, "");
  if (hash.length > 0) return false;
  return true;
}

export function getSafeLocalStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    if (
      !storage ||
      typeof storage.getItem !== "function" ||
      typeof storage.setItem !== "function" ||
      typeof storage.removeItem !== "function"
    ) {
      return null;
    }
    return storage;
  } catch {
    return null;
  }
}

/**
 * Verify that persistent storage can actually write, read back, and remove a key.
 * Returns false in restricted browsers, quota-full states, or mocked failing storage.
 */
export function probePersistentStorage(storage: StorageLike | null): boolean {
  if (!storage) return false;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  try {
    storage.setItem(PRODUCT_INTRO_PROBE_KEY, token);
    const verified = storage.getItem(PRODUCT_INTRO_PROBE_KEY) === token;
    storage.removeItem(PRODUCT_INTRO_PROBE_KEY);
    return verified;
  } catch {
    try {
      storage.removeItem(PRODUCT_INTRO_PROBE_KEY);
    } catch {
      // Ignore cleanup errors when storage is unavailable.
    }
    return false;
  }
}

export function readIntroSeenRecord(storage: StorageLike | null): IntroSeenRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PRODUCT_INTRO_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const candidate = parsed as Partial<IntroSeenRecord>;
    if (candidate.version !== 1 || candidate.seen !== true) return null;
    if (typeof candidate.seenAt !== "string" || candidate.seenAt.length === 0) return null;
    const status: IntroStatus =
      candidate.status === "completed" || candidate.status === "skipped"
        ? candidate.status
        : "presenting";
    const syncedUserIds = Array.isArray(candidate.syncedUserIds)
      ? candidate.syncedUserIds.filter(
          (id): id is string => typeof id === "string" && id.length > 0,
        )
      : [];
    return {
      version: 1,
      seen: true,
      seenAt: candidate.seenAt,
      status,
      syncedUserIds: Array.from(new Set(syncedUserIds)),
    };
  } catch {
    return null;
  }
}

/**
 * Persist the seen record and verify it reads back as seen before returning true.
 */
export function writeIntroSeenRecord(
  storage: StorageLike | null,
  record: IntroSeenRecord,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PRODUCT_INTRO_STORAGE_KEY, JSON.stringify(record));
    const persisted = readIntroSeenRecord(storage);
    return persisted !== null && persisted.seen === true;
  } catch {
    return false;
  }
}

export function persistIntroSeenBeforePresent(
  storage: StorageLike | null,
  options?: { userId?: string | null; now?: Date },
): boolean {
  const existing = readIntroSeenRecord(storage);
  if (existing) return true;
  const syncedUserIds = options?.userId ? [options.userId] : [];
  return writeIntroSeenRecord(storage, {
    version: 1,
    seen: true,
    seenAt: (options?.now ?? new Date()).toISOString(),
    status: "presenting",
    syncedUserIds,
  });
}

export function updateIntroSeenStatus(
  storage: StorageLike | null,
  status: Exclude<IntroStatus, "presenting">,
): boolean {
  const existing = readIntroSeenRecord(storage);
  if (!existing) {
    return writeIntroSeenRecord(storage, {
      version: 1,
      seen: true,
      seenAt: new Date().toISOString(),
      status,
      syncedUserIds: [],
    });
  }
  if (existing.status === "completed") return true;
  if (existing.status === status) return true;
  return writeIntroSeenRecord(storage, { ...existing, status });
}

export function markIntroSyncedForUser(
  storage: StorageLike | null,
  userId: string,
  seenAt?: string | null,
): boolean {
  if (!storage || !userId) return false;
  const existing = readIntroSeenRecord(storage);
  if (!existing) {
    return writeIntroSeenRecord(storage, {
      version: 1,
      seen: true,
      seenAt: seenAt ?? new Date().toISOString(),
      status: "completed",
      syncedUserIds: [userId],
    });
  }
  if (existing.syncedUserIds.includes(userId)) return true;
  return writeIntroSeenRecord(storage, {
    ...existing,
    syncedUserIds: [...existing.syncedUserIds, userId],
  });
}

export function hasLocalIntroBeenSeen(storage: StorageLike | null): boolean {
  return readIntroSeenRecord(storage) !== null;
}

export interface GateLockHandle {
  release: () => void;
  broadcastClaimed: () => void;
  subscribeClaimed: (onClaimed: () => void) => () => void;
}

interface BroadcastMessage {
  type: "claimed";
  tabId: string;
}

function createTabId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tab-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createChannel(): BroadcastChannel | null {
  try {
    if (typeof BroadcastChannel === "undefined") return null;
    return new BroadcastChannel(PRODUCT_INTRO_CHANNEL);
  } catch {
    return null;
  }
}

interface ClaimRecord {
  tabId: string;
  expiresAt: number;
}

function readClaim(storage: StorageLike | null): ClaimRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(PRODUCT_INTRO_CLAIM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ClaimRecord>;
    if (typeof parsed.tabId !== "string" || typeof parsed.expiresAt !== "number") return null;
    return { tabId: parsed.tabId, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run `task` under a cross-tab exclusive gate so at most one concurrent tab
 * prepares and claims the one-time intro. Uses Web Locks API when available,
 * with a localStorage lease + BroadcastChannel fallback.
 */
export async function withIntroGateLock<T>(
  storage: StorageLike | null,
  task: (handle: GateLockHandle) => Promise<T>,
  options?: {
    tabId?: string;
    claimSettleMs?: number;
    locks?: LockManager | null;
    channelFactory?: () => BroadcastChannel | null;
  },
): Promise<{ acquired: boolean; value?: T }> {
  const tabId = options?.tabId ?? createTabId();
  const channel = options?.channelFactory ? options.channelFactory() : createChannel();
  const listeners = new Set<() => void>();

  if (channel) {
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const data = event.data as Partial<BroadcastMessage> | null;
      if (data?.type === "claimed" && data.tabId !== tabId) {
        listeners.forEach((listener) => listener());
      }
    };
  }

  const broadcastClaimed = () => {
    try {
      channel?.postMessage({ type: "claimed", tabId } satisfies BroadcastMessage);
    } catch {
      // Ignore broadcast errors; localStorage already holds the seen record.
    }
  };

  const subscribeClaimed = (onClaimed: () => void) => {
    listeners.add(onClaimed);
    return () => {
      listeners.delete(onClaimed);
    };
  };

  const closeChannel = () => {
    listeners.clear();
    try {
      channel?.close();
    } catch {
      // Ignore close errors.
    }
  };

  const locks =
    options && "locks" in options
      ? options.locks
      : typeof navigator !== "undefined" && "locks" in navigator
        ? navigator.locks
        : null;

  if (locks && typeof locks.request === "function") {
    try {
      return await locks.request(
        PRODUCT_INTRO_LOCK,
        { mode: "exclusive", ifAvailable: true },
        async (lock) => {
          if (!lock) {
            closeChannel();
            return { acquired: false };
          }
          try {
            const value = await task({
              release: () => {},
              broadcastClaimed,
              subscribeClaimed,
            });
            return { acquired: true, value };
          } finally {
            closeChannel();
          }
        },
      );
    } catch {
      // Fall through to lease fallback if Web Locks throws.
    }
  }

  if (!storage) {
    closeChannel();
    return { acquired: false };
  }

  const now = Date.now();
  const existingClaim = readClaim(storage);
  if (existingClaim && existingClaim.expiresAt > now && existingClaim.tabId !== tabId) {
    closeChannel();
    return { acquired: false };
  }

  let remoteClaimed = false;
  const unsubscribe = subscribeClaimed(() => {
    remoteClaimed = true;
  });

  try {
    storage.setItem(
      PRODUCT_INTRO_CLAIM_KEY,
      JSON.stringify({ tabId, expiresAt: now + CLAIM_TTL_MS } satisfies ClaimRecord),
    );
  } catch {
    unsubscribe();
    closeChannel();
    return { acquired: false };
  }

  await delay(options?.claimSettleMs ?? CLAIM_SETTLE_MS);

  const confirmed = readClaim(storage);
  if (remoteClaimed || !confirmed || confirmed.tabId !== tabId) {
    unsubscribe();
    closeChannel();
    return { acquired: false };
  }

  unsubscribe();

  try {
    const value = await task({
      release: () => {},
      broadcastClaimed,
      subscribeClaimed,
    });
    return { acquired: true, value };
  } finally {
    try {
      const current = readClaim(storage);
      if (current?.tabId === tabId) {
        storage.removeItem(PRODUCT_INTRO_CLAIM_KEY);
      }
    } catch {
      // Ignore cleanup errors.
    }
    closeChannel();
  }
}

export type ReconcileResult =
  | { action: "skip"; reason: "already-seen-local" | "already-seen-account" | "unavailable" }
  | { action: "show" };

export async function reconcileIntroWithAccount(options: {
  storage: StorageLike | null;
  userId: string;
  getAccountState: (userId: string) => Promise<{ seen: boolean; seenAt: string | null }>;
  markAccountSeen: (userId: string) => Promise<{ seen: boolean; seenAt: string | null }>;
}): Promise<ReconcileResult> {
  const { storage, userId, getAccountState, markAccountSeen } = options;
  const local = readIntroSeenRecord(storage);

  if (local) {
    if (!local.syncedUserIds.includes(userId)) {
      try {
        const result = await markAccountSeen(userId);
        if (result.seen) {
          markIntroSyncedForUser(storage, userId, result.seenAt);
        }
      } catch {
        // Keep local seen record so intro never replays; sync retries next visit.
      }
    }
    return { action: "skip", reason: "already-seen-local" };
  }

  try {
    const account = await getAccountState(userId);
    if (account.seen) {
      markIntroSyncedForUser(storage, userId, account.seenAt);
      return { action: "skip", reason: "already-seen-account" };
    }
    return { action: "show" };
  } catch {
    // Fail closed if account state cannot be verified (avoids replaying for returning users).
    return { action: "skip", reason: "unavailable" };
  }
}
