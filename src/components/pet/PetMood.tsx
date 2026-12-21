import { Brain, Heart, MoonStar, Smile, Sparkles, Sun } from "lucide-react";
import { PET_MOOD_META, type PetMood } from "@/lib/pet/pet-engine";
import { cn } from "@/lib/utils";

const MOOD_VISUALS: Record<PetMood, { icon: typeof Smile; pillClass: string; dotClass: string }> = {
  idle: {
    icon: Sun,
    pillClass: "border-border bg-secondary/80 text-secondary-foreground",
    dotClass: "bg-sky-500",
  },
  happy: {
    icon: Smile,
    pillClass:
      "border-emerald-300/60 bg-emerald-50 text-emerald-800 dark:border-emerald-500/35 dark:bg-emerald-950/60 dark:text-emerald-200",
    dotClass: "bg-emerald-500",
  },
  excited: {
    icon: Sparkles,
    pillClass:
      "border-amber-300/70 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-950/60 dark:text-amber-200",
    dotClass: "bg-amber-500",
  },
  thinking: {
    icon: Brain,
    pillClass:
      "border-indigo-300/60 bg-indigo-50 text-indigo-800 dark:border-indigo-400/40 dark:bg-indigo-950/60 dark:text-indigo-200",
    dotClass: "bg-indigo-500",
  },
  sleepy: {
    icon: MoonStar,
    pillClass:
      "border-slate-300/70 bg-slate-100 text-slate-700 dark:border-slate-500/40 dark:bg-slate-800/80 dark:text-slate-200",
    dotClass: "bg-slate-400",
  },
  missing: {
    icon: Heart,
    pillClass:
      "border-rose-300/65 bg-rose-50 text-rose-800 dark:border-rose-400/40 dark:bg-rose-950/60 dark:text-rose-200",
    dotClass: "bg-rose-400",
  },
};

export function PetMoodDot({ mood, className }: { mood: PetMood; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block size-2.5 rounded-full ring-2 ring-card",
        MOOD_VISUALS[mood].dotClass,
        className,
      )}
    />
  );
}

export function PetMood({ mood, inactiveDays }: { mood: PetMood; inactiveDays: number | null }) {
  const visual = MOOD_VISUALS[mood];
  const Icon = visual.icon;
  const meta = PET_MOOD_META[mood];

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
          visual.pillClass,
        )}
      >
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        <span>{meta.label}</span>
      </span>
      {(mood === "sleepy" || mood === "missing") && inactiveDays !== null && (
        <span className="text-[11px] text-muted-foreground">
          {inactiveDays} {inactiveDays === 1 ? "day" : "days"} quiet
        </span>
      )}
    </div>
  );
}
