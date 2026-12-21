import assert from "node:assert/strict";
import test from "node:test";
import {
  COMPANION_STUDIO_SCHEMAS,
  getDefaultCustomization,
  parseCustomizationsMap,
  randomizeCustomization,
  sanitizePetName,
  serializeCustomizationsMap,
  validateCustomization,
  validatePetNameInput,
} from "../src/lib/pet/companion-customization.ts";
import { getMoodRoamingProfile } from "../src/lib/pet/pet-movement.ts";

test("studio schemas define species-appropriate patterns and compatible accessory slots", () => {
  assert.ok(COMPANION_STUDIO_SCHEMAS.mochi.supportedPatterns.includes("stripes"));
  assert.equal(COMPANION_STUDIO_SCHEMAS.byte.supportedPatterns.includes("stripes"), false);
  assert.ok(COMPANION_STUDIO_SCHEMAS.byte.supportedBodyAccessories.includes("backpack"));
  assert.ok(COMPANION_STUDIO_SCHEMAS.mochi.supportedBodyAccessories.includes("collar-bell"));
  assert.equal(COMPANION_STUDIO_SCHEMAS.mochi.supportedBodyAccessories.includes("backpack"), false);
  assert.ok(COMPANION_STUDIO_SCHEMAS.pixel.supportedBodyAccessories.includes("bandana"));
  assert.ok(COMPANION_STUDIO_SCHEMAS.pippin.supportedBodyAccessories.includes("scarf"));
  assert.ok(COMPANION_STUDIO_SCHEMAS.rex.supportedBodyAccessories.includes("hoodie"));
  assert.equal(COMPANION_STUDIO_SCHEMAS.byte.supportedBodyAccessories.includes("hoodie"), false);
  assert.equal(getDefaultCustomization("ember").irisColor, "amber");
  assert.equal(getDefaultCustomization("ember").hornStyle, "curved");
  assert.equal(COMPANION_STUDIO_SCHEMAS.ember.supportedFaceAccessories.length, 1);
  assert.equal(getDefaultCustomization("rex").irisColor, "amber");
  assert.equal(getDefaultCustomization("rex").earDetail, "tufted");
  assert.equal(getDefaultCustomization("rex").bodyAccessory, "none");
  assert.equal(COMPANION_STUDIO_SCHEMAS.rex.supportedFaceAccessories.length, 1);
  assert.equal(getDefaultCustomization("gizmo").irisColor, "sky");
});

test("validateCustomization strictly allowlists options and rejects untrusted values", () => {
  const sanitized = validateCustomization("byte", {
    customName: "  <Sunny>   Duck  ",
    paletteId: "javascript:alert(1)",
    bodyColorId: "neon-xss",
    bellyColorId: "blush-cream",
    accentColorId: "lavender",
    pattern: "stripes", // unsupported on Byte!
    eyeStyle: "sparkly",
    irisColor: "sky",
    eyeScale: "huge", // invalid!
    blushStyle: "peach",
    eyelashes: true,
    browStyle: "expressive",
    headAccessory: "crown",
    faceAccessory: "round-glasses",
    bodyAccessory: "collar-bell", // unsupported on Byte!
    effectAccessory: "stars",
    animationPersonality: "energetic",
  });

  assert.equal(sanitized.customName, "<Sunny> Duck");
  assert.equal(sanitized.paletteId, "byte-butter");
  assert.equal(sanitized.bodyColorId, "butter");
  assert.equal(sanitized.bellyColorId, "blush-cream");
  assert.equal(sanitized.accentColorId, "lavender");
  assert.equal(sanitized.pattern, "plain");
  assert.equal(sanitized.eyeStyle, "sparkly");
  assert.equal(sanitized.irisColor, "sky");
  assert.equal(sanitized.eyeScale, "default");
  assert.equal(sanitized.headAccessory, "crown");
  assert.equal(sanitized.faceAccessory, "round-glasses");
  assert.equal(sanitized.bodyAccessory, "backpack");
  assert.equal(sanitized.effectAccessory, "stars");
  assert.equal(sanitized.animationPersonality, "energetic");
});

