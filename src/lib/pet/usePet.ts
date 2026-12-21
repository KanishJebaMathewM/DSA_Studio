import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { useAuth } from "@/hooks/useAuth";
import { getActivityStats } from "@/lib/profile-stats";
import { useProgress, useProgressAccess } from "@/lib/progress-store";
import type { BrowserProgressSnapshot } from "@/lib/progress/browser-repository";
import { useCompanionContext } from "./companion-context";
import {
  canFeedTreat,
  computeTreatBalance,
  ENCOURAGE_DURATION_MS,
  FEED_COOLDOWN_MS,
  FEED_DURATION_MS,
  findNewStreakMilestone,
  getCompanionReactionProfile,
  getCompanionTreatMeta,
  getInteractionStorageKey,
  MILESTONE_DURATION_MS,
  parseInteractionState,
  PET_COOLDOWN_MS,
  PET_DURATION_MS,
  pickInteractionDialogue,
  recordCelebratedMilestone,
  serializeInteractionState,
  shouldCooldownBlock,
  STUDY_NUDGE_INTERVAL_MS,
  WAKE_DURATION_MS,
  type CompanionTreatMeta,
  type PetInteractionAction,
  type PetInteractionStorageState,
  type PetSoundCue,
} from "./pet-interactions";
import { DEFAULT_PET_SFX_PREFERENCES, petSoundEngine } from "./pet-sound";
import { usePetSessionSleep, type SessionSleepPhase } from "./usePetSessionSleep";
import {
  calculateLevelInfo,
  derivePetFromProgress,
  derivePetMood,
  getCompletedCatalogProblemIds,
  getInactiveDays,
  getUnlockedCosmetics,
  MISSING_MIN_MS,
  parseValidTimestampMs,
  resolveVisibleAccessory,
  type PetAccessoryId,
  type PetCosmeticId,
  type PetEquippedOption,
  type PetLevelInfo,
  type PetMood,
} from "./pet-engine";
import { moodToDialogueCategory } from "./pet-dialogue";
import {
  DEFAULT_COMPANION_ID,
  getCompanionDefinition,
  pickCompanionDialogue,
  type CompanionId,
} from "./companion-registry";
import { usePetEventListener, usePetPracticing } from "./pet-context";
import { syncPetState, updatePetCosmetic, type PetPersistenceMode } from "./pet.functions";

const VALID_PROBLEM_IDS = new Set<string>(UNIQUE_PROBLEM_IDS);
const CELEBRATION_MS = 4_500;
const BUBBLE_MS = 5_500;
const BUBBLE_COOLDOWN_MS = 8_000;
const CLOCK_TICK_MS = 60_000;

const subscribeNoop = () => () => {};
const getNullSnapshot = () => null;

function readInteractionState(owner: string): PetInteractionStorageState {
  if (typeof window === "undefined") return { spentTreats: 0, celebratedStreaks: [] };
  try {
    return parseInteractionState(window.localStorage.getItem(getInteractionStorageKey(owner)));
  } catch {
    return { spentTreats: 0, celebratedStreaks: [] };
  }
}

function writeInteractionState(owner: string, state: PetInteractionStorageState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getInteractionStorageKey(owner), serializeInteractionState(state));
  } catch {
    // Storage may be full or unavailable.
  }
}

export interface PetViewModel {
  status: "loading" | "ready" | "error";
  isGuest: boolean;
  persistenceMode: PetPersistenceMode | "guest";
  error: string | null;
  mood: PetMood;
  dialogue: string;
  levelInfo: PetLevelInfo | null;
  lastSolvedAt: string | null;
  inactiveDays: number | null;
  unlockedCosmetics: PetCosmeticId[];
  equippedCosmetic: PetEquippedOption;
  visibleAccessory: PetAccessoryId | null;
  hasSparkleBurst: boolean;
  isCelebrating: boolean;
  isReacting: boolean;
  interaction: PetInteractionAction;
  sessionSleepPhase: SessionSleepPhase;
  affectionNonce: number;
  treatBalance: number;
  totalEarnedTreats: number;
  treatMeta: CompanionTreatMeta;
  currentStreak: number;
  bubbleText: string | null;
  announcement: string;
  triggerReaction: () => void;
  petCompanion: () => void;
  feedTreat: () => boolean;
  wakeCompanion: () => void;
  selectCosmetic: (option: PetEquippedOption) => Promise<void>;
  dismissBubble: () => void;
  retrySync: () => void;
}

