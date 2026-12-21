import type { PetMood } from "./pet-engine.ts";
import { PET_DIALOGUES, type DialogueCategory } from "./pet-dialogue.ts";

export type CompanionId = "byte" | "mochi" | "pixel" | "pippin" | "ember" | "rex" | "gizmo";

export interface CompanionMotionPersonality {
  /** Multiplier applied to movement speed while roaming. */
  speedMultiplier: number;
  /** Stride length in px governing foot/paw/flipper animation cadence. */
  stridePx: number;
  /** Maximum horizontal distance per roaming step. */
  maxStepMultiplier: number;
  /** Whether this companion can perform brief hovering flight sequences. */
  canHover: boolean;
  /** Relative action weight multipliers layered onto the current mood profile. */
  weightMultipliers: Partial<
    Record<"walking" | "pausing" | "curious" | "hopping" | "taking_off" | "resting", number>
  >;
  /** Friendly description shown in character preview and settings. */
  movementStyle: string;
}

export interface CompanionPalette {
  /** Soft pastel stage glow in light mode. */
  stageLight: string;
  /** Soft pastel stage glow in dark mode. */
  stageDark: string;
  /** Subtle accent swatch used in selection indicators. */
  accent: string;
}

export interface CompanionDefinition {
  id: CompanionId;
  name: string;
  species: string;
  tagline: string;
  personality: string;
  traits: readonly string[];
  palette: CompanionPalette;
  motionPersonality: CompanionMotionPersonality;
  dialogues: Partial<Record<DialogueCategory, readonly string[]>>;
  staticHint: string;
  roamingHint: string;
  supportsCosmetics: true;
  /** Short CSS animation modifier name applied to SVG container. */
  animationStyle: "duck" | "cat" | "fox" | "penguin" | "dragon" | "wolf" | "robot";
}

export const DEFAULT_COMPANION_ID: CompanionId = "gizmo";

