import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  capacity,
  manage,
  persistGarden,
  readGardenFrom,
  route,
  newGarden,
  readGarden,
  saveKey,
  serializeGarden,
  tend,
  weather,
  yieldAt,
  type FarmView,
  type LockManagerLike,
  type StorageLike,
} from "@/components/arcade/farm/garden";
import {
  createPocketEarthBackup,
  createPocketEarthBackupBlob,
  parsePocketEarthBackup,
  POCKET_EARTH_BACKUP_FILENAME,
  POCKET_EARTH_BACKUP_FORMAT,
  POCKET_EARTH_BACKUP_VERSION,
  PocketEarthBackupLimitError,
  readPocketEarthBackup,
  summarizeGarden,
} from "@/components/arcade/farm/backup";
import { FarmPanel } from "@/components/arcade/farm/FarmPanel";

afterEach(() => {
  cleanup();
  localStorage.removeItem(saveKey);
  vi.restoreAllMocks();
});

it("applies rain bonuses over partial showers and complete offline cycles", () => {
  expect(weather(1000, 900)).toEqual({ growth: 0, rain: true, weatherSeconds: 18 });
  expect(weather(1000, 18000).growth).toBe(34);
  expect(weather(1000, 19000)).toEqual({ growth: 36, rain: false, weatherSeconds: 42 });
  expect(weather(1000, 126000)).toEqual({ growth: 166, rain: true, weatherSeconds: 13 });
});

it("keeps progress when collecting, switches crops only at harvest and pays once", () => {
  const start = newGarden(0);
  const planted = tend(start, 2, "wheat", 0);
  expect(tend(planted, 2, "pumpkins", 40)).toBe(planted);
  const collected = tend(planted, 2, "wheat", 100);
  expect(collected.coins).toBe(12);
  expect(yieldAt(collected.plots[2], 100).secondsLeft).toBe(28);
  expect(tend(collected, 2, "wheat", 100)).toBe(collected);
  const changed = tend(collected, 2, "pumpkins", 135);
  expect(changed.coins).toBe(18);
  expect(yieldAt(changed.plots[2], 135).secondsLeft).toBe(1386);
});

it("limits offline storage and debits each field unlock exactly once", () => {
  const start = newGarden(0);
  expect(tend(start, 3, "unlock", 0)).toBe(start);
  expect(tend(start, 3, "carrots", 0)).toBe(start);
  const growth = weather(0, 86_400_000).growth;
  const full = tend(start, 0, "wheat", growth);
  expect(full.coins).toBe(6 * capacity);
  expect(yieldAt(full.plots[0], growth).harvests).toBe(0);
  const unlocked = tend(full, 3, "unlock", growth);
  expect(unlocked.coins).toBe(full.coins - 30);
  expect(tend(unlocked, 3, "unlock", growth)).toBe(unlocked);
  expect(tend(unlocked, 3, "carrots", growth).plots[3]?.crop).toBe("carrots");
});

it("restores valid saves and ignores damaged data", () => {
  const garden = newGarden(1000);
  localStorage.setItem(saveKey, JSON.stringify(garden));
  expect(readGarden()).toEqual(garden);
  localStorage.setItem(saveKey, JSON.stringify({ ...garden, coins: -3 }));
  expect(readGarden()).toBeNull();
  localStorage.setItem(saveKey, "{");
  expect(readGarden()).toBeNull();
});

it("adds cities to old saves without resetting the clock, fields or wallet", () => {
  const data = { ...newGarden(900), coins: 33 };
  const legacy = { ...data, cities: undefined };
  localStorage.setItem(saveKey, JSON.stringify(legacy));
  expect(readGarden()).toEqual(data);
  localStorage.setItem(
    saveKey,
    JSON.stringify({ ...data, cities: [{ level: 42, departed: -10 }] }),
  );
  expect(readGarden()).toEqual(data);
});

it("repairs individual cities without erasing a neighboring dock and voyage", () => {
  const data = newGarden(1000);
  data.cities[1] = { level: 2, departed: 1200 };
  const damaged = [{ level: -1, departed: null }, data.cities[1], { level: 1, departed: -1 }];
  localStorage.setItem(saveKey, JSON.stringify({ ...data, cities: damaged }));
  expect(readGarden()).toEqual(data);
});

