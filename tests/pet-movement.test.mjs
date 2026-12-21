import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  chooseNextRoamingStep,
  clampRoamPoint,
  computeHomeRoamBounds,
  computeViewportBounds,
  computeWalkCycleMs,
  DEFAULT_NORMALIZED_HOME,
  getMoodRoamingProfile,
  getMovementStorageKey,
  getPositionStorageKey,
  isDefaultHome,
  isPointSafe,
  normalizedHomeToPoint,
  parseNormalizedHome,
  parsePetMovementMode,
  pointToNormalizedHome,
} from "../src/lib/pet/pet-movement.ts";

const DESKTOP = { width: 1440, height: 900, petSize: 82, marginX: 14, marginY: 12 };
const MOBILE = { width: 360, height: 800, petSize: 72, marginX: 10, marginY: 10 };

function sequenceRng(values) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe("movement and position preferences", () => {
  it("defaults safely to static and scopes mode and position keys per owner", () => {
    assert.equal(parsePetMovementMode(null), "static");
    assert.equal(parsePetMovementMode("invalid"), "static");
    assert.equal(parsePetMovementMode("roaming"), "roaming");

    assert.notEqual(getMovementStorageKey("guest"), getMovementStorageKey("account:u1"));
    assert.notEqual(getPositionStorageKey("guest"), getPositionStorageKey("account:u1"));
  });

  it("parses and clamps normalized viewport coordinates safely", () => {
    assert.equal(parseNormalizedHome(null), null);
    assert.equal(parseNormalizedHome("not-json"), null);
    assert.equal(parseNormalizedHome('{"rx":"bad","ry":0.5}'), null);
    assert.deepEqual(parseNormalizedHome('{"rx":-0.2,"ry":1.5}'), { rx: 0, ry: 1 });
    assert.equal(isDefaultHome(DEFAULT_NORMALIZED_HOME), true);
    assert.equal(isDefaultHome({ rx: 0.4, ry: 0.6 }), false);

    // Round-trip normalized <-> desktop <-> mobile stays inside viewport bounds.
    const custom = { rx: 0.35, ry: 0.6 };
    const desktopPt = normalizedHomeToPoint(custom, DESKTOP);
    const roundTrip = pointToNormalizedHome(desktopPt, DESKTOP);
    assert.ok(Math.abs(roundTrip.rx - custom.rx) < 0.01);
    assert.ok(Math.abs(roundTrip.ry - custom.ry) < 0.01);

    const mobilePt = normalizedHomeToPoint(custom, MOBILE);
    const mobileBounds = computeViewportBounds(MOBILE);
    assert.ok(mobilePt.x >= mobileBounds.minX && mobilePt.x <= mobileBounds.maxX);
    assert.ok(mobilePt.y >= mobileBounds.minY && mobilePt.y <= mobileBounds.maxY);
  });
});

describe("mood-coordinated roaming profiles and walk cadence", () => {
  it("pauses roaming for excited and thinking, slows down for sleepy/missing", () => {
    assert.equal(getMoodRoamingProfile("excited").canRoam, false);
    assert.equal(getMoodRoamingProfile("thinking").canRoam, false);

    const idle = getMoodRoamingProfile("idle");
    const happy = getMoodRoamingProfile("happy");
    const sleepy = getMoodRoamingProfile("sleepy");
    const missing = getMoodRoamingProfile("missing");

    assert.ok(happy.speedPxPerSec > idle.speedPxPerSec);
    assert.ok(sleepy.speedPxPerSec < idle.speedPxPerSec);
    assert.ok(missing.speedPxPerSec < idle.speedPxPerSec);
    assert.equal(sleepy.weights.taking_off, 0);
    assert.ok(sleepy.weights.resting > idle.weights.resting);

    // Slower speed yields a slower stride cycle (grounded walk, no frantic sliding).
    assert.ok(
      computeWalkCycleMs(sleepy.speedPxPerSec, sleepy.stridePx) >
        computeWalkCycleMs(happy.speedPxPerSec, happy.stridePx),
    );
  });
});

describe("home-anchored bounds and obstacle avoidance", () => {
  it("anchors roaming softly around custom home and avoids overlapping obstacles", () => {
    const profile = getMoodRoamingProfile("idle");
    const home = { x: 980, y: 740 };
    const bounds = computeHomeRoamBounds(home, DESKTOP, profile, 256);

    assert.ok(bounds.minX >= 268);
    assert.ok(bounds.minX < home.x);
    assert.ok(bounds.maxX > home.x);
    assert.ok(bounds.maxX <= DESKTOP.width - DESKTOP.petSize - DESKTOP.marginX);

    const dialogRect = { left: 950, top: 680, right: 1120, bottom: 820 };
    assert.equal(isPointSafe(home, DESKTOP, bounds, [dialogRect]), false);
    assert.equal(isPointSafe({ x: 840, y: 740 }, DESKTOP, bounds, [dialogRect]), true);

    const clamped = clampRoamPoint({ x: -999, y: 9999 }, bounds);
    assert.equal(clamped.x, bounds.minX);
    assert.equal(clamped.y, bounds.maxY);
  });
});

describe("deliberate roaming state machine", () => {
  it("walks first from idle and executes taking_off -> hovering -> landing -> pausing", () => {
    const profile = getMoodRoamingProfile("idle");
    const home = normalizedHomeToPoint(DEFAULT_NORMALIZED_HOME, DESKTOP);
    const bounds = computeHomeRoamBounds(home, DESKTOP, profile, 256);

    const walk = chooseNextRoamingStep({
      mood: "idle",
      current: home,
      homePoint: home,
      facing: "right",
      previousAction: "idle",
      bounds,
      viewport: DESKTOP,
      rng: sequenceRng([0.5, 0.5, 0.5, 0.5]),
    });
    assert.equal(walk.action, "walking");
    assert.equal(walk.facing, "left");
    assert.ok(walk.target.x < home.x);
    assert.ok(walk.walkCycleMs >= 680);

    const hover = chooseNextRoamingStep({
      mood: "idle",
      current: walk.target,
      homePoint: home,
      facing: "left",
      previousAction: "taking_off",
      bounds,
      viewport: DESKTOP,
    });
    assert.equal(hover.action, "hovering");

    const land = chooseNextRoamingStep({
      mood: "idle",
      current: hover.target,
      homePoint: home,
      facing: hover.facing,
      previousAction: "hovering",
      bounds,
      viewport: DESKTOP,
    });
    assert.equal(land.action, "landing");
    assert.equal(land.target.y, home.y);

    const pause = chooseNextRoamingStep({
      mood: "idle",
      current: land.target,
      homePoint: home,
      facing: land.facing,
      previousAction: "landing",
      bounds,
      viewport: DESKTOP,
    });
    assert.equal(pause.action, "pausing");
  });

  it("never wanders during thinking or excited moods", () => {
    const profile = getMoodRoamingProfile("thinking");
    const home = { x: 800, y: 700 };
    const bounds = computeHomeRoamBounds(home, DESKTOP, profile, 256);
    const step = chooseNextRoamingStep({
      mood: "thinking",
      current: home,
      homePoint: home,
      facing: "right",
      previousAction: "walking",
      bounds,
      viewport: DESKTOP,
    });
    assert.equal(step.action, "pausing");
    assert.deepEqual(step.target, home);
  });
});
