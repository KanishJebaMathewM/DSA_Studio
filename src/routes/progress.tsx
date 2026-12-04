import { useMemo } from "react";
import { ClientOnly, createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { ListPageSkeleton } from "@/components/LoadingSkeletons";
import { ProgressBar } from "@/components/ProgressBar";
import { PROBLEM_MAP, TOPICS, UNIQUE_PROBLEM_IDS } from "@/data/problems";
import { useProgress } from "@/lib/progress-store";
import { useGlobalSearch } from "@/lib/search-context";

function ProgressPending() {
  return (
    <AppShell title="Progress">
      <ListPageSkeleton />
    </AppShell>
  );
}

export const Route = createFileRoute("/progress")({
  head: () => ({
    meta: [
      { title: "Progress — DSA Studio" },
      {
        name: "description",
        content: "Your DSA practice progress by topic, difficulty, and level.",
      },
      { property: "og:title", content: "Progress — DSA Studio" },
      { property: "og:description", content: "Detailed DSA practice progress overview." },
    ],
  }),
  // Skeleton until hydration so stored progress never flashes as 0 (#17).
  component: () => (
    <ClientOnly fallback={<ProgressPending />}>
      <ProgressPage />
    </ClientOnly>
  ),
});

function topicStats(slug: string, progress: ReturnType<typeof useProgress>) {
  const t = TOPICS.find((x) => x.slug === slug)!;
  const ids = new Set<string>();
  t.levels?.forEach((lvl) => lvl.problems.forEach((lp) => ids.add(lp.id)));
  t.parts?.forEach((p) => p.levels.forEach((lvl) => lvl.problems.forEach((lp) => ids.add(lp.id))));
  const total = ids.size;
  const solved = Array.from(ids).filter((id) => progress[id]?.completed).length;
  return { total, solved, pct: total ? Math.round((solved / total) * 100) : 0 };
}

function ProgressPage() {
  const progress = useProgress();

  const total = UNIQUE_PROBLEM_IDS.length;
  const solvedIds = UNIQUE_PROBLEM_IDS.filter((id) => progress[id]?.completed);
  const solved = solvedIds.length;
  const pct = total ? Math.round((solved / total) * 100) : 0;

  const byDifficulty = (d: "Easy" | "Medium" | "Hard") => {
    const tot = UNIQUE_PROBLEM_IDS.filter((id) => PROBLEM_MAP[id].difficulty === d).length;
    const sol = solvedIds.filter((id) => PROBLEM_MAP[id].difficulty === d).length;
    return { total: tot, solved: sol, pct: tot ? Math.round((sol / tot) * 100) : 0 };
  };
  const easy = byDifficulty("Easy");
  const medium = byDifficulty("Medium");
  const hard = byDifficulty("Hard");

  const { query, setQuery } = useGlobalSearch();
  const q = query.trim().toLowerCase();

  const topicRows = TOPICS.map((t) => ({
    topic: t,
    ...topicStats(t.slug, progress),
  }));

  const filteredTopicRows = useMemo(() => {
    if (!q) return topicRows;
    return topicRows.filter(
      (r) =>
        r.topic.name.toLowerCase().includes(q) ||
        r.topic.short.toLowerCase().includes(q) ||
        r.topic.description.toLowerCase().includes(q) ||
        r.topic.slug.toLowerCase().includes(q),
    );
  }, [topicRows, q]);

  const strongest = [...topicRows].sort((a, b) => b.pct - a.pct).slice(0, 3);
  const weakest = [...topicRows]
    .filter((r) => r.total > 0)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3);

  const recent = Object.entries(progress)
    .filter(([, e]) => e.completedAt)
    .sort((a, b) => new Date(b[1].completedAt!).getTime() - new Date(a[1].completedAt!).getTime())
    .slice(0, 8);

  return (
    <AppShell title="Progress">
      <div className="mb-[clamp(0.75rem,2vh,1.5rem)] rounded-xl border border-border/60 bg-card px-4 sm:px-5 py-[clamp(0.75rem,2vh,1.25rem)] shadow-sm backdrop-blur-md card-glass-line hover-lift-glow">
        <h2 className="text-fluid-2xl font-bold tracking-tight text-foreground">Progress</h2>
        <p className="mt-1 text-fluid-sm text-muted-foreground">
          Your overall stats and topic-by-topic completion.
        </p>
      </div>

      <div className="rounded-xl border border-border/70 bg-surface px-4 sm:px-5 py-[clamp(0.75rem,1.8vh,1.25rem)] shadow-xs backdrop-blur-md card-glass-line">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <div className="text-fluid-xs font-medium uppercase tracking-wide text-muted-foreground">
              Overall
            </div>
            <div className="mt-1 text-fluid-xl font-semibold">
              {solved}{" "}
              <span className="text-fluid-base font-normal text-muted-foreground">/ {total}</span>
            </div>
          </div>
          <div className="text-fluid-sm font-medium text-primary">{pct}%</div>
        </div>
        <ProgressBar
          value={pct}
          className="mt-[clamp(0.5rem,1.2vh,0.75rem)] h-[clamp(0.5rem,calc(0.35rem+0.15vw+0.4vh),0.75rem)]"
        />
      </div>

      <div className="mt-4 sm:mt-6 grid gap-2.5 sm:gap-3 grid-cols-1 sm:grid-cols-3">
        <DiffProgress label="Easy" tone="easy" {...easy} />
        <DiffProgress label="Medium" tone="medium" {...medium} />
        <DiffProgress label="Hard" tone="hard" {...hard} />
      </div>

      <div className="mt-[clamp(0.75rem,2vh,1.5rem)] grid gap-[clamp(0.75rem,2vh,1.25rem)] lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border border-border/70 bg-surface px-4 sm:px-5 py-[clamp(0.875rem,2vh,1.35rem)] shadow-xs backdrop-blur-md card-glass-line">
          <div className="flex items-center justify-between">
            <h3 className="text-fluid-sm font-semibold">Topic progress</h3>
            {q && (
              <div className="flex items-center gap-2 text-fluid-xs text-muted-foreground">
                <span>
                  {filteredTopicRows.length} of {topicRows.length} topics
                </span>
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="font-medium text-primary hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <div className="mt-3 space-y-3">
            {filteredTopicRows.length === 0 ? (
              <div className="py-6 text-center text-fluid-xs text-muted-foreground">
                No topics match "{query}".{" "}
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="font-medium text-primary hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              </div>
            ) : (
              filteredTopicRows.map((r) => (
                <Link
                  key={r.topic.slug}
                  to="/topics/$slug"
                  params={{ slug: r.topic.slug }}
                  className="block"
                >
                  <div className="flex items-center justify-between text-fluid-sm">
                    <span className="truncate pr-2 font-medium text-foreground">
                      {r.topic.name}
                    </span>
                    <span className="shrink-0 text-fluid-xs text-muted-foreground">
                      {r.solved} / {r.total} • {r.pct}%
                    </span>
                  </div>
                  <ProgressBar value={r.pct} className="mt-1.5" />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="space-y-[clamp(0.75rem,2vh,1rem)]">
          <div className="rounded-xl border border-border/70 bg-surface px-4 sm:px-5 py-[clamp(0.875rem,2vh,1.35rem)] shadow-xs backdrop-blur-md card-glass-line">
            <h3 className="text-fluid-sm font-semibold">Strongest topics</h3>
            <ul className="mt-3 space-y-2 text-fluid-sm">
              {strongest.map((r) => (
                <li key={r.topic.slug} className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground">{r.topic.name}</span>
                  <span className="shrink-0 text-muted-foreground">{r.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border border-border/70 bg-surface px-4 sm:px-5 py-[clamp(0.875rem,2vh,1.35rem)] shadow-xs backdrop-blur-md card-glass-line">
            <h3 className="text-fluid-sm font-semibold">Needs practice</h3>
            <ul className="mt-3 space-y-2 text-fluid-sm">
              {weakest.map((r) => (
                <li key={r.topic.slug} className="flex items-center justify-between gap-2">
                  <span className="truncate text-foreground">{r.topic.name}</span>
                  <span className="shrink-0 text-muted-foreground">{r.pct}%</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="mt-[clamp(0.75rem,2vh,1.5rem)] rounded-xl border border-border/70 bg-surface px-4 sm:px-5 py-[clamp(0.875rem,2vh,1.35rem)] shadow-xs backdrop-blur-md card-glass-line">
        <h3 className="text-fluid-sm font-semibold">Recently completed</h3>
        {recent.length === 0 ? (
          <p className="mt-3 text-fluid-sm text-muted-foreground">
            Complete a problem to see it here.
          </p>
        ) : (
          <ul className="mt-3 divide-y">
            {recent.map(([id, e]) => {
              const pr = PROBLEM_MAP[id];
              if (!pr) return null;
              return (
                <li key={id} className="flex items-center justify-between gap-2 py-2 text-fluid-sm">
                  <a
                    href={pr.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="truncate text-foreground hover:text-primary"
                  >
                    {pr.title}
                  </a>
                  <span className="shrink-0 text-fluid-xs text-muted-foreground">
                    {new Date(e.completedAt!).toLocaleDateString()}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </AppShell>
  );
}

function DiffProgress({
  label,
  tone,
  solved,
  total,
  pct,
}: {
  label: string;
  tone: "easy" | "medium" | "hard";
  solved: number;
  total: number;
  pct: number;
}) {
  const toneMap = {
    easy: "text-easy-foreground bg-easy-bg",
    medium: "text-medium-foreground bg-medium-bg",
    hard: "text-hard-foreground bg-hard-bg",
  } as const;
  return (
    <div className="rounded-xl border border-border/70 bg-surface backdrop-blur-md p-3.5 sm:p-4 shadow-xs card-glass-line">
      <div className="flex items-center justify-between">
        <span className="text-fluid-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className={`rounded px-1.5 py-0.5 text-fluid-2xs font-semibold ${toneMap[tone]}`}>
          {pct}%
        </span>
      </div>
      <div className="mt-1.5 sm:mt-2 text-fluid-xl font-semibold">
        {solved} <span className="text-fluid-xs font-normal text-muted-foreground">/ {total}</span>
      </div>
      <ProgressBar value={pct} className="mt-2" />
    </div>
  );
}
