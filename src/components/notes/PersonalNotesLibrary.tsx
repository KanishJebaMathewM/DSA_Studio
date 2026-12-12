import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FilePlus2, NotebookPen, Paperclip, PenTool, Search } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getPersonalNote,
  listPersonalNotes,
  type NoteDraft,
  type NoteSummary,
} from "@/lib/personal-notes";
import { PersonalNoteEditor } from "./PersonalNoteEditor";

export function PersonalNotesLibrary({ owner }: { owner: string }) {
  const [notes, setNotes] = useState<NoteSummary[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [version, setVersion] = useState(0);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [opening, setOpening] = useState(false);
  const [editor, setEditor] = useState<{ draft: NoteDraft; revision: number | null } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const newNote = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let current = true;
    void listPersonalNotes(owner).then(
      (items) => {
        if (current) setNotes(items);
      },
      () => {
        if (current) setLoadError("Couldn't open saved notes in this browser.");
      },
    );
    return () => {
      current = false;
    };
  }, [owner, version]);

  function start(kind: NoteDraft["kind"], button: HTMLButtonElement) {
    setStatus("");
    trigger.current = button;
    setEditor({
      draft: { id: crypto.randomUUID(), kind, title: "", text: "", attachments: [], strokes: [] },
      revision: null,
    });
  }

  async function open(note: NoteSummary, button: HTMLButtonElement) {
    trigger.current = button;
    setStatus("");
    setOpening(true);
    try {
      const saved = await getPersonalNote(owner, note.id);
      if (!saved) {
        setNotes((items) => items?.filter(({ id }) => id !== note.id) ?? null);
        setStatus("This item was deleted in another tab.");
        return;
      }
      setEditor({ draft: saved, revision: saved.revision });
    } catch {
      setStatus("Couldn't open this item. Try again.");
    } finally {
      setOpening(false);
    }
  }

  const term = query.trim().toLocaleLowerCase();
  const shown = notes?.filter((note) =>
    (note.title + " " + note.searchText).toLocaleLowerCase().includes(term),
  );
  const ready = notes !== null && !loadError && !opening;

  return (
    <section aria-label="Personal notes and boards" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border/70 bg-card p-4 sm:p-5">
        <div className="grid gap-1">
          <h2 className="font-semibold">Personal workspace</h2>
          <p className="text-xs text-muted-foreground">
            Your notes and boards stay in this browser.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            ref={newNote}
            type="button"
            size="sm"
            disabled={!ready}
            onClick={(e) => start("note", e.currentTarget)}
          >
            <FilePlus2 aria-hidden="true" /> New note
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!ready}
            onClick={(e) => start("board", e.currentTarget)}
          >
            <PenTool aria-hidden="true" /> New board
          </Button>
        </div>
      </div>

      {status && (
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      )}
      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card p-3">
          <p role="alert" className="text-sm">
            {loadError}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setLoadError("");
              setVersion(version + 1);
            }}
          >
            Retry
          </Button>
        </div>
      )}
      {!notes && !loadError && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading personal notes…
        </p>
      )}
      {notes?.length === 0 && (
        <EmptyState
          title="No personal notes yet"
          description="Create a note for an idea or open a board to work it out by hand."
        />
      )}
      {notes && notes.length > 0 && (
        <>
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="bg-card pl-9"
              aria-label="Search personal notes"
              placeholder="Search notes and boards"
            />
          </div>
          {shown?.length === 0 ? (
            <EmptyState
              title="No matching notes or boards"
              action={
                <Button type="button" size="sm" variant="outline" onClick={() => setQuery("")}>
                  Clear search
                </Button>
              }
            />
          ) : (
            <ul aria-label="Saved personal notes" className="grid gap-3 sm:grid-cols-2">
              {shown?.map((note) => (
                <li key={note.id} className="min-w-0">
                  <button
                    type="button"
                    disabled={opening}
                    onClick={(e) => void open(note, e.currentTarget)}
                    className="group grid h-full w-full cursor-pointer gap-3 rounded-xl border border-border/70 bg-card p-4 text-left shadow-xs transition-colors hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                        {note.kind === "board" ? (
                          <PenTool aria-hidden="true" className="size-4" />
                        ) : (
                          <NotebookPen aria-hidden="true" className="size-4" />
                        )}
                      </span>
                      <span
                        className="min-w-0 flex-1 truncate text-sm font-semibold"
                        title={note.title}
                      >
                        {note.title}
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground group-hover:text-primary"
                      />
                    </span>
                    {note.preview && (
                      <span className="line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                        {note.preview}
                      </span>
                    )}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <time dateTime={new Date(note.updatedAt).toISOString()}>
                        {new Date(note.updatedAt).toLocaleDateString()}
                      </time>
                      {note.hasBoard && (
                        <span className="inline-flex items-center gap-1">
                          <PenTool aria-hidden="true" className="size-3" /> Blackboard
                        </span>
                      )}
                      {note.attachmentCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip aria-hidden="true" className="size-3" /> {note.attachmentCount}{" "}
                          {note.attachmentCount === 1 ? "file" : "files"}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {editor && (
        <PersonalNoteEditor
          owner={owner}
          initial={editor.draft}
          revision={editor.revision}
          onClose={() => setEditor(null)}
          restoreFocus={() => {
            if (trigger.current?.isConnected) trigger.current.focus();
            else newNote.current?.focus();
          }}
          onSave={(saved) => {
            setNotes((items) => [saved, ...(items ?? []).filter(({ id }) => id !== saved.id)]);
            setEditor(null);
            setStatus(saved.kind === "board" ? "Board saved." : "Note saved.");
          }}
          onDelete={(deletedId) => {
            setNotes((items) => items?.filter(({ id }) => id !== deletedId) ?? []);
            setEditor(null);
            setStatus("Item deleted.");
          }}
        />
      )}
    </section>
  );
}
