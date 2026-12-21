import type { CompanionId } from "./companion-registry.ts";

export type CompanionPatternId = "plain" | "spots" | "patches" | "stripes";
export type CompanionEyeStyle = "classic" | "sparkly" | "sleepy" | "oval" | "happy";
export type CompanionIrisColorId = "espresso" | "amber" | "sky" | "sage" | "berry" | "slate";
export type CompanionEyeScale = "compact" | "default" | "large";
export type CompanionBlushStyle = "none" | "subtle" | "rosy" | "peach";
export type CompanionBrowStyle = "natural" | "soft" | "expressive";
export type CompanionAnimationPersonality = "gentle" | "playful" | "energetic";
export type CompanionHornStyle = "curved" | "swept" | "crowned";
export type CompanionEarDetail = "classic" | "tufted" | "notched";

export type HeadAccessoryId =
  "none" | "grad-cap" | "beanie" | "crown" | "bow" | "flower" | "headphones";
export type FaceAccessoryId = "none" | "round-glasses" | "spectacles" | "sunglasses";
export type BodyAccessoryId =
  "none" | "backpack" | "scarf" | "hoodie" | "bow-tie" | "collar-bell" | "bandana";
export type EffectAccessoryId = "none" | "sparkles" | "stars" | "hearts" | "aura";

export interface CompanionColorPalette {
  id: string;
  label: string;
  body: string;
  bodyHighlight: string;
  bodyShadow: string;
  bodyOutline: string;
  belly: string;
  accent: string;
}

export interface CompanionSwatchOption {
  id: string;
  label: string;
  value: string;
  highlight: string;
  shadow: string;
  outline: string;
}

export interface CompanionBellySwatch {
  id: string;
  label: string;
  value: string;
}

export interface CompanionAccentSwatch {
  id: string;
  label: string;
  value: string;
  stroke: string;
  light: string;
}

export interface CompanionCustomization {
  customName: string;
  paletteId: string;
  bodyColorId: string;
  bellyColorId: string;
  accentColorId: string;
  pattern: CompanionPatternId;
  eyeStyle: CompanionEyeStyle;
  irisColor: CompanionIrisColorId;
  eyeScale: CompanionEyeScale;
  blushStyle: CompanionBlushStyle;
  eyelashes: boolean;
  browStyle: CompanionBrowStyle;
  headAccessory: HeadAccessoryId;
  faceAccessory: FaceAccessoryId;
  bodyAccessory: BodyAccessoryId;
  effectAccessory: EffectAccessoryId;
  animationPersonality: CompanionAnimationPersonality;
  hornStyle?: CompanionHornStyle;
  earDetail?: CompanionEarDetail;
}

export type CompanionCustomizationMap = Partial<Record<CompanionId, CompanionCustomization>>;

export interface CompanionAnchorGeometry {
  headX: number;
  headY: number;
  headRotate: number;
  leftEyeX: number;
  rightEyeX: number;
  eyeY: number;
  eyeRx: number;
  eyeRy: number;
  neckY: number;
  neckHalfWidth: number;
  backpackX: number;
  backpackY: number;
  earClearanceY: number;
  patternCenterY: number;
  patternRadiusX: number;
  patternRadiusY: number;
}

export interface CompanionStudioSchema {
  id: CompanionId;
  defaultName: string;
  defaultPaletteId: string;
  defaultBodyColorId: string;
  defaultBellyColorId: string;
  defaultAccentColorId: string;
  defaultPattern: CompanionPatternId;
  defaultIrisColor?: CompanionIrisColorId;
  defaultBodyAccessory: BodyAccessoryId;
  defaultEyelashes: boolean;
  supportedPatterns: readonly CompanionPatternId[];
  supportedHeadAccessories: readonly HeadAccessoryId[];
  supportedFaceAccessories: readonly FaceAccessoryId[];
  supportedBodyAccessories: readonly BodyAccessoryId[];
  supportedEffects: readonly EffectAccessoryId[];
  supportedHornStyles?: readonly CompanionHornStyle[];
  defaultHornStyle?: CompanionHornStyle;
  supportedEarDetails?: readonly CompanionEarDetail[];
  defaultEarDetail?: CompanionEarDetail;
  colorLabels?: { body: string; belly: string; accent: string };
  palettes: readonly CompanionColorPalette[];
  bodySwatches: readonly CompanionSwatchOption[];
  bellySwatches: readonly CompanionBellySwatch[];
  accentSwatches: readonly CompanionAccentSwatch[];
  anchors: CompanionAnchorGeometry;
  speciesNote: string;
}

export const CUSTOMIZATIONS_STORAGE_PREFIX = "dsa-studio:companion-customizations-v1:";
export const MAX_COMPANION_NAME_LENGTH = 20;

export const IRIS_COLORS: Readonly<
  Record<CompanionIrisColorId, { label: string; top: string; mid: string; glow: string }>
> = Object.freeze({
  espresso: { label: "Espresso", top: "#1D1412", mid: "#35241E", glow: "#7A5643" },
  amber: { label: "Warm Amber", top: "#2B190C", mid: "#6E4222", glow: "#C98D50" },
  sky: { label: "Sky Blue", top: "#162436", mid: "#2E5680", glow: "#78ACE0" },
  sage: { label: "Sage Green", top: "#182820", mid: "#325B47", glow: "#78B093" },
  berry: { label: "Soft Berry", top: "#2A1624", mid: "#623352", glow: "#B6739F" },
  slate: { label: "Cool Slate", top: "#141A24", mid: "#344154", glow: "#7B8FA8" },
});

export const EYE_SCALE_FACTORS: Readonly<
  Record<CompanionEyeScale, { label: string; factor: number }>
> = Object.freeze({
  compact: { label: "Compact", factor: 0.92 },
  default: { label: "Classic", factor: 1 },
  large: { label: "Large", factor: 1.07 },
});

export const EYE_STYLE_META: readonly { id: CompanionEyeStyle; label: string; hint: string }[] = [
  { id: "classic", label: "Classic", hint: "Round glossy" },
  { id: "sparkly", label: "Sparkly", hint: "Extra twinkle" },
  { id: "sleepy", label: "Sleepy", hint: "Relaxed lids" },
  { id: "oval", label: "Soft Oval", hint: "Gentle tall" },
  { id: "happy", label: "Happy", hint: "Smiling arcs" },
];

