import { useEffect, useRef, useState } from "react";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import {
  Carrot,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Coins,
  Crosshair,
  Download,
  LockKeyhole,
  Sun,
  Moon,
  Upload,
  Vegan,
  Wheat,
  Globe2,
  MapPin,
  Ship,
  Wind,
  Building2,
  Sprout,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  createPocketEarthBackupBlob,
  POCKET_EARTH_BACKUP_FILENAME,
  PocketEarthBackupLimitError,
  readPocketEarthBackup,
  summarizeGarden,
  type GardenSummary,
  type PocketEarthBackup,
} from "./backup";
import {
  capacity,
  crops,
  serializeGarden,
  sites,
  projects,
  type Crop,
  type FarmAction,
  type FarmView,
  type Garden,
  type RestoreExpectation,
  type SaveResult,
  type SaveSnapshot,
} from "./garden";
import "./farm.css";

interface Props {
  info: FarmView;
  coins: number;
  action: (command: FarmAction) => void;
  exportGarden?: () => Promise<SaveSnapshot>;
  restoreGarden?: (garden: Garden, options?: RestoreExpectation) => Promise<SaveResult>;
  registerEscape?: (handler: ((repeat: boolean) => boolean) | null) => void;
}

interface PendingRestore {
  backup: PocketEarthBackup;
  incoming: GardenSummary;
  current: GardenSummary;
  expectedRaw: string | null;
  expectedGarden: string;
  seenVersion: number;
  conflictNotice: string;
}

interface BackupNotice {
  kind: "status" | "error";
  text: string;
}