it("allows independent voyages, pays only once and unlocks regional upgrades", () => {
  const start = newGarden(0);
  expect(manage(start, 0, "build", 0)).toBe(start);
  const sent = manage(start, 0, "dispatch", 100);
  expect(manage(sent, 0, "dispatch", 120)).toBe(sent);
  expect(manage(sent, 0, "collect", 20099)).toBe(sent);
  expect(route(sent.cities[0], 0).remaining).toBe(20);
  const earned = manage(sent, 0, "collect", 86400100);
  expect(earned.coins).toBe(12);
  expect(manage(earned, 0, "collect", 86400100)).toBe(earned);
  const built = manage(earned, 0, "build", 86400100);
  expect(built.coins).toBe(0);
  expect(route(built.cities[0], 0).fare).toBe(24);
  expect(built.cities[1].level).toBe(0);
  expect(built.plots).toEqual(start.plots);
});

it("preserves partial automated trips, caps offline earnings and prevents retroactive upgrades", () => {
  const rich = { ...newGarden(0), coins: 204 };
  const port = manage(manage(rich, 3, "build", 0), 3, "build", 0);
  const sailing = manage(port, 3, "dispatch", 0);
  expect(manage(sailing, 3, "build", 50000)).toBe(sailing);
  const paid = manage(sailing, 3, "collect", 50000);
  expect(paid.coins).toBe(192);
  expect(route(paid.cities[3], 50000).remaining).toBe(10);
  const complete = manage(paid, 3, "build", 50000);
  expect(manage(complete, 3, "build", 50000)).toBe(complete);
  expect(route(complete.cities[3], 86400000).income).toBe(12 * 48);
  const full = manage(complete, 3, "collect", 86400000);
  expect(full.cities[3].departed).toBeNull();
  expect(full.coins).toBe(48 + 12 * 48);
});

function makeFarmView(overrides: Partial<FarmView> = {}): FarmView {
  return {
    night: false,
    tab: "city",
    route: route({ level: 0, departed: null }, 0),
    completed: 0,
    earnings: [0, 0, 0, 0, 0, 0],
    index: 0,
    progress: 0,
    crop: "wheat",
    locked: false,
    harvests: 0,
    ready: 0,
    rain: false,
    weatherSeconds: 18,
    secondsLeft: 45,
    saved: true,
    zoomed: false,
    ...overrides,
  };
}

function makeRichGarden() {
  const base = { ...newGarden(1000), coins: 155 };
  base.plots[3] = { crop: "pumpkins", planted: 50 };
  base.cities[0] = { level: 2, departed: 5000 };
  base.cities[1] = { level: 1, departed: null };
  return base;
}

