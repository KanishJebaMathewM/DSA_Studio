import type { ProgressEntry as ExpectedProgressEntry } from "../progress-store";
import type { ProgressEntry, ProgressMap } from "../progress-store";
import type { OfflineQueue, ProgressOperation } from "./offline-queue";
import type { ProgressPatch, ProgressRecord } from "./progress.types";

export type PatchOperation = Extract<ProgressOperation, { kind: "patch" }>;
export type ResetOperation = Extract<ProgressOperation, { kind: "reset" }>;

export interface ProgressTransport {
  load(userId: string): Promise<ProgressRecord[]>;
  save(operation: PatchOperation): Promise<
    | ProgressRecord
    | null
    | {
        applied: boolean;
        record: ProgressRecord | null;
      }
  >;
  reset(operation: ResetOperation): Promise<void>;
}

export interface CloudSnapshot {
  progress: ProgressMap;
  pending: number;
  status: "idle" | "syncing" | "error";
  error: string | null;
}

interface CloudRepositoryOptions {
  userId: string;
  queue: OfflineQueue;
  transport: ProgressTransport;
  initialProgress?: ProgressMap;
  runExclusive?: (task: () => Promise<boolean>) => Promise<boolean>;
  onOperationConfirmed?: (confirmed: ProgressMap) => void;
  onAccountLoaded?: () => void;
}

const EMPTY_ENTRY: Readonly<ProgressEntry> = {
  completed: false,
  bookmarked: false,
  needsRevision: false,
  notes: "",
  whiteboard: "",
  completedAt: null,
  lastRevisedAt: null,
};

function emptyMap(): ProgressMap {
  return Object.create(null) as ProgressMap;
}

function copyMap(source: ProgressMap): ProgressMap {
  return Object.assign(emptyMap(), source);
}

function recordsToMap(records: ProgressRecord[]): ProgressMap {
  const result = emptyMap();
  for (const record of records) {
    result[record.problemId] = { ...record.entry };
  }
  return result;
}

/** Apply pending operations without changing confirmed server state. */
export function applyOperations(
  confirmed: ProgressMap,
  operations: ProgressOperation[],
): ProgressMap {
  let result = copyMap(confirmed);
  for (const operation of operations) {
    if (operation.kind === "reset") {
      result = emptyMap();
      continue;
    }
    // Conditional imports remain pending until the server
    // confirms that the reviewed account record still matches.
    if (operation.expectedCloud !== undefined) {
      continue;
    }

    const id = operation.problemId;
    result[id] = { ...EMPTY_ENTRY, ...result[id], ...operation.patch };
  }
  return result;
}

