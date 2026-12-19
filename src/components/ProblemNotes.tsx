import { useEffect, useRef, useState } from "react";
import { StickyNote } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { createDraft, editDraft, isDirty, syncDraft } from "@/lib/notes-draft";
import {
  hasNotes,
  useProgressEntry,
  useProgressAccess,
  useProgressActions,
  registerDirtyDraft,
} from "@/lib/progress-store";
const SAVE_DELAY_MS = 500;
const MAX_LENGTH = 2000;

// Editor body shared by the desktop popover and the mobile sheet.
// Keeps a local draft and saves it after a short pause in typing, and
// once more on unmount (panel closed) so the last keystrokes aren't lost.
function NotesEditor({ problemId, autoFocus }: { problemId: string; autoFocus?: boolean }) {
  const notes = useProgressEntry(problemId).notes;
  const saved = typeof notes === "string" ? notes : "";
  const { setNotes } = useProgressActions();
  const { owner } = useProgressAccess();
  const [stored, setStored] = useState(() => createDraft(saved));
  // Adopt notes saved elsewhere (e.g. another tab) unless there are unsaved edits.
  const state = syncDraft(stored, saved);
  if (state !== stored) setStored(state);

  const { draft } = state;
  const dirty = isDirty(state);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Register/unregister dirty draft in the global registry so sign-out can
  // detect in-flight note edits before the debounce fires.
  useEffect(() => {
    if (!dirty) return;
    const unregister = registerDirtyDraft(problemId, owner);
    return unregister;
  }, [dirty, problemId, owner]);

  // Debounce autosave — exactly one copy.
  useEffect(() => {
    if (!dirty) return;

    const t = setTimeout(() => setNotes(problemId, draft), SAVE_DELAY_MS);

    return () => clearTimeout(t);
  }, [draft, dirty, problemId, setNotes]);

  // Cleanup on unmount — exactly one copy.
  useEffect(() => {
    return () => {
      // This callback retains the repository that
      // owned the draft when the editor was mounted.
      if (isDirty(stateRef.current)) {
        setNotes(problemId, stateRef.current.draft);
      }
    };
  }, [problemId, setNotes]);

  return (
    <div className="space-y-1.5">
      <Textarea
        value={draft}
        onChange={(e) => setStored(editDraft(state, e.target.value))}
        maxLength={MAX_LENGTH}
        autoFocus={autoFocus}
        rows={6}
        placeholder="Key idea, edge cases, complexity…"
        aria-label="Notes"
        className="resize-y text-sm"
      />
      <div className="flex justify-between text-[11px] text-muted-foreground">
        <span>{dirty ? "Saving…" : "Saved"}</span>
        <span>
          {draft.length} / {MAX_LENGTH}
        </span>
      </div>
    </div>
  );
}

function ProblemNotesControl({
  problemId,
  problemTitle,
  variant,
}: {
  problemId: string;
  problemTitle: string;
  variant: "desktop" | "mobile";
}) {
  const notes = useProgressEntry(problemId).notes;
  const { ready } = useProgressAccess();
  const active = hasNotes(notes);
  const [open, setOpen] = useState(false);

  const label = active ? `Edit notes for ${problemTitle}` : `Add notes for ${problemTitle}`;

  if (variant === "mobile") {
    return (
      <Sheet open={ready && open} onOpenChange={(next) => setOpen(ready && next)}>
        <SheetTrigger asChild>
          <button
            disabled={!ready}
            aria-label={label}
            className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-hover hover:text-foreground active:scale-95 transition-all cursor-pointer"
            title={active ? "View / edit notes" : "Add notes"}
          >
            <StickyNote
              className={`h-4 w-4 ${active ? "fill-primary/20 text-primary" : "text-muted-foreground"}`}
            />
          </button>
        </SheetTrigger>
        <SheetContent
          side="bottom"
          className="rounded-t-xl max-h-[85vh] p-4 sm:p-6 overflow-y-auto"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="break-words text-base sm:text-lg">{problemTitle}</SheetTitle>
            <SheetDescription className="text-xs text-muted-foreground">
              Your notes are saved automatically.
            </SheetDescription>
          </SheetHeader>
          <div className="mt-3">{ready && open && <NotesEditor problemId={problemId} />}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={ready && open} onOpenChange={(next) => setOpen(ready && next)}>
      <PopoverTrigger asChild>
        <button
          disabled={!ready}
          aria-label={label}
          className={`opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 ${
            active ? "opacity-100" : ""
          }`}
        >
          <StickyNote
            className={`h-[var(--icon-sm)] w-[var(--icon-sm)] ${
              active
                ? "fill-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground"
            }`}
          />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-3 sm:p-4">
        <p className="mb-2 truncate text-fluid-sm font-medium">{problemTitle}</p>
        {ready && open && <NotesEditor problemId={problemId} autoFocus />}
      </PopoverContent>
    </Popover>
  );
}
export function ProblemNotesDialog({
  problemId,
  problemTitle,
  open,
  onOpenChange,
  restoreFocus,
}: {
  problemId: string;
  problemTitle: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocus: () => void;
}) {
  const { owner } = useProgressAccess();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85dvh] overflow-y-auto"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="[overflow-wrap:anywhere]">{problemTitle}</DialogTitle>
          <DialogDescription>Your notes are saved automatically.</DialogDescription>
        </DialogHeader>
        {open && <NotesEditor key={`${owner}:${problemId}`} problemId={problemId} autoFocus />}
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Done</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ProblemNotes(props: {
  problemId: string;
  problemTitle: string;
  variant: "desktop" | "mobile";
}) {
  const { owner } = useProgressAccess();

  return <ProblemNotesControl key={`${owner}:${props.problemId}`} {...props} />;
}
