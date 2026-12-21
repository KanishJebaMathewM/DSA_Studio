import { z } from "zod";

import { progressSessionSchema, saveProgressSchema } from "./progress.schemas";

import type { ProgressMap, ProgressPatch } from "./progress.types";

const QUEUE_PREFIX = "dsa-studio:progress-queue:v1:";

const operationFields = {
  id: z.uuid(),
  sequence: z.number().int().nonnegative(),
};

const patchOperationSchema = z.strictObject({
  ...operationFields,
  ...saveProgressSchema.shape,
  kind: z.literal("patch"),
});

const resetOperationSchema = z.strictObject({
  ...operationFields,
  ...progressSessionSchema.shape,
  kind: z.literal("reset"),
});

const operationSchema = z.discriminatedUnion("kind", [patchOperationSchema, resetOperationSchema]);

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

/**
 * Persistent queue containing only one account's
 * unsynchronized progress operations.
 *
 * Every operation has its own storage key, preventing
 * unrelated operations from overwriting each other.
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

  let lastSequence = 0;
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

  function read(): ProgressOperation[] {
    const keys = readStorageKeys().filter((key) => key.startsWith(prefix));

    const operations: ProgressOperation[] = [];

    for (const key of keys) {
      const raw = storage.getItem(key);

      // Another tab may already have acknowledged it.
      if (raw === null) {
        continue;
      }

      const operation = operationSchema.parse(JSON.parse(raw));

      // Never accept operations from another account
      // or operations stored under the wrong key.
      if (operation.expectedUserId !== userId || key !== `${prefix}${operation.id}`) {
        throw new Error("Invalid progress queue ownership.");
      }

      operations.push(operation);
    }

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
    const operation = operationSchema.parse(input);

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

  function enqueueImport(progress: ProgressMap): void {
    // Validate the entire backup before writing. Reserve the order once instead
    // of scanning the growing queue for each problem.
    const inputs = Object.entries(progress).map(([problemId, patch]) =>
      saveProgressSchema.parse({ expectedUserId: userId, problemId, patch }),
    );
    const first = nextSequence();
    for (const [index, input] of inputs.entries()) {
      lastSequence = first + index;
      persist({ ...input, kind: "patch", id: createId(), sequence: lastSequence });
    }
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

    storage.removeItem(`${prefix}${id}`);
  }

  function hasPending(): boolean {
    return read().length > 0;
  }

  return {
    read,
    enqueuePatch,
    enqueueReset,
    enqueueImport,
    acknowledge,
    hasPending,
  };
}

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;