/** One cloud repository belongs to exactly one authenticated account. */
export function createCloudRepository(options: CloudRepositoryOptions) {
  const { userId, queue, transport, runExclusive = (task) => task() } = options;
  const listeners = new Set<() => void>();
  let confirmed = copyMap(options.initialProgress ?? emptyMap());
  let disposed = false;
  let pendingGuestImports = false;
  let inFlight: Promise<boolean> | null = null;

  let snapshot: CloudSnapshot = {
    progress: confirmed,
    pending: 0,
    status: "idle",
    error: null,
  };

  function readOperations(): ProgressOperation[] {
    const operations = queue.read();
    for (const operation of operations) {
      if (operation.expectedUserId !== userId) {
        throw new Error("Progress queue account mismatch.");
      }
    }
    return operations;
  }

  function notify(): void {
    if (disposed) return;
    listeners.forEach((listener) => listener());
  }

  function publish(status: CloudSnapshot["status"], error: string | null = null): void {
    if (disposed) return;
    const operations = readOperations();
    pendingGuestImports = operations.some(
      (operation) => operation.kind === "patch" && operation.expectedCloud !== undefined,
    );
    snapshot = {
      progress: applyOperations(confirmed, operations),
      pending: operations.length,
      status,
      error,
    };
    notify();
  }

  function reportError(message: string): void {
    if (disposed) return;
    try {
      publish("error", message);
    } catch {
      // Keep the last readable snapshot if storage becomes unavailable.
      snapshot = { ...snapshot, status: "error", error: message };
      notify();
    }
  }

  function refreshLocal(): void {
    if (disposed) return;
    try {
      publish(snapshot.status, snapshot.error);
    } catch {
      reportError("Unable to read pending progress.");
    }
  }

  function patch(
    problemId: string,
    changes: ProgressPatch,
    expectedCloud?: ExpectedProgressEntry | null,
  ): boolean {
    if (disposed) return false;
    try {
      queue.enqueuePatch(problemId, changes, expectedCloud);
    } catch {
      reportError("Unable to queue your progress change.");
      return false;
    }
    refreshLocal();
    return true;
  }

  function reset(): boolean {
    if (disposed) return false;
    try {
      queue.enqueueReset();
    } catch {
      reportError("Unable to queue your progress reset.");
      return false;
    }
    refreshLocal();
    return true;
  }

  /** Process pending operations, deferring unsupported guest imports. */
  async function performSync(): Promise<boolean> {
    if (disposed) return false;
    publish("syncing");
    let needsRefresh = true;
    let importConflict = false;
    const deferredImports = new Set<string>();

    const nextOperation = () =>
      readOperations().find((operation) => !deferredImports.has(operation.id));

    while (!disposed) {
      const operation = nextOperation();
      if (!operation) {
        if (needsRefresh) {
          const records = await transport.load(userId);
          if (disposed) return false;
          confirmed = recordsToMap(records);
          options.onAccountLoaded?.();
          needsRefresh = false;
          // New edits may have arrived while loading.
          if (nextOperation()) {
            publish("syncing");
            continue;
          }
        }
        if (readOperations().some((pending) => deferredImports.has(pending.id))) {
          reportError(
            "Guest import is temporarily unavailable during a database update. Your guest data and pending changes are retained. Please retry later.",
          );
          return false;
        }

        publish("idle");
        if (nextOperation()) {
          continue;
        }
        if (importConflict) {
          reportError("Account progress changed during import. Review the conflicts and retry.");
          return false;
        }

        return true;
      }

      if (operation.kind === "patch") {
        let response: Awaited<ReturnType<ProgressTransport["save"]>>;

        try {
          response = await transport.save(operation);
        } catch (error) {
          if (disposed) return false;

          if (
            operation.expectedCloud !== undefined &&
            error instanceof Error &&
            error.message === "GUEST_IMPORT_UNAVAILABLE"
          ) {
            deferredImports.add(operation.id);
            continue;
          }

          throw error;
        }
        if (disposed) return false;

        const savedResponse = response;
        const guarded = savedResponse !== null && "applied" in savedResponse;

        if (operation.expectedCloud !== undefined && !guarded) {
          throw new Error("Missing conditional import outcome.");
        }

        if (guarded && !savedResponse.applied) {
          importConflict = true;
        }

        const record = guarded ? savedResponse.record : savedResponse;
        needsRefresh = true;
        confirmed = copyMap(confirmed);
        if (record === null) {
          // A previously applied patch may have been removed by a later reset.
          delete confirmed[operation.problemId];
        } else {
          if (record.problemId !== operation.problemId) {
            throw new Error("Unexpected progress response.");
          }
          confirmed[record.problemId] = { ...record.entry };
        }
      } else {
        // An explicit reset supersedes older imports that the
        // server definitively rejected. Keep the local guest source.
        for (const pending of readOperations()) {
          if (pending.id === operation.id) break;

          if (deferredImports.has(pending.id)) {
            queue.acknowledge(pending.id);
            deferredImports.delete(pending.id);
          }
        }

        await transport.reset(operation);
        if (disposed) return false;
        // A replayed reset may already have succeeded on an earlier request.
        // Read current server state instead of assuming it is empty.
        const records = await transport.load(userId);
        if (disposed) return false;
        confirmed = recordsToMap(records);
        options.onAccountLoaded?.();
        needsRefresh = false;
      }

      // Acknowledge only the successfully processed operation.
      queue.acknowledge(operation.id);
      if (!disposed) {
        options.onOperationConfirmed?.(copyMap(confirmed));
      }
      publish("syncing");
    }
    return false;
  }

  /** Concurrent callers share a single synchronization task. */
  function sync(): Promise<boolean> {
    if (disposed) return Promise.resolve(false);
    if (inFlight) return inFlight;

    inFlight = Promise.resolve()
      .then(() => runExclusive(performSync))
      .catch((error: unknown) => {
        console.error("[Progress Sync] Synchronization failed:", error);

        reportError(
          error instanceof Error && error.message === "GUEST_IMPORT_UNAVAILABLE"
            ? "Guest import is temporarily unavailable during a database update. Your guest data and pending changes are retained. Please retry later."
            : "Unable to synchronize progress. Pending changes will be retained.",
        );

        return false;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  }

  /** Restore a confirmed cache update from another tab when idle. */
  function restoreConfirmedProgress(progress: ProgressMap): boolean {
    if (disposed || inFlight) return false;
    confirmed = copyMap(progress);
    refreshLocal();
    return true;
  }

  function getSnapshot(): CloudSnapshot {
    return snapshot;
  }

  function getConfirmedProgress(): ProgressMap {
    return confirmed;
  }

  function subscribe(listener: () => void): () => void {
    if (disposed) return () => {};
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  /** Discard private in-memory state while preserving durable operations. */
  function dispose(): void {
    disposed = true;
    pendingGuestImports = false;
    listeners.clear();
    confirmed = emptyMap();
    snapshot = {
      progress: confirmed,
      pending: 0,
      status: "idle",
      error: null,
    };
  }

  refreshLocal();

  return {
    patch,
    reset,
    sync,
    refreshLocal,
    restoreConfirmedProgress,
    getSnapshot,
    getConfirmedProgress,
    hasPendingGuestImports: () => pendingGuestImports,
    subscribe,
    dispose,
  };
}

export type CloudRepository = ReturnType<typeof createCloudRepository>;
