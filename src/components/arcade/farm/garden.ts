export const crops = {
  wheat: { name: "Wheat", seconds: 45, value: 6 },
  carrots: { name: "Carrots", seconds: 240, value: 24 },
  pumpkins: { name: "Pumpkins", seconds: 1800, value: 120 },
};
export type Crop = keyof typeof crops;

export const sites = [
  { name: "Congo Grove", lon: 22, lat: -3, price: 0 },
  { name: "Deccan Hills", lon: 78, lat: 19, price: 0 },
  { name: "Danube Vale", lon: 20, lat: 47, price: 0 },
  { name: "Great Plains", lon: -100, lat: 40, price: 30 },
  { name: "Amazon Bend", lon: -58, lat: -12, price: 90 },
  { name: "Sunset Downs", lon: 137, lat: -24, price: 180 },
];

interface Plot {
  crop: Crop | null;
  planted: number;
}
export interface Garden {
  epoch: number;
  coins: number;
  plots: (Plot | null)[];
  cities: City[];
}

interface City {
  level: number;
  departed: number | null;
}
export const projects = [
  { name: "Wind park", price: 12, benefit: "Double ferry income" },
  { name: "Freight dock", price: 48, benefit: "Run up to 12 trips offline" },
  { name: "Skyline", price: 144, benefit: "Double income again" },
];
const tripSeconds = 20;
function newCities() {
  return sites.map(() => ({ level: 0, departed: null }));
}

function addCoins(balance: number, amount: number): number {
  return amount >= Number.MAX_SAFE_INTEGER - balance ? Number.MAX_SAFE_INTEGER : balance + amount;
}

export function route(city: City, now: number) {
  const age = city.departed === null ? 0 : Math.max(0, (now - city.departed) / 1000);
  const limit = city.level >= 2 ? 12 : 1;
  const trips = Math.min(limit, Math.floor(age / tripSeconds));
  const fare = city.level === 3 ? 48 : city.level ? 24 : 12;
  return {
    level: city.level,
    sailing: city.departed !== null,
    fare,
    income: fare * trips,
    trips,
    limit,
    progress: trips === limit ? 1 : (age % tripSeconds) / tripSeconds,
    remaining: trips === limit ? 0 : Math.ceil(tripSeconds - (age % tripSeconds)),
  };
}

export type CityAction = "dispatch" | "collect" | "build";
export function manage(garden: Garden, index: number, command: CityAction, now: number): Garden {
  const city = garden.cities[index];
  const trip = route(city, now);
  const cities = garden.cities.slice();
  if (command === "dispatch") {
    if (trip.sailing) return garden;
    cities[index] = { ...city, departed: now };
    return { ...garden, cities };
  }
  if (command === "collect") {
    if (!trip.income) return garden;
    // Automated routes keep their fractional progress until the store fills up.
    const departed =
      trip.trips === trip.limit ? null : city.departed! + trip.trips * tripSeconds * 1000;
    cities[index] = { ...city, departed };
    return { ...garden, cities, coins: addCoins(garden.coins, trip.income) };
  }
  const project = projects[city.level];
  if (!project || garden.coins < project.price || trip.income) return garden;
  cities[index] = { ...city, level: city.level + 1 };
  return { ...garden, cities, coins: garden.coins - project.price };
}

export const saveKey = "dsa-studio:pocket-earth:v1";
export const capacity = 12;

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface LockManagerLike {
  request: <T>(name: string, callback: () => Promise<T> | T) => Promise<T>;
}

export interface SaveSnapshot {
  garden: Garden;
  raw: string | null;
}

export interface StoredGardenEntry {
  raw: string | null;
  garden: Garden | null;
  storageError: boolean;
}

export interface SaveResult {
  saved: boolean;
  storageError: boolean;
  conflict?: boolean;
  garden: Garden;
  raw: string | null;
}

export interface RestoreExpectation {
  expectedRaw?: string | null;
  expectedGarden?: string;
}

