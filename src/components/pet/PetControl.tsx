import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Palette, PawPrint, Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import { useCompanionPreferences } from "@/lib/pet/companion-context";
import { COMPANION_LIST } from "@/lib/pet/companion-registry";
import { cn } from "@/lib/utils";

/**
 * Top navbar quick control for the Coding Companion — sits beside MiniGames
 * to let users toggle visibility, quick-switch companions, or jump straight to
 * Pet Studio / Settings from anywhere in the workspace.
 */
export function PetControl() {
  const [open, setOpen] = useState(false);
  const {
    preferences,
    companion,
    displayName,
    getCompanionDisplayName,
    setEnabled,
    setCharacterId,
  } = useCompanionPreferences();

  const label = preferences.enabled
    ? `Coding companion: ${displayName} (visible)`
    : "Coding companion (hidden)";

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          title={preferences.enabled ? `Companion: ${displayName}` : "Show coding companion"}
          className="h-[var(--ctrl-sm)] w-[var(--ctrl-sm)] sm:h-[var(--ctrl-md)] sm:w-[var(--ctrl-md)] shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <PawPrint
            aria-hidden="true"
            className={cn(
              "h-[var(--icon-sm)] w-[var(--icon-sm)]",
              preferences.enabled && "text-primary",
            )}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        data-testid="pet-navbar-popover"
        className="w-[calc(100vw-24px)] max-w-[17rem] space-y-3 p-3.5 shadow-xl backdrop-blur-md"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border/70 pb-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{displayName}</p>
            <p className="text-[11px] text-muted-foreground">
              {preferences.enabled ? `${companion.species} · visible` : "Hidden"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Label htmlFor="navbar-pet-toggle" className="sr-only">
              Show coding companion
            </Label>
            <Switch
              id="navbar-pet-toggle"
              checked={preferences.enabled}
              aria-label="Show coding companion"
              onCheckedChange={setEnabled}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Quick switch</p>
          <div
            role="group"
            aria-label="Quick switch companion"
            className="grid grid-cols-2 gap-1.5"
          >
            {COMPANION_LIST.map((item) => {
              const selected = preferences.characterId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setCharacterId(item.id);
                    if (!preferences.enabled) setEnabled(true);
                  }}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    selected
                      ? "border-primary/60 bg-primary/10 text-foreground"
                      : "border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-2.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: item.palette.accent }}
                  />
                  <span className="truncate">{getCompanionDisplayName(item.id)}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-border/70 pt-2.5">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs cursor-pointer"
          >
            <Link to="/pet-studio" onClick={() => setOpen(false)}>
              <Palette aria-hidden="true" className="size-3.5 text-primary" />
              Pet Studio
            </Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Link to="/settings" onClick={() => setOpen(false)}>
              <Settings2 aria-hidden="true" className="size-3.5" />
              Settings
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