interface AccountPetState {
  owner: string;
  xp: number;
  awardedCount: number;
  lastSolvedAt: string | null;
  unlockedCosmetics: PetCosmeticId[];
  equippedCosmetic: PetEquippedOption;
  persistenceMode: PetPersistenceMode;
}

export function usePet(
  companionId: CompanionId = DEFAULT_COMPANION_ID,
  customNameOverride?: string,
): PetViewModel {
  const companionCtx = useCompanionContext();
  const companion = getCompanionDefinition(companionId);
  const treatMeta = getCompanionTreatMeta(companion.id);
  const reactionProfile = getCompanionReactionProfile(companion.id);
  const displayName = customNameOverride?.trim() || companion.name;
  const { user, status: authStatus } = useAuth();
  const { owner, ready: progressReady, repository } = useProgressAccess();
  const progress = useProgress();
  const isPracticing = usePetPracticing();
  const currentStreak = useMemo(() => getActivityStats(progress).currentStreak, [progress]);

  const playSound = useCallback(
    (cue: PetSoundCue) => {
      if (companionCtx) {
        companionCtx.playCompanionSound(cue, companion.id);
      } else {
        petSoundEngine.play(companion.id, cue, DEFAULT_PET_SFX_PREFERENCES, true);
      }
    },
    [companionCtx, companion.id],
  );

  const isGuest = owner === "guest" && authStatus !== "loading" && authStatus !== "authenticated";
  const accountUserId =
    authStatus === "authenticated" && user?.id && owner === `account:${user.id}` ? user.id : null;

  const cloudSnapshot = useSyncExternalStore<BrowserProgressSnapshot | null>(
    repository?.subscribe ?? subscribeNoop,
    repository?.getSnapshot ?? getNullSnapshot,
    getNullSnapshot,
  );

  const [accountState, setAccountState] = useState<AccountPetState | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [isCelebrating, setIsCelebrating] = useState(false);
  const [wasReturning, setWasReturning] = useState(false);
  const [isReacting, setIsReacting] = useState(false);
  const [transientInteraction, setTransientInteraction] = useState<PetInteractionAction>("none");
  const [affectionNonce, setAffectionNonce] = useState(0);
  const [interactionStorage, setInteractionStorage] = useState<PetInteractionStorageState>(() =>
    readInteractionState(owner),
  );
  const [bubbleText, setBubbleText] = useState<string | null>(null);
  const [dialogueOverride, setDialogueOverride] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const activeOwnerRef = useRef(owner);
  const accountStateRef = useRef<AccountPetState | null>(null);
  const requestSeqRef = useRef(0);
  const baselineOwnerRef = useRef<string | null>(null);
  const lastConfirmedCompletedRef = useRef<Set<string>>(new Set());
  const lastSolvedBeforeCelebrateRef = useRef<string | null>(null);
  const lastSyncedSignatureRef = useRef<string | null>(null);
  const tapCountRef = useRef(0);
  const petCountRef = useRef(0);
  const eatCountRef = useRef(0);
  const encourageCountRef = useRef(0);
  const studyNudgeCountRef = useRef(0);
  const lastPetAtRef = useRef(0);
  const lastFeedAtRef = useRef(0);
  const celebrateTimerRef = useRef<number | undefined>(undefined);
  const reactTimerRef = useRef<number | undefined>(undefined);
  const interactionTimerRef = useRef<number | undefined>(undefined);
  const bubbleTimerRef = useRef<number | undefined>(undefined);
  const lastBubbleAtRef = useRef(0);
  const currentStreakRef = useRef(currentStreak);
  const transientInteractionRef = useRef<PetInteractionAction>("none");

  activeOwnerRef.current = owner;
  accountStateRef.current = accountState;
  currentStreakRef.current = currentStreak;
  transientInteractionRef.current = transientInteraction;

  const scheduleInteraction = useCallback((action: PetInteractionAction, durationMs: number) => {
    setTransientInteraction(action);
    window.clearTimeout(interactionTimerRef.current);
    interactionTimerRef.current = window.setTimeout(() => {
      setTransientInteraction((prev) => (prev === action ? "none" : prev));
    }, durationMs);
  }, []);

  const showBubble = useCallback((text: string, force = false) => {
    const now = Date.now();
    if (!force && now - lastBubbleAtRef.current < BUBBLE_COOLDOWN_MS) return;
    lastBubbleAtRef.current = now;
    setBubbleText(text);
    window.clearTimeout(bubbleTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleText(null);
    }, BUBBLE_MS);
  }, []);

  const { sessionSleepPhase, wake: wakeFromSleep } = usePetSessionSleep({
    enabled: true,
    onSleepEnter: () => {
      if (transientInteractionRef.current !== "none") return;
      playSound("sleep");
    },
    onWake: () => {
      const wakeLine = pickInteractionDialogue(companion.id, "wake", tapCountRef.current++);
      setDialogueOverride(wakeLine);
      showBubble(wakeLine, true);
      scheduleInteraction("waking", WAKE_DURATION_MS);
      playSound("wake");
    },
  });

  const wakeCompanion = useCallback(() => {
    wakeFromSleep(true);
  }, [wakeFromSleep]);

  // Periodic low-frequency clock check (1x/min) so inactivity moods transition naturally.
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  // Cross-tab sync for treat spending and recognized streak milestones.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const key = getInteractionStorageKey(owner);
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === key) {
        setInteractionStorage(readInteractionState(owner));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [owner]);

  const triggerCelebration = useCallback(
    (solvedCount: number, prevLastSolvedAt: string | null, xpGained: number, newLevel?: number) => {
      wakeFromSleep(false);
      const prevMs = parseValidTimestampMs(prevLastSolvedAt);
      const returning = prevMs !== null && Math.max(0, Date.now() - prevMs) >= MISSING_MIN_MS;

      // Record and celebrate streak milestones strictly once per owner.
      const latestStored = readInteractionState(activeOwnerRef.current);
      const streakMilestone = findNewStreakMilestone(
        currentStreakRef.current,
        latestStored.celebratedStreaks,
      );
      if (streakMilestone !== null) {
        const updated: PetInteractionStorageState = {
          ...latestStored,
          celebratedStreaks: recordCelebratedMilestone(
            latestStored.celebratedStreaks,
            streakMilestone,
          ),
        };
        writeInteractionState(activeOwnerRef.current, updated);
        setInteractionStorage(updated);
      }

      const category = returning ? "returning" : newLevel ? "milestone" : "solved";
      const message =
        !returning && streakMilestone !== null
          ? pickInteractionDialogue(
              companion.id,
              "milestone",
              tapCountRef.current++,
              streakMilestone,
            )
          : pickCompanionDialogue(companion.id, category, tapCountRef.current++);

      setWasReturning(returning);
      setIsCelebrating(true);
      setDialogueOverride(message);
      setAffectionNonce((n) => n + 1);
      showBubble(message, true);
      scheduleInteraction(
        streakMilestone !== null || newLevel ? "milestone" : "celebrating",
        streakMilestone !== null || newLevel ? MILESTONE_DURATION_MS : CELEBRATION_MS,
      );
      playSound(streakMilestone !== null || newLevel ? "milestone" : "celebrate");

      const levelNote = newLevel ? ` ${displayName} reached Level ${newLevel}!` : "";
      const xpNote = xpGained > 0 ? ` +${xpGained} XP.` : "";
      const streakNote = streakMilestone !== null ? ` ${streakMilestone}-day streak!` : "";
      setAnnouncement(
        solvedCount > 1
          ? `Solved ${solvedCount} problems!${xpNote}${levelNote}${streakNote}`
          : `Problem solved!${xpNote}${levelNote}${streakNote}`,
      );

      window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        setIsCelebrating(false);
        setWasReturning(false);
        setDialogueOverride(null);
      }, CELEBRATION_MS);
    },
    [companion.id, displayName, playSound, scheduleInteraction, showBubble, wakeFromSleep],
  );

  // Clean up timers on unmount.
  useEffect(() => {
    return () => {
      window.clearTimeout(celebrateTimerRef.current);
      window.clearTimeout(reactTimerRef.current);
      window.clearTimeout(interactionTimerRef.current);
      window.clearTimeout(bubbleTimerRef.current);
    };
  }, []);

  // Reset transient state strictly when account/guest owner changes.
  useEffect(() => {
    requestSeqRef.current += 1;
    baselineOwnerRef.current = null;
    lastConfirmedCompletedRef.current = new Set();
    lastSyncedSignatureRef.current = null;
    lastSolvedBeforeCelebrateRef.current = null;
    setAccountState((prev) => (prev?.owner === owner ? prev : null));
    setInteractionStorage(readInteractionState(owner));
    setSyncError(null);
    setIsCelebrating(false);
    setWasReturning(false);
    setIsReacting(false);
    setTransientInteraction("none");
    setBubbleText(null);
    setDialogueOverride(null);
    setAnnouncement("");
  }, [owner]);

  // Subtle, infrequent encouragement during active study sessions.
  useEffect(() => {
    if (!isPracticing) return;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      if (transientInteractionRef.current !== "none" || sessionSleepPhase === "sleeping") return;
      const line = pickInteractionDialogue(
        companion.id,
        "studyNudge",
        studyNudgeCountRef.current++,
      );
      setDialogueOverride(line);
      showBubble(line, false);
    }, STUDY_NUDGE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [companion.id, isPracticing, sessionSleepPhase, showBubble]);

  // Supportive zero-shame encouragement when a learner skips or flags a problem in study mode.
  usePetEventListener((event) => {
    if (event !== "encourage") return;
    wakeFromSleep(false);
    const line = pickInteractionDialogue(companion.id, "encourage", encourageCountRef.current++);
    setDialogueOverride(line);
    showBubble(line, true);
    scheduleInteraction("encouraging", ENCOURAGE_DURATION_MS);
    playSound("encourage");
  });

  // Clear transient playful overrides when switching companion character.
  useEffect(() => {
    setDialogueOverride(null);
    setBubbleText(null);
  }, [companion.id]);

  // Clear playful override when entering active study practice.
  useEffect(() => {
    if (isPracticing && !isCelebrating) {
      setDialogueOverride(null);
    }
  }, [isPracticing, isCelebrating]);

  // Confirmed completed catalog signature for authenticated users.
  const confirmedIsClean = Boolean(
    accountUserId &&
    cloudSnapshot &&
    cloudSnapshot.ready &&
    !cloudSnapshot.offline &&
    cloudSnapshot.status === "idle" &&
    cloudSnapshot.pending === 0,
  );

  const confirmedCompletedKey = useMemo(() => {
    if (!confirmedIsClean || !cloudSnapshot) return null;
    const ids = getCompletedCatalogProblemIds(cloudSnapshot.progress, VALID_PROBLEM_IDS);
    return ids.join("|");
  }, [confirmedIsClean, cloudSnapshot]);

  // Synchronize authenticated pet state strictly after confirmed progress settles.
  useEffect(() => {
    if (!accountUserId || !confirmedIsClean || confirmedCompletedKey === null) {
      return;
    }

    const signature = `${owner}:${retryNonce}:${confirmedCompletedKey}`;
    if (lastSyncedSignatureRef.current === signature) {
      return;
    }
    lastSyncedSignatureRef.current = signature;

    const seq = ++requestSeqRef.current;
    const requestOwner = owner;
    const prevKnownCompleted = new Set(lastConfirmedCompletedRef.current);
    const prevBaselineEstablished = baselineOwnerRef.current === requestOwner;
    const prevCurrent = accountStateRef.current;
    const prevXp = prevCurrent?.owner === requestOwner ? prevCurrent.xp : 0;
    const prevLevel = calculateLevelInfo(prevXp).level;
    const prevLastSolved = prevCurrent?.owner === requestOwner ? prevCurrent.lastSolvedAt : null;

    syncPetState({ data: { expectedUserId: accountUserId } })
      .then((snapshot) => {
        if (activeOwnerRef.current !== requestOwner || requestSeqRef.current !== seq) {
          return;
        }

        const currentConfirmedIds = confirmedCompletedKey
          ? confirmedCompletedKey.split("|").filter(Boolean)
          : [];
        const newLocalConfirmed = prevBaselineEstablished
          ? currentConfirmedIds.filter((id) => !prevKnownCompleted.has(id))
          : [];

        baselineOwnerRef.current = requestOwner;
        lastConfirmedCompletedRef.current = new Set(currentConfirmedIds);
        lastSolvedBeforeCelebrateRef.current = snapshot.lastSolvedAt;

        setSyncError(null);
        setAccountState({
          owner: requestOwner,
          xp: snapshot.xp,
          awardedCount: snapshot.awardedCount,
          lastSolvedAt: snapshot.lastSolvedAt,
          unlockedCosmetics: snapshot.unlockedCosmetics,
          equippedCosmetic: snapshot.equippedCosmetic,
          persistenceMode: snapshot.persistenceMode,
        });

        const newlyAwardedCount =
          snapshot.persistenceMode === "ledger"
            ? prevBaselineEstablished
              ? snapshot.newlyAwardedIds.length
              : 0
            : newLocalConfirmed.length;

        if (newlyAwardedCount > 0) {
          const nextLevel = calculateLevelInfo(snapshot.xp).level;
          const xpDelta = Math.max(0, snapshot.xp - prevXp);
          triggerCelebration(
            newlyAwardedCount,
            prevLastSolved,
            xpDelta,
            nextLevel > prevLevel ? nextLevel : undefined,
          );
        }
      })
      .catch((error: unknown) => {
        if (activeOwnerRef.current !== requestOwner || requestSeqRef.current !== seq) {
          return;
        }
        // Reset signature so retry button or next confirmed change can re-attempt.
        lastSyncedSignatureRef.current = null;
        setSyncError(
          error instanceof Error
            ? error.message
            : `${displayName} couldn't sync right now. Try again soon.`,
        );
      });
  }, [
    accountUserId,
    confirmedIsClean,
    confirmedCompletedKey,
    owner,
    retryNonce,
    displayName,
    triggerCelebration,
  ]);

  // Guest preview: derived purely in-memory from local guest progress (never persisted separately).
  const guestDerived = useMemo(() => {
    if (!isGuest) return null;
    return derivePetFromProgress(progress, VALID_PROBLEM_IDS);
  }, [isGuest, progress]);

  const guestCompletedKey = useMemo(() => {
    if (!isGuest || !progressReady) return null;
    return getCompletedCatalogProblemIds(progress, VALID_PROBLEM_IDS).join("|");
  }, [isGuest, progressReady, progress]);

  useEffect(() => {
    if (!isGuest || !progressReady || guestCompletedKey === null || !guestDerived) return;
    const ids = guestCompletedKey ? guestCompletedKey.split("|").filter(Boolean) : [];
    if (baselineOwnerRef.current !== "guest") {
      baselineOwnerRef.current = "guest";
      lastConfirmedCompletedRef.current = new Set(ids);
      lastSolvedBeforeCelebrateRef.current = guestDerived.lastSolvedAt;
      return;
    }

    const newlySolved = ids.filter((id) => !lastConfirmedCompletedRef.current.has(id));
    const prevLastSolved = lastSolvedBeforeCelebrateRef.current;
    lastConfirmedCompletedRef.current = new Set(ids);
    lastSolvedBeforeCelebrateRef.current = guestDerived.lastSolvedAt;

    if (newlySolved.length > 0) {
      triggerCelebration(newlySolved.length, prevLastSolved, newlySolved.length * 10);
    }
  }, [isGuest, progressReady, guestCompletedKey, guestDerived, triggerCelebration]);

  const triggerReaction = useCallback(() => {
    const now = Date.now();
    if (shouldCooldownBlock(lastPetAtRef.current, now, PET_COOLDOWN_MS)) return;
    lastPetAtRef.current = now;
    wakeFromSleep(false);

    setIsReacting(true);
    setAffectionNonce((n) => n + 1);
    const nextMessage = pickCompanionDialogue(companion.id, "playful", tapCountRef.current++);
    setDialogueOverride(nextMessage);
    showBubble(nextMessage, true);
    scheduleInteraction("petting", PET_DURATION_MS);
    playSound("pet");

    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setIsReacting(false);
    }, 680);
  }, [companion.id, playSound, scheduleInteraction, showBubble, wakeFromSleep]);

  const petCompanion = useCallback(() => {
    const now = Date.now();
    if (shouldCooldownBlock(lastPetAtRef.current, now, PET_COOLDOWN_MS)) return;
    lastPetAtRef.current = now;
    const wasSleeping = sessionSleepPhase === "sleeping";
    wakeFromSleep(false);

    setIsReacting(true);
    setAffectionNonce((n) => n + 1);
    const message = pickInteractionDialogue(
      companion.id,
      wasSleeping ? "wake" : "pet",
      petCountRef.current++,
    );
    setDialogueOverride(message);
    showBubble(message, true);
    scheduleInteraction(
      wasSleeping ? "waking" : "petting",
      wasSleeping ? WAKE_DURATION_MS : PET_DURATION_MS,
    );
    playSound(wasSleeping ? "wake" : "pet");

    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setIsReacting(false);
    }, 680);
  }, [companion.id, playSound, scheduleInteraction, sessionSleepPhase, showBubble, wakeFromSleep]);

  const totalEarnedTreats = isGuest
    ? (guestDerived?.awardedCount ?? 0)
    : accountState?.owner === owner
      ? accountState.awardedCount
      : 0;
  const treatBalance = computeTreatBalance(totalEarnedTreats, interactionStorage.spentTreats);

  const feedTreat = useCallback((): boolean => {
    const now = Date.now();
    if (shouldCooldownBlock(lastFeedAtRef.current, now, FEED_COOLDOWN_MS)) return false;

    const latest = readInteractionState(activeOwnerRef.current);
    const earnedNow = isGuest
      ? (guestDerived?.awardedCount ?? 0)
      : accountStateRef.current?.owner === activeOwnerRef.current
        ? accountStateRef.current.awardedCount
        : 0;

    if (!canFeedTreat(earnedNow, latest.spentTreats)) {
      setDialogueOverride(reactionProfile.emptyTreatLine);
      showBubble(reactionProfile.emptyTreatLine, true);
      return false;
    }

    lastFeedAtRef.current = now;
    wakeFromSleep(false);

    const updated: PetInteractionStorageState = {
      ...latest,
      spentTreats: latest.spentTreats + 1,
    };
    writeInteractionState(activeOwnerRef.current, updated);
    setInteractionStorage(updated);

    const eatMessage = pickInteractionDialogue(companion.id, "eat", eatCountRef.current++);
    setDialogueOverride(eatMessage);
    setAffectionNonce((n) => n + 1);
    setIsReacting(true);
    showBubble(eatMessage, true);
    scheduleInteraction("eating", FEED_DURATION_MS);
    playSound("eat");
    setAnnouncement(`${displayName} enjoyed a ${treatMeta.name}!`);

    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setIsReacting(false);
    }, 680);
    return true;
  }, [
    companion.id,
    displayName,
    guestDerived?.awardedCount,
    isGuest,
    playSound,
    reactionProfile.emptyTreatLine,
    scheduleInteraction,
    showBubble,
    treatMeta.name,
    wakeFromSleep,
  ]);

  const dismissBubble = useCallback(() => {
    window.clearTimeout(bubbleTimerRef.current);
    setBubbleText(null);
  }, []);

  const retrySync = useCallback(() => {
    setSyncError(null);
    lastSyncedSignatureRef.current = null;
    setRetryNonce((prev) => prev + 1);
  }, []);

  const selectCosmetic = useCallback(
    async (option: PetEquippedOption) => {
      if (!accountUserId) return;
      const requestOwner = owner;
      const current = accountState?.owner === requestOwner ? accountState : null;
      if (!current) return;

      const previous = current.equippedCosmetic;
      setAccountState({ ...current, equippedCosmetic: option });

      try {
        const res = await updatePetCosmetic({
          data: { expectedUserId: accountUserId, cosmetic: option },
        });
        if (activeOwnerRef.current !== requestOwner) return;
        setAccountState((prev) =>
          prev && prev.owner === requestOwner
            ? { ...prev, equippedCosmetic: res.equippedCosmetic }
            : prev,
        );
      } catch {
        if (activeOwnerRef.current !== requestOwner) return;
        setAccountState((prev) =>
          prev && prev.owner === requestOwner ? { ...prev, equippedCosmetic: previous } : prev,
        );
        setSyncError(`Could not update ${displayName}'s accessory right now.`);
      }
    },
    [accountUserId, owner, accountState, displayName],
  );

  const effectiveInteraction: PetInteractionAction =
    transientInteraction !== "none"
      ? transientInteraction
      : sessionSleepPhase === "sleeping"
        ? "sleeping"
        : "none";

  // Derive current view model cleanly without ever mixing guest/account or showing bogus 0 XP while loading.
  if (isGuest) {
    const derived = guestDerived ?? derivePetFromProgress({}, VALID_PROBLEM_IDS);
    const mood = derivePetMood({
      lastSolvedAt: derived.lastSolvedAt,
      nowMs,
      isCelebrating,
      isPracticing,
    });
    const inactiveDays = getInactiveDays(derived.lastSolvedAt, nowMs);
    const defaultDialogue =
      sessionSleepPhase === "sleeping" && transientInteraction === "none"
        ? pickInteractionDialogue(companion.id, "sleep", 0)
        : pickCompanionDialogue(companion.id, moodToDialogueCategory(mood, wasReturning), 0);

    return {
      status: progressReady ? "ready" : "loading",
      isGuest: true,
      persistenceMode: "guest",
      error: null,
      mood,
      dialogue: dialogueOverride ?? defaultDialogue,
      levelInfo: derived.levelInfo,
      lastSolvedAt: derived.lastSolvedAt,
      inactiveDays,
      unlockedCosmetics: derived.unlockedCosmetics,
      equippedCosmetic: null,
      visibleAccessory: resolveVisibleAccessory(derived.unlockedCosmetics, null),
      hasSparkleBurst: derived.unlockedCosmetics.includes("sparkle-burst"),
      isCelebrating,
      isReacting,
      interaction: effectiveInteraction,
      sessionSleepPhase,
      affectionNonce,
      treatBalance,
      totalEarnedTreats,
      treatMeta,
      currentStreak,
      bubbleText,
      announcement,
      triggerReaction,
      petCompanion,
      feedTreat,
      wakeCompanion,
      selectCosmetic,
      dismissBubble,
      retrySync,
    };
  }

  // Authenticated loading / offline / error states.
  const currentAccount = accountState?.owner === owner ? accountState : null;
  if (!currentAccount) {
    const isOfflineWaiting = Boolean(cloudSnapshot?.offline && !cloudSnapshot?.ready);
    const isError = Boolean(syncError);
    return {
      status: isError || isOfflineWaiting ? "error" : "loading",
      isGuest: false,
      persistenceMode: "ledger",
      error: isOfflineWaiting
        ? `Offline — ${displayName} will sync when your connection returns.`
        : syncError,
      mood: "idle",
      dialogue: isOfflineWaiting
        ? "Resting here until we're back online."
        : isError
          ? "I couldn't load my gear just yet."
          : `Waking up ${displayName}...`,
      levelInfo: null,
      lastSolvedAt: null,
      inactiveDays: null,
      unlockedCosmetics: [],
      equippedCosmetic: null,
      visibleAccessory: null,
      hasSparkleBurst: false,
      isCelebrating: false,
      isReacting: false,
      interaction: "none",
      sessionSleepPhase,
      affectionNonce: 0,
      treatBalance: 0,
      totalEarnedTreats: 0,
      treatMeta,
      currentStreak,
      bubbleText: null,
      announcement: "",
      triggerReaction,
      petCompanion,
      feedTreat,
      wakeCompanion,
      selectCosmetic,
      dismissBubble,
      retrySync,
    };
  }

  const levelInfo = calculateLevelInfo(currentAccount.xp);
  const unlocked = currentAccount.unlockedCosmetics.length
    ? currentAccount.unlockedCosmetics
    : getUnlockedCosmetics(currentAccount.xp);
  const mood = derivePetMood({
    lastSolvedAt: currentAccount.lastSolvedAt,
    nowMs,
    isCelebrating,
    isPracticing,
  });
  const inactiveDays = getInactiveDays(currentAccount.lastSolvedAt, nowMs);
  const defaultDialogue =
    sessionSleepPhase === "sleeping" && transientInteraction === "none"
      ? pickInteractionDialogue(companion.id, "sleep", 0)
      : pickCompanionDialogue(companion.id, moodToDialogueCategory(mood, wasReturning), 0);

  return {
    status: "ready",
    isGuest: false,
    persistenceMode: currentAccount.persistenceMode,
    error: syncError,
    mood,
    dialogue: dialogueOverride ?? defaultDialogue,
    levelInfo,
    lastSolvedAt: currentAccount.lastSolvedAt,
    inactiveDays,
    unlockedCosmetics: unlocked,
    equippedCosmetic: currentAccount.equippedCosmetic,
    visibleAccessory: resolveVisibleAccessory(unlocked, currentAccount.equippedCosmetic),
    hasSparkleBurst: unlocked.includes("sparkle-burst"),
    isCelebrating,
    isReacting,
    interaction: effectiveInteraction,
    sessionSleepPhase,
    affectionNonce,
    treatBalance,
    totalEarnedTreats,
    treatMeta,
    currentStreak,
    bubbleText,
    announcement,
    triggerReaction,
    petCompanion,
    feedTreat,
    wakeCompanion,
    selectCosmetic,
    dismissBubble,
    retrySync,
  };
}