export interface PersistGardenOptions extends RestoreExpectation {
  storage?: StorageLike | null;
  locks?: LockManagerLike | null;
  readFromStorage?: boolean;
  applyWhenUnsaved?: boolean;
  requireExpectedRaw?: boolean;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultLocks(): LockManagerLike | null {
  try {
    if (typeof navigator === "undefined") return null;
    const locks = navigator.locks;
    return locks && typeof locks.request === "function" ? locks : null;
  } catch {
    return null;
  }
}

export function cloneGarden(garden: Garden): Garden {
  return {
    epoch: garden.epoch,
    coins: garden.coins,
    plots: garden.plots.map((plot) => (plot ? { crop: plot.crop, planted: plot.planted } : null)),
    cities: garden.cities.map((city) => ({ level: city.level, departed: city.departed })),
  };
}

export function serializeGarden(garden: Garden): string {
  return JSON.stringify(cloneGarden(garden));
}

export async function withGardenLock<T>(
  work: () => T | Promise<T>,
  locks: LockManagerLike | null = getDefaultLocks(),
): Promise<T> {
  if (!locks) return work();
  try {
    return await locks.request(saveKey, () => work());
  } catch {
    return work();
  }
}
export type FarmAction =
  | "previous"
  | "next"
  | "focus"
  | "zoom"
  | "lighting"
  | "unlock"
  | "city"
  | "farm"
  | CityAction
  | Crop;
export interface FarmView {
  night: boolean;
  tab: "city" | "farm";
  route: ReturnType<typeof route>;
  completed: number;
  earnings: number[];
  index: number;
  progress: number;
  crop: Crop | null;
  locked: boolean;
  harvests: number;
  ready: number;
  rain: boolean;
  weatherSeconds: number;
  secondsLeft: number;
  saved: boolean;
  storageError?: boolean;
  saveVersion?: number;
  zoomed: boolean;
}

export function newGarden(now: number): Garden {
  return {
    epoch: now,
    coins: 0,
    cities: newCities(),
    plots: sites.map((site, i) =>
      site.price
        ? null
        : i === 0
          ? { crop: "wheat", planted: -69 }
          : i === 1
            ? { crop: "carrots", planted: -135 }
            : { crop: null, planted: 0 },
    ),
  };
}

function parseStoredGarden(raw: string): Garden | null {
  try {
    const data: Garden = JSON.parse(raw);
    if (
      !data ||
      typeof data !== "object" ||
      Array.isArray(data) ||
      !Number.isSafeInteger(data.epoch) ||
      !Number.isSafeInteger(data.coins) ||
      data.coins < 0 ||
      !Array.isArray(data.plots) ||
      data.plots.length !== sites.length ||
      !data.plots.every((p, i) =>
        p === null
          ? sites[i].price > 0
          : p &&
            typeof p === "object" &&
            !Array.isArray(p) &&
            Number.isFinite(p.planted) &&
            (p.crop === null || (typeof p.crop === "string" && Object.hasOwn(crops, p.crop))),
      )
    )
      return null;
    // Upgrade original farm saves without changing the crop clock or wallet.
    const cities = Array.isArray(data.cities) ? data.cities : [];
    const normalizedCities = newCities().map((fallback, i) => {
      const city = cities[i];
      if (
        !city ||
        typeof city !== "object" ||
        Array.isArray(city) ||
        !Number.isInteger(city.level) ||
        city.level < 0 ||
        city.level > projects.length ||
        (city.departed !== null && (!Number.isSafeInteger(city.departed) || city.departed < 0))
      )
        return fallback;
      return { level: city.level, departed: city.departed };
    });
    return {
      epoch: data.epoch,
      coins: data.coins,
      plots: data.plots.map((p) => (p ? { crop: p.crop, planted: p.planted } : null)),
      cities: normalizedCities,
    };
  } catch {
    return null;
  }
}

export function readGardenEntry(
  storage: StorageLike | null = getDefaultStorage(),
): StoredGardenEntry {
  if (!storage) return { raw: null, garden: null, storageError: true };
  try {
    const raw = storage.getItem(saveKey);
    if (!raw) return { raw: null, garden: null, storageError: false };
    return { raw, garden: parseStoredGarden(raw), storageError: false };
  } catch {
    return { raw: null, garden: null, storageError: true };
  }
}

export function readGardenFrom(storage: StorageLike | null = getDefaultStorage()): Garden | null {
  return readGardenEntry(storage).garden;
}

export function readGarden(): Garden | null {
  return readGardenFrom(getDefaultStorage());
}

function writeRawGarden(serialized: string, storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(saveKey, serialized);
    return true;
  } catch {
    return false;
  }
}

export function writeGarden(
  garden: Garden,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  return writeRawGarden(JSON.stringify(garden), storage);
}