export const BLUSH_STYLE_META: readonly {
  id: CompanionBlushStyle;
  label: string;
  color: string;
  opacity: number;
}[] = [
  { id: "none", label: "None", color: "#F7A2AE", opacity: 0 },
  { id: "subtle", label: "Subtle", color: "#F4ACB3", opacity: 0.36 },
  { id: "rosy", label: "Rosy", color: "#F58FA0", opacity: 0.68 },
  { id: "peach", label: "Peach", color: "#F8AC89", opacity: 0.64 },
];

export const BROW_STYLE_META: readonly { id: CompanionBrowStyle; label: string }[] = [
  { id: "natural", label: "Natural" },
  { id: "soft", label: "Soft arcs" },
  { id: "expressive", label: "Expressive" },
];

export const PATTERN_META: readonly { id: CompanionPatternId; label: string; hint: string }[] = [
  { id: "plain", label: "Plain", hint: "Smooth & clean" },
  { id: "spots", label: "Tiny spots", hint: "Subtle freckles" },
  { id: "patches", label: "Soft patches", hint: "Gentle fur tufts" },
  { id: "stripes", label: "Subtle stripes", hint: "Cozy tabby marks" },
];

export const HEAD_ACCESSORY_META: readonly { id: HeadAccessoryId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "grad-cap", label: "Grad Cap" },
  { id: "beanie", label: "Beanie" },
  { id: "crown", label: "Mini Crown" },
  { id: "bow", label: "Ribbon Bow" },
  { id: "flower", label: "Tiny Flower" },
  { id: "headphones", label: "Headphones" },
];

export const FACE_ACCESSORY_META: readonly { id: FaceAccessoryId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "round-glasses", label: "Round Glasses" },
  { id: "spectacles", label: "Spectacles" },
  { id: "sunglasses", label: "Sunglasses" },
];

export const BODY_ACCESSORY_META: readonly { id: BodyAccessoryId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "backpack", label: "Backpack" },
  { id: "scarf", label: "Cozy Scarf" },
  { id: "hoodie", label: "Tiny Hoodie" },
  { id: "bow-tie", label: "Bow Tie" },
  { id: "collar-bell", label: "Bell Collar" },
  { id: "bandana", label: "Bandana" },
];

export const EFFECT_ACCESSORY_META: readonly { id: EffectAccessoryId; label: string }[] = [
  { id: "none", label: "None" },
  { id: "sparkles", label: "Tiny Sparkles" },
  { id: "stars", label: "Floating Stars" },
  { id: "hearts", label: "Soft Hearts" },
  { id: "aura", label: "Subtle Aura" },
];

export const HORN_STYLE_META: readonly {
  id: CompanionHornStyle;
  label: string;
  hint: string;
}[] = [
  { id: "curved", label: "Curved", hint: "Swept obsidian ivory" },
  { id: "swept", label: "Battle Swept", hint: "Long jagged crest" },
  { id: "crowned", label: "Royal Crest", hint: "Multi-tined horns" },
];

export const EAR_DETAIL_META: readonly {
  id: CompanionEarDetail;
  label: string;
  hint: string;
}[] = [
  { id: "classic", label: "Alert", hint: "Sleek pointed ears" },
  { id: "tufted", label: "Lynx Tufted", hint: "Thick alpha ear tips" },
  { id: "notched", label: "Notched", hint: "Weathered scout rim" },
];

export const ANIMATION_PERSONALITY_META: readonly {
  id: CompanionAnimationPersonality;
  label: string;
  description: string;
  speedMultiplier: number;
  hopMultiplier: number;
  tempoMultiplier: number;
}[] = [
  {
    id: "gentle",
    label: "Gentle",
    description: "Slow, soothing breathing and unhurried steps.",
    speedMultiplier: 0.82,
    hopMultiplier: 0.6,
    tempoMultiplier: 1.24,
  },
  {
    id: "playful",
    label: "Playful",
    description: "Balanced bounce, lively glances, and cozy hops.",
    speedMultiplier: 1,
    hopMultiplier: 1,
    tempoMultiplier: 1,
  },
  {
    id: "energetic",
    label: "Energetic",
    description: "Upbeat little steps and cheerful expressive reactions.",
    speedMultiplier: 1.18,
    hopMultiplier: 1.35,
    tempoMultiplier: 0.82,
  },
];

const SHARED_BELLY_SWATCHES: readonly CompanionBellySwatch[] = [
  { id: "milk", label: "Warm Cream", value: "#FFFDF6" },
  { id: "snow", label: "Soft Snow", value: "#FFFFFF" },
  { id: "butter-cream", label: "Vanilla", value: "#FFF4CC" },
  { id: "blush-cream", label: "Blush Cream", value: "#FCEEEB" },
  { id: "mist", label: "Pearl Mist", value: "#EEF3F8" },
];

const SHARED_ACCENT_SWATCHES: readonly CompanionAccentSwatch[] = [
  { id: "sky-blue", label: "Powder Blue", value: "#7AA4D2", stroke: "#3D5B82", light: "#BDD7F0" },
  { id: "sage", label: "Sage Mint", value: "#7CA896", stroke: "#466B5C", light: "#C0DCD0" },
  { id: "rose", label: "Dusty Rose", value: "#D98C9B", stroke: "#874A57", light: "#F2C7CF" },
  { id: "amber", label: "Honey Gold", value: "#DFB256", stroke: "#84621F", light: "#F5DEB0" },
  { id: "lavender", label: "Soft Lilac", value: "#9E92C7", stroke: "#584C80", light: "#D5CEE8" },
  { id: "slate", label: "Cool Slate", value: "#68809B", stroke: "#334357", light: "#C2D0DE" },
];

const BYTE_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "butter",
    label: "Butter Yellow",
    value: "#FFF0AD",
    highlight: "#FFFDF2",
    shadow: "#EDBF61",
    outline: "#6D4E35",
  },
  {
    id: "cream",
    label: "Soft Cream",
    value: "#F8EED8",
    highlight: "#FFFDF8",
    shadow: "#DEC9A2",
    outline: "#6B5642",
  },
  {
    id: "peach",
    label: "Warm Peach",
    value: "#FCD5B5",
    highlight: "#FFF5EC",
    shadow: "#E8A67D",
    outline: "#734B36",
  },
  {
    id: "lavender",
    label: "Soft Lavender",
    value: "#E3DCF5",
    highlight: "#F8F5FF",
    shadow: "#BFB1E0",
    outline: "#554B70",
  },
  {
    id: "mint",
    label: "Pastel Mint",
    value: "#D8EFE4",
    highlight: "#F4FCF8",
    shadow: "#A8D0BC",
    outline: "#466355",
  },
];

