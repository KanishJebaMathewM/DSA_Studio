import { getQueuePrefix } from "./offline-queue";

import { progressSessionSchema } from "./progress.schemas";

type QueueStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;

/**
 * Access localStorage safely in restricted browsers.
 */
export function getBrowserStorage(): Storage | null {
  try {
    if (typeof window === "undefined") {
      return null;
    }

    const storage = window.localStorage;

    // Check whether storage can be accessed.
    void storage.length;

    return storage;
  } catch {
    return null;
  }
}

/**
 * Account-scoped queue storage with a temporary
 * in-memory fallback for failed writes.
 */
export function createProgressStorage(userId: string, backing: QueueStorage | null) {
  progressSessionSchema.parse({
    expectedUserId: userId,
  });

  const prefix = getQueuePrefix(userId);

  const volatile = new Map<string, string>();

  function assertKey(key: string): void {
    if (!key.startsWith(prefix)) {
      throw new Error("Invalid progress storage key.");
    }
  }

  function keys(): string[] {
    const result = new Set<string>();

    if (backing) {
      for (let i = 0; i < backing.length; i++) {
        const key = backing.key(i);

        if (key?.startsWith(prefix)) {
          result.add(key);
        }
      }
    }

    for (const key of volatile.keys()) {
      result.add(key);
    }

    return [...result];
  }

  const storage: QueueStorage = {
    get length() {
      return keys().length;
    },

    key(index) {
      return keys()[index] ?? null;
    },

    getItem(key) {
      assertKey(key);

      if (volatile.has(key)) {
        return volatile.get(key) ?? null;
      }

      return backing?.getItem(key) ?? null;
    },

    setItem(key, value) {
      assertKey(key);

      if (backing) {
        try {
          backing.setItem(key, value);

          volatile.delete(key);

          return;
        } catch {
          // Preserve the operation in memory.
        }
      }

      volatile.set(key, value);
    },

    removeItem(key) {
      assertKey(key);

      // If durable acknowledgement fails, propagate
      // the error and retain the operation.
      if (backing && backing.getItem(key) !== null) {
        backing.removeItem(key);
      }

      volatile.delete(key);
    },
  };

  /**
   * Retry writing temporary operations to
   * persistent storage when it becomes available.
   */
  function flushVolatile(): boolean {
    if (!backing) {
      return volatile.size === 0;
    }

    for (const [key, value] of volatile) {
      try {
        backing.setItem(key, value);

        volatile.delete(key);
      } catch {
        return false;
      }
    }

    return true;
  }

  function hasVolatileData(): boolean {
    return volatile.size > 0;
  }

  function isMemoryOnly(): boolean {
    return backing === null;
  }

  return {
    storage,
    flushVolatile,
    hasVolatileData,
    isMemoryOnly,
  };
}

export type ProgressStorage = ReturnType<typeof createProgressStorage>;
