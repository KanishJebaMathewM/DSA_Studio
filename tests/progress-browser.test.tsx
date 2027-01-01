import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createBrowserProgressRepository,
  type BrowserProgressRepository,
} from "../src/lib/progress/browser-repository";

import { createProgressCache, getCacheKey } from "../src/lib/progress/progress-cache";

import {
  createOfflineQueue,
  getImportPrefix,
  getQueuePrefix,
} from "../src/lib/progress/offline-queue";

import type { ProgressTransport } from "../src/lib/progress/cloud-repository";

import type { ProgressEntry } from "../src/lib/progress-store";

const USER_A = "00000000-0000-4000-8000-000000000064";

const USER_B = "00000000-0000-4000-8000-000000000065";

const GUEST_KEY = "dsa-sheet-progress-v1";

const repositories: BrowserProgressRepository[] = [];

function entry(patch: Partial<ProgressEntry> = {}): ProgressEntry {
  return {
    completed: false,
    bookmarked: false,
    needsRevision: false,
    notes: "",
    whiteboard: "",
    completedAt: null,
    lastRevisedAt: null,
    ...patch,
  };
}

function setup(userId = USER_A, initial: Record<string, ProgressEntry> = {}) {
  const server = new Map(Object.entries(initial));

  const load = vi.fn<ProgressTransport["load"]>(async () =>
    Array.from(server, ([problemId, value]) => ({
      problemId,
      entry: { ...value },
    })),
  );

  const save = vi.fn<ProgressTransport["save"]>(async (operation) => {
    const value = {
      ...entry(),
      ...server.get(operation.problemId),
      ...operation.patch,
    };

    server.set(operation.problemId, value);

    return {
      problemId: operation.problemId,
      entry: value,
    };
  });

  const reset = vi.fn<ProgressTransport["reset"]>(async () => {
    server.clear();
  });

  const repository = createBrowserProgressRepository({
    userId,
    transport: {
      load,
      save,
      reset,
    },
  });

  repositories.push(repository);

  return {
    repository,
    server,
    load,
    save,
    reset,
  };
}

beforeEach(() => {
  localStorage.clear();

  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
});

afterEach(() => {
  for (const repository of repositories) {
    repository.dispose();
  }

  repositories.length = 0;

  vi.useRealTimers();

  vi.restoreAllMocks();
});