const MOCHI_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "cream",
    label: "Cream",
    value: "#F8ECDA",
    highlight: "#FFFCF6",
    shadow: "#DEC6A8",
    outline: "#6F5642",
  },
  {
    id: "caramel",
    label: "Caramel",
    value: "#E6C29C",
    highlight: "#FBF0E4",
    shadow: "#C7966B",
    outline: "#63462F",
  },
  {
    id: "silver-grey",
    label: "Mist Grey",
    value: "#D6DCE3",
    highlight: "#F4F6F9",
    shadow: "#AAB4C0",
    outline: "#4B5562",
  },
  {
    id: "ginger",
    label: "Muted Ginger",
    value: "#F2C095",
    highlight: "#FFF0E0",
    shadow: "#D6915D",
    outline: "#6F4428",
  },
  {
    id: "blossom-pink",
    label: "Pastel Pink",
    value: "#F5D9DE",
    highlight: "#FFF5F7",
    shadow: "#DBAEBA",
    outline: "#704D55",
  },
];

const PIXEL_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "apricot",
    label: "Soft Orange",
    value: "#EA9558",
    highlight: "#F9C18D",
    shadow: "#C16935",
    outline: "#663E26",
  },
  {
    id: "cream-fox",
    label: "Warm Cream",
    value: "#E9D1B1",
    highlight: "#FCF4E8",
    shadow: "#C8A67D",
    outline: "#685038",
  },
  {
    id: "rust",
    label: "Cinnamon Rust",
    value: "#D87856",
    highlight: "#F2AA8F",
    shadow: "#A95036",
    outline: "#5C3124",
  },
  {
    id: "cocoa",
    label: "Muted Cocoa",
    value: "#B9947A",
    highlight: "#DEC3B0",
    shadow: "#8F6A52",
    outline: "#523B2D",
  },
  {
    id: "arctic",
    label: "Silver Arctic",
    value: "#CFD7E2",
    highlight: "#F2F6FA",
    shadow: "#9FAABC",
    outline: "#475261",
  },
];

const PIPPIN_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "slate",
    label: "Charcoal Slate",
    value: "#465366",
    highlight: "#5D6B7F",
    shadow: "#323C4C",
    outline: "#27303D",
  },
  {
    id: "navy",
    label: "Midnight Blue",
    value: "#3D4F6E",
    highlight: "#566C90",
    shadow: "#2A3852",
    outline: "#1F293B",
  },
  {
    id: "lavender-mist",
    label: "Dusk Lilac",
    value: "#6B6787",
    highlight: "#8782A6",
    shadow: "#4D4966",
    outline: "#36334A",
  },
  {
    id: "mint-ice",
    label: "Glacier Sage",
    value: "#527073",
    highlight: "#6D8E92",
    shadow: "#3A5457",
    outline: "#283B3E",
  },
  {
    id: "pebble-grey",
    label: "Pebble Grey",
    value: "#68707A",
    highlight: "#848D98",
    shadow: "#4D545D",
    outline: "#343A42",
  },
];

const EMBER_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "emerald",
    label: "Forest Emerald",
    value: "#2E7D5B",
    highlight: "#5CB88A",
    shadow: "#194C38",
    outline: "#0E2B20",
  },
  {
    id: "jade",
    label: "Deep Jade",
    value: "#286D73",
    highlight: "#5AA8AD",
    shadow: "#174247",
    outline: "#0D2629",
  },
  {
    id: "obsidian",
    label: "Obsidian Pine",
    value: "#2B4642",
    highlight: "#527A74",
    shadow: "#172725",
    outline: "#0C1615",
  },
  {
    id: "ruby",
    label: "Ember Crimson",
    value: "#9C3F3E",
    highlight: "#D46E6A",
    shadow: "#632222",
    outline: "#381212",
  },
  {
    id: "plum",
    label: "Storm Violet",
    value: "#584878",
    highlight: "#8976B0",
    shadow: "#35294D",
    outline: "#1D162C",
  },
];

const REX_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "silver",
    label: "Silver Alpha",
    value: "#7E8C9E",
    highlight: "#B8C4D4",
    shadow: "#495668",
    outline: "#232B36",
  },
  {
    id: "arctic",
    label: "Arctic Frost",
    value: "#BFCAD8",
    highlight: "#EAEFF5",
    shadow: "#8594A8",
    outline: "#364252",
  },
  {
    id: "timber",
    label: "Timber Charcoal",
    value: "#6C6A68",
    highlight: "#A19E9B",
    shadow: "#42403E",
    outline: "#222120",
  },
  {
    id: "dusk",
    label: "Midnight Slate",
    value: "#53657D",
    highlight: "#869BB5",
    shadow: "#313E52",
    outline: "#1A222E",
  },
  {
    id: "ash",
    label: "Storm Ash",
    value: "#8E8077",
    highlight: "#C2B4AA",
    shadow: "#594F49",
    outline: "#2E2824",
  },
];

const GIZMO_BODY_SWATCHES: readonly CompanionSwatchOption[] = [
  {
    id: "cloud",
    label: "Soft White",
    value: "#EDF2F7",
    highlight: "#FFFFFF",
    shadow: "#C4D1E0",
    outline: "#42556B",
  },
  {
    id: "cobalt",
    label: "Metallic Blue",
    value: "#AFC6DF",
    highlight: "#DCE8F4",
    shadow: "#7A98B8",
    outline: "#324961",
  },
  {
    id: "mint-bot",
    label: "Ice Mint",
    value: "#CFE5E3",
    highlight: "#EEF8F7",
    shadow: "#98BEBB",
    outline: "#385654",
  },
  {
    id: "lavender-bot",
    label: "Soft Lilac",
    value: "#DFDCF0",
    highlight: "#F6F5FC",
    shadow: "#B4AED1",
    outline: "#464161",
  },
  {
    id: "peach-bot",
    label: "Porcelain Peach",
    value: "#F5E2D8",
    highlight: "#FCF5F2",
    shadow: "#CFB1A2",
    outline: "#5B453B",
  },
];

