import { useReviewDay } from "@/hooks/use-review-day";
import { classifyRevision, isValidReviewDay, type RevisionBucket } from "@/lib/revision-schedule";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "@/components/AppShell";
import { ListPageSkeleton } from "@/components/LoadingSkeletons";
import { ProblemTable, type ProblemTableRow } from "@/components/ProblemTable";
import { EmptyState } from "@/components/EmptyState";
import { ProblemFilters } from "@/components/ProblemFilters";
import {
  matchesProblemFilters,
  validateProblemFilters,
  type ProblemFilterValues,
} from "@/lib/problem-filters";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL_PLACEMENTS, PROBLEM_MAP, TOPICS } from "@/data/problems";
import { useProgress, useProgressAccess } from "@/lib/progress-store";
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

function RevisionPage() {
  const progress = useProgress();
  const today = useReviewDay();
  const { ready } = useProgressAccess();
  const { query, setQuery } = useGlobalSearch();
  const filters = Route.useSearch({ select: validateRevisionSearch, structuralSharing: true });
  const navigate = Route.useNavigate();
  const topic = filters.topic ?? "all";
  const updateFilters = (update: ProblemFilterValues & { topic?: string }) =>
    void navigate({ search: (previous) => ({ ...validateRevisionSearch(previous), ...update }) });
  const [view, setView] = useState("list");
  const q = query.trim().toLowerCase();
  const filtersActive = Boolean(
    q || filters.topic || filters.difficulty || filters.platform || filters.status,
  );

  const seenMatching = new Set<string>();
  const seenRevision = new Set<string>();
  const topics = new Map<string, string>();

  interface BucketEntry {
    row: ProblemTableRow;
    topicSlug: string;
    topicName: string;
    nextReviewAt: string;
    lastRevisedAt: number;
    order: number;
  }

  const bucketEntries: Record<RevisionBucket, BucketEntry[]> = {
    overdue: [],
    due_today: [],
    upcoming: [],
  };

  let order = 0;
  for (const pl of ALL_PLACEMENTS) {
    const entry = progress[pl.problemId];
    const bucket = classifyRevision(entry, today);
    if (!bucket) continue;
    const pr = PROBLEM_MAP[pl.problemId];
    if (!pr) continue;
    seenRevision.add(pl.problemId);
    topics.set(pl.topicSlug, pl.topicName);

    if (seenMatching.has(pl.problemId)) continue;
    if (topic !== "all" && pl.topicSlug !== topic) continue;
    if (!matchesProblemFilters(pr, entry, filters)) continue;
    if (q && !pr.title.toLowerCase().includes(q) && !pl.topicName.toLowerCase().includes(q))
      continue;

    seenMatching.add(pl.problemId);
    bucketEntries[bucket].push({
      row: {
        problem: pr,
        pattern: `${pl.topicName} • ${pl.levelTitle}`,
        visualizationId: getVisualizationForProblem(pr.id)?.id,
      },
      topicSlug: pl.topicSlug,
      topicName: pl.topicName,
      nextReviewAt: isValidReviewDay(entry?.nextReviewAt) ? entry.nextReviewAt : "",
      lastRevisedAt: Date.parse(entry?.lastRevisedAt ?? "") || 0,
      order: order++,
    });
  }

  const sortBucket = (items: BucketEntry[]) =>
    items.sort(
      (a, b) =>
        a.nextReviewAt.localeCompare(b.nextReviewAt) ||
        a.lastRevisedAt - b.lastRevisedAt ||
        a.order - b.order,
    );

  sortBucket(bucketEntries.overdue);
  sortBucket(bucketEntries.due_today);
  sortBucket(bucketEntries.upcoming);

  const totalRevisionCount = seenRevision.size;
  const dueNowCount = bucketEntries.overdue.length + bucketEntries.due_today.length;
  const totalMatchingCount = dueNowCount + bucketEntries.upcoming.length;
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

  const sections: Array<{
    key: RevisionBucket;
    title: string;
    description: string;
    items: BucketEntry[];
  }> = [
    {
      key: "overdue",
      title: "Overdue",
      description: "Scheduled before today — prioritize these first.",
      items: bucketEntries.overdue,
    },
    {
      key: "due_today",
      title: "Due today",
      description: "Scheduled for today or newly flagged without a schedule.",
      items: bucketEntries.due_today,
    },
    {
      key: "upcoming",
      title: "Upcoming",
      description: "Scheduled for future dates.",
      items: bucketEntries.upcoming,
    },
  ];

  const renderBucketItems = (items: BucketEntry[], sectionKey: RevisionBucket) => {
    if (view === "topic") {
      const topicGroups = new Map<string, { name: string; rows: ProblemTableRow[] }>();
      for (const item of items) {
        const group = topicGroups.get(item.topicSlug) ?? { name: item.topicName, rows: [] };
        group.rows.push(item.row);
        topicGroups.set(item.topicSlug, group);
      }
      return (
        <div className="space-y-4">
          {[...topicGroups].map(([slug, group]) => (
            <div key={`${sectionKey}-${slug}`}>
              <h4 className="mb-2 text-fluid-sm font-semibold text-foreground">
                {group.name} ({group.rows.length})
              </h4>
              <ProblemTable rows={group.rows} showNotes showRatings />
            </div>
          ))}
        </div>
      );
    }
    return <ProblemTable rows={items.map((item) => item.row)} showNotes showRatings />;
  };

  return (
    <AppShell title="Revision">
      <div className="mb-[clamp(0.75rem,2vh,1.5rem)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm backdrop-blur-md card-glass-line hover-lift-glow">
        <div>
          <h2 className="text-fluid-2xl font-bold tracking-tight text-foreground">Reviews due</h2>
          <p className="mt-1 text-fluid-sm text-muted-foreground">
            New reviews start tomorrow. Rate each problem after practice to schedule its next
            review.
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
            description="Try a different filter or search term."
          />
        ) : (
          <EmptyState
            title="No revision problems"
            description="You're caught up with your revision list."
          />
        )
      ) : (
        <div className="space-y-6">
          {dueNowCount === 0 && bucketEntries.upcoming.length > 0 && (
            <div className="rounded-lg border border-border/60 bg-surface px-4 py-3 text-fluid-sm text-muted-foreground">
              {filtersActive
                ? "No overdue or due-today reviews match these filters. Upcoming scheduled reviews are listed below."
                : "You're caught up for today! Upcoming scheduled reviews are listed below."}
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
                  {renderBucketItems(items, key)}
                </section>
              ),
          )}
        </div>
      )}
    </AppShell>
  );
}
