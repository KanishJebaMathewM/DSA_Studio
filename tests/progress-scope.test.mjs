/**
 * Identity-Scoped Progress Store Tests
 *
 * Verifies guest/account localStorage key isolation, asynchronous pending-write
 * isolation across deferred Web Locks and pagehide, cross-tab storage event
 * filtering, rapid identity switches, legacy normalization, and failed writes.
 *
 * Run with: node --experimental-strip-types tests/progress-scope.test.mjs
 */

import assert from "node:assert/strict";

const GUEST_KEY = "dsa-sheet-progress-v1";
let data = {};
let quotaExceeded = false;
let lockRequests = [];
let pagehideHandlers = [];
const eventTarget = new EventTarget();

globalThis.localStorage = {
  getItem: (k) => data[k] ?? null,
  setItem: (k, v) => {
    if (quotaExceeded) throw new Error("QuotaExceededError");
    data[k] = String(v);
  },
  removeItem: (k) => {
    delete data[k];
  },
  clear: () => {
    data = {};
  },
};

globalThis.window = {
  localStorage: globalThis.localStorage,
  addEventListener: (type, fn) => {
    if (type === "pagehide") pagehideHandlers.push(fn);
    eventTarget.addEventListener(type, fn);
  },
  removeEventListener: (type, fn) => {
    if (type === "pagehide") pagehideHandlers = pagehideHandlers.filter((h) => h !== fn);
    eventTarget.removeEventListener(type, fn);
  },
  dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget),
};

const locks = {
  request: (name, fn) =>
    new Promise((resolve) => {
      lockRequests.push({ name, run: () => resolve(fn()) });
    }),
};

const grantAllLocks = () => {
  while (lockRequests.length) {
    lockRequests.shift().run();
  }
};

const setLocks = (value) =>
  Object.defineProperty(globalThis, "navigator", { value: { locks: value }, configurable: true });

let instanceCounter = 0;
const loadStore = () => import(`../src/lib/progress-store.ts?scope=${++instanceCounter}`);
const readRaw = (key) => JSON.parse(data[key] ?? "{}");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  data = {};
  quotaExceeded = false;
  lockRequests = [];
  pagehideHandlers = [];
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

console.log("\n🔐 DSA Studio — Progress Scope & Isolation Tests\n");

await test("guest, Account A, and Account B maintain independent progress, fields, and schedules", async () => {
  const store = await loadStore();
  const day = new Date(2026, 9, 10, 12, 0);

  // Guest progress under original key
  store.setProgressScope(null);
  assert.equal(store.getActiveStorageKey(), GUEST_KEY);
  store.progressRepo.toggleCompleted("two-sum");
  store.progressRepo.toggleBookmarked("two-sum");
  store.progressRepo.setNotes("two-sum", "guest note");
  store.progressRepo.reviewProblem("two-sum", "got_it", day);

  // Guest -> Account A starts isolated
  store.setProgressScope("user-a");
  assert.equal(store.getActiveStorageKey(), `${GUEST_KEY}:user:user-a`);
  assert.equal(store.getEntry("two-sum").completed, false);
  assert.equal(store.getEntry("two-sum").notes, "");
  assert.equal(store.getEntry("two-sum").revisionSchedule, null);

  store.progressRepo.setNotes("two-sum", "user A note");
  store.progressRepo.reviewProblem("two-sum", "hard", day);

  // Account A -> Account B has no leakage
  store.setProgressScope("user-b");
  assert.equal(store.getActiveStorageKey(), `${GUEST_KEY}:user:user-b`);
  assert.equal(store.getEntry("two-sum").notes, "");
  assert.equal(store.getEntry("two-sum").revisionSchedule, null);
  store.progressRepo.toggleNeedsRevision("binary-search");

  // Account B -> Account A restores Account A's progress and schedule
  store.setProgressScope("user-a");
  const entryA = store.getEntry("two-sum");
  assert.equal(entryA.notes, "user A note");
  assert.equal(entryA.completed, false);
  assert.equal(entryA.revisionSchedule?.dueDate, "2026-10-11");
  assert.equal(store.getEntry("binary-search").needsRevision, false);

  // Account A -> Guest restores guest progress
  store.setProgressScope(null);
  const guestEntry = store.getEntry("two-sum");
  assert.equal(guestEntry.completed, true);
  assert.equal(guestEntry.bookmarked, true);
  assert.equal(guestEntry.notes, "guest note");
  assert.equal(guestEntry.revisionSchedule?.dueDate, "2026-10-12");

  // Verify underlying storage keys
  assert.equal(readRaw(GUEST_KEY)["two-sum"].notes, "guest note");
  assert.equal(readRaw(`${GUEST_KEY}:user:user-a`)["two-sum"].notes, "user A note");
  assert.equal(readRaw(`${GUEST_KEY}:user:user-b`)["binary-search"].needsRevision, true);
});

