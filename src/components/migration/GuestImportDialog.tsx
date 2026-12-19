import type { GuestConflictChoice, GuestProgressConflict } from "@/lib/progress/guest-conflicts";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface GuestImportDialogProps {
  total: number;
  importable: number;
  excluded: number;
  existing: number;
  busy: boolean;
  pendingGuestImport?: boolean;
  error: string | null;
  conflicts?: GuestProgressConflict[];
  choices?: Record<string, GuestConflictChoice>;
  onChoiceChange?: (problemId: string, choice: GuestConflictChoice) => void;
  onImport: () => void;
  onSkip: () => void;
  onPostpone: () => void;
}

export function GuestImportDialog({
  total,
  importable,
  excluded,
  existing,
  busy,
  pendingGuestImport = false,
  error,
  conflicts = [],
  choices = {},
  onChoiceChange,
  onImport,
  onSkip,
  onPostpone,
}: GuestImportDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onPostpone();
      }}
    >
      <DialogContent
        className="max-h-[85vh] overflow-y-auto"
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onPointerDownOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>Import your guest progress</DialogTitle>
          <DialogDescription>
            We found progress saved on this device before you signed in. Choose whether to import it
            into your account.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 rounded-md border p-4 text-sm">
          <p>Guest problem records: {total}</p>
          <p>Records selected for import: {importable}</p>
          <p>Existing account records preserved: {existing}</p>
          <p className="text-muted-foreground">
            Your original guest data will remain on this device. Account progress is preserved
            unless you explicitly choose another resolution.
          </p>
        </div>

        {conflicts.length > 0 && (
          <section aria-label="Progress conflicts" className="space-y-3">
            <h3 className="font-semibold">Resolve progress conflicts ({conflicts.length})</h3>

            <p className="text-sm text-muted-foreground">
              Merge keeps an existing account drawing. Choose how to handle each conflicting record.
            </p>

            {conflicts.map((conflict) => (
              <div key={conflict.problemId} className="space-y-2 rounded-md border p-3 text-sm">
                <p className="break-all font-medium">{conflict.problemId}</p>

                <div className="grid gap-2 sm:grid-cols-2">
                  {[
                    ["Guest progress", conflict.guest],
                    ["Account progress", conflict.account],
                  ].map(([label, value]) => {
                    if (typeof value === "string") return null;

                    return (
                      <div key={String(label)} className="min-w-0 rounded border p-2">
                        <p className="font-medium">{String(label)}</p>
                        <p>Completed: {value.completed ? "Yes" : "No"}</p>
                        <p>Bookmarked: {value.bookmarked ? "Yes" : "No"}</p>
                        <p>Needs revision: {value.needsRevision ? "Yes" : "No"}</p>
                        <p>Saved drawing: {value.whiteboard ? "Yes" : "No"}</p>
                        <p>Completed at: {value.completedAt ?? "Not recorded"}</p>
                        <p>Last revised: {value.lastRevisedAt ?? "Not recorded"}</p>
                        <p className="whitespace-pre-wrap break-words">
                          Notes: {value.notes || "None"}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <label className="block space-y-1">
                  <span>Resolution for {conflict.problemId}</span>
                  <select
                    className="w-full rounded-md border bg-background p-2"
                    value={
                      Object.hasOwn(choices, conflict.problemId)
                        ? choices[conflict.problemId]
                        : "keep-account"
                    }
                    disabled={busy || !onChoiceChange}
                    onChange={(event) =>
                      onChoiceChange?.(
                        conflict.problemId,
                        event.target.value as GuestConflictChoice,
                      )
                    }
                  >
                    <option value="keep-account">Keep account progress</option>
                    <option value="use-guest">Use guest progress</option>
                    <option value="merge">Merge both records</option>
                  </select>
                </label>
              </div>
            ))}
          </section>
        )}

        {excluded > 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            {excluded} guest record(s) contain invalid data and cannot be imported. These records
            remain saved on this device.
          </p>
        )}

        {pendingGuestImport && (
          <p role="status" className="text-sm text-muted-foreground">
            Previously confirmed imports remain queued and will retry during synchronization.
            Closing this dialog does not cancel them.
          </p>
        )}

        {error && <p role="alert">{error}</p>}

        {busy && <p role="status">Synchronizing imported progress...</p>}

        <div className="flex flex-wrap justify-end gap-2">
          {!pendingGuestImport && (
            <Button variant="ghost" disabled={busy} onClick={onSkip}>
              Skip
            </Button>
          )}

          <Button variant="outline" disabled={busy} onClick={onPostpone}>
            {pendingGuestImport ? "Continue in background" : "Remind me later"}
          </Button>

          <Button disabled={busy || (importable === 0 && !error)} onClick={onImport}>
            {busy ? "Importing..." : error ? "Retry import" : "Import progress"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
