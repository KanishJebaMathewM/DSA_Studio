import { useReviewDay } from "@/hooks/use-review-day";
import { isDue } from "@/lib/revision-schedule";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, ExternalLink } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ProgressBar } from "@/components/ProgressBar";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { DifficultyBadge } from "@/components/DifficultyBadge";
import { PlatformBadge } from "@/components/PlatformBadge";
import { ALL_PLACEMENTS, PROBLEM_MAP, TOPICS, UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { useProgress, useProgressAccess, useProgressActions } from "@/lib/progress-store";
import { useGlobalSearch } from "@/lib/search-context";
import { WeeklyPracticeGoal } from "@/components/WeeklyPracticeGoal";
import { DashboardSkeleton } from "@/components/LoadingSkeletons";

function DashboardPending() {
  return (
    <AppShell title="Dashboard">
      <DashboardSkeleton />
    </AppShell>
  );
}

export const Route = createFileRoute("/")({
  pendingComponent: DashboardPending,
  head: () => ({
    meta: [
      { title: "DSA Studio — Practice Tracker" },
      {
        name: "description",
        content:
          "A clean workspace for structured DSA practice with per-topic progress and revision.",
      },
      { property: "og:title", content: "DSA Studio — Practice Tracker" },
      {
        property: "og:description",
        content:
          "A clean workspace for structured DSA practice with per-topic progress and revision.",
      },
    ],
  }),
  // Progress lives in localStorage, which the server can't read. Show the
  // skeleton until hydration so the first paint never shows 0 progress (#17).
  component: () => (
    <ClientOnly fallback={<DashboardPending />}>
      <Dashboard />
    </ClientOnly>
  ),
});

function Dashboard() {
  const progress = useProgress();
  const { ready, failed, repository } = useProgressAccess();
  const progressActions = useProgressActions();
  const progressFailed = !ready && Boolean(failed || repository?.getSnapshot().status === "error");
  const today = useReviewDay();
  const { query, setQuery } = useGlobalSearch();
  const [showAllProblems, setShowAllProblems] = useState(false);
  const [markFailedId, setMarkFailedId] = useState<string | null>(null);
  const lastMarkedAt = useRef(0);
  const completionHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusCompletionOnAdvance = useRef(false);
  const q = query.trim().toLowerCase();

  const total = UNIQUE_PROBLEM_IDS.length;
  const solvedIds = UNIQUE_PROBLEM_IDS.filter((id) => progress[id]?.completed);
  const solved = solvedIds.length;
  const remaining = total - solved;
  const pct = total ? Math.round((solved / total) * 100) : 0;

  const byDifficulty = (d: "Easy" | "Medium" | "Hard") => {
    const tot = UNIQUE_PROBLEM_IDS.filter((id) => PROBLEM_MAP[id].difficulty === d).length;
    const sol = solvedIds.filter((id) => PROBLEM_MAP[id].difficulty === d).length;
    return { total: tot, solved: sol, pct: tot ? Math.round((sol / tot) * 100) : 0 };
  };
  const easy = byDifficulty("Easy");
  const medium = byDifficulty("Medium");
  const hard = byDifficulty("Hard");

  // Count only problems that still exist in the catalog, so this matches
  // the Revision page (storage may hold IDs that were since removed).
  const revisionCount = UNIQUE_PROBLEM_IDS.filter((id) => isDue(progress[id], today)).length;

  // Up next: first unsolved problem in roadmap order
  const nextPlacement = ALL_PLACEMENTS.find((pl) => !progress[pl.problemId]?.completed);
  const nextProblem = nextPlacement && PROBLEM_MAP[nextPlacement.problemId];

  // Recently practiced
  const recent = Object.entries(progress)
    .filter(([id, e]) => PROBLEM_MAP[id] && e.completedAt)
    .sort((a, b) => new Date(b[1].completedAt!).getTime() - new Date(a[1].completedAt!).getTime())
    .slice(0, 5);

  const outsideDifficulty = total - easy.total - medium.total - hard.total;

  const searchResults = useMemo(() => {
    if (!q) return { topics: [], problems: [] };

    const topics = TOPICS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.short.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q),
    );

    const seen = new Set<string>();
    const problems: Array<{
      placement: (typeof ALL_PLACEMENTS)[0];
      problem: (typeof PROBLEM_MAP)[string];
    }> = [];

    for (const pl of ALL_PLACEMENTS) {
      if (seen.has(pl.problemId)) continue;
      const pr = PROBLEM_MAP[pl.problemId];
      if (!pr) continue;
      if (
        pr.title.toLowerCase().includes(q) ||
        pl.topicName.toLowerCase().includes(q) ||
        pl.levelTitle.toLowerCase().includes(q)
      ) {
        seen.add(pl.problemId);
        problems.push({ placement: pl, problem: pr });
      }
    }

    return { topics, problems };
  }, [q]);

  useEffect(() => {
    if (!focusCompletionOnAdvance.current || !ready) return;
    focusCompletionOnAdvance.current = false;
    if (!nextProblem) completionHeadingRef.current?.focus();
  }, [ready, nextProblem]);

  return (
    <AppShell title="Dashboard">
      {q ? (
        <div className="space-y-[clamp(0.75rem,2vh,1.5rem)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-fluid-2xl font-semibold tracking-tight text-foreground">
                Search Results
              </h2>
              <p className="mt-1 text-fluid-sm text-muted-foreground">
                Showing matches for <span className="font-semibold text-foreground">"{query}"</span>
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setQuery("")}
              className="h-[var(--ctrl-sm)] text-fluid-xs"
            >
              Clear search
            </Button>
          </div>

          {searchResults.topics.length === 0 && searchResults.problems.length === 0 ? (
            <EmptyState
              title="No matches found"
              description={`No topics or problems match "${query}". Try searching for another topic or pattern.`}
              action={
                <Button variant="outline" size="sm" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <div className="space-y-[clamp(0.75rem,2vh,1.5rem)]">
              {searchResults.topics.length > 0 && (
                <div>
                  <h3 className="mb-3 text-fluid-sm font-semibold text-foreground">
                    Topics ({searchResults.topics.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {searchResults.topics.map((t) => (
                      <Link
                        key={t.slug}
                        to="/topics/$slug"
                        params={{ slug: t.slug }}
                        className="group rounded-xl border border-border/70 bg-surface p-4 transition-all duration-250 ease-out hover:border-primary/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-fluid-base font-semibold text-foreground transition-colors group-hover:text-primary">
                              {t.name}
                            </div>
                            <div className="mt-1 line-clamp-2 text-fluid-xs text-muted-foreground">
                              {t.short}
                            </div>
                          </div>
                          <ArrowRight className="mt-0.5 h-[var(--icon-sm)] w-[var(--icon-sm)] shrink-0 text-muted-foreground transition-all duration-200 ease-out group-hover:text-primary group-hover:translate-x-1" />
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.problems.length > 0 && (
                <div>
                  <h3 className="mb-3 text-fluid-sm font-semibold text-foreground">
                    Problems ({searchResults.problems.length})
                  </h3>
                  <div className="divide-y rounded-lg border border-border/70 bg-surface shadow-xs backdrop-blur-md">
                    {(showAllProblems
                      ? searchResults.problems
                      : searchResults.problems.slice(0, 10)
                    ).map(({ placement, problem }) => (
                      <Link
                        key={`${placement.topicSlug}-${problem.id}`}
                        to="/topics/$slug"
                        params={{ slug: placement.topicSlug }}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 p-3 text-fluid-sm transition-colors hover:bg-hover first:rounded-t-lg last:rounded-b-lg"
                      >
                        <div className="min-w-0">
                          <div className="break-words sm:truncate font-medium text-foreground transition-colors hover:text-primary">
                            {problem.title}
                          </div>
                          <div className="mt-0.5 text-fluid-xs text-muted-foreground">
                            {placement.topicName} • {placement.levelTitle}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 self-start sm:self-auto">
                          <DifficultyBadge difficulty={problem.difficulty} />
                          <PlatformBadge platform={problem.platform} />
                        </div>
                      </Link>
                    ))}
                  </div>
                  {searchResults.problems.length > 10 && (
                    <div className="mt-3 text-center">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowAllProblems((prev) => !prev)}
                        className="text-xs text-muted-foreground hover:text-foreground"
                      >
                        {showAllProblems
                          ? "Show fewer"
                          : `Show all ${searchResults.problems.length} matching problems`}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4 sm:gap-5">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {ready ? (
              <section
                aria-labelledby="up-next-heading"
                className="workspace-panel dashboard-hero flex flex-col justify-center gap-5 p-5 sm:p-7"
              >
                {nextProblem && nextPlacement ? (
                  <>
                    <div>
                      <p className="text-fluid-xs font-medium uppercase tracking-wide text-primary">
                        Up next · {nextPlacement.topicName} · Level {nextPlacement.levelNumber}
                      </p>
                      <h2
                        id="up-next-heading"
                        className="mt-2 break-words text-fluid-2xl leading-tight font-semibold tracking-tight"
                      >
                        {nextProblem.title}
                      </h2>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <DifficultyBadge difficulty={nextProblem.difficulty} />
                        <PlatformBadge platform={nextProblem.platform} />
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        asChild
                        className="dashboard-start h-12 flex-1 text-fluid-base font-semibold"
                      >
                        <a href={nextProblem.url} target="_blank" rel="noopener noreferrer">
                          Start solving <ExternalLink aria-hidden="true" />
                        </a>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="dashboard-browse h-12 text-fluid-base"
                        onClick={(event) => {
                          const now = Date.now();
                          // Ignore the second click of a double click after the card advances.
                          if (event.detail > 1 || now - lastMarkedAt.current < 500) return;
                          if (!progressActions.markCompleted(nextProblem.id)) {
                            setMarkFailedId(nextProblem.id);
                            return;
                          }
                          lastMarkedAt.current = now;
                          setMarkFailedId(null);
                          if (remaining === 1) focusCompletionOnAdvance.current = true;
                        }}
                      >
                        <Check aria-hidden="true" /> Mark solved
                      </Button>
                    </div>
                    {markFailedId === nextProblem.id && (
                      <p role="alert" className="text-fluid-sm text-destructive">
                        Could not mark this problem solved. Try again.
                      </p>
                    )}
                  </>
                ) : (
                  <div>
                    <h2
                      ref={completionHeadingRef}
                      id="up-next-heading"
                      tabIndex={-1}
                      aria-describedby="all-caught-up-detail"
                      className="text-fluid-2xl leading-tight font-semibold tracking-tight"
                    >
                      All caught up
                    </h2>
                    <p
                      id="all-caught-up-detail"
                      className="mt-2 text-fluid-sm text-muted-foreground"
                    >
                      🎉 All problems completed. Excellent work.
                    </p>
                  </div>
                )}
              </section>
            ) : progressFailed ? (
              <section
                role="alert"
                className="rounded-xl border border-border/70 bg-surface px-4 py-6 text-sm text-destructive shadow-xs backdrop-blur-md sm:px-5"
              >
                Your progress is temporarily unavailable. Please retry progress synchronization.
              </section>
            ) : (
              <section
                role="status"
                className="rounded-xl border border-border/70 bg-surface px-4 py-6 text-sm text-muted-foreground shadow-xs backdrop-blur-md sm:px-5"
              >
                Waiting for your progress to load…
              </section>
            )}
            <WeeklyPracticeGoal />
          </div>

          {ready && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
              <section
                aria-labelledby="progress-heading"
                className="dashboard-panel dashboard-progress h-full rounded-xl border border-border/70 bg-surface px-4 py-[clamp(0.875rem,2vh,1.5rem)] sm:px-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-fluid-xs font-medium uppercase tracking-wide text-muted-foreground">
                      DSA Progress
                    </div>
                    <h2
                      id="progress-heading"
                      className="mt-1 text-fluid-lg font-semibold text-foreground"
                    >
                      Your progress
                    </h2>
                  </div>
                  <div className="text-right">
                    <div className="text-fluid-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Remaining
                    </div>
                    <div className="mt-1 text-fluid-xl font-semibold tabular-nums text-foreground">
                      {remaining}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
                  <div className="text-fluid-lg font-semibold tabular-nums text-foreground">
                    {solved}{" "}
                    <span className="text-fluid-sm font-normal text-muted-foreground">
                      of {total} solved
                    </span>
                  </div>
                  <div className="dashboard-progress-percent text-fluid-sm font-medium text-primary">
                    {pct}%
                  </div>
                </div>
                <ProgressBar
                  label="Overall problem progress"
                  value={pct}
                  className="mt-3 h-[clamp(0.5rem,calc(0.35rem+0.15vw+0.4vh),0.8rem)]"
                />
                <div className="mt-5 space-y-4">
                  <DiffProgress label="Easy" {...easy} />
                  <DiffProgress label="Medium" {...medium} />
                  <DiffProgress label="Hard" {...hard} />
                </div>
                {outsideDifficulty > 0 && (
                  <p className="mt-4 text-fluid-xs leading-relaxed text-muted-foreground">
                    {outsideDifficulty} problems outside Easy, Medium, and Hard are included in the
                    overall total only.
                  </p>
                )}
              </section>

              <div className="space-y-4">
                <section
                  aria-labelledby="reviews-heading"
                  className="rounded-xl border border-border/70 bg-surface px-4 py-[clamp(0.875rem,2vh,1.5rem)] sm:px-5"
                >
                  <h2
                    id="reviews-heading"
                    className="text-fluid-base font-semibold text-foreground"
                  >
                    Reviews
                  </h2>
                  <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="text-fluid-xs font-medium uppercase tracking-wide text-muted-foreground">
                        Reviews due
                      </div>
                      <div className="mt-1 text-fluid-xl font-semibold tabular-nums text-foreground">
                        {revisionCount}
                      </div>
                    </div>
                    {revisionCount > 0 ? (
                      <Button asChild variant="outline" size="sm">
                        <Link to="/revision">
                          Start review <ArrowRight aria-hidden="true" />
                        </Link>
                      </Button>
                    ) : (
                      <p className="text-fluid-xs text-muted-foreground">No reviews due today</p>
                    )}
                  </div>
                </section>

                <section
                  aria-labelledby="recent-heading"
                  className="rounded-xl border border-border/70 bg-surface px-4 py-[clamp(0.875rem,2vh,1.5rem)] sm:px-5"
                >
                  <h2 id="recent-heading" className="text-fluid-base font-semibold text-foreground">
                    Recently practiced
                  </h2>
                  {recent.length === 0 ? (
                    <div className="mt-3 flex items-center justify-center rounded-lg border border-dashed border-border/60 bg-surface-muted/35 p-4 text-center text-fluid-sm text-muted-foreground">
                      Nothing yet — check off your first problem to see it here.
                    </div>
                  ) : (
                    <ul className="mt-3 space-y-[clamp(0.375rem,1vh,0.75rem)]">
                      {recent.map(([id, e]) => {
                        const pr = PROBLEM_MAP[id];
                        if (!pr) return null;
                        return (
                          <li
                            key={id}
                            className="flex items-center justify-between gap-2 text-fluid-sm"
                          >
                            <a
                              href={pr.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-w-0 truncate text-foreground hover:text-primary"
                            >
                              {pr.title}
                            </a>
                            <span className="shrink-0 text-fluid-2xs text-muted-foreground">
                              {new Date(e.completedAt!).toLocaleDateString()}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

function DiffProgress({
  label,
  solved,
  total,
  pct,
}: {
  label: "Easy" | "Medium" | "Hard";
  solved: number;
  total: number;
  pct: number;
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-fluid-sm">
        <DifficultyBadge difficulty={label} />
        <span className="ml-auto tabular-nums text-foreground">
          {solved} <span className="font-normal text-muted-foreground">/ {total}</span>
        </span>
        <span className="w-12 text-right text-fluid-xs tabular-nums text-muted-foreground">
          {pct}%
        </span>
      </div>
      <ProgressBar
        label={`${label} difficulty progress`}
        value={pct}
        className="mt-2 h-[clamp(0.375rem,calc(0.25rem+0.1vw+0.2vh),0.55rem)]"
      />
    </div>
  );
}
