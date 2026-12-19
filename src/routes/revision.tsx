import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ListPageSkeleton } from "@/components/LoadingSkeletons";
import { ProblemTable, type ProblemTableRow } from "@/components/ProblemTable";
import { EmptyState } from "@/components/EmptyState";
import { ProblemFilters } from "@/components/ProblemFilters";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_PLACEMENTS, PROBLEM_MAP, TOPICS, type Problem } from "@/data/problems";
import {
  matchesProblemFilters,
  validateProblemFilters,
  type ProblemFilterValues,
} from "@/lib/problem-filters";
import {
  useProgress,
  useProgressAccess,
  useProgressActions,
  type ProgressEntry,
  type ReviewRating,
} from "@/lib/progress-store";
import {
  computeNextSchedule,
  isDueToday,
  toLocalDateKey,
  type RevisionSchedule,
} from "@/lib/revision-scheduler";
import { useGlobalSearch } from "@/lib/search-context";
import { getVisualizationForProblem } from "@/lib/visualizations/registry";

function validateRevisionSearch(
  search: Record<string, unknown>,
): ProblemFilterValues & { topic?: string } {
  const filters = validateProblemFilters(search, true);
  const topic = TOPICS.find(({ slug }) => slug === search.topic)?.slug;
  return topic ? { ...filters, topic } : filters;
}

export const Route = createFileRoute("/revision")({
  validateSearch: validateRevisionSearch,
  head: () => ({
    meta: [
      { title: "Revision — DSA Studio" },
      { name: "description", content: "Problems flagged for revision." },
      { property: "og:title", content: "Revision — DSA Studio" },
      { property: "og:description", content: "Problems flagged for revision." },
    ],
  }),
  component: () => (
    <ClientOnly
      fallback={
        <AppShell title="Revision">
          <ListPageSkeleton />
        </AppShell>
      }
    >
      <RevisionPage />
    </ClientOnly>
  ),
});

type RevisionBucket = "overdue" | "due_today" | "upcoming";

interface CategorizedRow {
  row: ProblemTableRow;
  topicSlug: string;
  topicName: string;
  bucket: RevisionBucket;
}

interface PendingReview {
  problem: Problem;
  rating: ReviewRating;
  proposed: RevisionSchedule;
  now: Date;
}

const RATING_OPTIONS: Array<{ rating: ReviewRating; label: string }> = [
  { rating: "again", label: "Again" },
  { rating: "hard", label: "Hard" },
  { rating: "got_it", label: "Got it" },
];

const RATING_LABELS: Record<ReviewRating, string> = {
  again: "Again",
  hard: "Hard",
  got_it: "Got it",
};

function getRevisionBucket(entry: ProgressEntry | undefined, now: Date): RevisionBucket | null {
  if (!entry?.needsRevision) return null;
  if (isDueToday(entry, now)) {
    const today = toLocalDateKey(now);
    const dueDate = entry.revisionSchedule?.dueDate;
    if (dueDate && dueDate < today) return "overdue";
    return "due_today";
  }
  return "upcoming";
}

function formatIntervalLabel(intervalDays: number): string {
  if (intervalDays === 0) return "Today (0 days)";
  if (intervalDays === 1) return "1 day";
  return `${intervalDays} days`;
}

