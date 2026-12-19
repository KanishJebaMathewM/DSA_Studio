/**
 * Progress Store + Revision Scheduler Integration Tests
 *
 * Exercises src/lib/progress-store.ts reviewProblem(), isProblemDueToday(),
 * legacy normalization, manual toggleNeedsRevision() compatibility, and
 * concurrent cross-tab updates using mocked localStorage and Web Locks.
 *
 * Run with: node --experimental-strip-types tests/revision-progress-store.test.mjs
 */

import assert from "node:assert/strict";

const KEY = "dsa-sheet-progress-v1";
let data = {};
let queue = [];

globalThis.localStorage = {
  getItem: (k) => data[k] ?? null,
  setItem: (k, v) => {
    data[k] = String(v);
  },
  removeItem: (k) => {
    delete data[k];
  },
  clear: () => {
    data = {};
  },
};

const eventTarget = new EventTarget();
globalThis.window = {
  localStorage: globalThis.localStorage,
  addEventListener: eventTarget.addEventListener.bind(eventTarget),
  removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
  dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
};

const locks = {
  request: (_name, fn) =>
    new Promise((resolve) => {
      queue.push(() => resolve(fn()));
    }),
};

const grantAll = () => {
  while (queue.length) queue.shift()();
};

const setLocks = (value) =>
  Object.defineProperty(globalThis, "navigator", { value: { locks: value }, configurable: true });

let tabCounter = 0;
const openTab = () => import(`../src/lib/progress-store.ts?revtab=${++tabCounter}`);
const saved = () => JSON.parse(data[KEY] ?? "{}");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  data = {};
  queue = [];
  setLocks(undefined);
  try {
    await fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}\n     ${err.message}`);
    failed++;
  }
}

console.log("\n🗂️  DSA Studio — Progress Store Revision Integration Tests\n");

await test("normalization: legacy and malformed revisionSchedule values normalize safely", async () => {
  data[KEY] = JSON.stringify({
    "legacy-rev": {
      completed: true,
      needsRevision: true,
      completedAt: "2026-10-01T10:00:00Z",
    },
    "corrupt-sched": {
      completed: false,
      needsRevision: true,
      revisionSchedule: ["not-an-object"],
    },
    "invalid-obj-sched": {
      completed: false,
      needsRevision: true,
      revisionSchedule: {
        dueDate: "2026-02-30",
        intervalDays: -2,
        repetitions: 1,
        lastRating: "hard",
      },
    },
  });

  const store = await openTab();
  const legacy = store.getEntry("legacy-rev");
  assert.equal(legacy.revisionSchedule, null);
  assert.equal(legacy.completed, true);
  assert.equal(store.isProblemDueToday("legacy-rev", new Date(2026, 9, 10, 12, 0)), true);

  const corrupt = store.getEntry("corrupt-sched");
  assert.equal(corrupt.revisionSchedule, null);

  const invalidObj = store.getEntry("invalid-obj-sched");
  assert.equal(invalidObj.revisionSchedule, null);
  assert.equal(store.isProblemDueToday("invalid-obj-sched", new Date(2026, 9, 10, 12, 0)), true);
});

await test("reviewProblem records again, hard, and got_it without clobbering other fields", async () => {
  data[KEY] = JSON.stringify({
    "two-sum": {
      completed: true,
      completedAt: "2026-10-01T09:00:00Z",
      needsRevision: true,
      bookmarked: true,
      notes: "Use hash map",
      lastRevisedAt: null,
    },
  });

  const store = await openTab();
  const day1 = new Date(2026, 9, 10, 14, 0, 0);

  // 1. Got it -> 2 days
  store.progressRepo.reviewProblem("two-sum", "got_it", day1);
  let entry = store.getEntry("two-sum");
  assert.equal(entry.needsRevision, true);
  assert.equal(entry.lastRevisedAt, day1.toISOString());
  assert.deepEqual(entry.revisionSchedule, {
    dueDate: "2026-10-12",
    intervalDays: 2,
    repetitions: 1,
    lastRating: "got_it",
  });
  assert.equal(entry.completed, true);
  assert.equal(entry.completedAt, "2026-10-01T09:00:00Z");
  assert.equal(entry.bookmarked, true);
  assert.equal(entry.notes, "Use hash map");
  assert.equal(store.isProblemDueToday("two-sum", day1), false);

  // 2. Again on due day -> resets repetitions, stays due today
  const day3 = new Date(2026, 9, 12, 10, 0, 0);
  store.progressRepo.reviewProblem("two-sum", "again", day3);
  entry = store.getEntry("two-sum");
  assert.deepEqual(entry.revisionSchedule, {
    dueDate: "2026-10-12",
    intervalDays: 0,
    repetitions: 0,
    lastRating: "again",
  });
  assert.equal(store.isProblemDueToday("two-sum", day3), true);

  // 3. Hard -> 1 day interval
  store.progressRepo.reviewProblem("two-sum", "hard", day3);
  entry = store.getEntry("two-sum");
  assert.deepEqual(entry.revisionSchedule, {
    dueDate: "2026-10-13",
    intervalDays: 1,
    repetitions: 1,
    lastRating: "hard",
  });
  assert.equal(entry.notes, "Use hash map");
  assert.equal(entry.bookmarked, true);
});

await test("manual toggleNeedsRevision remains compatible with scheduled entries", async () => {
  const store = await openTab();
  const now = new Date(2026, 9, 10, 12, 0);

  store.progressRepo.reviewProblem("prob-1", "got_it", now);
  assert.equal(store.isProblemDueToday("prob-1", now), false);

  // Unflagging removes from revision and clears schedule
  store.progressRepo.toggleNeedsRevision("prob-1");
  let entry = store.getEntry("prob-1");
  assert.equal(entry.needsRevision, false);
  assert.equal(entry.revisionSchedule, null);
  assert.equal(store.isProblemDueToday("prob-1", now), false);

  // Re-flagging makes it due immediately
  store.progressRepo.toggleNeedsRevision("prob-1");
  entry = store.getEntry("prob-1");
  assert.equal(entry.needsRevision, true);
  assert.equal(entry.revisionSchedule, null);
  assert.equal(store.isProblemDueToday("prob-1", now), true);
});

await test("concurrent cross-tab reviewProblem and setNotes preserve both updates", async () => {
  setLocks(locks);
  const [tabA, tabB] = [await openTab(), await openTab()];
  const now = new Date(2026, 9, 10, 15, 0);

  tabA.progressRepo.setNotes("prob-x", "Key insight: monotonic stack");
  tabB.progressRepo.reviewProblem("prob-x", "got_it", now);
  grantAll();

  const persisted = saved()["prob-x"];
  assert.equal(persisted.notes, "Key insight: monotonic stack");
  assert.equal(persisted.needsRevision, true);
  assert.equal(persisted.revisionSchedule.dueDate, "2026-10-12");
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