function formatSummaryLine(summary: GardenSummary) {
  const fields = `${summary.unlockedFields}/${summary.totalFields} fields`;
  const cropsLabel = `${summary.plantedCrops} ${summary.plantedCrops === 1 ? "crop" : "crops"}`;
  const readyLabel = summary.readyFields > 0 ? ` (${summary.readyFields} ready)` : "";
  const cityLabel = `${summary.upgradesBuilt}/${summary.totalUpgrades} upgrades`;
  const ferryLabel =
    summary.sailingFerries > 0
      ? ` · ${summary.sailingFerries} ${summary.sailingFerries === 1 ? "ferry" : "ferries"} sailing`
      : "";
  return {
    coins: `${summary.coins} coins`,
    details: `${fields} · ${cropsLabel}${readyLabel} · ${cityLabel}${ferryLabel}`,
  };
}
const icons = { wheat: Wheat, carrots: Carrot, pumpkins: Vegan };
function duration(seconds: number) {
  return seconds < 60
    ? seconds + "s"
    : Math.floor(seconds / 60) + "m" + (seconds % 60 ? " " + (seconds % 60) + "s" : "");
}
export function FarmPanel(props: Props) {
  const { info, action, coins, exportGarden, restoreGarden, registerEscape } = props;
  const Zoom = info.zoomed ? Globe2 : MapPin;
  const Weather = info.rain ? CloudRain : info.night ? Moon : Sun;
  const Lighting = info.night ? Sun : Moon;
  const [busy, setBusy] = useState<"export" | "read" | "restore" | null>(null);
  const [notice, setNotice] = useState<BackupNotice | null>(null);
  const [pending, setPending] = useState<PendingRestore | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const restoreButtonRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const suppressEscapeRepeatRef = useRef(false);
  const currentSaveVersion = info.saveVersion ?? 0;
  const saveVersionRef = useRef(currentSaveVersion);
  saveVersionRef.current = currentSaveVersion;

  useEffect(() => {
    if (!registerEscape) return;
    registerEscape((repeat) => {
      if (pending !== null) return true;
      if (repeat && suppressEscapeRepeatRef.current) return true;
      suppressEscapeRepeatRef.current = false;
      return false;
    });
    return () => registerEscape(null);
  }, [pending, registerEscape]);

  useEffect(() => {
    if (!pending || !exportGarden || busy === "restore") return;
    if (currentSaveVersion === pending.seenVersion) return;
    let cancelled = false;
    const versionAtRefresh = currentSaveVersion;
    void exportGarden().then(
      (snapshot) => {
        if (cancelled) return;
        const now = Date.now();
        setPending((prev) => {
          if (!prev || prev.seenVersion === versionAtRefresh) return prev;
          const nextGardenKey = serializeGarden(snapshot.garden);
          const changed =
            snapshot.raw !== prev.expectedRaw || nextGardenKey !== prev.expectedGarden;
          return {
            ...prev,
            current: summarizeGarden(snapshot.garden, now),
            expectedRaw: snapshot.raw,
            expectedGarden: nextGardenKey,
            seenVersion: versionAtRefresh,
            conflictNotice: changed
              ? "Your current save changed while this confirmation was open. Review the updated summary before restoring."
              : prev.conflictNotice,
          };
        });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [pending, currentSaveVersion, exportGarden, busy]);

  async function handleExport() {
    if (!exportGarden || busy !== null) return;
    setNotice(null);
    setBusy("export");
    try {
      const snapshot = await exportGarden();
      const blob = createPocketEarthBackupBlob(snapshot.garden);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = POCKET_EARTH_BACKUP_FILENAME;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice({ kind: "status", text: "Backup downloaded." });
    } catch {
      setNotice({ kind: "error", text: "Couldn't export the Pocket Earth backup. Try again." });
    } finally {
      setBusy(null);
    }
  }

  async function handleFileSelected(file: File) {
    if (!exportGarden || !restoreGarden) return;
    setNotice(null);
    setBusy("read");
    try {
      const backup = await readPocketEarthBackup(file);
      const snapshot = await exportGarden();
      const now = Date.now();
      setPending({
        backup,
        incoming: summarizeGarden(backup.garden, now),
        current: summarizeGarden(snapshot.garden, now),
        expectedRaw: snapshot.raw,
        expectedGarden: serializeGarden(snapshot.garden),
        seenVersion: saveVersionRef.current,
        conflictNotice: "",
      });
    } catch (error) {
      const reason =
        error instanceof PocketEarthBackupLimitError
          ? error.message
          : "This file isn't a valid Pocket Earth backup.";
      setNotice({ kind: "error", text: `${reason} Your current save is unchanged.` });
    } finally {
      setBusy(null);
    }
  }

  function cancelRestore() {
    if (busy === "restore") return;
    setPending(null);
  }

  async function confirmRestore() {
    if (!pending || !restoreGarden || busy === "restore") return;
    setBusy("restore");
    let keepOpen = false;
    try {
      const result = await restoreGarden(pending.backup.garden, {
        expectedRaw: pending.expectedRaw,
        expectedGarden: pending.expectedGarden,
      });
      if (result.conflict) {
        keepOpen = true;
        const now = Date.now();
        setPending((prev) =>
          prev
            ? {
                ...prev,
                current: summarizeGarden(result.garden, now),
                expectedRaw: result.raw,
                expectedGarden: serializeGarden(result.garden),
                seenVersion: saveVersionRef.current,
                conflictNotice:
                  "Your saved game changed before this restore finished. Review the updated current save below, then confirm again to replace it.",
              }
            : null,
        );
      } else if (!result.saved) {
        setNotice({
          kind: "error",
          text: "Storage unavailable · Couldn't save the restored backup. Your current save is unchanged.",
        });
      } else {
        setNotice({ kind: "status", text: "Backup restored." });
      }
    } catch {
      setNotice({
        kind: "error",
        text: "Couldn't restore the backup. Your current save is unchanged.",
      });
    } finally {
      if (!keepOpen) setPending(null);
      setBusy(null);
    }
  }

  const incomingSummary = pending ? formatSummaryLine(pending.incoming) : null;
  const currentSummary = pending ? formatSummaryLine(pending.current) : null;
  const canBackup = !!exportGarden && !!restoreGarden;

  return (
    <>
      <div className="farm-hud">
        <div className="farm-balance">
          <Coins size={17} />
          <b>{coins}</b> coins
        </div>
        <div className="farm-weather">
          <Weather size={17} />
          {info.rain ? "Rain · 2× growth" : info.night ? "Clear skies" : "Sunshine"} ·{" "}
          {info.weatherSeconds}s
        </div>
        <div className="farm-navigation">
          <button
            title={info.night ? "Day view" : "Night view"}
            aria-label={info.night ? "Day view" : "Night view"}
            onClick={() => action("lighting")}
          >
            <Lighting size={18} />
          </button>
          <button
            title="Recenter camera"
            aria-label="Recenter camera"
            onClick={() => action("focus")}
          >
            <Crosshair size={18} />
          </button>
          <button className="earth-land" onClick={() => action("zoom")}>
            <Zoom size={18} />
            {info.zoomed ? "View globe" : "Explore region"}
          </button>
        </div>
      </div>
      <div className="farm-panel">
        <div className="farm-heading">
          <button aria-label="Previous region" onClick={() => action("previous")}>
            <ChevronLeft />
          </button>
          <div>
            <small>
              Region {info.index + 1} of {sites.length} · {info.completed}/
              {projects.length * sites.length} built
            </small>
            <strong>{sites[info.index].name}</strong>
          </div>
          <button aria-label="Next region" onClick={() => action("next")}>
            <ChevronRight />
          </button>
        </div>
        <div className="earth-tabs">
          <button aria-pressed={info.tab === "city"} onClick={() => action("city")}>
            <Building2 size={16} /> City
          </button>
          <button aria-pressed={info.tab === "farm"} onClick={() => action("farm")}>
            <Sprout size={16} /> Farm {info.ready > 0 && <b>{info.ready}</b>}
          </button>
        </div>
        {info.tab === "city" ? (
          <CityControls {...props} />
        ) : (
          <FieldControls key={info.index} {...props} />
        )}
        {canBackup && (
          <div className="farm-backup">
            <div className="farm-backup-actions">
              <button type="button" disabled={busy !== null} onClick={() => void handleExport()}>
                <Download size={14} aria-hidden="true" /> Export save
              </button>
              <button
                ref={restoreButtonRef}
                type="button"
                disabled={busy !== null}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" /> Restore save
              </button>
              <input
                ref={fileInputRef}
                type="file"
                aria-label="Pocket Earth backup file"
                accept=".json,application/json"
                hidden
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void handleFileSelected(file);
                }}
              />
            </div>
            {notice && (
              <p
                className="farm-backup-status"
                data-kind={notice.kind}
                role={notice.kind === "error" ? "alert" : "status"}
              >
                {notice.text}
              </p>
            )}
          </div>
        )}
        <p className="farm-note">
          {info.saved
            ? "Saved on this device"
            : info.storageError
              ? "Storage unavailable · Progress lasts until you leave"
              : "Save not found in storage · Progress lasts until you leave"}
          {" · "}
          <a href="/arcade/earth/credits.txt" target="_blank" rel="noreferrer">
            Map credits
          </a>
        </p>
      </div>

      <AlertDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && busy !== "restore") cancelRestore();
        }}
      >
        <AlertDialogPrimitive.Portal>
          <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-xs" />
          <AlertDialogPrimitive.Content
            className="fixed left-1/2 top-1/2 z-[61] grid w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl focus:outline-none"
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              cancelButtonRef.current?.focus({ preventScroll: true });
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreButtonRef.current?.focus({ preventScroll: true });
            }}
            onEscapeKeyDown={(event) => {
              event.preventDefault();
              suppressEscapeRepeatRef.current = true;
              cancelRestore();
            }}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>Replace Pocket Earth save?</AlertDialogTitle>
              <AlertDialogDescription>
                Restoring this backup replaces your current garden and city in this browser.
                {pending?.backup.exportedAt
                  ? ` Backup exported ${new Date(pending.backup.exportedAt).toLocaleString()}.`
                  : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {incomingSummary && currentSummary && (
              <div className="grid gap-2 text-xs">
                <div className="rounded-lg border border-border bg-muted/40 p-3">
                  <div className="font-semibold text-foreground">
                    Backup to restore · {incomingSummary.coins}
                  </div>
                  <div className="mt-0.5 text-muted-foreground">{incomingSummary.details}</div>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <div className="font-semibold text-foreground">
                    Current save (replaced) · {currentSummary.coins}
                  </div>
                  <div className="mt-0.5 text-muted-foreground">{currentSummary.details}</div>
                </div>
              </div>
            )}
            {pending?.conflictNotice && (
              <p role="alert" className="text-xs text-destructive">
                {pending.conflictNotice}
              </p>
            )}
            {info.storageError && (
              <p role="alert" className="text-xs text-destructive">
                Browser storage is currently unavailable. Restoring will leave your current save
                unchanged unless storage becomes available.
              </p>
            )}
            <AlertDialogFooter className="gap-2 sm:space-x-0">
              <AlertDialogCancel
                ref={cancelButtonRef}
                className="mt-0"
                disabled={busy === "restore"}
                onClick={cancelRestore}
              >
                Cancel
              </AlertDialogCancel>
              <Button
                type="button"
                disabled={busy === "restore"}
                onClick={() => void confirmRestore()}
              >
                {busy === "restore" ? "Restoring…" : "Restore backup"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogPrimitive.Content>
        </AlertDialogPrimitive.Portal>
      </AlertDialog>
    </>
  );
}

