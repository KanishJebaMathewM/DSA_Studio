import { z } from "zod";
import { STUDY_MODES, type StudySession } from "./study-session";

export const MAX_STUDY_HISTORY = 20;

export const studyHistoryOutcomeSchema = z.enum(["completed", "ended_early"]);
export type StudyHistoryOutcome = z.infer<typeof studyHistoryOutcomeSchema>;

export const studyHistoryEntrySchema = z.object({
  id: z.string().min(1).max(128),
  finishedAt: z.string().min(1).max(64),
  mode: z.union([z.enum(STUDY_MODES), z.literal("sheet")]),
  sheetTitle: z.string().trim().min(1).max(80).optional(),
  outcome: studyHistoryOutcomeSchema,
  solved: z.number().int().min(0),
  reviewed: z.number().int().min(0),
  skipped: z.number().int().min(0),
  total: z.number().int().min(1),
});
export type StudyHistoryEntry = z.infer<typeof studyHistoryEntrySchema>;

const studyHistorySchema = z.array(studyHistoryEntrySchema).max(MAX_STUDY_HISTORY);

export function studyHistoryKey(owner: string): string {
  return `dsa-studio:study-history:${owner}`;
}

export function studyHistoryEntryPrefix(owner: string): string {
  return `${studyHistoryKey(owner)}:entry:`;
}

export function studyHistoryEntryKey(owner: string, entryId: string): string {
  return `${studyHistoryEntryPrefix(owner)}${encodeURIComponent(entryId)}`;
}

function compareStudyHistoryEntries(a: StudyHistoryEntry, b: StudyHistoryEntry): number {
  const aTime = Date.parse(a.finishedAt);
  const bTime = Date.parse(b.finishedAt);
  if (!Number.isNaN(aTime) && !Number.isNaN(bTime) && aTime !== bTime) {
    return bTime - aTime;
  }
  if (a.finishedAt !== b.finishedAt) {
    return b.finishedAt.localeCompare(a.finishedAt);
  }
  return a.id.localeCompare(b.id);
}

function parseStudyHistoryEntry(raw: string | null): StudyHistoryEntry | null {
  if (!raw) return null;
  try {
    const checked = studyHistoryEntrySchema.safeParse(JSON.parse(raw));
    return checked.success ? checked.data : null;
  } catch {
    return null;
  }
}

interface StoredHistoryRecord {
  entry: StudyHistoryEntry;
  storageKey: string | null;
}

function readAllStudyHistoryRecords(owner: string): StoredHistoryRecord[] {
  const records: StoredHistoryRecord[] = [];
  const seen = new Set<string>();
  const legacyKey = studyHistoryKey(owner);
  const prefix = studyHistoryEntryPrefix(owner);

  try {
    // Include any entries stored in the legacy single-array key for backward compatibility.
    for (const entry of parseStudyHistory(window.localStorage.getItem(legacyKey))) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      records.push({ entry, storageKey: null });
    }

    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        keys.push(key);
      }
    }
    for (const key of keys) {
      const entry = parseStudyHistoryEntry(window.localStorage.getItem(key));
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      records.push({ entry, storageKey: key });
    }
  } catch {
    return [];
  }

  records.sort((a, b) => compareStudyHistoryEntries(a.entry, b.entry));
  return records;
}

function fnv1aHex(value: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export function fallbackStudySessionId(session: StudySession): string {
  const payload = JSON.stringify({
    mode: session.mode,
    sheetTitle: session.mode === "sheet" ? session.sheetTitle : "",
    items: session.items.map((item) => `${item.problemId}:${item.kind}:${item.status}`),
  });
  // Bounded deterministic 64-bit hash (<= 35 chars), safely within the 128-char schema limit.
  return `legacy:${session.mode}:${fnv1aHex(payload, 0x811c9dc5)}${fnv1aHex(payload, 0x9e3779b1)}`;
}

export function summarizeStudySession(
  session: StudySession,
  outcome: StudyHistoryOutcome,
  finishedAt = new Date().toISOString(),
): StudyHistoryEntry {
  const solved = session.items.filter(
    (item) => item.status === "done" && item.kind === "new",
  ).length;
  const reviewed = session.items.filter(
    (item) => item.status === "done" && item.kind === "revision",
  ).length;
  const skipped = session.items.filter((item) => item.status === "skipped").length;
  const entry: StudyHistoryEntry = {
    id: session.id ?? fallbackStudySessionId(session),
    finishedAt,
    mode: session.mode,
    outcome,
    solved,
    reviewed,
    skipped,
    total: session.items.length,
  };
  if (session.mode === "sheet") {
    entry.sheetTitle = session.sheetTitle;
  }
  return entry;
}

export function parseStudyHistory(raw: string | null): StudyHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: StudyHistoryEntry[] = [];
    for (const candidate of parsed) {
      const checked = studyHistoryEntrySchema.safeParse(candidate);
      if (!checked.success || seen.has(checked.data.id)) continue;
      seen.add(checked.data.id);
      valid.push(checked.data);
      if (valid.length >= MAX_STUDY_HISTORY) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export function loadStudyHistory(owner: string): StudyHistoryEntry[] {
  return readAllStudyHistoryRecords(owner)
    .slice(0, MAX_STUDY_HISTORY)
    .map((record) => record.entry);
}

export function appendStudyHistoryEntry(
  existing: readonly StudyHistoryEntry[],
  entry: StudyHistoryEntry,
): StudyHistoryEntry[] {
  if (existing.some((item) => item.id === entry.id)) {
    return [...existing];
  }
  const next = [entry, ...existing].slice(0, MAX_STUDY_HISTORY);
  return studyHistorySchema.parse(next);
}

export function recordStudyHistoryEntry(
  owner: string,
  entry: StudyHistoryEntry,
): StudyHistoryEntry[] {
  const parsed = studyHistoryEntrySchema.parse(entry);
  const entryKey = studyHistoryEntryKey(owner, parsed.id);
  const legacyKey = studyHistoryKey(owner);

  try {
    const existingRecord = parseStudyHistoryEntry(window.localStorage.getItem(entryKey));
    const existsInLegacy = parseStudyHistory(window.localStorage.getItem(legacyKey)).some(
      (item) => item.id === parsed.id,
    );
    if (!existingRecord && !existsInLegacy) {
      // Write a per-session record so concurrent tabs never overwrite each other's history array.
      window.localStorage.setItem(entryKey, JSON.stringify(parsed));
    }

    const records = readAllStudyHistoryRecords(owner);
    for (const overflow of records.slice(MAX_STUDY_HISTORY)) {
      if (overflow.storageKey) {
        window.localStorage.removeItem(overflow.storageKey);
      }
    }
    return records.slice(0, MAX_STUDY_HISTORY).map((record) => record.entry);
  } catch {
    // Ignore quota/storage failures so study sessions remain usable.
    return appendStudyHistoryEntry(loadStudyHistory(owner), parsed);
  }
}
