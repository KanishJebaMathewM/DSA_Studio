import type { CompanionId } from "./companion-registry.ts";

export type PetInteractionAction =
  | "none"
  | "petting"
  | "sleeping"
  | "waking"
  | "eating"
  | "celebrating"
  | "milestone"
  | "encouraging";

export type PetSoundCue =
  "pet" | "eat" | "sleep" | "wake" | "celebrate" | "milestone" | "encourage";

export interface CompanionTreatMeta {
  id: string;
  name: string;
  symbol: string;
  accentHex: string;
}

export interface CompanionReactionProfile {
  treat: CompanionTreatMeta;
  petLines: readonly string[];
  eatLines: readonly string[];
  sleepLines: readonly string[];
  wakeLines: readonly string[];
  celebrateLines: readonly string[];
  milestoneLines: readonly string[];
  encourageLines: readonly string[];
  studyNudgeLines: readonly string[];
  emptyTreatLine: string;
  affectionStyle: "spark" | "heart" | "star" | "ember";
}

export interface PetInteractionStorageState {
  spentTreats: number;
  celebratedStreaks: number[];
}

export const INTERACTION_STORAGE_PREFIX = "dsa-studio:pet-interactions-v1:";
export const STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30, 50, 100];

export const SESSION_SLEEPY_MS = 3 * 60 * 1000;
export const SESSION_SLEEP_MS = 6 * 60 * 1000;
export const PET_COOLDOWN_MS = 900;
export const PET_DURATION_MS = 1400;
export const FEED_COOLDOWN_MS = 1200;
export const FEED_DURATION_MS = 1800;
export const WAKE_DURATION_MS = 1200;
export const ENCOURAGE_DURATION_MS = 3600;
export const MILESTONE_DURATION_MS = 4800;
export const STUDY_NUDGE_INTERVAL_MS = 4 * 60 * 1000;

export const DEFAULT_INTERACTION_STORAGE: PetInteractionStorageState = Object.freeze({
  spentTreats: 0,
  celebratedStreaks: [],
});

