import { ClientOnly, createFileRoute } from "@tanstack/react-router";
import { Layers, List } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ListPageSkeleton } from "@/components/LoadingSkeletons";
import { ProblemTable } from "@/components/ProblemTable";
import { EmptyState } from "@/components/EmptyState";
import { ProblemFilters } from "@/components/ProblemFilters";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildBookmarkViewData,
  validateBookmarksSearch,
  type BookmarksView,
} from "@/lib/bookmarks";
import { type ProblemFilterValues } from "@/lib/problem-filters";
import { useProgress, useProgressAccess } from "@/lib/progress-store";
import { useGlobalSearch } from "@/lib/search-context";

export const Route = createFileRoute("/bookmarks")({
  validateSearch: validateBookmarksSearch,
  head: () => ({
    meta: [
      { title: "Bookmarks — DSA Studio" },
      { name: "description", content: "Bookmarked DSA problems." },
      { property: "og:title", content: "Bookmarks — DSA Studio" },
      { property: "og:description", content: "Bookmarked DSA problems." },
    ],
  }),
  component: () => (
    <ClientOnly
      fallback={
        <AppShell title="Bookmarks">
          <ListPageSkeleton />
        </AppShell>
      }
    >
      <BookmarksPage />
    </ClientOnly>
  ),
});

function BookmarksPage() {
  const progress = useProgress();
  const { ready } = useProgressAccess();
  const { query, setQuery } = useGlobalSearch();
  const q = query.trim().toLowerCase();
  // TanStack merges the validated values back into the raw URL search.
  const search = Route.useSearch({ select: validateBookmarksSearch, structuralSharing: true });
  const view: BookmarksView = search.view ?? "list";
  const filters: ProblemFilterValues = {
    difficulty: search.difficulty,
    platform: search.platform,
    status: search.status,
  };
  const navigate = Route.useNavigate();
  const filtersActive = Boolean(filters.difficulty || filters.platform || filters.status);
  const updateFilters = (update: ProblemFilterValues) =>
    void navigate({ search: (previous) => ({ ...validateBookmarksSearch(previous), ...update }) });
  const updateView = (next: string) =>
    void navigate({
      search: (previous) => ({
        ...validateBookmarksSearch(previous),
        view: next === "topic" ? "topic" : undefined,
      }),
    });
  const clearFilters = () => {
    setQuery("");
    void navigate({ search: view === "topic" ? { view: "topic" } : {} });
  };

  const { rows, groups, totalBookmarkedCount } = buildBookmarkViewData(progress, filters, query);
  const bookmarkWord = totalBookmarkedCount === 1 ? "bookmark" : "bookmarks";
  const topicWord = groups.length === 1 ? "topic" : "topics";
  const countSummary =
    view === "topic" && rows.length > 0
      ? `Showing ${rows.length} of ${totalBookmarkedCount} ${bookmarkWord} across ${groups.length} ${topicWord}`
      : `Showing ${rows.length} of ${totalBookmarkedCount} ${bookmarkWord}`;

  const emptyState =
    totalBookmarkedCount > 0 && (q || filtersActive) ? (
      <EmptyState
        title={filtersActive ? "No bookmarks match your filters" : "No bookmarks match your search"}
        description={
          filtersActive
            ? "Try a different filter or search term."
            : `No bookmarked problems match "${query}".`
        }
        action={
          <Button variant="outline" size="sm" onClick={clearFilters}>
            {filtersActive ? "Clear filters" : "Clear search"}
          </Button>
        }
      />
    ) : (
      <EmptyState
        title="No bookmarks yet"
        description="Star problems from any topic to keep them here for quick access."
      />
    );

  if (!ready) {
    return (
      <AppShell title="Bookmarks">
        <p className="p-4 text-sm text-muted-foreground">
          Your bookmarks are temporarily unavailable. Please retry progress synchronization.
        </p>
      </AppShell>
    );
  }

  return (
    <AppShell title="Bookmarks">
      <Tabs value={view} onValueChange={updateView}>
        <div className="mb-[clamp(0.75rem,2vh,1.5rem)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm backdrop-blur-md card-glass-line hover-lift-glow">
          <div>
            <h2 className="text-fluid-2xl font-bold tracking-tight text-foreground">Bookmarks</h2>
            <p className="mt-1 text-fluid-sm text-muted-foreground">
              Save problems for quick access. Toggle the bookmark icon on any row.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {q && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setQuery("")}
                className="h-[var(--ctrl-sm)] text-fluid-xs text-muted-foreground hover:text-foreground"
              >
                Clear search
              </Button>
            )}
            <TabsList aria-label="Bookmarks view">
              <TabsTrigger value="list" className="gap-1.5 text-fluid-xs">
                <List aria-hidden="true" className="h-[var(--icon-xs)] w-[var(--icon-xs)]" />
                List
              </TabsTrigger>
              <TabsTrigger value="topic" className="gap-1.5 text-fluid-xs">
                <Layers aria-hidden="true" className="h-[var(--icon-xs)] w-[var(--icon-xs)]" />
                By topic
              </TabsTrigger>
            </TabsList>
          </div>
        </div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <ProblemFilters filters={filters} onChange={updateFilters} />
          {filtersActive && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
          <p role="status" className="basis-full text-fluid-xs text-muted-foreground tabular-nums">
            {countSummary}
          </p>
        </div>
        <TabsContent value="list" className="mt-0">
          {rows.length === 0 ? emptyState : <ProblemTable rows={rows} />}
        </TabsContent>
        <TabsContent value="topic" className="mt-0">
          {rows.length === 0 ? (
            emptyState
          ) : (
            <div className="space-y-5">
              {groups.map((group) => (
                <section
                  key={group.topicSlug}
                  aria-labelledby={`bookmarks-topic-${group.topicSlug}`}
                >
                  <h3
                    id={`bookmarks-topic-${group.topicSlug}`}
                    className="mb-2 flex items-center gap-2 text-fluid-sm font-semibold text-foreground"
                  >
                    <span>{group.topicName}</span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-fluid-xs font-medium text-muted-foreground tabular-nums">
                      {group.rows.length}
                    </span>
                  </h3>
                  <ProblemTable rows={group.rows} />
                </section>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
