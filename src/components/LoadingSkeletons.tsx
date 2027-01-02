import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton() {
  return (
    <div className="flex flex-1 flex-col gap-4 animate-fade-in-up sm:gap-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="workspace-panel flex flex-col justify-center gap-5 p-5 sm:p-7">
          <div className="space-y-3">
            <Skeleton className="h-3 w-56 max-w-full" />
            <Skeleton className="h-8 w-64 max-w-full" />
            <Skeleton className="h-5 w-24" />
          </div>
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <Skeleton className="size-10 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-36" />
              </div>
            </div>
            <Skeleton className="h-10 w-28 rounded-md" />
          </div>
          <Skeleton className="mt-4 h-4 w-24" />
          <Skeleton className="mt-3 h-2 w-full rounded-full" />
          <Skeleton className="mt-4 h-8 w-40 rounded-md" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="rounded-xl border border-border/70 bg-surface px-4 py-5 sm:px-5">
          <div className="flex justify-between gap-3">
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-5 w-32" />
            </div>
            <div className="space-y-2 text-right">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-6 w-12" />
            </div>
          </div>
          <Skeleton className="mt-4 h-5 w-40 max-w-full" />
          <Skeleton className="mt-3 h-2 w-full rounded-full" />
          <div className="mt-5 space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-5 w-16 rounded-md" />
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-4 w-10" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-border/70 bg-surface px-4 py-5 sm:px-5">
            <Skeleton className="h-4 w-20" />
            <div className="mt-3 flex items-end justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-6 w-10" />
              </div>
              <Skeleton className="h-8 w-28 rounded-md" />
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-surface px-4 py-5 sm:px-5">
            <Skeleton className="h-4 w-32" />
            <div className="mt-3 space-y-2.5">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="flex justify-between items-center">
                  <Skeleton className="h-3.5 w-36 max-w-full" />
                  <Skeleton className="h-3 w-16" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TopicSkeleton() {
  return (
    <div className="space-y-[clamp(0.75rem,2vh,1.5rem)] animate-fade-in-up">
      {/* Topic Hero Card Skeleton */}
      <div className="mb-[clamp(0.75rem,2vh,1.5rem)] rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.35rem)] shadow-sm space-y-3">
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-full max-w-xl" />
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3">
          <Skeleton className="h-2 w-full sm:max-w-md rounded-full" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      </div>

      {/* Filter Bar Skeleton */}
      <div className="mb-[clamp(0.5rem,1.5vh,1rem)] flex flex-wrap items-center gap-2">
        <Skeleton className="h-[var(--ctrl-md)] w-[calc(50%-0.25rem)] sm:w-[clamp(9.5rem,12vw,13rem)] rounded-lg" />
        <Skeleton className="h-[var(--ctrl-md)] w-[calc(50%-0.25rem)] sm:w-[clamp(9.5rem,12vw,13rem)] rounded-lg" />
        <Skeleton className="h-[var(--ctrl-md)] w-[calc(50%-0.25rem)] sm:w-[clamp(9.5rem,12vw,13rem)] rounded-lg" />
      </div>

      {/* Accordion Skeletons */}
      <div className="space-y-[clamp(0.5rem,1.4vh,0.875rem)]">
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="overflow-hidden rounded-lg border border-border/70 bg-surface p-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 flex-1">
              <Skeleton className="h-8 w-8 rounded-md" />
              <div className="space-y-1.5 flex-1">
                <Skeleton className="h-4 w-40 sm:w-60" />
                <Skeleton className="h-2 w-28 sm:w-44 rounded-full" />
              </div>
            </div>
            <Skeleton className="h-4 w-4 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

// Shared by Bookmarks, Revision and Progress: a header card and a list of rows.
export function ListPageSkeleton() {
  return (
    <div className="space-y-[clamp(0.75rem,2vh,1.5rem)] animate-fade-in-up">
      <div className="rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm space-y-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>

      <div className="divide-y rounded-lg border border-border/70 bg-surface shadow-xs backdrop-blur-md">
        {[...Array(6)].map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 p-3">
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-48 sm:w-64" />
              <Skeleton className="h-3 w-28 sm:w-40" />
            </div>
            <Skeleton className="h-5 w-16 rounded" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PracticeSkeleton() {
  return (
    <div className="space-y-[clamp(0.75rem,2vh,1.5rem)] animate-fade-in-up">
      <div className="rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm space-y-2">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-4 w-64" />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...Array(9)].map((_, i) => (
          <div key={i} className="rounded-xl border border-border/70 bg-surface p-4 space-y-3">
            <div className="flex justify-between items-start">
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-48" />
              </div>
              <Skeleton className="h-4 w-4" />
            </div>
            <Skeleton className="h-2 w-full rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
