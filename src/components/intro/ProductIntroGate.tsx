import { useCallback, useContext, useEffect, useRef, useState, type ComponentType } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";

import { AuthContext } from "@/lib/auth/auth-context";
import {
  getProductIntroState,
  markProductIntroSeen,
  type AccountIntroState,
} from "@/lib/product-intro/product-intro.functions";
import {
  getSafeLocalStorage,
  hasLocalIntroBeenSeen,
  isNormalHomeVisit,
  markIntroSyncedForUser,
  persistIntroSeenBeforePresent,
  probePersistentStorage,
  readIntroSeenRecord,
  reconcileIntroWithAccount,
  updateIntroSeenStatus,
  withIntroGateLock,
  type StorageLike,
} from "@/lib/product-intro/product-intro-state";
import type { ProductIntroShowcaseProps } from "./ProductIntroShowcase";

const DEFAULT_LOAD_TIMEOUT_MS = 12_000;

export interface ProductIntroGateProps {
  loadShowcase?: () => Promise<ComponentType<ProductIntroShowcaseProps>>;
  loadTimeoutMs?: number;
  getAccountState?: (userId: string) => Promise<AccountIntroState>;
  markAccountSeen?: (userId: string) => Promise<AccountIntroState>;
  getStorage?: () => StorageLike | null;
}

async function defaultLoadShowcase(): Promise<ComponentType<ProductIntroShowcaseProps>> {
  const mod = await import("./ProductIntroShowcase");
  return mod.ProductIntroShowcase;
}

function defaultGetAccountState(userId: string): Promise<AccountIntroState> {
  return getProductIntroState({ data: { expectedUserId: userId } });
}

function defaultMarkAccountSeen(userId: string): Promise<AccountIntroState> {
  return markProductIntroSeen({ data: { expectedUserId: userId } });
}

