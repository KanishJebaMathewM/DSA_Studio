import {
  cloneGarden,
  crops,
  projects,
  sites,
  weather,
  yieldAt,
  type Crop,
  type Garden,
} from "./garden";

export const POCKET_EARTH_BACKUP_FORMAT = "dsa-studio-pocket-earth";
export const POCKET_EARTH_BACKUP_VERSION = 1;
export const POCKET_EARTH_BACKUP_FILENAME = "dsa-studio-pocket-earth-backup.json";

const MAX_BACKUP_BYTES = 1024 * 1024;
const textEncoder = new TextEncoder();

export class PocketEarthBackupLimitError extends Error {}

export interface PocketEarthBackup {
  format: typeof POCKET_EARTH_BACKUP_FORMAT;
  version: typeof POCKET_EARTH_BACKUP_VERSION;
  exportedAt: string | null;
  garden: Garden;
}

export interface GardenSummary {
  coins: number;
  unlockedFields: number;
  totalFields: number;
  plantedCrops: number;
  readyFields: number;
  upgradesBuilt: number;
  totalUpgrades: number;
  sailingFerries: number;
}

function invalidBackup(): never {
  throw new Error("This file isn't a valid Pocket Earth backup.");
}

function checkBackupBytes(bytes: number) {
  if (bytes > MAX_BACKUP_BYTES) {
    throw new PocketEarthBackupLimitError("Pocket Earth backups are limited to 1 MiB per file.");
  }
}

function asPlainObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    invalidBackup();
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    invalidBackup();
  }
  return value as Record<string, unknown>;
}

function readSafeNonNegativeInt(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    invalidBackup();
  }
  return value;
}

function readPlot(value: unknown, index: number): Garden["plots"][number] {
  if (value === null) {
    if (sites[index].price <= 0) invalidBackup();
    return null;
  }
  const plot = asPlainObject(value);
  const { crop, planted } = plot;
  if (crop !== null && (typeof crop !== "string" || !Object.hasOwn(crops, crop))) {
    invalidBackup();
  }
  if (typeof planted !== "number" || !Number.isFinite(planted)) {
    invalidBackup();
  }
  return { crop: crop as Crop | null, planted };
}

function readCity(value: unknown): Garden["cities"][number] {
  const city = asPlainObject(value);
  const { level, departed } = city;
  if (
    typeof level !== "number" ||
    !Number.isInteger(level) ||
    level < 0 ||
    level > projects.length
  ) {
    invalidBackup();
  }
  if (departed !== null) {
    readSafeNonNegativeInt(departed);
  }
  return { level, departed: departed as number | null };
}

export function createPocketEarthBackup(garden: Garden, now = Date.now()): PocketEarthBackup {
  return {
    format: POCKET_EARTH_BACKUP_FORMAT,
    version: POCKET_EARTH_BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    garden: cloneGarden(garden),
  };
}

export function createPocketEarthBackupBlob(garden: Garden, now = Date.now()): Blob {
  const payload = createPocketEarthBackup(garden, now);
  return new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
}

export function parsePocketEarthBackup(rawText: string): PocketEarthBackup {
  checkBackupBytes(textEncoder.encode(rawText).byteLength);
  try {
    const parsed = asPlainObject(JSON.parse(rawText));
    if (
      parsed.format !== POCKET_EARTH_BACKUP_FORMAT ||
      parsed.version !== POCKET_EARTH_BACKUP_VERSION
    ) {
      invalidBackup();
    }

    let exportedAt: string | null = null;
    if (parsed.exportedAt !== undefined && parsed.exportedAt !== null) {
      if (
        typeof parsed.exportedAt !== "string" ||
        !Number.isFinite(Date.parse(parsed.exportedAt))
      ) {
        invalidBackup();
      }
      exportedAt = parsed.exportedAt;
    }

    const rawGarden = asPlainObject(parsed.garden);
    const epoch = readSafeNonNegativeInt(rawGarden.epoch);
    const coins = readSafeNonNegativeInt(rawGarden.coins);

    if (!Array.isArray(rawGarden.plots) || rawGarden.plots.length !== sites.length) {
      invalidBackup();
    }
    if (!Array.isArray(rawGarden.cities) || rawGarden.cities.length !== sites.length) {
      invalidBackup();
    }

    const plots = rawGarden.plots.map((plot, index) => readPlot(plot, index));
    const cities = rawGarden.cities.map((city) => readCity(city));

    return {
      format: POCKET_EARTH_BACKUP_FORMAT,
      version: POCKET_EARTH_BACKUP_VERSION,
      exportedAt,
      garden: { epoch, coins, plots, cities },
    };
  } catch (error) {
    if (error instanceof PocketEarthBackupLimitError) throw error;
    return invalidBackup();
  }
}

function readBlobText(file: Blob): Promise<string> {
  if (typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Couldn't read backup file."));
    reader.readAsText(file);
  });
}

export async function readPocketEarthBackup(file: Blob): Promise<PocketEarthBackup> {
  checkBackupBytes(file.size);
  return parsePocketEarthBackup(await readBlobText(file));
}

export function summarizeGarden(garden: Garden, now: number): GardenSummary {
  const { growth } = weather(garden.epoch, now);
  return {
    coins: garden.coins,
    unlockedFields: garden.plots.filter((plot) => plot !== null).length,
    totalFields: sites.length,
    plantedCrops: garden.plots.filter((plot) => plot?.crop !== null && plot !== null).length,
    readyFields: garden.plots.filter((plot) => yieldAt(plot, growth).harvests > 0).length,
    upgradesBuilt: garden.cities.reduce((sum, city) => sum + city.level, 0),
    totalUpgrades: sites.length * projects.length,
    sailingFerries: garden.cities.filter((city) => city.departed !== null).length,
  };
}
