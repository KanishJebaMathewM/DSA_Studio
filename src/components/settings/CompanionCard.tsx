import { Check, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CompanionDefinition } from "@/lib/pet/companion-registry";
import { cn } from "@/lib/utils";
import { CompanionRenderer } from "@/components/pet/CompanionRenderer";
import "@/components/pet/pet.css";
import type { CompanionCustomization } from "@/lib/pet/companion-customization";

interface CompanionCardProps {
  companion: CompanionDefinition;
  customization?: CompanionCustomization;
  displayName?: string;
  selected: boolean;
  disabled?: boolean;
  reducedMotion?: boolean;
  onSelect: (companion: CompanionDefinition) => void;
  onPreview: (companion: CompanionDefinition) => void;
}

export function CompanionCard({
  companion,
  customization,
  displayName,
  selected,
  disabled = false,
  reducedMotion = false,
  onSelect,
  onPreview,
}: CompanionCardProps) {
  const effectiveName = displayName?.trim() || companion.name;
  return (
    <article
      data-testid={`companion-card-${companion.id}`}
      data-selected={selected ? "true" : "false"}
      className={cn(
        "group relative flex h-full flex-col rounded-2xl border bg-card p-3.5 transition-all sm:p-4",
        selected
          ? "border-primary/70 ring-2 ring-primary/20 shadow-sm"
          : "border-border/80 hover:border-border hover:shadow-xs",
        disabled && "opacity-75",
      )}
    >
      {selected && (
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
          <Check aria-hidden="true" className="size-3" />
          Selected
        </span>
      )}

      <div className="flex flex-col items-center">
        <div
          className="byte-stage !h-[124px] !w-[136px] !cursor-default hover:!transform-none active:!transform-none"
          style={
            {
              "--companion-stage-light": companion.palette.stageLight,
              "--companion-stage-dark": companion.palette.stageDark,
            } as React.CSSProperties
          }
        >
          <CompanionRenderer
            companionId={companion.id}
            customization={customization}
            mood="idle"
            reducedMotion={reducedMotion || disabled}
            size={112}
            className="size-[104px] sm:size-[112px]"
          />
        </div>
      </div>

      <div className="mt-2 flex flex-1 flex-col gap-1 text-center">
        <div className="flex items-center justify-center gap-1.5">
          <h3 className="truncate text-sm font-semibold tracking-tight text-foreground">
            {effectiveName}
          </h3>
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            {companion.species}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">{companion.tagline}</p>
        <div className="mt-1.5 flex flex-wrap justify-center gap-1">
          {companion.traits.slice(0, 2).map((trait) => (
            <span
              key={trait}
              className="rounded-full bg-muted/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              {trait}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-1.5 pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onPreview(companion)}
          aria-label={`Preview ${effectiveName}`}
          className="h-8 gap-1 px-2 text-xs cursor-pointer"
        >
          <Eye aria-hidden="true" className="size-3.5" />
          Preview
        </Button>
        <Button
          type="button"
          variant={selected ? "secondary" : "default"}
          size="sm"
          aria-pressed={selected}
          onClick={() => onSelect(companion)}
          aria-label={selected ? `${effectiveName} selected` : `Select ${effectiveName}`}
          className="h-8 gap-1 px-2 text-xs cursor-pointer"
        >
          {selected ? (
            <>
              <Check aria-hidden="true" className="size-3.5" />
              Active
            </>
          ) : (
            "Choose"
          )}
        </Button>
      </div>
    </article>
  );
}
