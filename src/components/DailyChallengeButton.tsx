import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, CheckCircle2, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  getDailyChallenge,
  getDailyChallengeStreak,
  isDailyChallengeCompleted,
  isDailyChallengePreviouslySolved,
} from "@/lib/daily-challenge";
import { useProgress, useProgressActions } from "@/lib/progress-store";

const DIFFICULTY_STYLES = {
  Easy: "bg-[var(--easy-bg)] text-[var(--easy-foreground)]",
  Medium: "bg-[var(--medium-bg)] text-[var(--medium-foreground)]",
  Hard: "bg-[var(--hard-bg)] text-[var(--hard-foreground)]",
  Unverified: "bg-muted text-muted-foreground",
} as const;

export function DailyChallengeButton() {
  const progress = useProgress();
  const { toggleCompleted } = useProgressActions();
  const [mounted, setMounted] = useState(false);
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    setMounted(true);
    // Refresh the date when a tab returns after UTC midnight.
    const syncDate = () => setToday(new Date());
    document.addEventListener("visibilitychange", syncDate);
    return () => document.removeEventListener("visibilitychange", syncDate);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const now = Date.now();
    const current = new Date(now);
    const nextUtcMidnight = Date.UTC(
      current.getUTCFullYear(),
      current.getUTCMonth(),
      current.getUTCDate() + 1,
    );
    const delayMs = Math.max(1_000, nextUtcMidnight - now + 50);
    const timer = window.setTimeout(() => setToday(new Date()), delayMs);
    return () => window.clearTimeout(timer);
  }, [mounted, today]);

  const challenge = useMemo(() => (mounted ? getDailyChallenge(today) : null), [mounted, today]);
  const completedToday =
    challenge !== null &&
    isDailyChallengeCompleted(progress, challenge.problem.id, challenge.dateKey);
  const previouslySolved =
    challenge !== null &&
    isDailyChallengePreviouslySolved(progress, challenge.problem.id, challenge.dateKey);
  const streak = useMemo(
    () => (mounted ? getDailyChallengeStreak(progress, today) : 0),
    [mounted, progress, today],
  );

  const label = !mounted
    ? "Daily DSA challenge"
    : streak > 0
      ? `Daily DSA challenge (${completedToday ? "completed today, " : ""}${streak}-day streak)`
      : completedToday
        ? "Daily DSA challenge (completed today)"
        : previouslySolved
          ? "Daily DSA challenge (solved earlier)"
          : "Daily DSA challenge";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={label}
          title={label}
          className={`h-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] cursor-pointer gap-1 px-2 ${
            completedToday
              ? "text-primary hover:text-primary"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Flame
            aria-hidden="true"
            className={`h-[var(--icon-sm)] w-[var(--icon-sm)] ${
              completedToday ? "fill-current text-[var(--gold)]" : ""
            }`}
          />
          {mounted && streak > 0 && (
            <span className="text-xs font-semibold tabular-nums">{streak}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="w-[min(21rem,calc(100vw-24px))] p-4">
        {!challenge ? (
          <p className="text-xs text-muted-foreground">Loading today’s challenge…</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">Daily Challenge</h3>
                <p className="text-[11px] text-muted-foreground">{challenge.dateKey} UTC</p>
              </div>
              {streak > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-foreground">
                  <Flame aria-hidden="true" className="size-3 text-[var(--gold)]" />
                  {streak}d streak
                </span>
              )}
            </div>

            <div className="space-y-1.5 rounded-lg border bg-muted/35 p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium ${DIFFICULTY_STYLES[challenge.problem.difficulty]}`}
                >
                  {challenge.problem.difficulty}
                </span>
                <span className="text-[11px] text-muted-foreground">{challenge.topicName}</span>
                <span className="text-[11px] text-muted-foreground">
                  · {challenge.problem.platform}
                </span>
              </div>
              <p className="text-sm font-medium leading-snug text-foreground">
                {challenge.problem.title}
              </p>
              {completedToday && (
                <p className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-primary">
                  <CheckCircle2 aria-hidden="true" className="size-3.5" /> Completed
                </p>
              )}
              {previouslySolved && (
                <p className="inline-flex items-center gap-1 pt-0.5 text-xs font-medium text-muted-foreground">
                  <CheckCircle2 aria-hidden="true" className="size-3.5" /> Solved earlier
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              {previouslySolved ? (
                <Button type="button" size="sm" variant="secondary" disabled>
                  Already solved
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant={completedToday ? "secondary" : "outline"}
                  aria-pressed={completedToday}
                  onClick={() => toggleCompleted(challenge.problem.id)}
                >
                  {completedToday ? "Solved" : "Mark solved"}
                </Button>
              )}
              <Button asChild size="sm">
                <a href={challenge.problem.url} target="_blank" rel="noopener noreferrer">
                  Open problem <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </a>
              </Button>
            </div>

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Resets daily at 00:00 UTC using your existing progress.
            </p>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
