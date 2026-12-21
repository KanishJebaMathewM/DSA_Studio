import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyUniqueProblemAwards,
  BASE_LEVEL_XP,
  calculateLevelInfo,
  DAY_MS,
  derivePetFromProgress,
  derivePetMood,
  formatLevelHeadline,
  formatXpRemaining,
  getInactiveDays,
  getUnlockedCosmetics,
  HAPPY_WINDOW_MS,
  MISSING_MIN_MS,
  resolveVisibleAccessory,
  SLEEPY_MIN_MS,
  XP_PER_PROBLEM,
  xpRequiredForNextLevel,
} from "../src/lib/pet/pet-engine.ts";
import {
  moodToDialogueCategory,
  PET_DIALOGUES,
  pickDialogue,
} from "../src/lib/pet/pet-dialogue.ts";

describe("pet XP and level progression", () => {
  it("uses 10 XP per problem and gradually increasing level requirements", () => {
    assert.equal(XP_PER_PROBLEM, 10);
    assert.equal(BASE_LEVEL_XP, 100);
    assert.equal(xpRequiredForNextLevel(1), 100);
    assert.equal(xpRequiredForNextLevel(2), 120);
    assert.equal(xpRequiredForNextLevel(3), 140);
    assert.equal(xpRequiredForNextLevel(4), 160);
    assert.equal(xpRequiredForNextLevel(0), 100);
    assert.equal(xpRequiredForNextLevel(Number.NaN), 100);
  });

  it("calculates exact level boundaries accurately", () => {
    assert.deepEqual(calculateLevelInfo(0), {
      level: 1,
      totalXp: 0,
      currentLevelXp: 0,
      nextLevelXp: 100,
      xpToNextLevel: 100,
      progressPercent: 0,
    });

    assert.deepEqual(calculateLevelInfo(99), {
      level: 1,
      totalXp: 99,
      currentLevelXp: 99,
      nextLevelXp: 100,
      xpToNextLevel: 1,
      progressPercent: 99,
    });

    assert.deepEqual(calculateLevelInfo(100), {
      level: 2,
      totalXp: 100,
      currentLevelXp: 0,
      nextLevelXp: 120,
      xpToNextLevel: 120,
      progressPercent: 0,
    });

    assert.deepEqual(calculateLevelInfo(220), {
      level: 3,
      totalXp: 220,
      currentLevelXp: 0,
      nextLevelXp: 140,
      xpToNextLevel: 140,
      progressPercent: 0,
    });

    // Level 3 with 120/140 XP leaves exactly 20 XP to next level.
    const l3 = calculateLevelInfo(340);
    assert.equal(l3.level, 3);
    assert.equal(l3.xpToNextLevel, 20);
    assert.equal(formatLevelHeadline(l3.level), "Byte is Level 3!");
    assert.equal(formatXpRemaining(l3.xpToNextLevel), "Only 20 XP until the next level!");
  });

  it("clamps negative and invalid XP safely to 0", () => {
    assert.equal(calculateLevelInfo(-50).totalXp, 0);
    assert.equal(calculateLevelInfo(-50).level, 1);
    assert.equal(calculateLevelInfo(Number.NaN).totalXp, 0);
    assert.equal(calculateLevelInfo(Number.POSITIVE_INFINITY).totalXp, 0);
  });

  it("unlocks cosmetic rewards permanently at milestone levels", () => {
    assert.deepEqual(getUnlockedCosmetics(0), []);
    assert.deepEqual(getUnlockedCosmetics(99), []);
    assert.deepEqual(getUnlockedCosmetics(100), ["star-pin"]);
    assert.deepEqual(getUnlockedCosmetics(219), ["star-pin"]);
    assert.deepEqual(getUnlockedCosmetics(220), ["star-pin", "grad-cap"]);
    assert.deepEqual(getUnlockedCosmetics(519), ["star-pin", "grad-cap"]);
    assert.deepEqual(getUnlockedCosmetics(520), ["star-pin", "grad-cap", "sparkle-burst"]);

    assert.equal(resolveVisibleAccessory([], "grad-cap"), null);
    assert.equal(resolveVisibleAccessory(["star-pin"], "grad-cap"), "star-pin");
    assert.equal(resolveVisibleAccessory(["star-pin", "grad-cap"], null), "grad-cap");
    assert.equal(resolveVisibleAccessory(["star-pin", "grad-cap"], "star-pin"), "star-pin");
    assert.equal(resolveVisibleAccessory(["star-pin", "grad-cap"], "none"), null);
  });
});

