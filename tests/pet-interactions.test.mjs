import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { COMPANION_IDS } from "../src/lib/pet/companion-registry.ts";
import {
  canFeedTreat,
  COMPANION_REACTIONS,
  computeTreatBalance,
  findNewStreakMilestone,
  getCompanionReactionProfile,
  getCompanionTreatMeta,
  getInteractionStorageKey,
  parseInteractionState,
  pickInteractionDialogue,
  recordCelebratedMilestone,
  serializeInteractionState,
  shouldCooldownBlock,
  STREAK_MILESTONES,
} from "../src/lib/pet/pet-interactions.ts";
import {
  clampPetSfxVolume,
  DEFAULT_PET_SFX_PREFERENCES,
  getPetSfxStorageKey,
  parsePetSfxPreferences,
  serializePetSfxPreferences,
} from "../src/lib/pet/pet-sound.ts";

describe("companion interactive reaction profiles", () => {
  it("defines distinct treats and complete dialogue pools for all seven companions", () => {
    const treatIds = new Set();
    for (const id of COMPANION_IDS) {
      const profile = getCompanionReactionProfile(id);
      const treat = getCompanionTreatMeta(id);
      assert.equal(profile, COMPANION_REACTIONS[id]);
      assert.ok(treat.name.length > 0);
      assert.ok(!treatIds.has(treat.id), `duplicate treat id: ${treat.id}`);
      treatIds.add(treat.id);

      for (const kind of [
        "pet",
        "eat",
        "sleep",
        "wake",
        "celebrate",
        "milestone",
        "encourage",
        "studyNudge",
      ]) {
        const line = pickInteractionDialogue(id, kind, 0);
        assert.ok(line.length > 0, `empty ${kind} dialogue for ${id}`);
      }
      assert.ok(profile.emptyTreatLine.includes("Solve a problem"));
    }
    assert.equal(treatIds.size, 7);
    assert.match(pickInteractionDialogue("gizmo", "milestone", 0, 7), /7-day streak!/);
  });

  it("enforces interaction cooldown windows safely", () => {
    assert.equal(shouldCooldownBlock(0, 1000, 900), false);
    assert.equal(shouldCooldownBlock(1000, 1500, 900), true);
    assert.equal(shouldCooldownBlock(1000, 1900, 900), false);
  });
});

describe("treat economy and interaction persistence", () => {
  it("computes non-negative treat balances and validates feeding eligibility", () => {
    assert.equal(computeTreatBalance(5, 2), 3);
    assert.equal(computeTreatBalance(2, 5), 0);
    assert.equal(computeTreatBalance(-3, 0), 0);
    assert.equal(computeTreatBalance(Number.NaN, 1), 0);
    assert.equal(canFeedTreat(1, 0), true);
    assert.equal(canFeedTreat(1, 1), false);
    assert.equal(canFeedTreat(0, 0), false);
  });

  it("parses, validates, serializes, and isolates interaction state by owner", () => {
    assert.deepEqual(parseInteractionState(null), { spentTreats: 0, celebratedStreaks: [] });
    assert.deepEqual(parseInteractionState("{bad-json"), { spentTreats: 0, celebratedStreaks: [] });
    assert.deepEqual(
      parseInteractionState('{"spentTreats":3,"celebratedStreaks":[7,3,999,3,"bad"]}'),
      { spentTreats: 3, celebratedStreaks: [3, 7] },
    );
    assert.deepEqual(parseInteractionState('{"spentTreats":-5,"celebratedStreaks":"nope"}'), {
      spentTreats: 0,
      celebratedStreaks: [],
    });

    const raw = serializeInteractionState({ spentTreats: 4.9, celebratedStreaks: [30, 3, 42] });
    assert.deepEqual(parseInteractionState(raw), { spentTreats: 4, celebratedStreaks: [3, 30] });

    assert.equal(getInteractionStorageKey("guest"), "dsa-studio:pet-interactions-v1:guest");
    assert.equal(
      getInteractionStorageKey("account:u1"),
      "dsa-studio:pet-interactions-v1:account:u1",
    );
  });
});

describe("streak milestone deduplication", () => {
  it("triggers each milestone once and picks the highest newly reached milestone", () => {
    assert.deepEqual(STREAK_MILESTONES, [3, 7, 14, 30, 50, 100]);
    assert.equal(findNewStreakMilestone(2, []), null);
    assert.equal(findNewStreakMilestone(3, []), 3);
    assert.equal(findNewStreakMilestone(3, [3]), null);
    assert.equal(findNewStreakMilestone(7, [3]), 7);
    assert.equal(findNewStreakMilestone(31, [3, 7]), 30);

    const updated = recordCelebratedMilestone([3], 7);
    assert.deepEqual(updated, [3, 7]);
    assert.deepEqual(recordCelebratedMilestone(updated, 7), [3, 7]);
    assert.deepEqual(recordCelebratedMilestone(updated, 5), [3, 7]);
  });
});

describe("companion sound effects preferences", () => {
  it("clamps volume, validates stored values, and isolates owners", () => {
    assert.equal(clampPetSfxVolume(-1), 0);
    assert.equal(clampPetSfxVolume(1.8), 1);
    assert.equal(clampPetSfxVolume(0.356), 0.36);
    assert.equal(clampPetSfxVolume(Number.NaN), DEFAULT_PET_SFX_PREFERENCES.volume);

    assert.deepEqual(parsePetSfxPreferences(null), DEFAULT_PET_SFX_PREFERENCES);
    assert.deepEqual(parsePetSfxPreferences("{oops"), DEFAULT_PET_SFX_PREFERENCES);
    assert.deepEqual(parsePetSfxPreferences('{"enabled":false,"volume":0.75}'), {
      enabled: false,
      volume: 0.75,
    });

    const saved = serializePetSfxPreferences({ enabled: false, volume: 0.25 });
    assert.deepEqual(parsePetSfxPreferences(saved), { enabled: false, volume: 0.25 });

    assert.equal(getPetSfxStorageKey("guest"), "dsa-studio:pet-sfx-v1:guest");
    assert.equal(getPetSfxStorageKey("account:u2"), "dsa-studio:pet-sfx-v1:account:u2");
  });
});
