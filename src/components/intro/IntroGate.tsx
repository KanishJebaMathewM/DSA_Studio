import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { AuthContext } from "@/lib/auth/auth-context";
import { getIntroSeenState, markIntroSeen } from "@/lib/intro/intro.functions";
import {
  INTRO_SEEN_STORAGE_KEY,
  MAX_GUEST_INTRO_VIEWS,
  MAX_SIGNED_IN_INTRO_VIEWS,
  claimIntroView,
  createIntroSeenRecord,
  decideAccountReconciliation,
  getAccountIntroStorageKey,
  markIntroUserSynced,
  readLocalIntroSeen,
  shouldAutoShowIntroForLocation,
  updateLocalIntroOutcome,
  writeLocalIntroSeen,
} from "@/lib/intro/intro-state";

const LazyProductShowcase = lazy(() => import("./ProductShowcase"));

interface BoundaryProps {
  onError: () => void;
  children: ReactNode;
}

interface BoundaryState {
  hasError: boolean;
}

class ShowcaseErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false };

  static getDerivedStateFromError(): BoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("[Intro] Showcase bundle failed to render; continuing to workspace.", error);
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

/**
 * Zero-UI reconciler mounted in the root shell so a guest who viewed the intro
 * and later signs in on ANY route syncs their view count to their account.
 */