await test("deferred Web Lock callbacks retain original target key after identity switch", async () => {
  setLocks(locks);
  const store = await loadStore();

  store.setProgressScope("user-a");
  store.progressRepo.setNotes("prob-1", "pending from A");
  assert.equal(lockRequests.length, 1);
  assert.equal(lockRequests[0].name, `${GUEST_KEY}:user:user-a`);

  // Switch to Account B BEFORE Account A's Web Lock is granted
  store.setProgressScope("user-b");
  assert.equal(store.getEntry("prob-1").notes, "");
  store.progressRepo.setNotes("prob-1", "from B");
  assert.equal(lockRequests.length, 2);
  assert.equal(lockRequests[1].name, `${GUEST_KEY}:user:user-b`);

  // Grant locks now: A's write must land in A's key, B's write in B's key
  grantAllLocks();
  assert.equal(readRaw(`${GUEST_KEY}:user:user-a`)["prob-1"].notes, "pending from A");
  assert.equal(readRaw(`${GUEST_KEY}:user:user-b`)["prob-1"].notes, "from B");
  assert.equal(data[GUEST_KEY], undefined);
});

await test("rapid consecutive identity changes and pagehide flush each scope to its own key", async () => {
  setLocks(locks);
  const store = await loadStore();

  store.setProgressScope(null);
  store.progressRepo.toggleCompleted("g-1");

  store.setProgressScope("user-a");
  store.progressRepo.toggleBookmarked("a-1");

  store.setProgressScope("user-b");
  store.progressRepo.setNotes("b-1", "note b");

  store.setProgressScope(null);
  assert.equal(store.getEntry("g-1").completed, true);
  assert.equal(store.getEntry("a-1").bookmarked, false);
  assert.equal(store.getEntry("b-1").notes, "");

  // Simulate pagehide before any Web Lock is granted
  pagehideHandlers.forEach((fn) => fn());

  assert.equal(readRaw(GUEST_KEY)["g-1"].completed, true);
  assert.equal(readRaw(`${GUEST_KEY}:user:user-a`)["a-1"].bookmarked, true);
  assert.equal(readRaw(`${GUEST_KEY}:user:user-b`)["b-1"].notes, "note b");
});

await test("switching scopes after another tab writes to localStorage loads the new scope's data", async () => {
  const store = await loadStore();
  store.setProgressScope("user-a");
  assert.equal(store.getEntry("p1").notes, "");

  // Another tab writes to user-b while user-a is active
  data[`${GUEST_KEY}:user:user-b`] = JSON.stringify({ p1: { notes: "remote B" } });
  assert.equal(store.getEntry("p1").notes, "");

  // Switching to user-b reads remote B cleanly
  store.setProgressScope("user-b");
  assert.equal(store.getEntry("p1").notes, "remote B");
});

await test("legacy guest records and malformed schedules normalize safely per scope", async () => {
  data[GUEST_KEY] = JSON.stringify({
    "legacy-1": { completed: true, needsRevision: true },
    "bad-sched": {
      needsRevision: true,
      revisionSchedule: {
        dueDate: "2026-02-30",
        intervalDays: -1,
        repetitions: 0,
        lastRating: "hard",
      },
    },
  });

  const store = await loadStore();
  store.setProgressScope(null);
  assert.equal(store.getEntry("legacy-1").revisionSchedule, null);
  assert.equal(store.isProblemDueToday("legacy-1", new Date(2026, 9, 10)), true);
  assert.equal(store.getEntry("bad-sched").revisionSchedule, null);
  assert.equal(store.isProblemDueToday("bad-sched", new Date(2026, 9, 10)), true);
});

await test("failed storage writes keep edits scoped and do not destroy existing data", async () => {
  data[GUEST_KEY] = JSON.stringify({ existing: { completed: true, notes: "safe" } });
  setLocks(locks);
  const store = await loadStore();

  store.setProgressScope("user-a");
  quotaExceeded = true;
  store.progressRepo.setNotes("p1", "unsaved A");
  grantAllLocks();

  // Switch to guest: guest data is untouched and user-a pending edit did not leak
  store.setProgressScope(null);
  assert.equal(store.getEntry("existing").notes, "safe");
  assert.equal(store.getEntry("p1").notes, "");

  // Switch back to user-a and retry when storage recovers
  store.setProgressScope("user-a");
  assert.equal(store.getEntry("p1").notes, "unsaved A");
  quotaExceeded = false;
  store.progressRepo.toggleCompleted("p2");
  grantAllLocks();

  assert.equal(readRaw(`${GUEST_KEY}:user:user-a`)["p1"].notes, "unsaved A");
  assert.equal(readRaw(`${GUEST_KEY}:user:user-a`)["p2"].completed, true);
  assert.equal(readRaw(GUEST_KEY)["existing"].notes, "safe");
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