export function RevisionPage() {
  const progress = useProgress();
  const { ready } = useProgressAccess();
  const { reviewProblem } = useProgressActions();
  const { query, setQuery } = useGlobalSearch();
  const filters = Route.useSearch({ select: validateRevisionSearch, structuralSharing: true });
  const navigate = Route.useNavigate();
  const topic = filters.topic ?? "all";
  const updateFilters = (update: ProblemFilterValues & { topic?: string }) =>
    void navigate({ search: (previous) => ({ ...validateRevisionSearch(previous), ...update }) });
  const [view, setView] = useState("list");
  const [pendingReview, setPendingReview] = useState<PendingReview | null>(null);
  const [todayKey, setTodayKey] = useState(() => toLocalDateKey(new Date()));
  const confirmingRef = useRef(false);

  useEffect(() => {
    const syncLocalDate = () => {
      const currentKey = toLocalDateKey(new Date());
      setTodayKey((prev) => (prev === currentKey ? prev : currentKey));
    };

    const current = new Date();
    const nextMidnight = new Date(
      current.getFullYear(),
      current.getMonth(),
      current.getDate() + 1,
      0,
      0,
      0,
      50,
    );
    const delayMs = Math.max(50, nextMidnight.getTime() - current.getTime());
    const timer = setTimeout(syncLocalDate, delayMs);

    window.addEventListener("focus", syncLocalDate);
    document.addEventListener("visibilitychange", syncLocalDate);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", syncLocalDate);
      document.removeEventListener("visibilitychange", syncLocalDate);
    };
  }, [todayKey]);

  const now = new Date();
  const q = query.trim().toLowerCase();
  const filtersActive = Boolean(
    q || filters.topic || filters.difficulty || filters.platform || filters.status,
  );

  const seenMatching = new Set<string>();
  const seenRevision = new Set<string>();
  const topics = new Map<string, string>();
  const bucketRows: Record<RevisionBucket, CategorizedRow[]> = {
    overdue: [],
    due_today: [],
    upcoming: [],
  };

  for (const pl of ALL_PLACEMENTS) {
    const entry = progress[pl.problemId];
    const bucket = getRevisionBucket(entry, now);
    if (!bucket) continue;
    const pr = PROBLEM_MAP[pl.problemId];
    if (!pr) continue;
    seenRevision.add(pl.problemId);
    topics.set(pl.topicSlug, pl.topicName);

    if (seenMatching.has(pl.problemId)) continue;
    if (topic !== "all" && pl.topicSlug !== topic) continue;
    if (!matchesProblemFilters(pr, progress[pr.id], filters)) continue;
    if (q && !pr.title.toLowerCase().includes(q) && !pl.topicName.toLowerCase().includes(q))
      continue;

    seenMatching.add(pl.problemId);
    const row: ProblemTableRow = {
      problem: pr,
      pattern: `${pl.topicName} • ${pl.levelTitle}`,
      visualizationId: getVisualizationForProblem(pr.id)?.id,
    };
    bucketRows[bucket].push({
      row,
      topicSlug: pl.topicSlug,
      topicName: pl.topicName,
      bucket,
    });
  }

  const totalRevisionCount = seenRevision.size;
  const totalMatchingCount =
    bucketRows.overdue.length + bucketRows.due_today.length + bucketRows.upcoming.length;
  const dueNowCount = bucketRows.overdue.length + bucketRows.due_today.length;

  // Keep the selected option available if its last flagged problem is removed.
  if (topic !== "all" && !topics.has(topic)) {
    const placement = ALL_PLACEMENTS.find((entry) => entry.topicSlug === topic);
    if (placement) topics.set(topic, placement.topicName);
  }
  const controls = [
    {
      label: "Topic",
      value: topic,
      onChange: (value: string) => updateFilters({ topic: value === "all" ? undefined : value }),
      options: [["all", "All topics"], ...topics],
    },
    {
      label: "View",
      value: view,
      onChange: setView,
      options: [
        ["list", "List view"],
        ["topic", "Group by topic"],
      ],
    },
  ];

  const clearFilters = () => {
    setQuery("");
    void navigate({ search: {} });
  };

  if (!ready) {
    return (
      <AppShell title="Revision">
        <p className="p-4 text-sm text-muted-foreground">
          Your revision list is temporarily unavailable. Please retry progress synchronization.
        </p>
      </AppShell>
    );
  }

  const handleSelectRating = (problem: Problem, rating: ReviewRating) => {
    confirmingRef.current = false;
    const reviewTime = new Date();
    const entry = progress[problem.id];
    const proposed = computeNextSchedule(entry?.revisionSchedule ?? null, rating, reviewTime);
    setPendingReview({ problem, rating, proposed, now: reviewTime });
  };

  const handleConfirmReview = () => {
    if (!pendingReview || confirmingRef.current) return;
    confirmingRef.current = true;
    reviewProblem(pendingReview.problem.id, pendingReview.rating, pendingReview.now);
    setPendingReview(null);
  };

  const renderDueActions = (problem: Problem) => (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-fluid-2xs text-muted-foreground mr-1">Review:</span>
      {RATING_OPTIONS.map(({ rating, label }) => (
        <Button
          key={rating}
          type="button"
          variant="outline"
          size="sm"
          disabled={!ready}
          aria-label={`Rate ${problem.title} as ${label}`}
          onClick={() => handleSelectRating(problem, rating)}
          className="h-7 px-2.5 text-fluid-xs"
        >
          {label}
        </Button>
      ))}
    </div>
  );

  const renderRowMeta = (bucket: RevisionBucket) => {
    return (_problem: Problem, entry: ProgressEntry | undefined) => {
      const sched = entry?.revisionSchedule;
      if (bucket === "overdue" && sched?.dueDate) {
        return (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="destructive" className="text-[11px] font-normal">
              Was due {sched.dueDate}
            </Badge>
          </div>
        );
      }
      if (bucket === "upcoming" && sched?.dueDate) {
        return (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary" className="text-[11px] font-normal">
              Due {sched.dueDate} • {formatIntervalLabel(sched.intervalDays)}
            </Badge>
          </div>
        );
      }
      return null;
    };
  };

  const renderBucketItems = (
    items: CategorizedRow[],
    bucket: RevisionBucket,
    sectionPrefix: string,
  ) => {
    const isDueBucket = bucket !== "upcoming";
    const rowActions = isDueBucket ? renderDueActions : undefined;
    const rowMeta = renderRowMeta(bucket);

    if (view === "topic") {
      const groups = new Map<string, { name: string; rows: ProblemTableRow[] }>();
      for (const item of items) {
        const group = groups.get(item.topicSlug) ?? { name: item.topicName, rows: [] };
        group.rows.push(item.row);
        groups.set(item.topicSlug, group);
      }
      return (
        <div className="space-y-4">
          {[...groups].map(([slug, group]) => (
            <div key={slug} aria-labelledby={`${sectionPrefix}-topic-${slug}`}>
              <h4
                id={`${sectionPrefix}-topic-${slug}`}
                className="mb-2 text-fluid-sm font-semibold"
              >
                {group.name} ({group.rows.length})
              </h4>
              <ProblemTable
                rows={group.rows}
                showNotes
                renderRowMeta={rowMeta}
                renderRowActions={rowActions}
              />
            </div>
          ))}
        </div>
      );
    }

    return (
      <ProblemTable
        rows={items.map((item) => item.row)}
        showNotes
        renderRowMeta={rowMeta}
        renderRowActions={rowActions}
      />
    );
  };

  const sections: Array<{
    key: RevisionBucket;
    title: string;
    description: string;
    items: CategorizedRow[];
  }> = [
    {
      key: "overdue",
      title: "Overdue",
      description: "Scheduled for an earlier day and ready for review.",
      items: bucketRows.overdue,
    },
    {
      key: "due_today",
      title: "Due today",
      description: "Scheduled for today or newly flagged without a schedule.",
      items: bucketRows.due_today,
    },
    {
      key: "upcoming",
      title: "Upcoming",
      description: "Scheduled for a future date.",
      items: bucketRows.upcoming,
    },
  ];

  return (
    <AppShell title="Revision">
      <div className="mb-[clamp(0.75rem,2vh,1.5rem)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm backdrop-blur-md card-glass-line hover-lift-glow">
        <div>
          <h2 className="text-fluid-2xl font-bold tracking-tight text-foreground">
            Needs Revision
          </h2>
          <p className="mt-1 text-fluid-sm text-muted-foreground">
            Review due problems with spaced intervals, or click the revision icon on any row to add
            or remove it.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to="/study" search={{ mode: "revision" }}>
            Start a revision session
          </Link>
        </Button>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {controls.map(({ label, value, onChange, options }) => (
          <Select key={label} value={value} onValueChange={onChange}>
            <SelectTrigger
              aria-label={label}
              className="h-[var(--ctrl-md)] w-auto min-w-32 max-w-full gap-2 bg-surface text-fluid-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-2rem)]">
              {options.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
        <ProblemFilters filters={filters} onChange={updateFilters} includeUnverified />
        {filtersActive && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-[var(--ctrl-md)] text-fluid-xs text-muted-foreground hover:text-foreground"
          >
            Clear filters
          </Button>
        )}
        <p role="status" className="basis-full text-fluid-xs text-muted-foreground">
          Showing {totalMatchingCount} of {totalRevisionCount} revision problems ({dueNowCount} due
          now)
        </p>
      </div>
      {totalMatchingCount === 0 ? (
        filtersActive ? (
          <EmptyState
            title="No revision problems match your filters"
            description="Try another topic, difficulty or search term."
          />
        ) : (
          <EmptyState
            title="No revision problems"
            description="You're caught up with your revision list."
          />
        )
      ) : (
        <div className="space-y-6">
          {dueNowCount === 0 && bucketRows.upcoming.length > 0 && (
            <div className="rounded-lg border border-border/60 bg-surface px-4 py-3 text-fluid-sm text-muted-foreground">
              You're caught up for today! Upcoming scheduled reviews are listed below.
            </div>
          )}
          {sections.map(
            ({ key, title, description, items }) =>
              items.length > 0 && (
                <section key={key} aria-labelledby={`revision-section-${key}`}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <h3
                      id={`revision-section-${key}`}
                      className="text-fluid-base font-semibold text-foreground"
                    >
                      {title} ({items.length})
                    </h3>
                    <span className="text-fluid-xs text-muted-foreground">{description}</span>
                  </div>
                  {renderBucketItems(items, key, `revision-${key}`)}
                </section>
              ),
          )}
        </div>
      )}

      <AlertDialog
        open={pendingReview !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingReview(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm review</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingReview && (
                <>
                  Save{" "}
                  <strong className="text-foreground">{RATING_LABELS[pendingReview.rating]}</strong>{" "}
                  for <strong className="text-foreground">{pendingReview.problem.title}</strong>?
                  <span className="mt-2 block">
                    Next review date:{" "}
                    <strong className="text-foreground">{pendingReview.proposed.dueDate}</strong> (
                    {formatIntervalLabel(pendingReview.proposed.intervalDays)})
                  </span>
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmReview}>Confirm review</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppShell>
  );
}