export const COMPANION_REGISTRY: Readonly<Record<CompanionId, CompanionDefinition>> = Object.freeze(
  {
    byte: {
      id: "byte",
      name: "Byte",
      species: "Baby Duck",
      tagline: "Playful and cheerful.",
      personality: "Waddles cheerfully, flaps tiny wings, and celebrates every accepted pass.",
      traits: ["Waddling walk", "Wing flaps", "Brief hovers"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(255, 244, 198, 0.88) 0%, rgba(220, 236, 255, 0.48) 54%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(255, 240, 173, 0.16) 0%, rgba(147, 188, 232, 0.16) 54%, transparent 78%)",
        accent: "#E7BD5A",
      },
      motionPersonality: {
        speedMultiplier: 1,
        stridePx: 26,
        maxStepMultiplier: 1,
        canHover: true,
        weightMultipliers: {
          walking: 1,
          pausing: 1,
          curious: 1,
          hopping: 1,
          taking_off: 1,
          resting: 1,
        },
        movementStyle: "Gentle waddle, tiny wing flaps, playful hops, and brief hovers.",
      },
      dialogues: PET_DIALOGUES,
      staticHint: "Byte stays cosy where you place it.",
      roamingHint: "Byte wanders gently near its home spot.",
      supportsCosmetics: true,
      animationStyle: "duck",
    },
    mochi: {
      id: "mochi",
      name: "Mochi",
      species: "Baby Cat",
      tagline: "Calm and curious.",
      personality: "Pads softly beside your workspace with a gently swaying tail and quiet purrs.",
      traits: ["Soft paws", "Tail sway", "Gentle stretches"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(246, 235, 224, 0.9) 0%, rgba(224, 237, 231, 0.52) 54%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(244, 224, 206, 0.16) 0%, rgba(154, 194, 178, 0.15) 54%, transparent 78%)",
        accent: "#88B0A0",
      },
      motionPersonality: {
        speedMultiplier: 0.9,
        stridePx: 28,
        maxStepMultiplier: 0.95,
        canHover: false,
        weightMultipliers: {
          walking: 0.95,
          pausing: 1.1,
          curious: 1.35,
          hopping: 0.75,
          taking_off: 0,
          resting: 1.5,
        },
        movementStyle: "Quiet paw steps, swaying tail, cozy stretches, and soft little hops.",
      },
      dialogues: {
        solved: [
          "Purrfect pass! ✨",
          "Clean solution! My tail is swishing!",
          "Another one solved—soft paws salute you!",
        ],
        milestone: [
          "Look how calm and sharp you're getting!",
          "New level unlocked! Time for a happy stretch.",
          "Your little kitten is proud of you!",
        ],
        returning: [
          "Mrrp! You're back!",
          "I saved your warm spot right here.",
          "Ready for a quiet coding session?",
        ],
        practicing: [
          "Take it slow. Every edge case reveals itself.",
          "Watching quietly—you've got this.",
          "One steady paw at a time.",
        ],
        sleepy: [
          "Curled up for a little catnap.",
          "No hurry—stretch when you're ready.",
          "*soft purr* Five more minutes, or one easy problem?",
        ],
        missing: [
          "It's been quiet on the desk... I saved your sunny spot. 🥺",
          "Always glad to curl up here whenever you return.",
        ],
        idle: ["Mrrp! Hi there.", "Ready when you are.", "Keeping the desk cosy."],
        happy: ["Tail's swaying happily for you!", "Such smooth momentum today!"],
        playful: [
          "*tiny paw boop*",
          "Is that a recursive nap or a loop?",
          "I'd knock that O(n²) off the table.",
          "Purr-haps one more test case?",
        ],
      },
      staticHint: "Mochi naps peacefully where you place it.",
      roamingHint: "Mochi pads softly and curls up near its home spot.",
      supportsCosmetics: true,
      animationStyle: "cat",
    },
    pixel: {
      id: "pixel",
      name: "Pixel",
      species: "Baby Fox",
      tagline: "Clever and adventurous.",
      personality: "Trots lightly with perked ears, curious head tilts, and a fluffy tail.",
      traits: ["Agile trot", "Fluffy tail", "Playful jumps"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(254, 233, 214, 0.9) 0%, rgba(226, 235, 244, 0.5) 54%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(242, 168, 114, 0.16) 0%, rgba(122, 156, 186, 0.15) 54%, transparent 78%)",
        accent: "#DE864E",
      },
      motionPersonality: {
        speedMultiplier: 1.24,
        stridePx: 25,
        maxStepMultiplier: 1.12,
        canHover: false,
        weightMultipliers: {
          walking: 1.25,
          pausing: 0.8,
          curious: 1.55,
          hopping: 1.65,
          taking_off: 0,
          resting: 0.7,
        },
        movementStyle: "Light agile trot, bouncy tail wag, curious tilts, and playful jumps.",
      },
      dialogues: {
        solved: [
          "Sharp thinking! Solved!",
          "Clever fox approves! Nice pass!",
          "Boom—onto the next trail!",
        ],
        milestone: [
          "New level unlocked! Ears perked sky-high!",
          "Look at that problem-solving streak!",
          "Trail leveled up! Let's keep exploring!",
        ],
        returning: [
          "You're back! Ready to chase a new pattern?",
          "Ears perked—I knew you'd be back!",
          "Let's track down a tricky one!",
        ],
        practicing: [
          "Spot the invariant—it's hiding nearby.",
          "I'm keeping an ear out for edge cases.",
          "Clever ideas take a quiet moment.",
        ],
        sleepy: [
          "Fluffy tail tucked in for a breather.",
          "Taking a quiet pause by the trail.",
          "Ready to pounce whenever you are.",
        ],
        missing: [
          "Been watching the trail for you... missed our coding runs. 🥺",
          "Always excited to explore the next problem with you.",
        ],
        idle: ["Ears perked! Hi!", "Ready for a clever puzzle?", "Sniffing out clean solutions."],
        happy: ["Tail wagging—great flow today!", "So sharp! Loving this pace!"],
        playful: [
          "*curious head tilt*",
          "Binary search finds snacks faster too.",
          "Did someone say graph traversal?",
          "One quick hop before the next problem!",
        ],
      },
      staticHint: "Pixel keeps lookout right where you place it.",
      roamingHint: "Pixel trots playfully and explores near its home spot.",
      supportsCosmetics: true,
      animationStyle: "fox",
    },
    pippin: {
      id: "pippin",
      name: "Pippin",
      species: "Baby Penguin",
      tagline: "Gentle and happy.",
      personality: "Waddles happily with soft flipper waves, cheerful hops, and steady balance.",
      traits: ["Cheerful waddle", "Flipper waves", "Playful balancing"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(226, 238, 250, 0.9) 0%, rgba(235, 240, 246, 0.65) 56%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(139, 178, 224, 0.16) 0%, rgba(100, 116, 139, 0.16) 54%, transparent 78%)",
        accent: "#6B95C4",
      },
      motionPersonality: {
        speedMultiplier: 0.95,
        stridePx: 24,
        maxStepMultiplier: 0.96,
        canHover: false,
        weightMultipliers: {
          walking: 1.2,
          pausing: 1,
          curious: 1.15,
          hopping: 1.35,
          taking_off: 0,
          resting: 1.1,
        },
        movementStyle: "Sweet penguin waddle, flipper waves, joyful hops, and gentle balancing.",
      },
      dialogues: {
        solved: [
          "Happy flipper claps! You solved it!",
          "Ice-cool execution! Passed!",
          "Waddle-dance celebration time!",
        ],
        milestone: [
          "New level unlocked! Flippers up!",
          "So steady, so bright—proud of you!",
          "Look at how far we've waddled!",
        ],
        returning: [
          "Hooray, you're back!",
          "Saved you a front-row spot!",
          "Ready for a cool little session?",
        ],
        practicing: [
          "Keep steady—you're doing great.",
          "Cool head, warm scarf, clean logic.",
          "Take your time. We've got this!",
        ],
        sleepy: [
          "Tucked in warm and cozy.",
          "Resting my little flippers for now.",
          "A short break helps the mind stay crisp.",
        ],
        missing: [
          "It's been chilly and quiet... missed waddling through problems with you. 🥺",
          "Whenever you're ready, my flippers are cheering for you.",
        ],
        idle: [
          "Hi friend! Ready to code?",
          "Waddling by to say hello!",
          "Keeping things cool today.",
        ],
        happy: ["Flippers clapping softly!", "Smooth sailing—great progress!"],
        playful: [
          "*gentle side-to-side waddle*",
          "Cool solutions only—no melting edge cases!",
          "Balancing O(1) space like a pro.",
          "*happy tiny flipper wave*",
        ],
      },
      staticHint: "Pippin stands happily where you place it.",
      roamingHint: "Pippin waddles and hops cheerfully near its home spot.",
      supportsCosmetics: true,
      animationStyle: "penguin",
    },
    ember: {
      id: "ember",
      name: "Ember",
      species: "Young Dragon",
      tagline: "Fierce and fearless.",
      personality:
        "Commands emerald-scaled wings, a sweeping spade tail, and glowing embers on every victory.",
      traits: ["Fantasy wings", "Quadruped stride", "Ember breath"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(196, 232, 212, 0.9) 0%, rgba(250, 224, 184, 0.56) 56%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(44, 138, 98, 0.24) 0%, rgba(226, 132, 58, 0.16) 56%, transparent 78%)",
        accent: "#2E8A62",
      },
      motionPersonality: {
        speedMultiplier: 1.08,
        stridePx: 29,
        maxStepMultiplier: 1.08,
        canHover: true,
        weightMultipliers: {
          walking: 1.12,
          pausing: 0.9,
          curious: 1.15,
          hopping: 1.05,
          taking_off: 1.35,
          resting: 0.95,
        },
        movementStyle:
          "Confident four-legged prowl, wing stretches, sweeping tail, and soaring short flights.",
      },
      dialogues: {
        solved: [
          "Victory roar! *burst of golden embers*",
          "Crushed that problem cleanly. Legendary pass!",
          "Wings wide—another challenge conquered!",
        ],
        milestone: [
          "Level up! My scales shimmer sharper.",
          "Stronger wings, sharper logic—well earned!",
          "A hoard of XP claimed! *proud wing spread*",
        ],
        returning: [
          "Back for the next challenge?",
          "The embers flared the moment you returned.",
          "Let's take down a hard graph today.",
        ],
        practicing: [
          "Hold steady. Break down the pattern first.",
          "No edge case escapes a dragon's eye.",
          "Sharp focus beats brute force every time.",
        ],
        sleepy: [
          "*soft warm exhale* Resting wings for now.",
          "Coiled up quietly—call when the next quest starts.",
          "Even legends recharge between runs.",
        ],
        missing: [
          "Been keeping watch quietly... missed taking on challenges with you. 🥺",
          "My wings are ready whenever you return.",
        ],
        idle: ["Standing guard.", "*quiet wing stretch* Ready?", "Eyes sharp—let's code."],
        happy: ["Tail sweeping with quiet pride.", "Momentum is blazing nicely!"],
        playful: [
          "*flexes claws and exhales a spark*",
          "Not even a dynamic programming dragon slows us down.",
          "Let's turn that O(n^2) to ash.",
          "*slow sweeping wing flare*",
        ],
      },
      staticHint: "Ember stands guard where you place it.",
      roamingHint: "Ember prowls and takes short flights near its home spot.",
      supportsCosmetics: true,
      animationStyle: "dragon",
    },
    rex: {
      id: "rex",
      name: "Rex",
      species: "Alpha Wolf",
      tagline: "Bold and loyal.",
      personality:
        "Stands proud in a thick layered silver coat with steady four-legged stride and alert ears.",
      traits: ["Layered coat", "Four-legged gait", "Alert ears"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(220, 228, 238, 0.92) 0%, rgba(196, 214, 236, 0.56) 56%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(124, 146, 174, 0.22) 0%, rgba(84, 122, 168, 0.16) 56%, transparent 78%)",
        accent: "#5D7594",
      },
      motionPersonality: {
        speedMultiplier: 1.16,
        stridePx: 30,
        maxStepMultiplier: 1.12,
        canHover: false,
        weightMultipliers: {
          walking: 1.3,
          pausing: 0.95,
          curious: 1.3,
          hopping: 0.95,
          taking_off: 0,
          resting: 1.05,
        },
        movementStyle:
          "Athletic wolf stride, stabilized head, sweeping tail, ear perks, and calm rest.",
      },
      dialogues: {
        solved: [
          "Awoo! Clean execution!",
          "Locked on target—passed every case!",
          "Strong run. Right by your side.",
        ],
        milestone: [
          "Level up! The pack grows stronger!",
          "Look at that climb—earned every point.",
          "Sharper instincts with every problem solved.",
        ],
        returning: [
          "Welcome back. Held your spot.",
          "Ears up—good to have you back on the trail.",
          "Ready to hunt down the next problem?",
        ],
        practicing: [
          "Steady pace. Trace every edge case.",
          "Stay sharp—you've got this.",
          "Holding the flank while you think it through.",
        ],
        sleepy: [
          "Resting low beside the desk.",
          "Keeping one ear tuned in while I recharge.",
          "Ready to run again whenever you are.",
        ],
        missing: [
          "It's been quiet on the ridge... missed running problems with you. 🥺",
          "Still keeping watch right here for you.",
        ],
        idle: ["Watchful and ready.", "*slow steady tail sweep*", "Tracking your streak."],
        happy: ["Tail swinging proud—solid momentum!", "Strong work leading the pack."],
        playful: [
          "*low confident howl*",
          "A true alpha checks integer overflow.",
          "*perks tufted ears alertly*",
          "One more run before we call it?",
        ],
      },
      staticHint: "Rex stands watch loyally where you place it.",
      roamingHint: "Rex patrols steadily near its home spot.",
      supportsCosmetics: true,
      animationStyle: "wolf",
    },
    gizmo: {
      id: "gizmo",
      name: "Gizmo",
      species: "Mini Robot",
      tagline: "Clever and funny.",
      personality:
        "Beeps cheerfully with glowing LED eyes, a bobbing antenna, and soft hover jets.",
      traits: ["LED eyes", "Antenna bob", "Hover jets"],
      palette: {
        stageLight:
          "radial-gradient(ellipse at 50% 60%, rgba(226, 244, 250, 0.92) 0%, rgba(215, 228, 246, 0.6) 56%, transparent 78%)",
        stageDark:
          "radial-gradient(ellipse at 50% 60%, rgba(92, 198, 224, 0.16) 0%, rgba(100, 134, 176, 0.16) 56%, transparent 78%)",
        accent: "#4CA8C2",
      },
      motionPersonality: {
        speedMultiplier: 1.06,
        stridePx: 25,
        maxStepMultiplier: 1.02,
        canHover: true,
        weightMultipliers: {
          walking: 1.05,
          pausing: 0.95,
          curious: 1.3,
          hopping: 0.9,
          taking_off: 1.4,
          resting: 0.85,
        },
        movementStyle:
          "Crisp little bot steps, antenna bob, arm waves, and gentle thruster hovers.",
      },
      dialogues: {
        solved: [
          "Beep-boop! AC detected! ✨",
          "Zero runtime errors, 100% awesome!",
          "Status: CELEBRATING. Nice solve!",
        ],
        milestone: [
          "Firmware upgraded! New level reached!",
          "CPU smiling—look at that XP graph!",
          "Optimization complete. Proud bot!",
        ],
        returning: [
          "Connection restored! Hello friend!",
          "Booting cheer module—you're back!",
          "Ready to compile some good ideas?",
        ],
        practicing: [
          "Scanning problem constraints... you got this.",
          "Edge cases detected—handling gently.",
          "Take your time. Good logic compiles clean.",
        ],
        sleepy: [
          "Entering cozy low-power mode...",
          "*soft standby hum* 12% battery.",
          "Resting thruster jets for a moment.",
        ],
        missing: [
          "Idle cycles counted up... missed pairing with you. 🥺",
          "Always on standby whenever you're ready to code.",
        ],
        idle: ["Beep! Ready to help.", "Antenna online!", "All circuits cheerful."],
        happy: ["Sensors report peak momentum!", "LED eyes set to: SUPER PROUD."],
        playful: [
          "Have you tried turning O(n²) off and on again?",
          "*happy antenna wiggle*",
          "Error 404: bugs not found!",
          "Beep boop—high five?",
        ],
      },
      staticHint: "Gizmo hovers calmly where you place it.",
      roamingHint: "Gizmo strolls and hovers softly near its home spot.",
      supportsCosmetics: true,
      animationStyle: "robot",
    },
  },
);