const ALL_COMPANION_IDS: readonly CompanionId[] = [
  "gizmo",
  "byte",
  "pixel",
  "mochi",
  "pippin",
  "rex",
  "ember",
];

export const COMPANION_STUDIO_SCHEMAS: Readonly<Record<CompanionId, CompanionStudioSchema>> =
  Object.freeze({
    byte: {
      id: "byte",
      defaultName: "Byte",
      defaultPaletteId: "byte-butter",
      defaultBodyColorId: "butter",
      defaultBellyColorId: "milk",
      defaultAccentColorId: "sky-blue",
      defaultPattern: "plain",
      defaultBodyAccessory: "backpack",
      defaultEyelashes: true,
      supportedPatterns: ["plain", "spots", "patches"],
      supportedHeadAccessories: [
        "none",
        "grad-cap",
        "beanie",
        "crown",
        "bow",
        "flower",
        "headphones",
      ],
      supportedFaceAccessories: ["none", "round-glasses", "spectacles", "sunglasses"],
      supportedBodyAccessories: ["none", "backpack", "scarf", "bow-tie"],
      supportedEffects: ["none", "sparkles", "stars", "hearts", "aura"],
      palettes: [
        {
          id: "byte-butter",
          label: "Butter Classic",
          body: "#FFF0AD",
          bodyHighlight: "#FFFDF2",
          bodyShadow: "#EDBF61",
          bodyOutline: "#6D4E35",
          belly: "#FFFDF6",
          accent: "#7AA4D2",
        },
        {
          id: "byte-cream",
          label: "Oat Cream",
          body: "#F8EED8",
          bodyHighlight: "#FFFDF8",
          bodyShadow: "#DEC9A2",
          bodyOutline: "#6B5642",
          belly: "#FFFFFF",
          accent: "#7CA896",
        },
        {
          id: "byte-peach",
          label: "Honey Peach",
          body: "#FCD5B5",
          bodyHighlight: "#FFF5EC",
          bodyShadow: "#E8A67D",
          bodyOutline: "#734B36",
          belly: "#FCEEEB",
          accent: "#D98C9B",
        },
        {
          id: "byte-lavender",
          label: "Dream Lavender",
          body: "#E3DCF5",
          bodyHighlight: "#F8F5FF",
          bodyShadow: "#BFB1E0",
          bodyOutline: "#554B70",
          belly: "#FFFFFF",
          accent: "#9E92C7",
        },
      ],
      bodySwatches: BYTE_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 62,
        headY: 25,
        headRotate: -5,
        leftEyeX: 44.5,
        rightEyeX: 79.5,
        eyeY: 64.5,
        eyeRx: 8.4,
        eyeRy: 8.7,
        neckY: 82,
        neckHalfWidth: 26,
        backpackX: 93,
        backpackY: 59.5,
        earClearanceY: 29,
        patternCenterY: 79,
        patternRadiusX: 25,
        patternRadiusY: 19,
      },
      speciesNote:
        "Supports backpack, cozy scarves, bow ties, hats, eyewear, and wing-friendly effects.",
    },
    mochi: {
      id: "mochi",
      defaultName: "Mochi",
      defaultPaletteId: "mochi-cream",
      defaultBodyColorId: "cream",
      defaultBellyColorId: "milk",
      defaultAccentColorId: "sage",
      defaultPattern: "stripes",
      defaultBodyAccessory: "collar-bell",
      defaultEyelashes: false,
      supportedPatterns: ["stripes", "plain", "spots", "patches"],
      supportedHeadAccessories: [
        "none",
        "grad-cap",
        "beanie",
        "crown",
        "bow",
        "flower",
        "headphones",
      ],
      supportedFaceAccessories: ["none", "round-glasses", "spectacles", "sunglasses"],
      supportedBodyAccessories: ["none", "collar-bell", "scarf", "bow-tie"],
      supportedEffects: ["none", "sparkles", "stars", "hearts", "aura"],
      palettes: [
        {
          id: "mochi-cream",
          label: "Cream Tabby",
          body: "#F8ECDA",
          bodyHighlight: "#FFFCF6",
          bodyShadow: "#DEC6A8",
          bodyOutline: "#6F5642",
          belly: "#FFFDF6",
          accent: "#7CA896",
        },
        {
          id: "mochi-caramel",
          label: "Latte Caramel",
          body: "#E6C29C",
          bodyHighlight: "#FBF0E4",
          bodyShadow: "#C7966B",
          bodyOutline: "#63462F",
          belly: "#FFF4CC",
          accent: "#DFB256",
        },
        {
          id: "mochi-grey",
          label: "Mist Kitten",
          body: "#D6DCE3",
          bodyHighlight: "#F4F6F9",
          bodyShadow: "#AAB4C0",
          bodyOutline: "#4B5562",
          belly: "#FFFFFF",
          accent: "#7AA4D2",
        },
        {
          id: "mochi-ginger",
          label: "Soft Ginger",
          body: "#F2C095",
          bodyHighlight: "#FFF0E0",
          bodyShadow: "#D6915D",
          bodyOutline: "#6F4428",
          belly: "#FFFDF6",
          accent: "#68809B",
        },
        {
          id: "mochi-pink",
          label: "Blossom Pink",
          body: "#F5D9DE",
          bodyHighlight: "#FFF5F7",
          bodyShadow: "#DBAEBA",
          bodyOutline: "#704D55",
          belly: "#FFFFFF",
          accent: "#D98C9B",
        },
      ],
      bodySwatches: MOCHI_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 62,
        headY: 28.5,
        headRotate: -4,
        leftEyeX: 45,
        rightEyeX: 79,
        eyeY: 64,
        eyeRx: 8.1,
        eyeRy: 8.4,
        neckY: 82.5,
        neckHalfWidth: 26,
        backpackX: 93,
        backpackY: 62,
        earClearanceY: 27,
        patternCenterY: 42,
        patternRadiusX: 24,
        patternRadiusY: 16,
      },
      speciesNote:
        "Supports subtle tabby stripes, bell collars, scarves, bows, crowns, and eyewear.",
    },
    pixel: {
      id: "pixel",
      defaultName: "Pixel",
      defaultPaletteId: "pixel-apricot",
      defaultBodyColorId: "apricot",
      defaultBellyColorId: "milk",
      defaultAccentColorId: "sky-blue",
      defaultPattern: "plain",
      defaultBodyAccessory: "bandana",
      defaultEyelashes: false,
      supportedPatterns: ["plain", "spots", "patches"],
      supportedHeadAccessories: [
        "none",
        "grad-cap",
        "beanie",
        "crown",
        "bow",
        "flower",
        "headphones",
      ],
      supportedFaceAccessories: ["none", "round-glasses", "spectacles", "sunglasses"],
      supportedBodyAccessories: ["none", "bandana", "scarf", "bow-tie", "backpack"],
      supportedEffects: ["none", "sparkles", "stars", "hearts", "aura"],
      palettes: [
        {
          id: "pixel-apricot",
          label: "Meadow Fox",
          body: "#EA9558",
          bodyHighlight: "#F9C18D",
          bodyShadow: "#C16935",
          bodyOutline: "#663E26",
          belly: "#FFFDF6",
          accent: "#7AA4D2",
        },
        {
          id: "pixel-cream",
          label: "Golden Cream",
          body: "#E9D1B1",
          bodyHighlight: "#FCF4E8",
          bodyShadow: "#C8A67D",
          bodyOutline: "#685038",
          belly: "#FFFFFF",
          accent: "#7CA896",
        },
        {
          id: "pixel-rust",
          label: "Autumn Rust",
          body: "#D87856",
          bodyHighlight: "#F2AA8F",
          bodyShadow: "#A95036",
          bodyOutline: "#5C3124",
          belly: "#FFF4CC",
          accent: "#DFB256",
        },
        {
          id: "pixel-cocoa",
          label: "Woodland Cocoa",
          body: "#B9947A",
          bodyHighlight: "#DEC3B0",
          bodyShadow: "#8F6A52",
          bodyOutline: "#523B2D",
          belly: "#FFFDF6",
          accent: "#D98C9B",
        },
        {
          id: "pixel-arctic",
          label: "Arctic Silver",
          body: "#CFD7E2",
          bodyHighlight: "#F2F6FA",
          bodyShadow: "#9FAABC",
          bodyOutline: "#475261",
          belly: "#FFFFFF",
          accent: "#68809B",
        },
      ],
      bodySwatches: PIXEL_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 62,
        headY: 29,
        headRotate: -4,
        leftEyeX: 45.5,
        rightEyeX: 78.5,
        eyeY: 63,
        eyeRx: 7.9,
        eyeRy: 8.1,
        neckY: 80.5,
        neckHalfWidth: 23,
        backpackX: 88,
        backpackY: 69,
        earClearanceY: 22,
        patternCenterY: 46,
        patternRadiusX: 22,
        patternRadiusY: 14,
      },
      speciesNote:
        "Supports bandanas, backpacks, scarves, ear-friendly hats, eyewear, and tail sparkles.",
    },
    pippin: {
      id: "pippin",
      defaultName: "Pippin",
      defaultPaletteId: "pippin-slate",
      defaultBodyColorId: "slate",
      defaultBellyColorId: "snow",
      defaultAccentColorId: "sky-blue",
      defaultPattern: "plain",
      defaultBodyAccessory: "scarf",
      defaultEyelashes: false,
      supportedPatterns: ["plain", "spots", "patches"],
      supportedHeadAccessories: [
        "none",
        "grad-cap",
        "beanie",
        "crown",
        "bow",
        "flower",
        "headphones",
      ],
      supportedFaceAccessories: ["none", "round-glasses", "spectacles", "sunglasses"],
      supportedBodyAccessories: ["none", "scarf", "bow-tie", "backpack"],
      supportedEffects: ["none", "sparkles", "stars", "hearts", "aura"],
      palettes: [
        {
          id: "pippin-slate",
          label: "Classic Slate",
          body: "#465366",
          bodyHighlight: "#5D6B7F",
          bodyShadow: "#323C4C",
          bodyOutline: "#27303D",
          belly: "#FFFFFF",
          accent: "#7AA4D2",
        },
        {
          id: "pippin-navy",
          label: "Polar Navy",
          body: "#3D4F6E",
          bodyHighlight: "#566C90",
          bodyShadow: "#2A3852",
          bodyOutline: "#1F293B",
          belly: "#EEF3F8",
          accent: "#DFB256",
        },
        {
          id: "pippin-lilac",
          label: "Dusk Lilac",
          body: "#6B6787",
          bodyHighlight: "#8782A6",
          bodyShadow: "#4D4966",
          bodyOutline: "#36334A",
          belly: "#FFFFFF",
          accent: "#9E92C7",
        },
        {
          id: "pippin-mint",
          label: "Glacier Sage",
          body: "#527073",
          bodyHighlight: "#6D8E92",
          bodyShadow: "#3A5457",
          bodyOutline: "#283B3E",
          belly: "#FFFDF6",
          accent: "#7CA896",
        },
      ],
      bodySwatches: PIPPIN_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 62,
        headY: 24.5,
        headRotate: -5,
        leftEyeX: 45.5,
        rightEyeX: 78.5,
        eyeY: 59,
        eyeRx: 7.9,
        eyeRy: 8.2,
        neckY: 77,
        neckHalfWidth: 27,
        backpackX: 93,
        backpackY: 60,
        earClearanceY: 27,
        patternCenterY: 39,
        patternRadiusX: 20,
        patternRadiusY: 12,
      },
      speciesNote:
        "Supports cozy scarves, bow ties, explorer packs, hats, headphones, and eyewear.",
    },
    ember: {
      id: "ember",
      defaultName: "Ember",
      defaultPaletteId: "ember-emerald",
      defaultBodyColorId: "emerald",
      defaultBellyColorId: "butter-cream",
      defaultAccentColorId: "amber",
      defaultPattern: "plain",
      defaultIrisColor: "amber",
      defaultBodyAccessory: "none",
      defaultEyelashes: false,
      defaultHornStyle: "curved",
      supportedHornStyles: ["curved", "swept", "crowned"],
      supportedPatterns: ["plain", "spots", "patches"],
      supportedHeadAccessories: ["none", "crown", "grad-cap"],
      supportedFaceAccessories: ["none"],
      supportedBodyAccessories: ["none", "bandana", "scarf"],
      supportedEffects: ["none", "sparkles", "stars", "aura"],
      colorLabels: {
        body: "Scale color",
        belly: "Belly plate color",
        accent: "Wing membrane color",
      },
      palettes: [
        {
          id: "ember-emerald",
          label: "Forest Emerald",
          body: "#2E7D5B",
          bodyHighlight: "#5CB88A",
          bodyShadow: "#194C38",
          bodyOutline: "#0E2B20",
          belly: "#FFF4CC",
          accent: "#DFB256",
        },
        {
          id: "ember-jade",
          label: "Deep Jade",
          body: "#286D73",
          bodyHighlight: "#5AA8AD",
          bodyShadow: "#174247",
          bodyOutline: "#0D2629",
          belly: "#EEF3F8",
          accent: "#7AA4D2",
        },
        {
          id: "ember-obsidian",
          label: "Obsidian Pine",
          body: "#2B4642",
          bodyHighlight: "#527A74",
          bodyShadow: "#172725",
          bodyOutline: "#0C1615",
          belly: "#FFF4CC",
          accent: "#7CA896",
        },
        {
          id: "ember-ruby",
          label: "Ember Crimson",
          body: "#9C3F3E",
          bodyHighlight: "#D46E6A",
          bodyShadow: "#632222",
          bodyOutline: "#381212",
          belly: "#FCEEEB",
          accent: "#DFB256",
        },
      ],
      bodySwatches: EMBER_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 121,
        headY: 42,
        headRotate: -10,
        leftEyeX: 132,
        rightEyeX: 146,
        eyeY: 59,
        eyeRx: 6,
        eyeRy: 4,
        neckY: 82,
        neckHalfWidth: 16,
        backpackX: 82,
        backpackY: 82,
        earClearanceY: 36,
        patternCenterY: 96,
        patternRadiusX: 28,
        patternRadiusY: 16,
      },
      speciesNote:
        "Full-body young dragon with independent wings, four clawed legs, sweeping tail, horn styles, and ember breath.",
    },
    rex: {
      id: "rex",
      defaultName: "Rex",
      defaultPaletteId: "rex-silver",
      defaultBodyColorId: "silver",
      defaultBellyColorId: "milk",
      defaultAccentColorId: "slate",
      defaultPattern: "plain",
      defaultIrisColor: "amber",
      defaultBodyAccessory: "none",
      defaultEyelashes: false,
      defaultEarDetail: "tufted",
      supportedEarDetails: ["classic", "tufted", "notched"],
      supportedPatterns: ["plain", "patches", "spots"],
      supportedHeadAccessories: ["none", "crown", "grad-cap"],
      supportedFaceAccessories: ["none"],
      supportedBodyAccessories: ["none", "bandana", "scarf", "hoodie"],
      supportedEffects: ["none", "sparkles", "stars", "aura"],
      colorLabels: {
        body: "Coat fur color",
        belly: "Undercoat & chest",
        accent: "Accent & gear color",
      },
      palettes: [
        {
          id: "rex-silver",
          label: "Silver Alpha",
          body: "#7E8C9E",
          bodyHighlight: "#B8C4D4",
          bodyShadow: "#495668",
          bodyOutline: "#232B36",
          belly: "#FFFDF6",
          accent: "#68809B",
        },
        {
          id: "rex-arctic",
          label: "Arctic Frost",
          body: "#BFCAD8",
          bodyHighlight: "#EAEFF5",
          bodyShadow: "#8594A8",
          bodyOutline: "#364252",
          belly: "#FFFFFF",
          accent: "#7AA4D2",
        },
        {
          id: "rex-timber",
          label: "Timber Charcoal",
          body: "#6C6A68",
          bodyHighlight: "#A19E9B",
          bodyShadow: "#42403E",
          bodyOutline: "#222120",
          belly: "#FFFDF6",
          accent: "#7CA896",
        },
        {
          id: "rex-dusk",
          label: "Midnight Slate",
          body: "#53657D",
          bodyHighlight: "#869BB5",
          bodyShadow: "#313E52",
          bodyOutline: "#1A222E",
          belly: "#EEF3F8",
          accent: "#DFB256",
        },
      ],
      bodySwatches: REX_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 121,
        headY: 31,
        headRotate: -6,
        leftEyeX: 132,
        rightEyeX: 146,
        eyeY: 57,
        eyeRx: 5.5,
        eyeRy: 3.4,
        neckY: 79,
        neckHalfWidth: 18,
        backpackX: 82,
        backpackY: 80,
        earClearanceY: 26,
        patternCenterY: 90,
        patternRadiusX: 30,
        patternRadiusY: 16,
      },
      speciesNote:
        "Full-body alpha wolf with thick layered fur, four-legged gait, ear styles, and rugged bandana/scarf/hoodie gear.",
    },
    gizmo: {
      id: "gizmo",
      defaultName: "Gizmo",
      defaultPaletteId: "gizmo-cloud",
      defaultBodyColorId: "cloud",
      defaultBellyColorId: "mist",
      defaultAccentColorId: "sky-blue",
      defaultPattern: "plain",
      defaultIrisColor: "sky",
      defaultBodyAccessory: "none",
      defaultEyelashes: false,
      supportedPatterns: ["plain", "spots", "patches"],
      supportedHeadAccessories: [
        "none",
        "grad-cap",
        "beanie",
        "crown",
        "bow",
        "flower",
        "headphones",
      ],
      supportedFaceAccessories: ["none", "round-glasses", "spectacles", "sunglasses"],
      supportedBodyAccessories: ["none", "scarf", "bow-tie", "backpack"],
      supportedEffects: ["none", "sparkles", "stars", "hearts", "aura"],
      palettes: [
        {
          id: "gizmo-cloud",
          label: "Cloud Cobalt",
          body: "#EDF2F7",
          bodyHighlight: "#FFFFFF",
          bodyShadow: "#C4D1E0",
          bodyOutline: "#42556B",
          belly: "#EEF3F8",
          accent: "#7AA4D2",
        },
        {
          id: "gizmo-cobalt",
          label: "Metallic Blue",
          body: "#AFC6DF",
          bodyHighlight: "#DCE8F4",
          bodyShadow: "#7A98B8",
          bodyOutline: "#324961",
          belly: "#FFFFFF",
          accent: "#68809B",
        },
        {
          id: "gizmo-mint",
          label: "Ice Circuit",
          body: "#CFE5E3",
          bodyHighlight: "#EEF8F7",
          bodyShadow: "#98BEBB",
          bodyOutline: "#385654",
          belly: "#FFFFFF",
          accent: "#7CA896",
        },
        {
          id: "gizmo-lilac",
          label: "Lavender Core",
          body: "#DFDCF0",
          bodyHighlight: "#F6F5FC",
          bodyShadow: "#B4AED1",
          bodyOutline: "#464161",
          belly: "#FFFFFF",
          accent: "#9E92C7",
        },
      ],
      bodySwatches: GIZMO_BODY_SWATCHES,
      bellySwatches: SHARED_BELLY_SWATCHES,
      accentSwatches: SHARED_ACCENT_SWATCHES,
      anchors: {
        headX: 62,
        headY: 26,
        headRotate: -4,
        leftEyeX: 47,
        rightEyeX: 77,
        eyeY: 61.5,
        eyeRx: 7.4,
        eyeRy: 8.1,
        neckY: 89,
        neckHalfWidth: 28,
        backpackX: 98,
        backpackY: 64,
        earClearanceY: 28,
        patternCenterY: 94,
        patternRadiusX: 20,
        patternRadiusY: 10,
      },
      speciesNote:
        "Ultra-round squishy porcelain orb with giant glowing OLED eyes, floating dewdrop dot, hats, and eyewear.",
    },
  });