test("custom pet name sanitization handles empty strings, whitespace, control chars, and max length", () => {
  assert.equal(sanitizePetName("   ", "Byte"), "Byte");
  assert.equal(sanitizePetName("Mochi\n\t  Bear", "Mochi"), "Mochi Bear");
  assert.equal(sanitizePetName("A".repeat(40), "Pixel").length, 20);
  assert.equal(validatePetNameInput("   ").valid, false);
  assert.equal(validatePetNameInput("Sunny").valid, true);
  assert.equal(validatePetNameInput("A".repeat(25)).valid, false);
});

test("randomizeCustomization always produces valid species-compatible configs", () => {
  for (const id of ["byte", "mochi", "pixel", "pippin", "ember", "rex", "gizmo"]) {
    const schema = COMPANION_STUDIO_SCHEMAS[id];
    for (let i = 0; i < 15; i++) {
      const seed = (i * 0.13 + 0.04) % 1;
      const cfg = randomizeCustomization(id, `Buddy${i}`, () => seed);
      assert.ok(schema.supportedPatterns.includes(cfg.pattern));
      assert.ok(schema.supportedHeadAccessories.includes(cfg.headAccessory));
      assert.ok(schema.supportedFaceAccessories.includes(cfg.faceAccessory));
      assert.ok(schema.supportedBodyAccessories.includes(cfg.bodyAccessory));
      assert.ok(schema.supportedEffects.includes(cfg.effectAccessory));
      if (schema.supportedHornStyles) {
        assert.ok(schema.supportedHornStyles.includes(cfg.hornStyle));
      }
      if (schema.supportedEarDetails) {
        assert.ok(schema.supportedEarDetails.includes(cfg.earDetail));
      }
      assert.equal(cfg.customName, `Buddy${i}`);
    }
  }
});

test("per-character customization map serializes and preserves independent looks", () => {
  const byteCustom = {
    ...getDefaultCustomization("byte"),
    customName: "Sunny",
    headAccessory: "beanie",
  };
  const mochiCustom = {
    ...getDefaultCustomization("mochi"),
    customName: "Nori",
    faceAccessory: "round-glasses",
  };
  const emberCustom = {
    ...getDefaultCustomization("ember"),
    customName: "Cinder",
    paletteId: "ember-ruby",
  };
  const rexCustom = {
    ...getDefaultCustomization("rex"),
    customName: "Nova",
    bodyAccessory: "hoodie",
  };
  const gizmoCustom = {
    ...getDefaultCustomization("gizmo"),
    customName: "Bolt",
    irisColor: "sage",
  };
  const encoded = serializeCustomizationsMap({
    byte: byteCustom,
    mochi: mochiCustom,
    ember: emberCustom,
    rex: rexCustom,
    gizmo: gizmoCustom,
  });
  const parsed = parseCustomizationsMap(encoded);
  assert.equal(parsed.byte?.customName, "Sunny");
  assert.equal(parsed.byte?.headAccessory, "beanie");
  assert.equal(parsed.mochi?.customName, "Nori");
  assert.equal(parsed.mochi?.faceAccessory, "round-glasses");
  assert.equal(parsed.ember?.customName, "Cinder");
  assert.equal(parsed.rex?.customName, "Nova");
  assert.equal(parsed.rex?.bodyAccessory, "hoodie");
  assert.equal(parsed.gizmo?.customName, "Bolt");
  assert.equal(parsed.gizmo?.irisColor, "sage");
  assert.equal(parsed.pixel, undefined);
});

test("animation personality scales roaming speed and hop frequency safely", () => {
  const gentle = getMoodRoamingProfile("idle", "byte", "gentle");
  const playful = getMoodRoamingProfile("idle", "byte", "playful");
  const energetic = getMoodRoamingProfile("idle", "byte", "energetic");
  assert.ok(gentle.speedPxPerSec < playful.speedPxPerSec);
  assert.ok(energetic.speedPxPerSec > playful.speedPxPerSec);
  assert.ok(energetic.weights.hopping >= gentle.weights.hopping);
});