export async function persistGarden(
  mutate: (current: Garden) => Garden,
  fallback: Garden,
  options: PersistGardenOptions = {},
): Promise<SaveResult & { changed: boolean }> {
  const storage = options.storage === undefined ? getDefaultStorage() : options.storage;
  const locks = options.locks === undefined ? getDefaultLocks() : options.locks;
  const readFromStorage = options.readFromStorage ?? true;
  const applyWhenUnsaved = options.applyWhenUnsaved ?? true;
  const hasExpectedRaw = Object.hasOwn(options, "expectedRaw");
  const expectedRaw = options.expectedRaw ?? null;
  const hasExpectedGarden = typeof options.expectedGarden === "string";
  const expectedGarden = options.expectedGarden;
  const requireExpectedRaw = options.requireExpectedRaw ?? false;

  return withGardenLock(() => {
    const entry = readGardenEntry(storage);

    if (requireExpectedRaw && (entry.storageError || storage === null)) {
      return {
        saved: false,
        storageError: true,
        changed: false,
        garden: fallback,
        raw: expectedRaw,
      };
    }

    if (requireExpectedRaw && entry.raw !== expectedRaw) {
      return {
        saved: entry.garden !== null,
        storageError: false,
        conflict: true,
        changed: false,
        garden: entry.garden ?? fallback,
        raw: entry.raw,
      };
    }

    if (requireExpectedRaw && hasExpectedGarden) {
      const liveSerialized = serializeGarden(fallback);
      if (liveSerialized !== expectedGarden) {
        return {
          saved: entry.garden !== null && liveSerialized === serializeGarden(entry.garden),
          storageError: false,
          conflict: true,
          changed: false,
          garden: fallback,
          raw: entry.raw,
        };
      }
    }

    const externalChange = hasExpectedRaw && !entry.storageError && entry.raw !== expectedRaw;
    const current = externalChange
      ? (entry.garden ?? fallback)
      : ((readFromStorage ? entry.garden : null) ?? fallback);
    const next = mutate(current);

    if (next === current) {
      return {
        saved: entry.garden !== null && storage !== null,
        storageError: entry.storageError || storage === null,
        changed: false,
        garden: current,
        raw: entry.garden !== null ? entry.raw : (expectedRaw ?? entry.raw),
      };
    }

    const serialized = JSON.stringify(next);
    const saved = writeRawGarden(serialized, storage);
    const observedRaw = entry.garden !== null ? entry.raw : (expectedRaw ?? entry.raw);
    if (!saved && !applyWhenUnsaved) {
      return {
        saved: false,
        storageError: true,
        changed: false,
        garden: current,
        raw: observedRaw,
      };
    }
    return {
      saved,
      storageError: !saved,
      changed: true,
      garden: next,
      raw: saved ? serialized : observedRaw,
    };
  }, locks);
}

// Count the first 18 seconds of every minute twice, including while the app is closed.
export function weather(epoch: number, now: number) {
  const elapsed = Math.max(0, (now - epoch) / 1000);
  const phase = elapsed % 60;
  const rain = phase < 18;
  return {
    growth: elapsed + 18 * Math.floor(elapsed / 60) + Math.min(18, phase),
    rain,
    weatherSeconds: Math.ceil((rain ? 18 : 60) - phase),
  };
}

export function yieldAt(plot: Plot | null, growth: number) {
  if (!plot?.crop) return { harvests: 0, progress: 0, secondsLeft: 0 };
  const duration = crops[plot.crop].seconds;
  const age = Math.max(0, growth - plot.planted);
  const harvests = Math.min(capacity, Math.floor(age / duration));
  const progress = harvests === capacity ? 1 : (age % duration) / duration;
  return {
    harvests,
    progress,
    secondsLeft:
      harvests === capacity
        ? 0
        : Math.ceil(realSeconds(growth + duration - (age % duration)) - realSeconds(growth)),
  };
}

// Inverse of the growth clock. Each 60s weather cycle delivers 78s of growth.
function realSeconds(growth: number) {
  const phase = growth % 78;
  return Math.floor(growth / 78) * 60 + Math.min(phase, 36) / 2 + Math.max(phase - 36, 0);
}

export function tend(
  garden: Garden,
  index: number,
  action: Crop | "unlock",
  growth: number,
): Garden {
  const plot = garden.plots[index];
  const plots = garden.plots.slice();
  if (action === "unlock") {
    if (plot || garden.coins < sites[index].price) return garden;
    plots[index] = { crop: null, planted: growth };
    return { ...garden, coins: garden.coins - sites[index].price, plots };
  }
  if (!plot) return garden;
  const { harvests } = yieldAt(plot, growth);
  if (plot.crop && harvests === 0) return garden;
  const coins = addCoins(garden.coins, plot.crop ? crops[plot.crop].value * harvests : 0);
  // Collecting the same crop keeps any progress toward its next harvest.
  const keep = plot.crop === action && harvests < capacity;
  plots[index] = {
    crop: action,
    planted: keep ? plot.planted + harvests * crops[action].seconds : growth,
  };
  return { ...garden, coins, plots };
}
