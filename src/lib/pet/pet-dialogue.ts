import type { PetMood } from "./pet-engine";

export type DialogueCategory =
  | "solved"
  | "milestone"
  | "returning"
  | "practicing"
  | "sleepy"
  | "missing"
  | "idle"
  | "happy"
  | "playful";

export const PET_DIALOGUES: Record<DialogueCategory, readonly string[]> = {
  solved: [
    "YAYYYY WE DID IT!",
    "WE DID ITTT!! 🥹",
    "Your code passed! I'M SO PROUD OF YOU!",
    "Another problem solved! Let's gooo!",
    "That was teamwork!",
  ],
  milestone: [
    "Look how far we've come!",
    "Your little buddy is proud of you!",
    "NEW LEVEL UNLOCKED! *happy wing flaps*",
  ],
  returning: [
    "YOU'RE BACK!!",
    "You're here!!",
    "I knew we'd code together again!",
    "Let's solve something!",
  ],
  practicing: [
    "I believe in you!",
    "Take your time. We've got this!",
    "One more problem? Pretty please?",
    "I believe in you. Even if this problem doesn't.",
  ],
  sleepy: [
    "A little break? That's okay!",
    "It's been quiet. Ready to practise together?",
    "*tiny yawn* Five more minutes... or one easy problem?",
  ],
  missing: [
    "It's been a little quiet around here... I missed solving problems with you. 🥺",
    "I missed our little coding sessions. 🥺",
    "No rush at all—I'm just happy whenever you're here.",
  ],
  idle: ["Hiiii! 🥹", "You're here!!", "Let's solve something!", "Ready when you are!"],
  happy: [
    "Your little buddy is proud of you!",
    "My little feathers are celebrating!",
    "Look how far we've come!",
  ],
  playful: [
    "Hiiii! 🥹",
    "I saw that O(n²). We need to talk.",
    "Can I have a tiny celebration?",
    "My little feathers are celebrating!",
    "*happy tiny wing flap*",
    "I believe in you!",
  ],
};

export function moodToDialogueCategory(mood: PetMood, wasReturning = false): DialogueCategory {
  if (mood === "excited") {
    return wasReturning ? "returning" : "solved";
  }
  if (mood === "thinking") return "practicing";
  if (mood === "sleepy") return "sleepy";
  if (mood === "missing") return "missing";
  if (mood === "happy") return "happy";
  return "idle";
}

export function pickDialogue(category: DialogueCategory, index = 0): string {
  const pool = PET_DIALOGUES[category];
  const safeIndex = Math.abs(Math.floor(Number.isFinite(index) ? index : 0)) % pool.length;
  return pool[safeIndex] ?? PET_DIALOGUES.idle[0];
}
