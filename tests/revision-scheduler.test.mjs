/**
 * Unit tests for src/lib/revision-scheduler.ts
 *
 * Interval policy under test:
 * - "again": 0 days (due today), repetitions reset to 0.
 * - "hard": 1 day on first/reset review, then max(prev + 1, round(prev * 1.25)).
 * - "got_it": 2 days (rep 1), 6 days (rep 2), then max(prev + 1, round(prev * 2)).
 *
 * Run with: node --experimental-strip-types tests/revision-scheduler.test.mjs
 */

import assert from "node:assert/strict";
import {
  toLocalDateKey,
  addLocalDays,
  computeNextSchedule,
  isDueToday,
} from "../src/lib/revision-scheduler.ts";

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${name}`);
    console.error(`     ${err.message}`);
    failed++;
  }
}

console.log("\n📅 DSA Studio — Revision Scheduler Tests\n");

test("toLocalDateKey formats local calendar date without UTC drift", () => {
  const lateNight = new Date(2026, 2, 14, 23, 59, 59, 999);
  const earlyMorning = new Date(2026, 2, 15, 0, 0, 0, 0);
  assert.equal(toLocalDateKey(lateNight), "2026-03-14");
  assert.equal(toLocalDateKey(earlyMorning), "2026-03-15");
});

test("addLocalDays handles month, leap-year, and year boundaries", () => {
  assert.equal(addLocalDays("2026-01-31", 1), "2026-02-01");
  assert.equal(addLocalDays("2026-02-28", 1), "2026-03-01"); // non-leap year
  assert.equal(addLocalDays("2024-02-28", 1), "2024-02-29"); // leap year
  assert.equal(addLocalDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addLocalDays("2026-03-01", -1), "2026-02-28");
});

test("addLocalDays stays exact across DST spring-forward and fall-back dates", () => {
  // US DST 2026: spring-forward 2026-03-08 (23h day), fall-back 2026-11-01 (25h day).
  assert.equal(addLocalDays("2026-03-07", 1), "2026-03-08");
  assert.equal(addLocalDays("2026-03-08", 1), "2026-03-09");
  assert.equal(addLocalDays("2026-03-07", 7), "2026-03-14");

  assert.equal(addLocalDays("2026-10-31", 1), "2026-11-01");
  assert.equal(addLocalDays("2026-11-01", 1), "2026-11-02");
  assert.equal(addLocalDays("2026-10-31", 7), "2026-11-07");
});

test("computeNextSchedule: Again resets repetitions and keeps item due today", () => {
  const now = new Date(2026, 5, 10, 21, 30);
  const previous = {
    dueDate: "2026-06-10",
    intervalDays: 6,
    repetitions: 2,
    lastRating: "got_it",
  };
  const next = computeNextSchedule(previous, "again", now);
  assert.deepEqual(next, {
    dueDate: "2026-06-10",
    intervalDays: 0,
    repetitions: 0,
    lastRating: "again",
  });
});

test("computeNextSchedule: Hard uses short progressive intervals", () => {
  const day1 = new Date(2026, 5, 10, 10, 0);
  const s1 = computeNextSchedule(null, "hard", day1);
  assert.deepEqual(s1, {
    dueDate: "2026-06-11",
    intervalDays: 1,
    repetitions: 1,
    lastRating: "hard",
  });

  const day2 = new Date(2026, 5, 11, 10, 0);
  const s2 = computeNextSchedule(s1, "hard", day2);
  assert.deepEqual(s2, {
    dueDate: "2026-06-13",
    intervalDays: 2,
    repetitions: 2,
    lastRating: "hard",
  });

  const day4 = new Date(2026, 5, 13, 10, 0);
  const s3 = computeNextSchedule(s2, "hard", day4);
  assert.deepEqual(s3, {
    dueDate: "2026-06-16",
    intervalDays: 3,
    repetitions: 3,
    lastRating: "hard",
  });
});

test("computeNextSchedule: Got it uses progressively longer intervals", () => {
  const d0 = new Date(2026, 5, 10, 9, 0);
  const s1 = computeNextSchedule(null, "got_it", d0);
  assert.deepEqual(s1, {
    dueDate: "2026-06-12",
    intervalDays: 2,
    repetitions: 1,
    lastRating: "got_it",
  });

  const d2 = new Date(2026, 5, 12, 9, 0);
  const s2 = computeNextSchedule(s1, "got_it", d2);
  assert.deepEqual(s2, {
    dueDate: "2026-06-18",
    intervalDays: 6,
    repetitions: 2,
    lastRating: "got_it",
  });

  const d8 = new Date(2026, 5, 18, 9, 0);
  const s3 = computeNextSchedule(s2, "got_it", d8);
  assert.deepEqual(s3, {
    dueDate: "2026-06-30",
    intervalDays: 12,
    repetitions: 3,
    lastRating: "got_it",
  });
});

test("computeNextSchedule: repeated same-day reviews are deterministic", () => {
  const now = new Date(2026, 8, 1, 14, 0);
  const first = computeNextSchedule(null, "got_it", now);
  const repeatA = computeNextSchedule(first, "got_it", now);
  const repeatB = computeNextSchedule(first, "got_it", now);
  assert.deepEqual(repeatA, repeatB);
  assert.equal(repeatA.dueDate, "2026-09-07");
  assert.equal(repeatA.intervalDays, 6);
  assert.equal(repeatA.repetitions, 2);

  // Repeating Again on the same day stays at 0 days / 0 reps.
  const again1 = computeNextSchedule(repeatA, "again", now);
  const again2 = computeNextSchedule(again1, "again", now);
  assert.deepEqual(again1, again2);
  assert.equal(again2.dueDate, "2026-09-01");
});

test("computeNextSchedule: sequential Got it -> Got it -> Again -> Again -> Hard progression", () => {
  const now = new Date(2026, 9, 1, 11, 0);

  // 1. Start with no previous schedule and apply Got it
  const step1 = computeNextSchedule(null, "got_it", now);
  assert.deepEqual(step1, {
    dueDate: "2026-10-03",
    intervalDays: 2,
    repetitions: 1,
    lastRating: "got_it",
  });

  // 2. Use resulting schedule and apply Got it again
  const step2 = computeNextSchedule(step1, "got_it", now);
  assert.deepEqual(step2, {
    dueDate: "2026-10-07",
    intervalDays: 6,
    repetitions: 2,
    lastRating: "got_it",
  });

  // 3. Apply Again -> repetitions and interval reset, due today
  const step3 = computeNextSchedule(step2, "again", now);
  assert.deepEqual(step3, {
    dueDate: "2026-10-01",
    intervalDays: 0,
    repetitions: 0,
    lastRating: "again",
  });
  assert.equal(isDueToday({ needsRevision: true, revisionSchedule: step3 }, now), true);

  // 4. Repeated Again remains due today
  const step4 = computeNextSchedule(step3, "again", now);
  assert.deepEqual(step4, step3);
  assert.equal(isDueToday({ needsRevision: true, revisionSchedule: step4 }, now), true);

  // 5. Apply Hard after Again -> restarts progression cleanly
  const step5 = computeNextSchedule(step4, "hard", now);
  assert.deepEqual(step5, {
    dueDate: "2026-10-02",
    intervalDays: 1,
    repetitions: 1,
    lastRating: "hard",
  });

  // 6. Apply Hard again -> continues short progression
  const step6 = computeNextSchedule(step5, "hard", now);
  assert.deepEqual(step6, {
    dueDate: "2026-10-03",
    intervalDays: 2,
    repetitions: 2,
    lastRating: "hard",
  });
});

test("computeNextSchedule: malformed previous schedules fall back safely to baseline", () => {
  const now = new Date(2026, 9, 1, 11, 0);
  const malformedInputs = [
    { dueDate: "2026-10-01", intervalDays: -5, repetitions: 2, lastRating: "got_it" },
    { dueDate: "2026-10-01", intervalDays: 3, repetitions: -1, lastRating: "hard" },
    { dueDate: "2026-10-01", intervalDays: 1.5, repetitions: 1, lastRating: "hard" },
    { dueDate: "2026-10-01", intervalDays: Number.NaN, repetitions: 1, lastRating: "hard" },
    { dueDate: "2026-02-30", intervalDays: 2, repetitions: 1, lastRating: "got_it" },
    { dueDate: "not-a-date", intervalDays: 2, repetitions: 1, lastRating: "got_it" },
    { dueDate: "2026-10-01", intervalDays: 2, repetitions: 1, lastRating: "easy" },
  ];

  for (const bad of malformedInputs) {
    const nextGotIt = computeNextSchedule(bad, "got_it", now);
    assert.deepEqual(nextGotIt, {
      dueDate: "2026-10-03",
      intervalDays: 2,
      repetitions: 1,
      lastRating: "got_it",
    });

    const nextHard = computeNextSchedule(bad, "hard", now);
    assert.deepEqual(nextHard, {
      dueDate: "2026-10-02",
      intervalDays: 1,
      repetitions: 1,
      lastRating: "hard",
    });
  }
});

test("computeNextSchedule: invalid runtime ratings throw RangeError", () => {
  const now = new Date(2026, 9, 1, 11, 0);
  for (const badRating of ["easy", "", null, undefined]) {
    assert.throws(() => computeNextSchedule(null, badRating, now), RangeError);
  }
});

test("isDueToday rejects malformed dueDate keys defensively", () => {
  const now = new Date(2026, 5, 15, 12, 0);
  const malformedDates = ["2026-99-99", "2026-02-30", "invalid", "", "2026/06/01"];

  for (const dueDate of malformedDates) {
    assert.equal(
      isDueToday(
        {
          needsRevision: true,
          revisionSchedule: {
            dueDate,
            intervalDays: 1,
            repetitions: 1,
            lastRating: "hard",
          },
        },
        now,
      ),
      false,
    );
  }
});

test("isDueToday respects local midnight boundary", () => {
  const reviewedLate = new Date(2026, 5, 10, 23, 55);
  const schedule = computeNextSchedule(null, "hard", reviewedLate); // due 2026-06-11
  const entry = { needsRevision: true, revisionSchedule: schedule };

  assert.equal(isDueToday(entry, new Date(2026, 5, 10, 23, 59, 59)), false);
  assert.equal(isDueToday(entry, new Date(2026, 5, 11, 0, 0, 0)), true);
});

test("isDueToday includes overdue items and legacy entries without schedules", () => {
  const now = new Date(2026, 5, 15, 12, 0);
  assert.equal(isDueToday({ needsRevision: true }, now), true);
  assert.equal(isDueToday({ needsRevision: true, revisionSchedule: null }, now), true);
  assert.equal(
    isDueToday(
      {
        needsRevision: true,
        revisionSchedule: {
          dueDate: "2026-06-12",
          intervalDays: 2,
          repetitions: 1,
          lastRating: "got_it",
        },
      },
      now,
    ),
    true,
  );
});

test("isDueToday excludes entries without needsRevision and handles empty queue", () => {
  const now = new Date(2026, 5, 15, 12, 0);
  assert.equal(isDueToday(null, now), false);
  assert.equal(isDueToday(undefined, now), false);
  assert.equal(isDueToday({ needsRevision: false }, now), false);
  assert.equal(
    isDueToday(
      {
        needsRevision: false,
        revisionSchedule: {
          dueDate: "2026-06-01",
          intervalDays: 1,
          repetitions: 1,
          lastRating: "hard",
        },
      },
      now,
    ),
    false,
  );

  const queue = [].filter((entry) => isDueToday(entry, now));
  assert.equal(queue.length, 0);
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