describe("duplicate problem-solve prevention", () => {
  it("awards XP only once per unique non-blank problem ID", () => {
    const first = applyUniqueProblemAwards([], ["two-sum", "two-sum", "  ", "flood-fill"]);
    assert.deepEqual(first.newlyAwardedIds, ["two-sum", "flood-fill"]);
    assert.equal(first.addedXp, 20);

    const retry = applyUniqueProblemAwards(first.nextAwardedIds, ["two-sum", "flood-fill"]);
    assert.deepEqual(retry.newlyAwardedIds, []);
    assert.equal(retry.addedXp, 0);
    assert.equal(retry.nextAwardedIds.size, 2);

    const next = applyUniqueProblemAwards(retry.nextAwardedIds, ["flood-fill", "01-matrix"]);
    assert.deepEqual(next.newlyAwardedIds, ["01-matrix"]);
    assert.equal(next.addedXp, 10);
    assert.equal(next.nextAwardedIds.size, 3);
  });

  it("derives progress strictly from completed catalog problems", () => {
    const catalog = new Set(["two-sum", "flood-fill", "01-matrix"]);
    const derived = derivePetFromProgress(
      {
        "two-sum": { completed: true, completedAt: "2026-12-10T08:00:00Z" },
        "flood-fill": { completed: false, completedAt: "2026-12-15T08:00:00Z" },
        "not-in-catalog": { completed: true, completedAt: "2026-12-19T08:00:00Z" },
        "01-matrix": { completed: true, completedAt: "2026-12-12T08:00:00Z" },
      },
      catalog,
    );
    assert.equal(derived.xp, 20);
    assert.equal(derived.awardedCount, 2);
    assert.equal(derived.lastSolvedAt, "2026-12-12T08:00:00.000Z");
  });
});

describe("pet mood rules and time boundaries", () => {
  const NOW = Date.parse("2026-12-20T12:00:00.000Z");
  const isoAgo = (ms) => new Date(NOW - ms).toISOString();

  it("covers all six mood states and exact day boundaries", () => {
    assert.equal(derivePetMood({ lastSolvedAt: null, nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(0), nowMs: NOW }), "happy");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(HAPPY_WINDOW_MS - 1), nowMs: NOW }), "happy");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(HAPPY_WINDOW_MS), nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(SLEEPY_MIN_MS - 1), nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(SLEEPY_MIN_MS), nowMs: NOW }), "sleepy");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(6 * DAY_MS + 1000), nowMs: NOW }), "sleepy");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(MISSING_MIN_MS - 1), nowMs: NOW }), "sleepy");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(MISSING_MIN_MS), nowMs: NOW }), "missing");
    assert.equal(derivePetMood({ lastSolvedAt: isoAgo(30 * DAY_MS), nowMs: NOW }), "missing");

    assert.equal(getInactiveDays(isoAgo(3 * DAY_MS), NOW), 3);
    assert.equal(getInactiveDays(isoAgo(7 * DAY_MS), NOW), 7);
    assert.equal(getInactiveDays(null, NOW), null);
  });

  it("prioritizes excited celebration and active thinking over inactivity", () => {
    const oldSolve = isoAgo(14 * DAY_MS);
    assert.equal(
      derivePetMood({
        lastSolvedAt: oldSolve,
        nowMs: NOW,
        isCelebrating: true,
        isPracticing: true,
      }),
      "excited",
    );
    assert.equal(
      derivePetMood({
        lastSolvedAt: oldSolve,
        nowMs: NOW,
        isCelebrating: false,
        isPracticing: true,
      }),
      "thinking",
    );
  });

  it("handles missing, invalid, and far-future timestamps safely", () => {
    assert.equal(derivePetMood({ lastSolvedAt: "", nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: "   ", nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: "not-a-date", nowMs: NOW }), "idle");
    assert.equal(derivePetMood({ lastSolvedAt: "Infinity", nowMs: NOW }), "idle");
    assert.equal(
      derivePetMood({ lastSolvedAt: new Date(NOW + 2 * 60 * 1000).toISOString(), nowMs: NOW }),
      "happy",
    );
    assert.equal(
      derivePetMood({ lastSolvedAt: new Date(NOW + 2 * DAY_MS).toISOString(), nowMs: NOW }),
      "idle",
    );
    assert.equal(getInactiveDays("bad-timestamp", NOW), null);
    assert.equal(getInactiveDays(new Date(NOW + 2 * DAY_MS).toISOString(), NOW), null);
  });
});

describe("contextual dialogue selection", () => {
  it("picks affectionate missing and enthusiastic returning messages", () => {
    assert.equal(moodToDialogueCategory("excited", true), "returning");
    assert.equal(moodToDialogueCategory("excited", false), "solved");
    assert.equal(moodToDialogueCategory("missing"), "missing");
    assert.equal(moodToDialogueCategory("sleepy"), "sleepy");
    assert.equal(moodToDialogueCategory("thinking"), "practicing");

    assert.equal(pickDialogue("returning", 0), "YOU'RE BACK!!");
    assert.equal(pickDialogue("missing", 0), PET_DIALOGUES.missing[0]);
    assert.equal(pickDialogue("playful", PET_DIALOGUES.playful.length), PET_DIALOGUES.playful[0]);
    assert.equal(pickDialogue("solved", -1), PET_DIALOGUES.solved[1]);
  });
});