function CityControls({ info, coins, action }: Props) {
  const { route } = info;
  const project = projects[route.level];
  const Icon = [Wind, Ship, Building2][route.level] ?? Building2;
  const elsewhere = info.earnings.findIndex((amount, i) => amount > 0 && i !== info.index);
  return (
    <>
      <div className="earth-service">
        <div className="earth-title">
          <Ship size={19} /> River ferry <b>+{route.fare} / trip</b>
        </div>
        <progress aria-label="Ferry crossing" value={route.progress} max={1} />
        <span>
          {route.trips === route.limit
            ? "Docked · Collect to sail again"
            : route.sailing
              ? route.trips +
                " of " +
                route.limit +
                " stored · Next in " +
                duration(route.remaining)
              : duration(route.remaining) +
                " per trip · " +
                (route.limit === 1 ? "Runs offline" : "Stores 12 trips offline")}
        </span>
        <button
          className="farm-submit"
          disabled={route.sailing && !route.income}
          onClick={() => action(route.income ? "collect" : "dispatch")}
        >
          {route.income
            ? "Collect " + route.income + " coins"
            : route.sailing
              ? "Ferry sailing…"
              : "Send ferry"}
        </button>
      </div>
      <div className="earth-service">
        <div className="earth-title">
          <Icon size={19} />
          {project?.name ?? "City complete"}
          <b>
            {route.level} / {projects.length}
          </b>
        </div>
        <span>{project?.benefit ?? "All projects built · Explore another region"}</span>
        {project && (
          <button
            className="farm-submit earth-build"
            disabled={!!route.income || coins < project.price}
            onClick={() => action("build")}
          >
            {route.income
              ? "Collect fare before building"
              : "Build for " + project.price + " coins"}
          </button>
        )}
      </div>
      {elsewhere >= 0 && (
        <p className="farm-note">
          {sites[elsewhere].name} · {info.earnings[elsewhere]} coins ready
        </p>
      )}
    </>
  );
}