describe("Pocket Earth portable backup", () => {
  it("round-trips a versioned JSON backup blob and preserves fields and cities", async () => {
    const garden = makeRichGarden();
    const blob = createPocketEarthBackupBlob(garden, 1_700_000_000_000);
    expect(blob.type).toBe("application/json");
    const parsed = await readPocketEarthBackup(blob);
    expect(parsed.format).toBe(POCKET_EARTH_BACKUP_FORMAT);
    expect(parsed.version).toBe(POCKET_EARTH_BACKUP_VERSION);
    expect(parsed.exportedAt).toBe(new Date(1_700_000_000_000).toISOString());
    expect(parsed.garden).toEqual(garden);
  });

  it("rejects malformed JSON, wrong format/version, missing cities, invalid plots, and oversized files", async () => {
    const valid = createPocketEarthBackup(makeRichGarden(), 1000);
    const badInputs = [
      "{",
      "[]",
      "null",
      JSON.stringify({ ...valid, format: "other-game" }),
      JSON.stringify({ ...valid, version: 2 }),
      JSON.stringify({ ...valid, exportedAt: "not-a-date" }),
      JSON.stringify({ ...valid, exportedAt: 123 }),
      JSON.stringify({ ...valid, garden: null }),
      JSON.stringify({ ...valid, garden: { ...valid.garden, epoch: -1 } }),
      JSON.stringify({ ...valid, garden: { ...valid.garden, coins: -10 } }),
      JSON.stringify({ ...valid, garden: { ...valid.garden, coins: 1.5 } }),
      JSON.stringify({ ...valid, garden: { ...valid.garden, plots: valid.garden.plots.slice(1) } }),
      JSON.stringify({
        ...valid,
        garden: {
          ...valid.garden,
          plots: [null, ...valid.garden.plots.slice(1)],
        },
      }),
      JSON.stringify({
        ...valid,
        garden: {
          ...valid.garden,
          plots: [{ crop: "turnips", planted: 0 }, ...valid.garden.plots.slice(1)],
        },
      }),
      JSON.stringify({
        ...valid,
        garden: {
          ...valid.garden,
          plots: [{ crop: "wheat", planted: "bad" }, ...valid.garden.plots.slice(1)],
        },
      }),
      JSON.stringify({ ...valid, garden: { ...valid.garden, cities: undefined } }),
      JSON.stringify({
        ...valid,
        garden: { ...valid.garden, cities: valid.garden.cities.slice(1) },
      }),
      JSON.stringify({
        ...valid,
        garden: {
          ...valid.garden,
          cities: [{ level: 4, departed: null }, ...valid.garden.cities.slice(1)],
        },
      }),
      JSON.stringify({
        ...valid,
        garden: {
          ...valid.garden,
          cities: [{ level: 1, departed: -5 }, ...valid.garden.cities.slice(1)],
        },
      }),
    ];

    for (const input of badInputs) {
      expect(() => parsePocketEarthBackup(input)).toThrow(/valid Pocket Earth backup/);
    }

    const huge = new Blob(["x".repeat(1024 * 1024 + 1)], { type: "application/json" });
    await expect(readPocketEarthBackup(huge)).rejects.toBeInstanceOf(PocketEarthBackupLimitError);
  });

  it("summarizes coins, fields, crops, ready harvests, upgrades, and sailing ferries", () => {
    const garden = makeRichGarden();
    const summary = summarizeGarden(garden, 1000 + 120_000);
    expect(summary).toEqual({
      coins: 155,
      unlockedFields: 4,
      totalFields: 6,
      plantedCrops: 3,
      readyFields: 2,
      upgradesBuilt: 3,
      totalUpgrades: 18,
      sailingFerries: 1,
    });
  });

  it("coordinates restore and gameplay writes with locks across two tabs", async () => {
    let raw: string | null = JSON.stringify(newGarden(1000));
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: (key, value) => {
        if (key === saveKey) raw = value;
      },
    };
    const queue: Array<() => void> = [];
    const locks: LockManagerLike = {
      request: (_name, fn) =>
        new Promise((resolve, reject) => {
          queue.push(() => {
            Promise.resolve().then(fn).then(resolve, reject);
          });
        }),
    };

    const restored = makeRichGarden();
    const staleLocal = newGarden(1000);

    const restoreTask = persistGarden(() => restored, staleLocal, {
      storage,
      locks,
      applyWhenUnsaved: false,
    });
    const tabBWrite = persistGarden(
      (current) => ({ ...current, coins: current.coins + 25 }),
      staleLocal,
      {
        storage,
        locks,
        applyWhenUnsaved: true,
      },
    );

    while (queue.length > 0) {
      queue.shift()!();
      await Promise.resolve();
      await Promise.resolve();
    }

    const [restoreResult, tabBResult] = await Promise.all([restoreTask, tabBWrite]);
    expect(restoreResult.saved).toBe(true);
    expect(restoreResult.garden.coins).toBe(155);
    expect(tabBResult.saved).toBe(true);
    expect(tabBResult.garden.coins).toBe(180);
    expect(JSON.parse(raw!).coins).toBe(180);
  });

  it("leaves the current save intact and reports unavailable storage when persist fails on restore", async () => {
    const existing = { ...newGarden(1000), coins: 42 };
    const raw = JSON.stringify(existing);
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    const result = await persistGarden(() => makeRichGarden(), existing, {
      storage,
      locks: null,
      applyWhenUnsaved: false,
    });
    expect(result).toEqual({
      saved: false,
      storageError: true,
      garden: existing,
      raw,
      changed: false,
    });
    expect(JSON.parse(raw)).toEqual(existing);
  });

  it("clamps collected crop and ferry income to Number.MAX_SAFE_INTEGER so saves stay readable", () => {
    const rich = { ...newGarden(0), coins: Number.MAX_SAFE_INTEGER };
    rich.cities[0] = { level: 0, departed: 0 };
    const afterCrop = tend(rich, 0, "wheat", weather(0, 86_400_000).growth);
    const afterFerry = manage(rich, 0, "collect", 86_400_000);
    expect(afterCrop.coins).toBe(Number.MAX_SAFE_INTEGER);
    expect(afterFerry.coins).toBe(Number.MAX_SAFE_INTEGER);

    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? JSON.stringify(afterCrop) : null),
      setItem: () => {},
    };
    expect(readGardenFrom(storage)?.coins).toBe(Number.MAX_SAFE_INTEGER);
    const roundTripped = parsePocketEarthBackup(
      JSON.stringify(createPocketEarthBackup(afterFerry)),
    );
    expect(roundTripped.garden.coins).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("reconciles external save changes inside the lock even when a prior write failed", async () => {
    const initial = { ...newGarden(1000), coins: 10 };
    const initialRaw = JSON.stringify(initial);
    const restored = makeRichGarden();
    let raw = initialRaw;
    let failWrites = true;
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: (key, value) => {
        if (failWrites) throw new Error("QuotaExceededError");
        if (key === saveKey) raw = value;
      },
    };

    // Tab A fails a gameplay write -> saved becomes false, lastRaw stays initialRaw.
    const failedWrite = await persistGarden(
      (current) => ({ ...current, coins: current.coins + 5 }),
      initial,
      {
        storage,
        locks: null,
        readFromStorage: true,
        expectedRaw: initialRaw,
        applyWhenUnsaved: true,
      },
    );
    expect(failedWrite.saved).toBe(false);
    expect(failedWrite.raw).toBe(initialRaw);

    // Tab B restores a newer backup while Tab A is unsaved.
    failWrites = false;
    raw = JSON.stringify(restored);

    // Tab A writes again with readFromStorage: false, passing its stale expectedRaw.
    const recoveredWrite = await persistGarden(
      (current) => ({ ...current, coins: current.coins + 20 }),
      failedWrite.garden,
      {
        storage,
        locks: null,
        readFromStorage: false,
        expectedRaw: failedWrite.raw,
        applyWhenUnsaved: true,
      },
    );
    expect(recoveredWrite.saved).toBe(true);
    expect(recoveredWrite.garden.coins).toBe(restored.coins + 20);
    expect(JSON.parse(raw).coins).toBe(restored.coins + 20);
  });

  it("reports no-op saved=false and storageError=false when storage is empty or unreadable", async () => {
    const fallback = newGarden(1000);
    const emptyStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {},
    };
    const noOpEmpty = await persistGarden((current) => current, fallback, {
      storage: emptyStorage,
      locks: null,
      readFromStorage: true,
      expectedRaw: null,
    });
    expect(noOpEmpty).toEqual({
      saved: false,
      storageError: false,
      changed: false,
      garden: fallback,
      raw: null,
    });

    const brokenStorage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
    };
    const noOpBroken = await persistGarden((current) => current, fallback, {
      storage: brokenStorage,
      locks: null,
      readFromStorage: true,
      expectedRaw: null,
    });
    expect(noOpBroken).toEqual({
      saved: false,
      storageError: true,
      changed: false,
      garden: fallback,
      raw: null,
    });
  });

  it("aborts restore with conflict when storage changed after preview", async () => {
    const previewed = { ...newGarden(1000), coins: 12 };
    const previewedRaw = JSON.stringify(previewed);
    const newer = { ...newGarden(1000), coins: 88 };
    let raw = JSON.stringify(newer);
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: (key, value) => {
        if (key === saveKey) raw = value;
      },
    };
    const result = await persistGarden(() => makeRichGarden(), previewed, {
      storage,
      locks: null,
      applyWhenUnsaved: false,
      expectedRaw: previewedRaw,
      requireExpectedRaw: true,
    });
    expect(result.conflict).toBe(true);
    expect(result.changed).toBe(false);
    expect(result.garden.coins).toBe(88);
    expect(JSON.parse(raw).coins).toBe(88);
  });

  it("preserves unsaved gameplay in memory when a restore fails against the unchanged stored revision", async () => {
    const initial = { ...newGarden(1000), coins: 10 };
    const raw = JSON.stringify(initial);
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };

    // Start from saved garden, then make a gameplay change while setItem fails.
    const failedGameplay = await persistGarden(
      (current) => ({ ...current, coins: current.coins + 5 }),
      initial,
      {
        storage,
        locks: null,
        readFromStorage: true,
        expectedRaw: raw,
        applyWhenUnsaved: true,
      },
    );
    expect(failedGameplay.saved).toBe(false);
    expect(failedGameplay.storageError).toBe(true);
    expect(failedGameplay.garden.coins).toBe(15);
    expect(failedGameplay.raw).toBe(raw);

    // Attempt a restore while writes still fail (matching farm.ts passing readFromStorage: false).
    const failedRestore = await persistGarden(() => makeRichGarden(), failedGameplay.garden, {
      storage,
      locks: null,
      readFromStorage: false,
      expectedRaw: failedGameplay.raw,
      requireExpectedRaw: true,
      applyWhenUnsaved: false,
    });
    expect(failedRestore).toEqual({
      saved: false,
      storageError: true,
      changed: false,
      garden: failedGameplay.garden,
      raw,
    });
    expect(failedRestore.garden.coins).toBe(15);
    expect(JSON.parse(raw).coins).toBe(10);

    // Same invariant holds for an unguarded failed restore against the unchanged revision.
    const unguardedRestore = await persistGarden(() => makeRichGarden(), failedGameplay.garden, {
      storage,
      locks: null,
      readFromStorage: false,
      expectedRaw: failedGameplay.raw,
      applyWhenUnsaved: false,
    });
    expect(unguardedRestore.garden.coins).toBe(15);
    expect(unguardedRestore.raw).toBe(raw);
  });

  it("stops a guarded restore before writing if storage cannot be read", async () => {
    const fallback = { ...newGarden(1000), coins: 15 };
    const expectedRaw = JSON.stringify({ ...newGarden(1000), coins: 10 });
    const setItem = vi.fn();
    const unreadableStorage: StorageLike = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem,
    };

    const result = await persistGarden(() => makeRichGarden(), fallback, {
      storage: unreadableStorage,
      locks: null,
      readFromStorage: false,
      expectedRaw,
      requireExpectedRaw: true,
      applyWhenUnsaved: false,
    });
    expect(result).toEqual({
      saved: false,
      storageError: true,
      changed: false,
      garden: fallback,
      raw: expectedRaw,
    });
    expect(setItem).not.toHaveBeenCalled();

    const nullStorageResult = await persistGarden(() => makeRichGarden(), fallback, {
      storage: null,
      locks: null,
      readFromStorage: false,
      expectedRaw,
      requireExpectedRaw: true,
      applyWhenUnsaved: false,
    });
    expect(nullStorageResult).toEqual({
      saved: false,
      storageError: true,
      changed: false,
      garden: fallback,
      raw: expectedRaw,
    });
  });

  it("requires re-confirmation when live unsaved gameplay changes with the same stored raw value", async () => {
    const stored = { ...newGarden(1000), coins: 10 };
    const storedRaw = JSON.stringify(stored);
    const liveUpdated = { ...newGarden(1000), coins: 45 };
    const incoming = makeRichGarden();
    let raw = storedRaw;
    const setItem = vi.fn((key: string, value: string) => {
      if (key === saveKey) raw = value;
    });
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem,
    };

    // Stored raw is still storedRaw, but live garden moved from 10 coins to 45 coins while unsaved.
    const conflictResult = await persistGarden(() => incoming, liveUpdated, {
      storage,
      locks: null,
      readFromStorage: false,
      expectedRaw: storedRaw,
      expectedGarden: serializeGarden(stored),
      requireExpectedRaw: true,
      applyWhenUnsaved: false,
    });
    expect(conflictResult).toEqual({
      saved: false,
      storageError: false,
      conflict: true,
      changed: false,
      garden: liveUpdated,
      raw: storedRaw,
    });
    expect(setItem).not.toHaveBeenCalled();
    expect(JSON.parse(raw).coins).toBe(10);

    // Re-confirming with the updated live garden expectation succeeds and writes the backup.
    const confirmedResult = await persistGarden(() => incoming, liveUpdated, {
      storage,
      locks: null,
      readFromStorage: false,
      expectedRaw: conflictResult.raw,
      expectedGarden: serializeGarden(conflictResult.garden),
      requireExpectedRaw: true,
      applyWhenUnsaved: false,
    });
    expect(confirmedResult.saved).toBe(true);
    expect(confirmedResult.changed).toBe(true);
    expect(JSON.parse(raw).coins).toBe(incoming.coins);
  });

  it("refreshes the open restore confirmation and requires re-confirmation when live garden changes without changing raw", async () => {
    const initial = { ...newGarden(1000), coins: 12 };
    const sameRaw = JSON.stringify(initial);
    const liveChanged = { ...newGarden(1000), coins: 45 };
    const incoming = makeRichGarden();
    const exportGarden = vi
      .fn()
      .mockResolvedValueOnce({ garden: initial, raw: sameRaw })
      .mockResolvedValueOnce({ garden: liveChanged, raw: sameRaw });
    const restoreGarden = vi.fn().mockResolvedValue({
      saved: true,
      storageError: false,
      garden: incoming,
      raw: JSON.stringify(incoming),
    });

    const { rerender } = render(
      <FarmPanel
        info={makeFarmView({ saved: false, storageError: true, saveVersion: 1 })}
        coins={initial.coins}
        action={() => {}}
        exportGarden={exportGarden}
        restoreGarden={restoreGarden}
      />,
    );

    const input = screen.getByLabelText("Pocket Earth backup file") as HTMLInputElement;
    const goodJson = JSON.stringify(createPocketEarthBackup(incoming, 1_700_000_000_000));
    const goodFile = new File([goodJson], "backup.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [goodFile] } });

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Current save (replaced) · 12 coins");

    // Live gameplay updates the garden while saving is unavailable (raw stays sameRaw).
    rerender(
      <FarmPanel
        info={makeFarmView({ saved: false, storageError: true, saveVersion: 2 })}
        coins={liveChanged.coins}
        action={() => {}}
        exportGarden={exportGarden}
        restoreGarden={restoreGarden}
      />,
    );

    await waitFor(() => {
      const refreshed = screen.getByRole("alertdialog");
      expect(refreshed.textContent).toContain("Current save (replaced) · 45 coins");
      expect(refreshed.textContent).toContain(
        "Your current save changed while this confirmation was open",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Restore backup" }));
    await waitFor(() => {
      expect(restoreGarden).toHaveBeenCalledWith(incoming, {
        expectedRaw: sameRaw,
        expectedGarden: serializeGarden(liveChanged),
      });
    });
  });

  it("falls back when Web Locks are unavailable or reject", async () => {
    let raw: string | null = JSON.stringify(newGarden(1000));
    const storage: StorageLike = {
      getItem: (key) => (key === saveKey ? raw : null),
      setItem: (key, value) => {
        if (key === saveKey) raw = value;
      },
    };
    const restored = makeRichGarden();
    const res1 = await persistGarden(() => restored, newGarden(1000), {
      storage,
      locks: null,
      applyWhenUnsaved: false,
    });
    expect(res1.saved).toBe(true);
    expect(JSON.parse(raw!).coins).toBe(155);

    const rejectingLocks: LockManagerLike = {
      request: () => Promise.reject(new Error("SecurityError")),
    };
    const res2 = await persistGarden(
      (current) => ({ ...current, coins: current.coins + 10 }),
      restored,
      { storage, locks: rejectingLocks, applyWhenUnsaved: false },
    );
    expect(res2.saved).toBe(true);
    expect(JSON.parse(raw!).coins).toBe(165);
  });

  it("validates before confirming, handles cancel/conflict/unavailable storage, and exports asynchronously in FarmPanel", async () => {
    const current = { ...newGarden(1000), coins: 12 };
    const currentRaw = JSON.stringify(current);
    const updated = { ...newGarden(1000), coins: 77 };
    const updatedRaw = JSON.stringify(updated);
    const incoming = makeRichGarden();
    const incomingRaw = JSON.stringify(incoming);
    const restoreGarden = vi.fn().mockResolvedValue({
      saved: true,
      storageError: false,
      garden: incoming,
      raw: incomingRaw,
    });
    const exportGarden = vi.fn().mockResolvedValue({ garden: current, raw: currentRaw });

    const createObjectURL = vi.fn(() => "blob:mock-pocket-earth");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    let downloadedName = "";
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloadedName = this.download;
    });

    render(
      <FarmPanel
        info={makeFarmView({ saved: false, storageError: false })}
        coins={current.coins}
        action={() => {}}
        exportGarden={exportGarden}
        restoreGarden={restoreGarden}
      />,
    );

    expect(screen.getByText(/Save not found in storage/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Export save/ }));
    await waitFor(() => {
      expect(exportGarden).toHaveBeenCalledTimes(1);
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(downloadedName).toBe(POCKET_EARTH_BACKUP_FILENAME);
      expect(screen.getByRole("status").textContent).toContain("Backup downloaded.");
    });

    const input = screen.getByLabelText("Pocket Earth backup file") as HTMLInputElement;

    // Invalid file
    const badFile = new File(["{not json"], "bad.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [badFile] } });
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "This file isn't a valid Pocket Earth backup. Your current save is unchanged.",
      );
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(restoreGarden).not.toHaveBeenCalled();

    // Valid file -> Cancel (no false storage-unavailable warning when storageError is false)
    const goodJson = JSON.stringify(createPocketEarthBackup(incoming, 1_700_000_000_000));
    const goodFile = new File([goodJson], "backup.json", { type: "application/json" });
    fireEvent.change(input, { target: { files: [goodFile] } });
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Backup to restore · 155 coins");
    expect(dialog.textContent).toContain("Current save (replaced) · 12 coins");
    expect(dialog.textContent).toContain("4/6 fields");
    expect(dialog.textContent).toContain("3/18 upgrades");
    expect(dialog.textContent).not.toContain("Browser storage is currently unavailable");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(restoreGarden).not.toHaveBeenCalled();

    // Conflict when storage changes before commit -> dialog stays open with updated summary
    restoreGarden.mockResolvedValueOnce({
      saved: true,
      storageError: false,
      conflict: true,
      garden: updated,
      raw: updatedRaw,
    });
    fireEvent.change(input, { target: { files: [goodFile] } });
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Restore backup" }));
    await waitFor(() => {
      const updatedDialog = screen.getByRole("alertdialog");
      expect(updatedDialog.textContent).toContain("Current save (replaced) · 77 coins");
      expect(updatedDialog.textContent).toContain(
        "saved game changed before this restore finished",
      );
    });

    // Re-confirming sends the refreshed expectedRaw and expectedGarden
    fireEvent.click(screen.getByRole("button", { name: "Restore backup" }));
    await waitFor(() => {
      expect(restoreGarden).toHaveBeenLastCalledWith(incoming, {
        expectedRaw: updatedRaw,
        expectedGarden: serializeGarden(updated),
      });
      expect(screen.getByRole("status").textContent).toContain("Backup restored.");
    });

    // Storage unavailable on restore
    restoreGarden.mockResolvedValueOnce({
      saved: false,
      storageError: true,
      garden: current,
      raw: currentRaw,
    });
    fireEvent.change(input, { target: { files: [goodFile] } });
    await screen.findByRole("alertdialog");
    fireEvent.click(screen.getByRole("button", { name: "Restore backup" }));
    await waitFor(() => {
      expect(screen.getByRole("alert").textContent).toContain(
        "Storage unavailable · Couldn't save the restored backup. Your current save is unchanged.",
      );
    });
  });
});