function loadWithTimeout<T>(factory: () => Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error("Product intro bundle load timed out."));
    }, timeoutMs);

    factory().then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export function ProductIntroGate({
  loadShowcase = defaultLoadShowcase,
  loadTimeoutMs = DEFAULT_LOAD_TIMEOUT_MS,
  getAccountState = defaultGetAccountState,
  markAccountSeen = defaultMarkAccountSeen,
  getStorage = getSafeLocalStorage,
}: ProductIntroGateProps = {}) {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const search = useRouterState({ select: (state) => state.location.searchStr ?? "" });
  const hash = useRouterState({ select: (state) => state.location.hash ?? "" });

  const [Showcase, setShowcase] = useState<ComponentType<ProductIntroShowcaseProps> | null>(null);
  const completedEvaluationRef = useRef(false);
  const reconciledUsersRef = useRef(new Set<string>());

  const authStatus = auth?.status ?? "unavailable";
  const authUserId = authStatus === "authenticated" ? (auth?.user?.id ?? null) : null;

  // Reconcile a guest-seen local record as soon as the visitor signs in on any route.
  useEffect(() => {
    if (!authUserId || reconciledUsersRef.current.has(authUserId)) return;
    const storage = getStorage();
    const local = readIntroSeenRecord(storage);
    if (!local || local.syncedUserIds.includes(authUserId)) return;

    reconciledUsersRef.current.add(authUserId);
    let cancelled = false;

    void markAccountSeen(authUserId)
      .then((result) => {
        if (!cancelled && result.seen) {
          markIntroSyncedForUser(storage, authUserId, result.seenAt);
        }
      })
      .catch(() => {
        // Keep local seen record intact so intro never replays; allow retry on next mount.
        reconciledUsersRef.current.delete(authUserId);
      });

    return () => {
      cancelled = true;
    };
  }, [authUserId, getStorage, markAccountSeen]);

  // Dismiss the overlay immediately if navigation leaves the clean home route.
  useEffect(() => {
    if (Showcase && !isNormalHomeVisit({ pathname, search, hash })) {
      setShowcase(null);
    }
  }, [Showcase, pathname, search, hash]);

  // Evaluate one-time auto-display only on normal first home visits.
  useEffect(() => {
    if (completedEvaluationRef.current) return;
    if (authStatus === "loading") return;

    const routerLocation = { pathname, search, hash };
    const currentLocation =
      typeof window !== "undefined"
        ? {
            pathname: window.location.pathname,
            search: window.location.search,
            hash: window.location.hash,
          }
        : routerLocation;

    if (!isNormalHomeVisit(currentLocation) || !isNormalHomeVisit(routerLocation)) {
      return;
    }

    const storage = getStorage();
    if (hasLocalIntroBeenSeen(storage)) {
      completedEvaluationRef.current = true;
      return;
    }

    // Never show the intro if persistent storage cannot safely record the seen flag.
    if (!probePersistentStorage(storage)) {
      completedEvaluationRef.current = true;
      return;
    }

    let cancelled = false;
    let presented = false;

    void withIntroGateLock(storage, async (handle) => {
      let remoteClaimed = false;
      const unsubscribeClaimed = handle.subscribeClaimed(() => {
        remoteClaimed = true;
      });

      try {
        const stillHome = () =>
          !cancelled &&
          !remoteClaimed &&
          isNormalHomeVisit({
            pathname: window.location.pathname,
            search: window.location.search,
            hash: window.location.hash,
          });

        if (!stillHome()) return null;
        if (hasLocalIntroBeenSeen(storage) || !probePersistentStorage(storage)) {
          completedEvaluationRef.current = true;
          return null;
        }

        if (authUserId) {
          const decision = await reconcileIntroWithAccount({
            storage,
            userId: authUserId,
            getAccountState,
            markAccountSeen,
          });
          if (decision.action === "skip") {
            completedEvaluationRef.current = true;
            return null;
          }
        }

        if (!stillHome()) return null;

        let LoadedShowcase: ComponentType<ProductIntroShowcaseProps>;
        try {
          LoadedShowcase = await loadWithTimeout(loadShowcase, loadTimeoutMs);
        } catch {
          // Graceful fallback: continue directly into the app when the chunk fails or stalls.
          completedEvaluationRef.current = true;
          return null;
        }

        if (!stillHome() || hasLocalIntroBeenSeen(storage)) {
          return null;
        }

        // Persist and verify the seen record before presenting a single frame.
        const persisted = persistIntroSeenBeforePresent(storage);
        if (!persisted) {
          completedEvaluationRef.current = true;
          return null;
        }

        presented = true;
        completedEvaluationRef.current = true;
        handle.broadcastClaimed();

        if (authUserId) {
          reconciledUsersRef.current.add(authUserId);
          try {
            const result = await markAccountSeen(authUserId);
            if (result.seen) {
              markIntroSyncedForUser(storage, authUserId, result.seenAt);
            }
          } catch {
            // Local seen record already prevents replay on this device; sync retries later.
            reconciledUsersRef.current.delete(authUserId);
          }
        }

        if (cancelled) return null;
        return LoadedShowcase;
      } finally {
        unsubscribeClaimed();
      }
    }).then((result) => {
      if (!cancelled && result.acquired && result.value) {
        setShowcase(() => result.value!);
      } else if (!cancelled && !result.acquired && !presented) {
        completedEvaluationRef.current = true;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    authStatus,
    authUserId,
    getAccountState,
    getStorage,
    hash,
    loadShowcase,
    loadTimeoutMs,
    markAccountSeen,
    pathname,
    search,
  ]);

  const handleSkip = useCallback(() => {
    updateIntroSeenStatus(getStorage(), "skipped");
    setShowcase(null);
  }, [getStorage]);

  const handleComplete = useCallback(() => {
    updateIntroSeenStatus(getStorage(), "completed");
    setShowcase(null);
  }, [getStorage]);

  const handleSignIn = useCallback(() => {
    updateIntroSeenStatus(getStorage(), "completed");
    setShowcase(null);
    void navigate({ to: "/login", search: { next: "/" } });
  }, [getStorage, navigate]);

  if (!Showcase) return null;

  return <Showcase onSkip={handleSkip} onComplete={handleComplete} onSignIn={handleSignIn} />;
}
