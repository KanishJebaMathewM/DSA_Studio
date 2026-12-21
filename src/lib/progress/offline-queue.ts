import { z } from "zod";

import { progressSessionSchema, saveProgressSchema, storedProblemIdSchema } from "./progress.schemas";

import { fitsProblemIdLimit, type ProgressMap, type ProgressPatch } from "./progress.types";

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

  function read(): ProgressOperation[] {
    const keys = readStorageKeys().filter((key) => key.startsWith(prefix));

    const operations: ProgressOperation[] = [];
    const oversized: ProgressOperation[] = [];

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
    const operation = input.kind === "patch"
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

  function enqueueImport(progress: ProgressMap): void {
    // Validate all entries before writing. Each problem occurs once, so the
    // batch can share a sequence. Tabs that see its first entry sort edits after it.
    const inputs = Object.entries(progress).map(([problemId, patch]) =>
      saveProgressSchema.parse({ expectedUserId: userId, problemId, patch }),
    );
    const sequence = nextSequence();
    for (const input of inputs) {
      persist({ ...input, kind: "patch", id: createId(), sequence });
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
    getSkipped: (): readonly ProgressOperation[] => skipped,
    enqueuePatch,
    enqueueReset,
    enqueueImport,
    acknowledge,
    hasPending,
  };
}

export type OfflineQueue = ReturnType<typeof createOfflineQueue>;
