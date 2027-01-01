import { z } from "zod";

import {
  progressSessionSchema,
  saveProgressSchema,
  storedProblemIdSchema,
} from "./progress.schemas";

import { fitsProblemIdLimit, type ProgressPatch } from "./progress.types";

const QUEUE_PREFIX = "dsa-studio:progress-queue:v1:";

const operationFields = {
  id: z.uuid(),
  sequence: z.number().int().nonnegative(),
};

const patchOperationSchema = z.strictObject({
  ...operationFields,
  ...saveProgressSchema.shape,
  guestTransfer: z.literal(true).optional(),
  kind: z.literal("patch"),
});

const resetOperationSchema = z.strictObject({
  ...operationFields,
  ...progressSessionSchema.shape,
  kind: z.literal("reset"),
});

// Read older v1 entries before applying the stricter admission limit. Ownership
// and patch validation must still run before an entry can be set aside.
const operationSchema = z.discriminatedUnion("kind", [
  patchOperationSchema.extend({ problemId: storedProblemIdSchema }),
  resetOperationSchema,
]);

export type ProgressOperation = z.infer<typeof operationSchema>;

export type QueueStorage = Pick<
  Storage,
  "length" | "key" | "getItem" | "setItem" | "removeItem"
> & {
  getKeysSnapshot?: () => string[];
};

export function getQueuePrefix(userId: string): string {
  return `${QUEUE_PREFIX}${userId}:`;
}

// v1 readers parse every key in their namespace as a single operation.
export function getImportPrefix(userId: string): string {
  return `dsa-studio:progress-imports:v1:${userId}:`;
}

export function isQueueKey(userId: string, key: string): boolean {
  return key.startsWith(getQueuePrefix(userId)) || key.startsWith(getImportPrefix(userId));
}

/**
 * Persistent queue containing only one account's
 * unsynchronized progress operations.
 *
 * Each edit or complete import has its own storage key.
 */