export function getCompanionStudioSchema(id: CompanionId): CompanionStudioSchema {
  return COMPANION_STUDIO_SCHEMAS[id] ?? COMPANION_STUDIO_SCHEMAS.byte;
}

export function getDefaultCustomization(id: CompanionId): CompanionCustomization {
  const schema = getCompanionStudioSchema(id);
  return {
    customName: schema.defaultName,
    paletteId: schema.defaultPaletteId,
    bodyColorId: schema.defaultBodyColorId,
    bellyColorId: schema.defaultBellyColorId,
    accentColorId: schema.defaultAccentColorId,
    pattern: schema.defaultPattern,
    eyeStyle: "classic",
    irisColor: schema.defaultIrisColor ?? "espresso",
    eyeScale: "default",
    blushStyle: "rosy",
    eyelashes: schema.defaultEyelashes,
    browStyle: "natural",
    headAccessory: "none",
    faceAccessory: "none",
    bodyAccessory: schema.defaultBodyAccessory,
    effectAccessory: "none",
    animationPersonality: "playful",
    ...(schema.defaultHornStyle ? { hornStyle: schema.defaultHornStyle } : {}),
    ...(schema.defaultEarDetail ? { earDetail: schema.defaultEarDetail } : {}),
  };
}

export function sanitizePetName(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  // Strip control characters and collapse whitespace cleanly.
  const cleaned = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_COMPANION_NAME_LENGTH)
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

