import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { useAuth } from "@/hooks/useAuth";
import { useProgress, useProgressAccess } from "@/lib/progress-store";
import type { BrowserProgressSnapshot } from "@/lib/progress/browser-repository";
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
import { usePetPracticing } from "./pet-context";
import { syncPetState, updatePetCosmetic, type PetPersistenceMode } from "./pet.functions";

const VALID_PROBLEM_IDS = new Set<string>(UNIQUE_PROBLEM_IDS);
const CELEBRATION_MS = 4_500;
const BUBBLE_MS = 5_500;
const BUBBLE_COOLDOWN_MS = 8_000;
const CLOCK_TICK_MS = 60_000;

const subscribeNoop = () => () => {};
const getNullSnapshot = () => null;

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
  bubbleText: string | null;
  announcement: string;
  triggerReaction: () => void;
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
  const companion = getCompanionDefinition(companionId);
  const displayName = customNameOverride?.trim() || companion.name;
  const { user, status: authStatus } = useAuth();
  const { owner, ready: progressReady, repository } = useProgressAccess();
  const progress = useProgress();
  const isPracticing = usePetPracticing();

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
  const celebrateTimerRef = useRef<number | undefined>(undefined);
  const reactTimerRef = useRef<number | undefined>(undefined);
  const bubbleTimerRef = useRef<number | undefined>(undefined);
  const lastBubbleAtRef = useRef(0);

  activeOwnerRef.current = owner;
  accountStateRef.current = accountState;

  // Periodic low-frequency clock check (1x/min) so inactivity moods transition naturally.
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(id);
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

  const triggerCelebration = useCallback(
    (solvedCount: number, prevLastSolvedAt: string | null, xpGained: number, newLevel?: number) => {
      const prevMs = parseValidTimestampMs(prevLastSolvedAt);
      const returning = prevMs !== null && Math.max(0, Date.now() - prevMs) >= MISSING_MIN_MS;
      const category = returning ? "returning" : newLevel ? "milestone" : "solved";
      const message = pickCompanionDialogue(companion.id, category, tapCountRef.current++);

      setWasReturning(returning);
      setIsCelebrating(true);
      setDialogueOverride(message);
      showBubble(message, true);

      const levelNote = newLevel ? ` ${displayName} reached Level ${newLevel}!` : "";
      const xpNote = xpGained > 0 ? ` +${xpGained} XP.` : "";
      setAnnouncement(
        solvedCount > 1
          ? `Solved ${solvedCount} problems!${xpNote}${levelNote}`
          : `Problem solved!${xpNote}${levelNote}`,
      );

      window.clearTimeout(celebrateTimerRef.current);
      celebrateTimerRef.current = window.setTimeout(() => {
        setIsCelebrating(false);
        setWasReturning(false);
        setDialogueOverride(null);
      }, CELEBRATION_MS);
    },
    [companion.id, displayName, showBubble],
  );

  // Clean up timers on unmount.
  useEffect(() => {
    return () => {
      window.clearTimeout(celebrateTimerRef.current);
      window.clearTimeout(reactTimerRef.current);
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
    setSyncError(null);
    setIsCelebrating(false);
    setWasReturning(false);
    setIsReacting(false);
    setBubbleText(null);
    setDialogueOverride(null);
    setAnnouncement("");
  }, [owner]);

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
    setIsReacting(true);
    const nextMessage = pickCompanionDialogue(companion.id, "playful", tapCountRef.current++);
    setDialogueOverride(nextMessage);
    showBubble(nextMessage, true);

    window.clearTimeout(reactTimerRef.current);
    reactTimerRef.current = window.setTimeout(() => {
      setIsReacting(false);
    }, 680);
  }, [companion.id, showBubble]);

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
    const defaultDialogue = pickCompanionDialogue(
      companion.id,
      moodToDialogueCategory(mood, wasReturning),
      0,
    );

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
      bubbleText,
      announcement,
      triggerReaction,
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
      bubbleText: null,
      announcement: "",
      triggerReaction,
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
  const defaultDialogue = pickCompanionDialogue(
    companion.id,
    moodToDialogueCategory(mood, wasReturning),
    0,
  );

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
    bubbleText,
    announcement,
    triggerReaction,
    selectCosmetic,
    dismissBubble,
    retrySync,
  };
}