describe("browser progress repository", () => {
  it("keeps pending imports and receipts outside the single-operation reader", () => {
    const queue = createOfflineQueue(USER_A, localStorage);
    queue.enqueueImport({ first: entry(), last: entry() });
    const [first, last] = queue.read();
    queue.acknowledge(first.id);
    const edit = queue.enqueuePatch("other", { notes: "new" });
    const legacyKeys = Object.keys(localStorage).filter((key) =>
      key.startsWith(getQueuePrefix(USER_A)),
    );
    expect(legacyKeys).toEqual([getQueuePrefix(USER_A) + edit.id]);
    expect(JSON.parse(localStorage.getItem(legacyKeys[0])!)).toEqual(edit);
    expect(createOfflineQueue(USER_A, localStorage).read()).toEqual([last, edit]);
  });

  it("finishes a partially acknowledged import from the original namespace", () => {
    const queue = createOfflineQueue(USER_A, localStorage);
    queue.enqueueImport({ first: entry(), last: entry() });
    const key = Object.keys(localStorage).find((key) => key.startsWith(getImportPrefix(USER_A)))!;
    const raw = localStorage.getItem(key)!;
    const [first, last] = JSON.parse(raw);
    localStorage.removeItem(key);
    const prefix = getQueuePrefix(USER_A);
    localStorage.setItem(prefix + "import:" + first.id, raw);
    localStorage.setItem(prefix + "ack:" + first.id, "1");
    expect(queue.read()).toEqual([last]);
    queue.acknowledge(last.id);
    expect(localStorage.length).toBe(0);
  });

  it("removes a late receipt if another tab finished the batch during the write", () => {
    const queue = createOfflineQueue(USER_A, localStorage);
    const other = createOfflineQueue(USER_A, localStorage);
    queue.enqueueImport({ first: entry(), last: entry() });
    const [first, last] = queue.read();
    other.read();
    const original = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(function (
      this: Storage,
      key,
      value,
    ) {
      other.acknowledge(first.id);
      other.acknowledge(last.id);
      original.call(this, key, value);
    });
    queue.acknowledge(first.id);
    expect(localStorage.length).toBe(0);
  });

  it("reclaims a completed import after two tabs interleave their final receipts", () => {
    const firstTab = createOfflineQueue(USER_A, localStorage);
    const secondTab = createOfflineQueue(USER_A, localStorage);
    firstTab.enqueueImport({ first: entry(), last: entry() });
    const [first, last] = firstTab.read();
    expect(secondTab.read()).toEqual([first, last]);

    // Pause the first tab just before its receipt becomes visible.
    const original = Storage.prototype.setItem;
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(function (
      this: Storage,
      key,
      value,
    ) {
      secondTab.acknowledge(last.id);
      original.call(this, key, value);
    });
    firstTab.acknowledge(first.id);
    write.mockRestore();

    const reloaded = createOfflineQueue(USER_A, localStorage);
    expect(reloaded.read()).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it("publishes the full import before another tab can drain and acknowledge a newer edit", () => {
    const importer = createOfflineQueue(USER_A, localStorage);
    const other = createOfflineQueue(USER_A, localStorage);
    const original = Storage.prototype.setItem;
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(function (
      this: Storage,
      key,
      value,
    ) {
      original.call(this, key, value);
      const edit = other.enqueuePatch("last", { notes: "newer" });
      const pending = other.read();
      expect(pending).toHaveLength(3);
      expect(pending.at(-1)).toEqual(edit);
      other.acknowledge(pending[0].id);
      const resumed = createOfflineQueue(USER_A, localStorage);
      expect(resumed.read()).toEqual(pending.slice(1));
      resumed.acknowledge(pending[1].id);
      resumed.acknowledge(edit.id);
    });
    importer.enqueueImport({ first: entry(), last: entry({ notes: "backup" }) });
    write.mockRestore();
    expect(importer.read()).toEqual([]);
    expect(localStorage.length).toBe(0);
  });

  it("orders a concurrent edit after the whole visible import", async () => {
    const { repository, server } = setup();
    await repository.sync();
    const secondTab = createOfflineQueue(USER_A, localStorage);
    const original = Storage.prototype.setItem;
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(function (
      this: Storage,
      key,
      value,
    ) {
      original.call(this, key, value);
      secondTab.enqueuePatch("last", { notes: "newer" });
    });
    expect(
      repository.importProgress({
        first: entry(),
        middle: entry(),
        last: entry({ notes: "backup" }),
      }),
    ).toBe(true);
    write.mockRestore();
    expect(repository.getSnapshot().progress.last.notes).toBe("newer");
    const operations = secondTab.read();
    expect(operations[3].sequence).toBeGreaterThan(operations[2].sequence);
    expect(await repository.sync()).toBe(true);
    expect(server.get("last")?.notes).toBe("newer");
    expect(secondTab.read()).toEqual([]);
  });

  it("coalesces a burst of account storage events and reads the last write", async () => {
    vi.useFakeTimers();
    const { repository } = setup();
    await repository.sync();
    repository.start();
    const notify = vi.fn();
    repository.subscribe(notify);
    const queue = createOfflineQueue(USER_A, localStorage);
    for (let i = 0; i < 10; i++) {
      const op = queue.enqueuePatch("item", { notes: String(i) });
      const key = getQueuePrefix(USER_A) + op.id;
      window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    }
    expect(notify).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(40);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(repository.getSnapshot().progress.item.notes).toBe("9");
  });

  it("rejects oversized imports atomically and clears the error on a valid retry", async () => {
    const { repository } = setup();
    await repository.sync();
    const invalid = { good: entry(), ["\u20ac".repeat(342)]: entry() };
    expect(repository.importProgress(invalid)).toBe(false);
    expect(repository.getSnapshot().pending).toBe(0);
    expect(repository.importProgress({ good: entry() })).toBe(true);
    expect(repository.getSnapshot().error).toBeNull();
  });

  it("preserves old oversized operations for recovery without blocking sync", async () => {
    const queue = createOfflineQueue(USER_A, localStorage);
    const op = queue.enqueuePatch("old", { notes: "keep this" });
    const key = getQueuePrefix(USER_A) + op.id;
    const legacy = { ...op, problemId: "x".repeat(4000) };
    localStorage.setItem(key, JSON.stringify(legacy));
    queue.enqueuePatch("valid", { completed: true });
    const { repository, save, server } = setup();
    expect(await repository.sync()).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(server.get("valid")?.completed).toBe(true);
    expect(repository.getSnapshot().skippedCount).toBe(1);
    expect(repository.getSkipped()).toEqual([legacy]);
    expect(localStorage.getItem(key)).toBe(JSON.stringify(legacy));
    expect(setup(USER_B).repository.getSkipped()).toEqual([]);
    expect(setup().repository.getSkipped()).toEqual([legacy]);
  });

  it("merges imports through the account queue and shares them with another tab", async () => {
    const { repository, server } = setup(USER_A, { existing: entry({ bookmarked: true }) });
    const backup = { imported: entry({ notes: "from backup" }) };
    localStorage.setItem(GUEST_KEY, "{}");
    expect(repository.importProgress(backup)).toBe(false);
    await repository.sync();
    const other = setup().repository;
    other.start();
    expect(repository.importProgress(backup)).toBe(true);
    const [operation] = createOfflineQueue(USER_A, localStorage).read();
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: getImportPrefix(USER_A) + "import:" + operation.id,
      }),
    );
    expect(other.getSnapshot().progress.imported).toEqual(backup.imported);
    other.dispose();
    expect(await repository.sync()).toBe(true);
    expect(server.get("existing")?.bookmarked).toBe(true);
    expect(server.get("imported")).toEqual(backup.imported);
    expect(localStorage.getItem(GUEST_KEY)).toBe("{}");
    expect(createOfflineQueue(USER_B, localStorage).read()).toEqual([]);
  });

  it("rejects invalid backups before queuing any entries and blocks disposed imports", async () => {
    const { repository } = setup();
    await repository.sync();
    expect(
      repository.importProgress({
        valid: entry(),
        invalid: entry({ completedAt: "invalid" }),
      }),
    ).toBe(false);
    repository.dispose();
    expect(repository.importProgress({ valid: entry() })).toBe(false);
    expect(createOfflineQueue(USER_A, localStorage).read()).toEqual([]);
  });

  it("loads and persists confirmed cloud progress", async () => {
    const { repository } = setup(USER_A, {
      "two-sum": entry({
        completed: true,
      }),
    });

    expect(repository.getSnapshot().ready).toBe(false);

    expect(await repository.sync()).toBe(true);

    expect(repository.getSnapshot().ready).toBe(true);

    const cache = createProgressCache(USER_A, localStorage);

    expect(cache.read()?.progress["two-sum"].completed).toBe(true);
  });

  it("restores cached progress while offline", async () => {
    createProgressCache(USER_A, localStorage).write({
      "two-sum": entry({
        notes: "Previously saved note",
      }),
    });

    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    const { repository, load } = setup();

    expect(repository.getSnapshot().ready).toBe(true);

    expect(repository.getSnapshot().offline).toBe(true);

    expect(repository.getSnapshot().progress["two-sum"].notes).toBe("Previously saved note");

    expect(await repository.sync()).toBe(false);

    expect(load).not.toHaveBeenCalled();
  });

  it("rejects edits when initial cloud state is unknown", () => {
    const { repository } = setup();

    expect(repository.patch("two-sum", { completed: true })).toBe(false);

    expect(repository.reset()).toBe(false);

    expect(repository.getSnapshot().pending).toBe(0);
  });

  it("restores cached progress and pending offline edits", () => {
    createProgressCache(USER_A, localStorage).write({
      "two-sum": entry({
        bookmarked: true,
      }),
    });

    createOfflineQueue(USER_A, localStorage).enqueuePatch("two-sum", {
      notes: "Pending offline note",
    });

    const { repository } = setup();

    expect(repository.getSnapshot().progress["two-sum"]).toMatchObject({
      bookmarked: true,
      notes: "Pending offline note",
    });

    expect(repository.getSnapshot().pending).toBe(1);
  });

  it("keeps authenticated accounts and guest progress separate", async () => {
    localStorage.setItem(GUEST_KEY, "guest-progress");

    const a = setup(USER_A);

    await a.repository.sync();

    a.repository.patch("two-sum", { notes: "Private A note" });

    await a.repository.sync();

    const b = setup(USER_B);

    expect(b.repository.getSnapshot().progress["two-sum"]).toBeUndefined();

    await b.repository.sync();

    expect(localStorage.getItem(GUEST_KEY)).toBe("guest-progress");
  });

  it("automatically synchronizes accepted edits", async () => {
    vi.useFakeTimers();

    const { repository, save } = setup();

    await repository.sync();

    repository.start();

    repository.patch("two-sum", { completed: true });

    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(250);

    expect(save).toHaveBeenCalledTimes(1);

    expect(repository.getSnapshot().pending).toBe(0);
  });

  it("retries pending changes after reconnecting", async () => {
    vi.useFakeTimers();

    const { repository, save } = setup();

    await repository.sync();

    repository.start();

    const online = vi.spyOn(navigator, "onLine", "get");

    online.mockReturnValue(false);

    window.dispatchEvent(new Event("offline"));

    repository.patch("two-sum", { completed: true });

    await vi.advanceTimersByTimeAsync(500);

    expect(save).not.toHaveBeenCalled();

    expect(repository.getSnapshot().pending).toBe(1);

    online.mockReturnValue(true);

    window.dispatchEvent(new Event("online"));

    await vi.advanceTimersByTimeAsync(250);

    expect(save).toHaveBeenCalledTimes(1);

    expect(repository.getSnapshot().pending).toBe(0);
  });

  it("coalesces focus and visibility refreshes while progress is fresh", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");

    const { repository, server, load } = setup();

    await repository.sync();

    repository.start();

    server.set("binary-search", entry({ completed: true }));

    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(250);
    expect(load).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(30_000);
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(250);

    expect(load).toHaveBeenCalledTimes(2);
    expect(repository.getSnapshot().progress["binary-search"].completed).toBe(true);
  });

  it("polls once per minute only while the tab is visible and focused", async () => {
    vi.useFakeTimers();
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const focus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { repository, load } = setup();
    await repository.sync();
    repository.start();

    await vi.advanceTimersByTimeAsync(180_001);
    expect(load).toHaveBeenCalledTimes(4);
    focus.mockReturnValue(false);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(4);
    focus.mockReturnValue(true);
    visibility.mockReturnValue("hidden");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("backs off after a failed read but lets the learner retry immediately", async () => {
    vi.useFakeTimers();
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    const { repository, load } = setup();
    load.mockRejectedValueOnce(new Error("Temporary network failure"));
    expect(await repository.sync()).toBe(false);
    repository.start();
    window.dispatchEvent(new Event("focus"));
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(250);
    expect(load).toHaveBeenCalledTimes(1);

    expect(await repository.sync()).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("uploads edits from another tab without loading again on a queue acknowledgement", async () => {
    vi.useFakeTimers();
    const { repository, load, save } = setup();
    await repository.sync();
    repository.start();

    const queue = createOfflineQueue(USER_A, localStorage);
    const operation = queue.enqueuePatch("two-sum", { completed: true });
    const key = getQueuePrefix(USER_A) + operation.id;
    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    await vi.advanceTimersByTimeAsync(250);
    expect(save).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(2);

    window.dispatchEvent(new StorageEvent("storage", { key, storageArea: localStorage }));
    await vi.advanceTimersByTimeAsync(250);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("warns when pending changes exist only in memory", async () => {
    const { repository } = setup();

    await repository.sync();

    const storageSpy = vi.spyOn(Storage.prototype, "setItem");

    storageSpy.mockImplementationOnce(() => {
      throw new DOMException("Storage full", "QuotaExceededError");
    });

    expect(repository.patch("two-sum", { completed: true })).toBe(true);

    expect(repository.hasVolatileData()).toBe(true);

    expect(repository.getSnapshot().storageWarning).toContain("memory");

    storageSpy.mockRestore();

    expect(await repository.sync()).toBe(true);

    expect(repository.hasVolatileData()).toBe(false);
  });

  it("accepts cache updates from another tab", () => {
    vi.useFakeTimers();

    const { repository } = setup();

    repository.start();

    createProgressCache(USER_A, localStorage).write({
      "two-sum": entry({
        completed: true,
      }),
    });

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: getCacheKey(USER_A),
        storageArea: localStorage,
      }),
    );

    expect(repository.getSnapshot().ready).toBe(true);

    expect(repository.getSnapshot().progress["two-sum"].completed).toBe(true);
  });

  it("ignores cache events for another account", () => {
    vi.useFakeTimers();

    const { repository } = setup(USER_A);

    repository.start();

    createProgressCache(USER_B, localStorage).write({
      "two-sum": entry({
        notes: "User B private note",
      }),
    });

    window.dispatchEvent(
      new StorageEvent("storage", {
        key: getCacheKey(USER_B),
        storageArea: localStorage,
      }),
    );

    expect(repository.getSnapshot().progress["two-sum"]).toBeUndefined();
  });

  it("stops synchronization and clears visible data on disposal", async () => {
    vi.useFakeTimers();

    const { repository, load } = setup(USER_A, {
      "two-sum": entry({
        notes: "Private note",
      }),
    });

    await repository.sync();

    repository.start();

    repository.dispose();

    const previousCalls = load.mock.calls.length;

    window.dispatchEvent(new Event("online"));

    window.dispatchEvent(new Event("focus"));

    await vi.advanceTimersByTimeAsync(60_000);

    expect(load).toHaveBeenCalledTimes(previousCalls);

    expect(Object.keys(repository.getSnapshot().progress)).toHaveLength(0);

    expect(repository.patch("two-sum", { completed: true })).toBe(false);
  });
  it("preserves newer server progress when a reset is replayed", async () => {
    const { repository, server, reset, load } = setup();

    await repository.sync();

    repository.reset();

    // Simulate an already-applied reset followed
    // by a newer update from another device.
    reset.mockImplementationOnce(async () => {
      server.set(
        "binary-search",
        entry({
          completed: true,
          notes: "Newer remote progress",
        }),
      );
    });

    expect(await repository.sync()).toBe(true);

    expect(load).toHaveBeenCalledTimes(2);
    expect(repository.getSnapshot().progress["binary-search"]).toMatchObject({
      completed: true,
      notes: "Newer remote progress",
    });

    expect(repository.getSnapshot().pending).toBe(0);
  });

  it("retains pending operations after a failed server write", async () => {
    const { repository, save } = setup();

    await repository.sync();

    repository.patch("two-sum", {
      completed: true,
      notes: "Unsynchronized progress",
    });

    save.mockRejectedValueOnce(new Error("Temporary network failure"));

    expect(await repository.sync()).toBe(false);

    expect(repository.getSnapshot().pending).toBe(1);

    expect(repository.getSnapshot().progress["two-sum"]).toMatchObject({
      completed: true,
      notes: "Unsynchronized progress",
    });

    const queue = createOfflineQueue(USER_A, localStorage);

    const [operation] = queue.read();

    expect(operation).toBeDefined();

    expect(await repository.sync()).toBe(true);

    expect(repository.getSnapshot().pending).toBe(0);

    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        id: operation.id,
      }),
    );
  });
});