export const COMPANION_REACTIONS: Readonly<Record<CompanionId, CompanionReactionProfile>> =
  Object.freeze({
    gizmo: {
      treat: {
        id: "microchip-cookie",
        name: "Microchip Cookie",
        symbol: "◆",
        accentHex: "#4CA8C2",
      },
      petLines: [
        "Beep-hehe! That tickles!",
        "Sensors report: 100% cozy!",
        "You're my favourite human!",
        "*happy glowing visor chirp*",
      ],
      eatLines: [
        "Scanning... delicious! NOM!",
        "Fuel cell charged to 100%!",
        "Bzz-yum! Crunchy bit!",
      ],
      sleepLines: ["Entering cozy low-power mode...", "Soft standby hum... Zzz."],
      wakeLines: ["Booting up! Good to see you!", "Visor online—hello friend!"],
      celebrateLines: ["You did it!", "Amazing work!", "We're getting smarter!"],
      milestoneLines: [
        "Streak firmware upgraded!",
        "Look at that consistency! Proud bot!",
        "New streak milestone compiled!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there! Debugging builds mastery.",
      ],
      studyNudgeLines: [
        "Keep going!",
        "One step at a time!",
        "You've got this!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "Out of Microchip Cookies! Solve a problem to earn +1 treat.",
      affectionStyle: "spark",
    },
    byte: {
      treat: {
        id: "berry-crumb",
        name: "Berry Crumb",
        symbol: "●",
        accentHex: "#E7A85A",
      },
      petLines: [
        "Hehe! Quack quack!",
        "That tickles my feathers!",
        "I like that!",
        "You're my favourite human!",
      ],
      eatLines: ["Nom nom! *happy quack*", "So yummy—wing flaps!", "Best berry crumb ever!"],
      sleepLines: ["*tiny yawn* Cozy wing-nap time...", "Tucking beak in for a rest..."],
      wakeLines: ["*big wing stretch* Hiii!", "I'm awake! Ready to code?"],
      celebrateLines: ["You did it!", "Another one conquered!", "We're getting smarter!"],
      milestoneLines: [
        "Happy duck dance for your streak!",
        "Look at that amazing streak!",
        "Feathers sparkling for this milestone!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—you're learning fast!",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Berry Crumbs left! Solve a problem to earn +1 treat.",
      affectionStyle: "heart",
    },
    pixel: {
      treat: {
        id: "honey-berry",
        name: "Honey Berry",
        symbol: "✦",
        accentHex: "#DE864E",
      },
      petLines: [
        "Yip! That tickles!",
        "Hehe! Ears twitching!",
        "Yay! Best scritches!",
        "You're my favourite human!",
      ],
      eatLines: [
        "*playful catch* Crunchy!",
        "Yip-yum! Tail wagging!",
        "Sweet honey berry! Thanks!",
      ],
      sleepLines: ["Curling my fluffy tail to nap...", "Quiet fox snooze... Zzz."],
      wakeLines: ["*ear perk & stretch* Ready!", "Oh hi! Back on the trail!"],
      celebrateLines: ["You did it!", "Amazing work!", "Another one conquered!"],
      milestoneLines: [
        "Fox-flip celebration for your streak!",
        "Trail blazing consistency!",
        "Ears sky-high for this milestone!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—clever minds iterate!",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Honey Berries left! Solve a problem to earn +1 treat.",
      affectionStyle: "star",
    },
    mochi: {
      treat: {
        id: "cream-puff",
        name: "Cream Puff",
        symbol: "♥",
        accentHex: "#88B0A0",
      },
      petLines: [
        "*soft purr* I like that!",
        "Hehe! *gentle head rub*",
        "Mrrp! So cozy!",
        "You're my favourite human!",
      ],
      eatLines: ["*happy munch & purr*", "Purrfectly delicious!", "Mrrp—thank you for the puff!"],
      sleepLines: ["Purring into a warm catnap...", "Curled in a soft ball... Zzz."],
      wakeLines: ["*long cozy stretch* Mrrp!", "Awake and ready beside you."],
      celebrateLines: ["You did it!", "Amazing work!", "We're getting smarter!"],
      milestoneLines: [
        "A slow purr of pride for your streak!",
        "Graceful consistency—milestone reached!",
        "Look how steady you've been!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—take a calm breath.",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Cream Puffs left! Solve a problem to earn +1 treat.",
      affectionStyle: "heart",
    },
    pippin: {
      treat: {
        id: "fish-biscuit",
        name: "Fish Biscuit",
        symbol: "◈",
        accentHex: "#6B95C4",
      },
      petLines: [
        "Yay! *happy flipper claps*",
        "Hehe! That tickles!",
        "Chirp! I like that!",
        "You're my favourite human!",
      ],
      eatLines: [
        "*happy waddle-munch* Yum!",
        "Chirp-yum! Coolest snack!",
        "Best fish biscuit ever!",
      ],
      sleepLines: ["Tucking flippers for a nap...", "Drifting off on soft clouds..."],
      wakeLines: ["*cheerful hop* Hi friend!", "Good morning—ready to waddle!"],
      celebrateLines: ["You did it!", "Amazing work!", "Another one conquered!"],
      milestoneLines: [
        "Flipper parade for your streak!",
        "Coolest streak milestone unlocked!",
        "Steady waddling pays off!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—steady pacing wins!",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Fish Biscuits left! Solve a problem to earn +1 treat.",
      affectionStyle: "star",
    },
    rex: {
      treat: {
        id: "bone-crunch",
        name: "Bone Crunch",
        symbol: "◆",
        accentHex: "#5D7594",
      },
      petLines: [
        "*steady tail wag* I like that!",
        "Hehe! *gentle happy huff*",
        "Loyal companion appreciates that!",
        "You're my favourite human!",
      ],
      eatLines: [
        "*clean catch & crunch* Good!",
        "Strong snack—thank you!",
        "*happy tail wag* Delicious!",
      ],
      sleepLines: ["Resting quietly by the desk...", "Keeping watch lightly... Zzz."],
      wakeLines: ["*ears up & stretch* Ready!", "Awake and right by your side."],
      celebrateLines: ["You did it!", "Amazing work!", "Another one conquered!"],
      milestoneLines: [
        "Proud alpha howl for your streak!",
        "Pack discipline at its finest!",
        "New streak milestone claimed!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—stay sharp!",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Bone Crunches left! Solve a problem to earn +1 treat.",
      affectionStyle: "star",
    },
    ember: {
      treat: {
        id: "spice-gem",
        name: "Spice Gem",
        symbol: "▲",
        accentHex: "#2E8A62",
      },
      petLines: [
        "Hehe! *tiny golden sparks*",
        "That tickles my scales!",
        "Yay! Warm tail sweep!",
        "You're my favourite human!",
      ],
      eatLines: [
        "*toasty puff* Spicy & sweet!",
        "Legendary crunch! *mini sparkle*",
        "Embers glowing—thank you!",
      ],
      sleepLines: ["Folding wings for a warm rest...", "Banking the embers... Zzz."],
      wakeLines: ["*slow wing stretch* Awake!", "Embers lit—ready to conquer?"],
      celebrateLines: ["You did it!", "Amazing work!", "We're getting smarter!"],
      milestoneLines: [
        "Dragonfire cheer for your streak!",
        "Legendary streak milestone achieved!",
        "Wings spread wide for your focus!",
      ],
      encourageLines: [
        "Don't worry, try again!",
        "We can figure this out.",
        "Almost there—legends iterate too!",
      ],
      studyNudgeLines: [
        "Keep going!",
        "You've got this!",
        "One step at a time!",
        "Let's solve another one!",
      ],
      emptyTreatLine: "No Spice Gems left! Solve a problem to earn +1 treat.",
      affectionStyle: "ember",
    },
  });

export function getInteractionStorageKey(owner: string): string {
  const safeOwner = owner.trim() || "guest";
  return `${INTERACTION_STORAGE_PREFIX}${safeOwner}`;
}

export function getCompanionReactionProfile(id: CompanionId): CompanionReactionProfile {
  return COMPANION_REACTIONS[id] ?? COMPANION_REACTIONS.gizmo;
}

export function getCompanionTreatMeta(id: CompanionId): CompanionTreatMeta {
  return getCompanionReactionProfile(id).treat;
}

export function parseInteractionState(raw: string | null | undefined): PetInteractionStorageState {
  if (typeof raw !== "string" || !raw.trim()) {
    return { spentTreats: 0, celebratedStreaks: [] };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { spentTreats: 0, celebratedStreaks: [] };
    }
    const record = parsed as { spentTreats?: unknown; celebratedStreaks?: unknown };
    const spent =
      typeof record.spentTreats === "number" &&
      Number.isFinite(record.spentTreats) &&
      record.spentTreats >= 0
        ? Math.floor(record.spentTreats)
        : 0;
    const streaks = Array.isArray(record.celebratedStreaks)
      ? Array.from(
          new Set(
            record.celebratedStreaks.filter(
              (n): n is number =>
                typeof n === "number" &&
                Number.isInteger(n) &&
                n > 0 &&
                STREAK_MILESTONES.includes(n),
            ),
          ),
        ).sort((a, b) => a - b)
      : [];
    return { spentTreats: spent, celebratedStreaks: streaks };
  } catch {
    return { spentTreats: 0, celebratedStreaks: [] };
  }
}

export function serializeInteractionState(state: PetInteractionStorageState): string {
  const safeSpent =
    Number.isFinite(state.spentTreats) && state.spentTreats >= 0
      ? Math.floor(state.spentTreats)
      : 0;
  const safeStreaks = Array.from(
    new Set(
      state.celebratedStreaks.filter(
        (n) => Number.isInteger(n) && n > 0 && STREAK_MILESTONES.includes(n),
      ),
    ),
  ).sort((a, b) => a - b);
  return JSON.stringify({ spentTreats: safeSpent, celebratedStreaks: safeStreaks });
}

export function computeTreatBalance(totalEarned: number, spentTreats: number): number {
  const earned = Number.isFinite(totalEarned) && totalEarned > 0 ? Math.floor(totalEarned) : 0;
  const spent = Number.isFinite(spentTreats) && spentTreats > 0 ? Math.floor(spentTreats) : 0;
  return Math.max(0, earned - spent);
}

export function canFeedTreat(totalEarned: number, spentTreats: number): boolean {
  return computeTreatBalance(totalEarned, spentTreats) > 0;
}

export function findNewStreakMilestone(
  currentStreak: number,
  celebratedStreaks: readonly number[],
): number | null {
  if (!Number.isFinite(currentStreak) || currentStreak <= 0) return null;
  const safeStreak = Math.floor(currentStreak);
  const reached = STREAK_MILESTONES.filter(
    (m) => safeStreak >= m && !celebratedStreaks.includes(m),
  );
  if (reached.length === 0) return null;
  return reached[reached.length - 1] ?? null;
}

export function recordCelebratedMilestone(
  celebratedStreaks: readonly number[],
  milestone: number,
): number[] {
  if (!STREAK_MILESTONES.includes(milestone) || celebratedStreaks.includes(milestone)) {
    return [...celebratedStreaks];
  }
  return [...celebratedStreaks, milestone].sort((a, b) => a - b);
}

export function shouldCooldownBlock(
  lastTriggerMs: number,
  nowMs: number,
  cooldownMs: number,
): boolean {
  if (!Number.isFinite(lastTriggerMs) || lastTriggerMs <= 0) return false;
  return nowMs - lastTriggerMs < cooldownMs;
}

export type InteractionDialogueKind =
  "pet" | "eat" | "sleep" | "wake" | "celebrate" | "milestone" | "encourage" | "studyNudge";

export function pickInteractionDialogue(
  companionId: CompanionId,
  kind: InteractionDialogueKind,
  index = 0,
  streakDays?: number,
): string {
  const profile = getCompanionReactionProfile(companionId);
  if (kind === "milestone" && streakDays && streakDays >= 3) {
    const line =
      profile.milestoneLines[
        Math.abs(Math.floor(Number.isFinite(index) ? index : 0)) % profile.milestoneLines.length
      ] ?? profile.milestoneLines[0];
    return `${streakDays}-day streak! ${line}`;
  }
  const pool =
    kind === "pet"
      ? profile.petLines
      : kind === "eat"
        ? profile.eatLines
        : kind === "sleep"
          ? profile.sleepLines
          : kind === "wake"
            ? profile.wakeLines
            : kind === "celebrate"
              ? profile.celebrateLines
              : kind === "milestone"
                ? profile.milestoneLines
                : kind === "encourage"
                  ? profile.encourageLines
                  : profile.studyNudgeLines;
  const safeIndex = Math.abs(Math.floor(Number.isFinite(index) ? index : 0)) % pool.length;
  return pool[safeIndex] ?? pool[0];
}