export function IntroAccountReconciler() {
  const auth = useContext(AuthContext);
  const inFlightUserRef = useRef<string | null>(null);

  useEffect(() => {
    const userId = auth?.status === "authenticated" ? auth.user?.id : null;
    if (!userId) return;
    if (inFlightUserRef.current === userId) return;

    let active = true;
    inFlightUserRef.current = userId;

    void (async () => {
      try {
        const guestRecord = readLocalIntroSeen(undefined, INTRO_SEEN_STORAGE_KEY);
        const accountKey = getAccountIntroStorageKey(userId);
        const accountLocal = readLocalIntroSeen(undefined, accountKey);
        // Reconcile using whichever local record has progressed further.
        const localRecord =
          (guestRecord?.viewCount ?? 0) >= (accountLocal?.viewCount ?? 0)
            ? guestRecord
            : accountLocal;

        const remote = await getIntroSeenState();
        if (!active) return;

        const decision = decideAccountReconciliation({
          localRecord,
          accountSeenAt: remote.seenAt,
          accountViewCount: remote.viewCount,
        });

        if (decision.action === "push-local-to-account") {
          await markIntroSeen({
            data: { seenAt: decision.seenAt, minCount: decision.viewCount },
          });
          writeLocalIntroSeen(
            createIntroSeenRecord(
              "account-sync",
              "account-sync",
              decision.seenAt,
              decision.viewCount,
            ),
            undefined,
            accountKey,
          );
          markIntroUserSynced(userId);
        } else if (decision.action === "save-account-to-local") {
          writeLocalIntroSeen(
            createIntroSeenRecord(
              "account-sync",
              "account-sync",
              decision.seenAt,
              decision.viewCount,
            ),
            undefined,
            accountKey,
          );
          markIntroUserSynced(userId);
        } else {
          markIntroUserSynced(userId);
        }
      } catch {
        // Offline or backend unavailable; retry on a future authenticated load.
      } finally {
        if (inFlightUserRef.current === userId) {
          inFlightUserRef.current = null;
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [auth?.status, auth?.user?.id]);

  return null;
}

/**
 * Home-route gate limiting the product tour popup to:
 * - up to 5 clean "/" visits for anonymous guests
 * - up to 3 clean "/" visits for signed-in accounts (synced across devices)
 * Never blocks the Dashboard.
 */
export function IntroGate() {
  const auth = useContext(AuthContext);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const attemptedRef = useRef(false);
  const activeStorageKeyRef = useRef<string>(INTRO_SEEN_STORAGE_KEY);
  const activeUserIdRef = useRef<string | null>(null);
  const releaseLockRef = useRef<(() => void) | null>(null);

  const releaseLock = useCallback(() => {
    const release = releaseLockRef.current;
    releaseLockRef.current = null;
    release?.();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("pagehide", releaseLock);
    window.addEventListener("popstate", releaseLock);
    return () => {
      window.removeEventListener("pagehide", releaseLock);
      window.removeEventListener("popstate", releaseLock);
    };
  }, [releaseLock]);

  const authStatus = auth?.status ?? "unauthenticated";
  const userId = authStatus === "authenticated" ? (auth?.user?.id ?? null) : null;
  activeUserIdRef.current = userId;
  activeStorageKeyRef.current = userId ? getAccountIntroStorageKey(userId) : INTRO_SEEN_STORAGE_KEY;

  useEffect(() => {
    if (attemptedRef.current) return;
    if (typeof window === "undefined") return;

    // Wait while authentication is resolving so returning signed-in users never flash the tour.
    if (authStatus === "loading") return;

    if (
      !shouldAutoShowIntroForLocation({
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
      })
    ) {
      attemptedRef.current = true;
      return;
    }

    const isSignedIn = authStatus === "authenticated" && Boolean(userId);
    const maxViews = isSignedIn ? MAX_SIGNED_IN_INTRO_VIEWS : MAX_GUEST_INTRO_VIEWS;
    const storageKey =
      isSignedIn && userId ? getAccountIntroStorageKey(userId) : INTRO_SEEN_STORAGE_KEY;

    // Fast path for guests who already hit the 5-view limit.
    if (!isSignedIn) {
      const guestRecord = readLocalIntroSeen(undefined, INTRO_SEEN_STORAGE_KEY);
      if (guestRecord && guestRecord.viewCount >= MAX_GUEST_INTRO_VIEWS) {
        attemptedRef.current = true;
        return;
      }
    }

    attemptedRef.current = true;

    void (async () => {
      let baseCount = 0;
      let existingSeenAt: string | null = null;

      if (isSignedIn && userId) {
        const guestRecord = readLocalIntroSeen(undefined, INTRO_SEEN_STORAGE_KEY);
        const accountLocal = readLocalIntroSeen(undefined, storageKey);
        baseCount = Math.max(guestRecord?.viewCount ?? 0, accountLocal?.viewCount ?? 0);
        existingSeenAt = accountLocal?.seenAt ?? guestRecord?.seenAt ?? null;

        try {
          const remote = await getIntroSeenState();
          baseCount = Math.max(baseCount, remote.viewCount);
          existingSeenAt = remote.seenAt ?? existingSeenAt;

          if (baseCount >= maxViews) {
            const seenAt = existingSeenAt ?? new Date().toISOString();
            writeLocalIntroSeen(
              createIntroSeenRecord("account-sync", "account-sync", seenAt, baseCount),
              undefined,
              storageKey,
            );
            markIntroUserSynced(userId);
            return;
          }
        } catch (error) {
          // Do not risk replaying for a returning account when status cannot be checked.
          console.warn("[Intro] Unable to verify account intro state; skipping auto-show.", error);
          return;
        }
      }

      const claim = await claimIntroView({
        key: storageKey,
        maxViews,
        baseCount,
        existingSeenAt,
      });
      if (!claim.shouldShow) return;
      releaseLockRef.current = claim.release;

      // Sync the incremented view count immediately on claim so a mid-intro exit still counts.
      if (isSignedIn && userId) {
        void markIntroSeen({
          data: { seenAt: claim.record.seenAt, minCount: claim.record.viewCount },
        })
          .then(() => markIntroUserSynced(userId))
          .catch(() => {
            // Local record is already persisted; IntroAccountReconciler will retry.
          });
      }

      // Guard against client-side navigation away from "/" while claiming.
      if (
        !shouldAutoShowIntroForLocation({
          pathname: window.location.pathname,
          search: window.location.search,
          hash: window.location.hash,
        })
      ) {
        releaseLock();
        return;
      }

      setOpen(true);
    })();
  }, [authStatus, releaseLock, userId]);

  const handleClose = useCallback(
    (outcome: "skipped" | "completed") => {
      const updated = updateLocalIntroOutcome(outcome, undefined, activeStorageKeyRef.current);
      const uid = activeUserIdRef.current;
      if (uid && updated) {
        void markIntroSeen({ data: { seenAt: updated.seenAt, minCount: updated.viewCount } })
          .then(() => markIntroUserSynced(uid))
          .catch(() => {});
      }
      releaseLock();
      setOpen(false);
    },
    [releaseLock],
  );

  const handleSkip = useCallback(() => handleClose("skipped"), [handleClose]);
  const handleComplete = useCallback(() => handleClose("completed"), [handleClose]);
  const handleBundleError = useCallback(() => {
    releaseLock();
    setOpen(false);
  }, [releaseLock]);
  const handleSignIn = useCallback(() => {
    handleClose("completed");
    void navigate({ to: "/login", search: { next: "/" } });
  }, [handleClose, navigate]);

  if (!open) return null;

  return (
    <ShowcaseErrorBoundary onError={handleBundleError}>
      <Suspense fallback={null}>
        <LazyProductShowcase
          onSkip={handleSkip}
          onComplete={handleComplete}
          onSignIn={handleSignIn}
        />
      </Suspense>
    </ShowcaseErrorBoundary>
  );
}