function FieldControls({ info, coins, action }: Props) {
  const [seed, choose] = useState<Crop>(info.crop ?? "wheat");
  const site = sites[info.index];
  if (info.locked)
    return (
      <>
        <div className="farm-bin">
          <LockKeyhole size={25} /> <span>Unlock another field to grow more crops at once.</span>
        </div>
        <button
          className="farm-submit"
          disabled={coins < site.price}
          onClick={() => action("unlock")}
        >
          Unlock for {site.price} coins
        </button>
      </>
    );
  const crop = info.crop && crops[info.crop];
  const value = crop ? crop.value * info.harvests : 0;
  const growing = crop && !value;
  return (
    <>
      <div className="farm-yield">
        <div>
          {crop ? crop.name + " · " + info.harvests + "/" + capacity + " stored" : "Ready to plant"}
          <b>
            {info.harvests === capacity
              ? "Full"
              : crop
                ? duration(info.secondsLeft) + " left"
                : "Free seeds"}
          </b>
        </div>
        <progress value={info.progress} max={1} aria-label="Crop growth" />
        <span>
          {info.harvests === capacity
            ? "Collect to resume growth."
            : "Crops regrow and store up to 12 harvests."}
        </span>
      </div>
      <div className="farm-seeds">
        {(Object.keys(crops) as Crop[]).map((id) => {
          const Icon = icons[id],
            item = crops[id];
          return (
            <button key={id} aria-pressed={id === seed} onClick={() => choose(id)}>
              <Icon size={20} />
              <b>{item.name}</b>
              <span>
                {duration(item.seconds)} · +{item.value}
              </span>
            </button>
          );
        })}
      </div>
      <button className="farm-submit" disabled={!!growing} onClick={() => action(seed)}>
        {growing
          ? "Growing " + crop.name.toLowerCase() + "…"
          : value
            ? "Collect " +
              value +
              " & " +
              (seed === info.crop ? "replant" : "plant " + crops[seed].name.toLowerCase())
            : "Plant " + crops[seed].name.toLowerCase()}
      </button>
    </>
  );
}
