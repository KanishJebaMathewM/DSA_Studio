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
  error: string | null;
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
  error,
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
          <p>New records available to import: {importable}</p>
          <p>Existing account records preserved: {existing}</p>
          <p className="text-muted-foreground">
            Your original guest data will remain on this device. Existing account records found
            during import are skipped.
          </p>
        </div>

        {excluded > 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            {excluded} guest record(s) contain invalid data and cannot be imported. These records
            remain saved on this device.
          </p>
        )}

        {error && <p role="alert">{error}</p>}

        {busy && <p role="status">Synchronizing imported progress...</p>}

        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={busy} onClick={onSkip}>
            Skip
          </Button>

          <Button variant="outline" disabled={busy} onClick={onPostpone}>
            Remind me later
          </Button>

          <Button disabled={busy || (importable === 0 && !error)} onClick={onImport}>
            {busy ? "Importing..." : error ? "Retry import" : "Import progress"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