export function createOfflineQueue(
  userId: string,
  storage: QueueStorage,
  createId = () => globalThis.crypto.randomUUID(),
) {
  progressSessionSchema.parse({
    expectedUserId: userId,
  });

  const prefix = getQueuePrefix(userId);

  const importPrefix = getImportPrefix(userId);
  const batchPrefix = importPrefix + "import:";
  const legacyBatchPrefix = prefix + "import:";
  const ackPrefix = importPrefix + "ack:";
  const batchSchema = z.array(patchOperationSchema).min(1);
  const batches = new Map<string, { key: string; ids: string[]; receipts: string }>();
  // Keep confirmed IDs across scans if quota prevents writing a receipt. The
  // durable batch stays intact until completion. A reload can safely replay
  // these same operation IDs through the server's deduplication check.
  const localReceipts = new Map<string, Set<string>>();

  function hasReceipt(batch: { key: string; receipts: string }, id: string): boolean {
    return localReceipts.get(batch.key)?.has(id) || storage.getItem(batch.receipts + id) !== null;
  }

  let lastSequence = 0;
  let skipped: ProgressOperation[] = [];
  function readStorageKeys(): string[] {
    if (storage.getKeysSnapshot) {
      return storage.getKeysSnapshot();
    }

    const keys: string[] = [];
    const length = storage.length;

    for (let i = 0; i < length; i++) {
      const key = storage.key(i);

      if (key !== null) {
        keys.push(key);
      }
    }

    return keys;
  }

  function removeBatch(key: string, ids: string[], receipts: string): void {
    // Remove the batch first so clearing receipts cannot revive completed edits.
    storage.removeItem(key);
    localReceipts.delete(key);
    for (const id of ids) storage.removeItem(receipts + id);
  }

  function read(): ProgressOperation[] {
    const keys = readStorageKeys().filter((key) => isQueueKey(userId, key));

    const operations: ProgressOperation[] = [];
    const oversized: ProgressOperation[] = [];

    batches.clear();
    for (const key of localReceipts.keys()) {
      if (storage.getItem(key) === null) localReceipts.delete(key);
    }
    for (const key of keys) {
      if (key.startsWith(ackPrefix) || key.startsWith(prefix + "ack:")) continue;
      const raw = storage.getItem(key);

      // Another tab may already have acknowledged it.
      if (raw === null) {
        continue;
      }

      const legacy = key.startsWith(legacyBatchPrefix);
      if (legacy || key.startsWith(batchPrefix)) {
        const receipts = legacy ? prefix + "ack:" : ackPrefix;
        const entries = batchSchema.parse(JSON.parse(raw));
        const ids = entries.map((entry) => entry.id);
        if (
          key !== (legacy ? legacyBatchPrefix : batchPrefix) + ids[0] ||
          new Set(ids).size !== ids.length ||
          entries.some(
            (entry) => entry.expectedUserId !== userId || entry.sequence !== entries[0].sequence,
          )
        ) {
          throw new Error("Invalid progress import ownership.");
        }
        const batch = { key, ids, receipts };
        const pending = entries.filter((entry) => !hasReceipt(batch, entry.id));
        // Another tab can finish the batch and clear receipts during this scan.
        if (storage.getItem(key) === null) continue;
        // Two tabs can each write a final receipt before seeing the other one.
        if (pending.length === 0) {
          removeBatch(key, ids, receipts);
          continue;
        }
        for (const entry of pending) {
          batches.set(entry.id, batch);
          operations.push(entry);
        }
        continue;
      }

      const operation = operationSchema.parse(JSON.parse(raw));

      // Never accept operations from another account
      // or operations stored under the wrong key.
      if (operation.expectedUserId !== userId || key !== `${prefix}${operation.id}`) {
        throw new Error("Invalid progress queue ownership.");
      }

      if (operation.kind === "patch" && !fitsProblemIdLimit(operation.problemId)) {
        oversized.push(operation);
        continue;
      }
      operations.push(operation);
    }

    skipped = oversized;
    return operations.sort((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id));
  }

  function nextSequence(): number {
    let highest = Math.max(Date.now(), lastSequence + 1);

    for (const operation of read()) {
      highest = Math.max(highest, operation.sequence + 1);
    }

    lastSequence = highest;

    return highest;
  }

  function persist(input: ProgressOperation): ProgressOperation {
    const operation =
      input.kind === "patch"
        ? patchOperationSchema.parse(input)
        : resetOperationSchema.parse(input);

    // If persistence fails, propagate the error.
    // The caller must retain the edit and notify the UI.
    storage.setItem(`${prefix}${operation.id}`, JSON.stringify(operation));

    return operation;
  }

  function enqueuePatch(problemId: string, patch: ProgressPatch): ProgressOperation {
    const input = saveProgressSchema.parse({
      expectedUserId: userId,
      problemId,
      patch,
    });

    return persist({
      ...input,
      kind: "patch",
      id: createId(),
      sequence: nextSequence(),
    });
  }

  function enqueueImport(
    progress: Record<string, ProgressPatch>,
    source: "backup" | "guest_transfer" = "backup",
  ): void {
    // Publish the entire backup at once so a concurrent sync sees no partial import.
    const entries = Object.entries(progress);
    if (!entries.length) return;
    const sequence = nextSequence();
    const batch = entries.map(([problemId, patch]) =>
      patchOperationSchema.parse({
        expectedUserId: userId,
        problemId,
        patch,
        kind: "patch",
        ...(source === "guest_transfer" ? { guestTransfer: true } : {}),
        id: createId(),
        sequence,
      }),
    );
    storage.setItem(batchPrefix + batch[0].id, JSON.stringify(batch));
  }

  function enqueueReset(): ProgressOperation {
    return persist({
      kind: "reset",
      expectedUserId: userId,
      id: createId(),
      sequence: nextSequence(),
    });
  }

  /**
   * Remove exactly one operation, and only after
   * its server request has succeeded.
   */
  function acknowledge(operationId: string): void {
    const id = z.uuid().parse(operationId);

    const batch = batches.get(id);
    if (!batch) {
      storage.removeItem(prefix + id);
      return;
    }

    // Independent receipts avoid concurrent tabs rewriting a stale batch.
    if (storage.getItem(batch.key) === null) return;
    const remaining = batch.ids.some((other) => other !== id && !hasReceipt(batch, other));
    if (remaining) {
      const receipt = batch.receipts + id;
      try {
        storage.setItem(receipt, "1");
      } catch (error) {
        // DOMException may come from a different realm than Error.
        if (
          !error ||
          typeof error !== "object" ||
          !("name" in error) ||
          error.name !== "QuotaExceededError"
        ) {
          throw error;
        }
        const confirmed = localReceipts.get(batch.key) ?? new Set<string>();
        confirmed.add(id);
        localReceipts.set(batch.key, confirmed);
        return;
      }
      if (storage.getItem(batch.key) === null) storage.removeItem(receipt);
      return;
    }
    removeBatch(batch.key, batch.ids, batch.receipts);
  }

  function hasPending(): boolean {
    return read().length > 0;
  }

  return {
    read,
    getSkipped: (): readonly ProgressOperation[] => skipped,
    enqueuePatch,
    enqueueReset,
    enqueueImport,
    acknowledge,
    hasPending,
  };
}

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;