export function validatePetNameInput(raw: string): {
  valid: boolean;
  cleaned: string;
  error?: string;
} {
  const cleaned = raw
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) {
    return { valid: false, cleaned: "", error: "Please enter a name (1–20 characters)." };
  }
  if (cleaned.length > MAX_COMPANION_NAME_LENGTH) {
    return {
      valid: false,
      cleaned: cleaned.slice(0, MAX_COMPANION_NAME_LENGTH),
      error: `Keep the name under ${MAX_COMPANION_NAME_LENGTH} characters.`,
    };
  }
  return { valid: true, cleaned };
}

export function getCustomizationsStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${CUSTOMIZATIONS_STORAGE_PREFIX}${safeOwner}`;
}

export function validateCustomization(id: CompanionId, raw: unknown): CompanionCustomization {
  const schema = getCompanionStudioSchema(id);
  const defaults = getDefaultCustomization(id);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return defaults;
  }

  const rec = raw as Partial<Record<keyof CompanionCustomization, unknown>>;

  const paletteIds = new Set(schema.palettes.map((p) => p.id));
  const bodyIds = new Set(schema.bodySwatches.map((s) => s.id));
  const bellyIds = new Set(schema.bellySwatches.map((s) => s.id));
  const accentIds = new Set(schema.accentSwatches.map((s) => s.id));
  const patternIds = new Set<string>(schema.supportedPatterns);
  const headIds = new Set<string>(schema.supportedHeadAccessories);
  const faceIds = new Set<string>(schema.supportedFaceAccessories);
  const bodyAccIds = new Set<string>(schema.supportedBodyAccessories);
  const effectIds = new Set<string>(schema.supportedEffects);
  const eyeStyleIds = new Set<string>(EYE_STYLE_META.map((e) => e.id));
  const blushIds = new Set<string>(BLUSH_STYLE_META.map((b) => b.id));
  const browIds = new Set<string>(BROW_STYLE_META.map((b) => b.id));
  const irisIds = new Set<string>(Object.keys(IRIS_COLORS));
  const scaleIds = new Set<string>(Object.keys(EYE_SCALE_FACTORS));
  const personalityIds = new Set<string>(ANIMATION_PERSONALITY_META.map((p) => p.id));
  const hornIds = schema.supportedHornStyles ? new Set<string>(schema.supportedHornStyles) : null;
  const earIds = schema.supportedEarDetails ? new Set<string>(schema.supportedEarDetails) : null;

  return {
    customName: sanitizePetName(rec.customName, defaults.customName),
    paletteId:
      typeof rec.paletteId === "string" &&
      (rec.paletteId === "custom" || paletteIds.has(rec.paletteId))
        ? rec.paletteId
        : defaults.paletteId,
    bodyColorId:
      typeof rec.bodyColorId === "string" && bodyIds.has(rec.bodyColorId)
        ? rec.bodyColorId
        : defaults.bodyColorId,
    bellyColorId:
      typeof rec.bellyColorId === "string" && bellyIds.has(rec.bellyColorId)
        ? rec.bellyColorId
        : defaults.bellyColorId,
    accentColorId:
      typeof rec.accentColorId === "string" && accentIds.has(rec.accentColorId)
        ? rec.accentColorId
        : defaults.accentColorId,
    pattern:
      typeof rec.pattern === "string" && patternIds.has(rec.pattern)
        ? (rec.pattern as CompanionPatternId)
        : defaults.pattern,
    eyeStyle:
      typeof rec.eyeStyle === "string" && eyeStyleIds.has(rec.eyeStyle)
        ? (rec.eyeStyle as CompanionEyeStyle)
        : defaults.eyeStyle,
    irisColor:
      typeof rec.irisColor === "string" && irisIds.has(rec.irisColor)
        ? (rec.irisColor as CompanionIrisColorId)
        : defaults.irisColor,
    eyeScale:
      typeof rec.eyeScale === "string" && scaleIds.has(rec.eyeScale)
        ? (rec.eyeScale as CompanionEyeScale)
        : defaults.eyeScale,
    blushStyle:
      typeof rec.blushStyle === "string" && blushIds.has(rec.blushStyle)
        ? (rec.blushStyle as CompanionBlushStyle)
        : defaults.blushStyle,
    eyelashes: typeof rec.eyelashes === "boolean" ? rec.eyelashes : defaults.eyelashes,
    browStyle:
      typeof rec.browStyle === "string" && browIds.has(rec.browStyle)
        ? (rec.browStyle as CompanionBrowStyle)
        : defaults.browStyle,
    headAccessory:
      typeof rec.headAccessory === "string" && headIds.has(rec.headAccessory)
        ? (rec.headAccessory as HeadAccessoryId)
        : defaults.headAccessory,
    faceAccessory:
      typeof rec.faceAccessory === "string" && faceIds.has(rec.faceAccessory)
        ? (rec.faceAccessory as FaceAccessoryId)
        : defaults.faceAccessory,
    bodyAccessory:
      typeof rec.bodyAccessory === "string" && bodyAccIds.has(rec.bodyAccessory)
        ? (rec.bodyAccessory as BodyAccessoryId)
        : defaults.bodyAccessory,
    effectAccessory:
      typeof rec.effectAccessory === "string" && effectIds.has(rec.effectAccessory)
        ? (rec.effectAccessory as EffectAccessoryId)
        : defaults.effectAccessory,
    animationPersonality:
      typeof rec.animationPersonality === "string" && personalityIds.has(rec.animationPersonality)
        ? (rec.animationPersonality as CompanionAnimationPersonality)
        : defaults.animationPersonality,
    ...(hornIds
      ? {
          hornStyle:
            typeof rec.hornStyle === "string" && hornIds.has(rec.hornStyle)
              ? (rec.hornStyle as CompanionHornStyle)
              : defaults.hornStyle,
        }
      : {}),
    ...(earIds
      ? {
          earDetail:
            typeof rec.earDetail === "string" && earIds.has(rec.earDetail)
              ? (rec.earDetail as CompanionEarDetail)
              : defaults.earDetail,
        }
      : {}),
  };
}

export function resolveCustomizationColors(
  id: CompanionId,
  config: CompanionCustomization,
): {
  body: CompanionSwatchOption;
  belly: CompanionBellySwatch;
  accent: CompanionAccentSwatch;
  iris: { label: string; top: string; mid: string; glow: string };
  blush: { color: string; opacity: number };
} {
  const schema = getCompanionStudioSchema(id);
  const body =
    schema.bodySwatches.find((s) => s.id === config.bodyColorId) ?? schema.bodySwatches[0];
  const belly =
    schema.bellySwatches.find((s) => s.id === config.bellyColorId) ?? schema.bellySwatches[0];
  const accent =
    schema.accentSwatches.find((s) => s.id === config.accentColorId) ?? schema.accentSwatches[0];
  const iris = IRIS_COLORS[config.irisColor] ?? IRIS_COLORS.espresso;
  const blushMeta = BLUSH_STYLE_META.find((b) => b.id === config.blushStyle) ?? BLUSH_STYLE_META[2];
  return {
    body,
    belly,
    accent,
    iris,
    blush: { color: blushMeta.color, opacity: blushMeta.opacity },
  };
}

export function parseCustomizationsMap(raw: string | null | undefined): CompanionCustomizationMap {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const record = parsed as Record<string, unknown>;
    const result: CompanionCustomizationMap = {};
    for (const id of ALL_COMPANION_IDS) {
      if (id in record) {
        result[id] = validateCustomization(id, record[id]);
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function serializeCustomizationsMap(map: CompanionCustomizationMap): string {
  const clean: CompanionCustomizationMap = {};
  for (const id of ALL_COMPANION_IDS) {
    if (map[id]) {
      clean[id] = validateCustomization(id, map[id]);
    }
  }
  return JSON.stringify(clean);
}

export function randomizeCustomization(
  id: CompanionId,
  existingName?: string,
  rng: () => number = Math.random,
): CompanionCustomization {
  const schema = getCompanionStudioSchema(id);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)] ?? items[0];

  const palette = pick(schema.palettes);
  const accent = pick(schema.accentSwatches);
  const pattern = pick(schema.supportedPatterns);
  const head = pick(schema.supportedHeadAccessories);
  const face = rng() < 0.55 ? pick(schema.supportedFaceAccessories) : "none";
  const body = pick(schema.supportedBodyAccessories);
  const effect = rng() < 0.65 ? pick(schema.supportedEffects) : "none";
  const eyeStyle = pick(EYE_STYLE_META).id;
  const irisColor = pick(Object.keys(IRIS_COLORS) as CompanionIrisColorId[]);
  const eyeScale = pick(Object.keys(EYE_SCALE_FACTORS) as CompanionEyeScale[]);
  const blushStyle = pick(BLUSH_STYLE_META.filter((b) => b.id !== "none")).id;
  const browStyle = pick(BROW_STYLE_META).id;
  const animationPersonality = pick(ANIMATION_PERSONALITY_META).id;

  return validateCustomization(id, {
    customName: sanitizePetName(existingName, schema.defaultName),
    paletteId: palette.id,
    bodyColorId:
      schema.bodySwatches.find((s) => s.value === palette.body)?.id ?? schema.defaultBodyColorId,
    bellyColorId:
      schema.bellySwatches.find((s) => s.value === palette.belly)?.id ?? schema.defaultBellyColorId,
    accentColorId: accent.id,
    pattern,
    eyeStyle,
    irisColor,
    eyeScale,
    blushStyle,
    eyelashes: rng() < 0.5,
    browStyle,
    headAccessory: head,
    faceAccessory: face,
    bodyAccessory: body,
    effectAccessory: effect,
    animationPersonality,
    ...(schema.supportedHornStyles ? { hornStyle: pick(schema.supportedHornStyles) } : {}),
    ...(schema.supportedEarDetails ? { earDetail: pick(schema.supportedEarDetails) } : {}),
  });
}

export function getAnimationPersonalityMultipliers(personality: CompanionAnimationPersonality) {
  return (
    ANIMATION_PERSONALITY_META.find((p) => p.id === personality) ?? ANIMATION_PERSONALITY_META[1]
  );
}

export function customizationsEqual(a: CompanionCustomization, b: CompanionCustomization): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
