import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPANION_IDS,
  COMPANION_LIST,
  DEFAULT_COMPANION_ID,
  formatCompanionLevelHeadline,
  getCompanionDefinition,
  isCompanionId,
  pickCompanionDialogue,
} from "../src/lib/pet/companion-registry.ts";
import {
  computeEffectiveReducedMotion,
  DEFAULT_COMPANION_PREFERENCES,
  getCompanionPrefsStorageKey,
  parseCompanionPreferences,
  serializeCompanionPreferences,
} from "../src/lib/pet/companion-preferences.ts";
import { chooseNextRoamingStep, getMoodRoamingProfile } from "../src/lib/pet/pet-movement.ts";

test("companion registry exposes Gizmo as default and all seven unique characters in requested order", () => {
  assert.equal(DEFAULT_COMPANION_ID, "gizmo");
  assert.deepEqual(COMPANION_IDS, ["gizmo", "byte", "pixel", "mochi", "pippin", "rex", "ember"]);
  assert.equal(COMPANION_LIST.length, 7);
  assert.equal(isCompanionId("mochi"), true);
  assert.equal(isCompanionId("pixel"), true);
  assert.equal(isCompanionId("pippin"), true);
  assert.equal(isCompanionId("ember"), true);
  assert.equal(isCompanionId("rex"), true);
  assert.equal(isCompanionId("gizmo"), true);
  assert.equal(isCompanionId("unknown-pet"), false);
  assert.equal(getCompanionDefinition("unknown-pet").id, "gizmo");
});

test("each companion has a distinct movement personality and only flying/hovering pets take off", () => {
  const byteIdle = getMoodRoamingProfile("idle", "byte");
  const mochiIdle = getMoodRoamingProfile("idle", "mochi");
  const pixelIdle = getMoodRoamingProfile("idle", "pixel");
  const pippinIdle = getMoodRoamingProfile("idle", "pippin");
  const emberIdle = getMoodRoamingProfile("idle", "ember");
  const rexIdle = getMoodRoamingProfile("idle", "rex");
  const gizmoIdle = getMoodRoamingProfile("idle", "gizmo");

  assert.ok(byteIdle.weights.taking_off > 0);
  assert.ok(emberIdle.weights.taking_off > 0);
  assert.ok(gizmoIdle.weights.taking_off > 0);
  assert.equal(mochiIdle.weights.taking_off, 0);
  assert.equal(pixelIdle.weights.taking_off, 0);
  assert.equal(pippinIdle.weights.taking_off, 0);
  assert.equal(rexIdle.weights.taking_off, 0);

  assert.ok(pixelIdle.speedPxPerSec > byteIdle.speedPxPerSec);
  assert.ok(mochiIdle.weights.resting > pixelIdle.weights.resting);
  assert.ok(pippinIdle.weights.walking > mochiIdle.weights.walking);
  assert.ok(pixelIdle.weights.hopping > mochiIdle.weights.hopping);
  assert.ok(rexIdle.weights.walking > 0);
});

test("non-flying companions never transition into taking_off when roaming", () => {
  const viewport = { width: 1280, height: 800, petSize: 82, marginX: 14, marginY: 12 };
  const bounds = { minX: 900, maxX: 1180, minY: 640, maxY: 706 };
  const homePoint = { x: 1080, y: 690 };

  for (const id of ["mochi", "pixel", "pippin", "rex"]) {
    for (const r of [0.05, 0.2, 0.45, 0.7, 0.9, 0.99]) {
      const step = chooseNextRoamingStep({
        mood: "happy",
        companionId: id,
        current: homePoint,
        homePoint,
        facing: "left",
        previousAction: "walking",
        bounds,
        viewport,
        rng: () => r,
      });
      assert.notEqual(step.action, "taking_off", `${id} should not take off`);
      assert.notEqual(step.action, "hovering", `${id} should not hover`);
    }
  }
});

test("companion preferences safely parse, validate, serialize, and isolate owners", () => {
  assert.deepEqual(parseCompanionPreferences(null), DEFAULT_COMPANION_PREFERENCES);
  assert.deepEqual(parseCompanionPreferences("{bad json"), DEFAULT_COMPANION_PREFERENCES);
  assert.deepEqual(
    parseCompanionPreferences(
      '{"enabled":false,"characterId":"pixel","motionPreference":"reduced"}',
    ),
    { enabled: false, characterId: "pixel", motionPreference: "reduced" },
  );
  assert.deepEqual(
    parseCompanionPreferences(
      '{"enabled":"yes","characterId":"hamster","motionPreference":"fast"}',
    ),
    DEFAULT_COMPANION_PREFERENCES,
  );
  assert.deepEqual(
    parseCompanionPreferences('{"enabled":true,"characterId":"ember","motionPreference":"normal"}'),
    { enabled: true, characterId: "ember", motionPreference: "normal" },
  );

  const encoded = serializeCompanionPreferences({
    enabled: false,
    characterId: "pippin",
    motionPreference: "reduced",
  });
  assert.deepEqual(parseCompanionPreferences(encoded), {
    enabled: false,
    characterId: "pippin",
    motionPreference: "reduced",
  });

  assert.equal(getCompanionPrefsStorageKey("guest"), "dsa-studio:companion-prefs-v1:guest");
  assert.equal(
    getCompanionPrefsStorageKey("account:u1"),
    "dsa-studio:companion-prefs-v1:account:u1",
  );
});

test("effective reduced motion always honors OS preference", () => {
  assert.equal(computeEffectiveReducedMotion(false, "normal"), false);
  assert.equal(computeEffectiveReducedMotion(false, "reduced"), true);
  assert.equal(computeEffectiveReducedMotion(true, "normal"), true);
  assert.equal(computeEffectiveReducedMotion(true, "reduced"), true);
});

test("companion dialogues and level headlines reflect selected character personality", () => {
  assert.match(pickCompanionDialogue("mochi", "solved", 0), /purr|tail|paws/i);
  assert.match(pickCompanionDialogue("pixel", "solved", 0), /sharp|fox|trail/i);
  assert.match(pickCompanionDialogue("pippin", "solved", 0), /flipper|ice|waddle/i);
  assert.ok(pickCompanionDialogue("ember", "solved", 0).length > 0);
  assert.ok(pickCompanionDialogue("rex", "solved", 0).length > 0);
  assert.ok(pickCompanionDialogue("gizmo", "solved", 0).length > 0);
  assert.equal(formatCompanionLevelHeadline("Mochi", 4), "Mochi is Level 4!");
  assert.equal(formatCompanionLevelHeadline("Gizmo", 6), "Gizmo is Level 6!");
});