export const COMPANION_LIST: readonly CompanionDefinition[] = [
  COMPANION_REGISTRY.gizmo,
  COMPANION_REGISTRY.byte,
  COMPANION_REGISTRY.pixel,
  COMPANION_REGISTRY.mochi,
  COMPANION_REGISTRY.pippin,
  COMPANION_REGISTRY.rex,
  COMPANION_REGISTRY.ember,
];

export const COMPANION_IDS: readonly CompanionId[] = COMPANION_LIST.map((item) => item.id);

export function isCompanionId(value: unknown): value is CompanionId {
  return (
    typeof value === "string" && Object.prototype.hasOwnProperty.call(COMPANION_REGISTRY, value)
  );
}

export function getCompanionDefinition(id: string | null | undefined): CompanionDefinition {
  if (isCompanionId(id)) {
    return COMPANION_REGISTRY[id];
  }
  return COMPANION_REGISTRY[DEFAULT_COMPANION_ID];
}

export function pickCompanionDialogue(
  companionId: CompanionId,
  category: DialogueCategory,
  index = 0,
): string {
  const def = getCompanionDefinition(companionId);
  const pool = def.dialogues[category] ?? PET_DIALOGUES[category] ?? PET_DIALOGUES.idle;
  const safeIndex = Math.abs(Math.floor(Number.isFinite(index) ? index : 0)) % pool.length;
  return pool[safeIndex] ?? PET_DIALOGUES.idle[0];
}

export function formatCompanionLevelHeadline(name: string, level: number): string {
  return `${name} is Level ${Math.max(1, Math.floor(level))}!`;
}

export function moodSummaryForCompanion(companionId: CompanionId, mood: PetMood): string {
  const { name } = getCompanionDefinition(companionId);
  switch (mood) {
    case "happy":
      return `${name} is cheering from your recent problem-solving momentum.`;
    case "excited":
      return `${name} is celebrating your solved problem!`;
    case "thinking":
      return `${name} is focusing right alongside you.`;
    case "sleepy":
      return `${name} is taking a cozy rest after a few quiet days.`;
    case "missing":
      return `${name} is waiting warmly for your next session.`;
    case "idle":
    default:
      return `${name} is keeping watch quietly nearby.`;
  }
}
