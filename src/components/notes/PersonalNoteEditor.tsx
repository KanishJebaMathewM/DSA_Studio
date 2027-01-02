import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Download, Paperclip, Pencil, Tag, Trash2, X } from "lucide-react";
import { Blackboard } from "./Blackboard";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  deletePersonalNote,
  MAX_ATTACHMENTS,
  MAX_ATTACHMENT_BYTES,
  MAX_NOTE_TAG_LENGTH,
  MAX_NOTE_TAGS,
  MAX_NOTE_TEXT,
  MAX_NOTE_TITLE,
  normalizeNoteTag,
  normalizeNoteTags,
  noteTagsEqual,
  NoteConflictError,
  parseNoteTagInput,
  savePersonalNote,
  type NoteAttachment,
  type NoteDraft,
  type NoteSummary,
} from "@/lib/personal-notes";

interface EditorProps {
  owner: string;
  initial: NoteDraft;
  revision: number | null;
  onSave: (note: NoteSummary) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  restoreFocus: () => void;
}

function downloadAttachment(attachment: NoteAttachment) {
  const url = URL.createObjectURL(attachment.blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PersonalNoteEditor({
  owner,
  initial,
  revision,
  onSave,
  onDelete,
  onClose,
  restoreFocus,
}: EditorProps) {
  const [draft, setDraft] = useState(() => ({
    ...initial,
    tags: normalizeNoteTags(initial.tags),
  }));
  const [tagInput, setTagInput] = useState("");
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [tagFeedback, setTagFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState<"discard" | "delete" | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const confirmationTrigger = useRef<HTMLElement | null>(null);
  const pendingTagText = normalizeNoteTag(tagInput);
  const hasPendingTagChange =
    Boolean(pendingTagText) && (editingTag === null || pendingTagText !== editingTag);
  const dirty =
    draft.title !== initial.title ||
    draft.text !== initial.text ||
    !noteTagsEqual(draft.tags, initial.tags) ||
    hasPendingTagChange ||
    draft.attachments !== initial.attachments ||
    draft.strokes !== initial.strokes;
  const hasContent = Boolean(
    draft.title.trim() || draft.text.trim() || draft.attachments.length || draft.strokes.length,
  );

  function resolvePendingTags(raw: string): {
    tags: string[];
    remainingInput: string;
    feedback: string;
    ok: boolean;
  } {
    if (editingTag !== null) {
      const normalizedRaw = normalizeNoteTag(raw);
      if (!normalizedRaw) {
        return { tags: draft.tags, remainingInput: "", feedback: "", ok: true };
      }
      // Leave an unchanged restored tag untouched (even if it contains commas like "A,B").
      if (normalizedRaw === editingTag) {
        return { tags: draft.tags, remainingInput: "", feedback: "", ok: true };
      }
      if (raw.includes(",")) {
        return {
          tags: draft.tags,
          remainingInput: raw,
          feedback: "Edit one tag at a time without commas.",
          ok: false,
        };
      }
      const editingKey = editingTag.toLocaleLowerCase();
      const nextKey = normalizedRaw.toLocaleLowerCase();
      const collision = draft.tags.some(
        (existing) =>
          existing.toLocaleLowerCase() === nextKey && existing.toLocaleLowerCase() !== editingKey,
      );
      if (collision) {
        return {
          tags: draft.tags,
          remainingInput: raw,
          feedback: `Tag "${normalizedRaw}" already exists.`,
          ok: false,
        };
      }
      return {
        tags: draft.tags.map((tag) => (tag === editingTag ? normalizedRaw : tag)),
        remainingInput: "",
        feedback: "",
        ok: true,
      };
    }

    const candidates = parseNoteTagInput(raw);
    if (!candidates.length) {
      return { tags: draft.tags, remainingInput: "", feedback: "", ok: true };
    }

    let duplicate = "";
    const skipped: string[] = [];
    const next = [...draft.tags];
    const seen = new Set(next.map((tag) => tag.toLocaleLowerCase()));
    let limitHit = false;
    for (const candidate of candidates) {
      const key = candidate.toLocaleLowerCase();
      if (seen.has(key)) {
        duplicate = candidate;
        skipped.push(candidate);
        continue;
      }
      if (next.length >= MAX_NOTE_TAGS) {
        limitHit = true;
        skipped.push(candidate);
        continue;
      }
      seen.add(key);
      next.push(candidate);
    }
    const feedback = limitHit
      ? `You can add up to ${MAX_NOTE_TAGS} tags.`
      : duplicate
        ? `Tag "${duplicate}" is already added.`
        : "";
    return {
      tags: next,
      remainingInput: skipped.join(", "),
      feedback,
      ok: !limitHit && !duplicate,
    };
  }

  function addOrUpdateTags(raw: string) {
    const result = resolvePendingTags(raw);
    if (editingTag !== null && !result.ok) {
      setTagFeedback(result.feedback);
      return;
    }
    setDraft((prev) => ({ ...prev, tags: result.tags }));
    setEditingTag(null);
    setTagInput(result.remainingInput);
    setTagFeedback(result.feedback);
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addOrUpdateTags(tagInput);
    } else if (event.key === "Escape" && editingTag !== null) {
      event.preventDefault();
      event.stopPropagation();
      setEditingTag(null);
      setTagInput("");
      setTagFeedback("");
    }
  }

  function startEditTag(tag: string) {
    if (hasPendingTagChange) {
      setTagFeedback(
        editingTag !== null
          ? `Finish or cancel renaming "${editingTag}" before editing "${tag}".`
          : `Add or clear the pending tag text before editing "${tag}".`,
      );
      tagInputRef.current?.focus();
      return;
    }
    setEditingTag(tag);
    setTagInput(tag);
    setTagFeedback("");
    tagInputRef.current?.focus();
  }

  function removeTag(target: string) {
    setDraft((prev) => ({ ...prev, tags: prev.tags.filter((tag) => tag !== target) }));
    if (editingTag === target) {
      setEditingTag(null);
      setTagInput("");
    }
    setTagFeedback("");
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function showConfirmation(action: "discard" | "delete") {
    confirmationTrigger.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setError("");
    setConfirm(action);
  }

  function close() {
    if (busy || drawing || confirm) return;
    if (dirty) showConfirmation("discard");
    else onClose();
  }

  function addFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (!files.length) return;
    if (draft.attachments.length + files.length > MAX_ATTACHMENTS) {
      setError("A note can hold up to five attachments.");
      return;
    }
    const total =
      draft.attachments.reduce((sum, file) => sum + file.blob.size, 0) +
      files.reduce((sum, file) => sum + file.size, 0);
    if (total > MAX_ATTACHMENT_BYTES) {
      setError("Attachments must total 10 MB or less.");
      return;
    }
    const added = files.map((file) => ({ id: crypto.randomUUID(), name: file.name, blob: file }));
    setDraft((current) => ({ ...current, attachments: [...current.attachments, ...added] }));
    setError("");
  }

  async function save() {
    setError("");
    let nextDraft = draft;
    if (tagInput.trim()) {
      const resolved = resolvePendingTags(tagInput);
      if (!resolved.ok) {
        // Preserve the complete pending input on rejection so valid entries alongside a duplicate aren't lost.
        setTagFeedback(resolved.feedback);
        if (confirm === "discard") {
          setError(resolved.feedback);
        } else {
          tagInputRef.current?.focus();
        }
        return;
      }
      nextDraft = { ...draft, tags: resolved.tags };
      setDraft(nextDraft);
      setEditingTag(null);
      setTagInput("");
      setTagFeedback("");
    }
    setBusy(true);
    try {
      const saved = await savePersonalNote(owner, nextDraft, revision);
      confirmationTrigger.current = null;
      onSave(saved);
    } catch (cause) {
      setError(
        cause instanceof NoteConflictError
          ? cause.message
          : "Couldn't save this item. Your changes are still here. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (revision === null) return;
    setBusy(true);
    setError("");
    try {
      await deletePersonalNote(owner, draft.id, revision);
      confirmationTrigger.current = null;
      onDelete(draft.id);
    } catch (cause) {
      setError(
        cause instanceof NoteConflictError
          ? cause.message
          : "Couldn't delete this item. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const noun = draft.kind === "board" ? "board" : "note";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-1.5rem)] max-w-3xl overflow-y-auto bg-card text-foreground"
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          restoreFocus();
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader className="pr-8">
          <DialogTitle>{revision === null ? "New " + noun : "Edit " + noun}</DialogTitle>
          <DialogDescription>Saved in this browser, on this device.</DialogDescription>
        </DialogHeader>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Title
          <Input
            value={draft.title}
            onChange={(event) => setDraft({ ...draft, title: event.target.value })}
            maxLength={MAX_NOTE_TITLE}
            disabled={busy}
            placeholder="Give it a title"
          />
        </label>

        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="note-tag-input" className="text-sm font-medium">
            Tags
          </label>
          <div className="flex gap-2">
            <Input
              id="note-tag-input"
              ref={tagInputRef}
              value={tagInput}
              onChange={(event) => {
                setTagInput(event.target.value);
                if (tagFeedback) setTagFeedback("");
              }}
              onKeyDown={handleTagKeyDown}
              maxLength={MAX_NOTE_TAG_LENGTH}
              disabled={busy || (editingTag === null && draft.tags.length >= MAX_NOTE_TAGS)}
              placeholder={editingTag !== null ? "Rename tag" : "Add a tag (e.g. dp, graphs)"}
              aria-label="Note tag input"
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || !normalizeNoteTag(tagInput)}
              onClick={() => addOrUpdateTags(tagInput)}
            >
              {editingTag !== null ? "Update tag" : "Add tag"}
            </Button>
            {editingTag !== null && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setEditingTag(null);
                  setTagInput("");
                  setTagFeedback("");
                }}
              >
                Cancel edit
              </Button>
            )}
          </div>
          {tagFeedback && (
            <p role="status" className="text-xs text-muted-foreground">
              {tagFeedback}
            </p>
          )}
          {draft.tags.length > 0 && (
            <ul aria-label="Note tags" className="flex flex-wrap gap-1.5 pt-0.5">
              {draft.tags.map((tag) => (
                <li
                  key={tag}
                  className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-surface-muted px-2.5 py-0.5 text-xs font-medium"
                >
                  <Tag aria-hidden="true" className="size-3 text-muted-foreground" />
                  <span>{tag}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => startEditTag(tag)}
                    aria-label={"Edit tag " + tag}
                    className="rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Pencil aria-hidden="true" className="size-3" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => removeTag(tag)}
                    aria-label={"Remove tag " + tag}
                    className="rounded p-0.5 text-muted-foreground hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X aria-hidden="true" className="size-3" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Tabs defaultValue={draft.kind === "board" || draft.strokes.length ? "board" : "text"}>
          <TabsList aria-label="Note editor" className="w-fit max-w-full">
            <TabsTrigger value="text" disabled={drawing}>
              Text &amp; files
            </TabsTrigger>
            <TabsTrigger value="board" disabled={drawing}>
              Blackboard
            </TabsTrigger>
          </TabsList>
          <TabsContent value="text" className="space-y-3 pt-1">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Note text
              <Textarea
                value={draft.text}
                onChange={(event) => setDraft({ ...draft, text: event.target.value })}
                maxLength={MAX_NOTE_TEXT}
                disabled={busy}
                rows={7}
                placeholder="Write an idea, work through an example, or leave yourself a reminder."
                className="resize-y"
              />
            </label>
            <div className="space-y-2 rounded-lg border border-border/70 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">Attachments</span>
                <input ref={fileInput} type="file" multiple hidden onChange={addFiles} />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInput.current?.click()}
                  disabled={busy || draft.attachments.length >= MAX_ATTACHMENTS}
                >
                  <Paperclip aria-hidden="true" /> Attach files
                </Button>
              </div>
              {draft.attachments.length > 0 && (
                <ul aria-label="Attached files" className="space-y-1.5">
                  {draft.attachments.map((file) => (
                    <li
                      key={file.id}
                      className="flex min-w-0 items-center gap-2 rounded-md bg-surface-muted p-1 pl-2"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm" title={file.name}>
                        {file.name}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        aria-label={"Download " + file.name}
                        onClick={() => downloadAttachment(file)}
                      >
                        <Download aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="size-8"
                        aria-label={"Remove " + file.name}
                        disabled={busy}
                        onClick={() =>
                          setDraft({
                            ...draft,
                            attachments: draft.attachments.filter(({ id }) => id !== file.id),
                          })
                        }
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-xs text-muted-foreground">Up to five files, 10 MB total.</p>
            </div>
          </TabsContent>
          <TabsContent value="board" className="pt-1">
            <Blackboard
              strokes={draft.strokes}
              onChange={(strokes) => setDraft((current) => ({ ...current, strokes }))}
              onDrawingChange={setDrawing}
              disabled={busy}
            />
          </TabsContent>
        </Tabs>

        {error && !confirm && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <DialogFooter className="gap-2 sm:items-center">
          {revision !== null && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="sm:mr-auto"
              disabled={busy || drawing}
              onClick={() => showConfirmation("delete")}
            >
              <Trash2 aria-hidden="true" /> Delete
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy || drawing}
            onClick={close}
          >
            Cancel
          </Button>
          <Button type="button" disabled={!hasContent || !dirty || busy || drawing} onClick={save}>
            {busy ? "Saving\u2026" : "Save " + noun}
          </Button>
        </DialogFooter>

        <AlertDialog
          open={confirm !== null}
          onOpenChange={(open) => {
            if (!open && !busy) {
              setConfirm(null);
              setError("");
            }
          }}
        >
          <AlertDialogContent
            className="max-w-md"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              confirmationTrigger.current?.focus();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>
                {confirm === "delete"
                  ? "Delete this " + noun + "?"
                  : "Save changes before closing?"}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {confirm === "delete"
                  ? "This removes the saved " + noun + " and its attachments from this browser."
                  : "You can save your changes for later or discard them and close the editor."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <AlertDialogFooter className="gap-2 sm:space-x-0">
              <AlertDialogCancel className="mt-0" disabled={busy}>
                Keep editing
              </AlertDialogCancel>
              {confirm === "delete" ? (
                <Button type="button" variant="destructive" disabled={busy} onClick={remove}>
                  {busy ? "Deleting\u2026" : "Delete " + noun}
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => {
                      confirmationTrigger.current = null;
                      onClose();
                    }}
                  >
                    Discard changes
                  </Button>
                  <Button type="button" disabled={!hasContent || busy} onClick={save}>
                    {busy ? "Saving\u2026" : "Save and close"}
                  </Button>
                </>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
