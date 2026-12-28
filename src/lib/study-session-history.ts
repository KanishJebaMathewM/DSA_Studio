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
  try {
    return parseStudyHistory(window.localStorage.getItem(studyHistoryKey(owner)));
  } catch {
    return [];
  }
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
  const existing = loadStudyHistory(owner);
  const next = appendStudyHistoryEntry(existing, entry);
  if (next.length !== existing.length || next[0]?.id !== existing[0]?.id) {
    try {
      window.localStorage.setItem(studyHistoryKey(owner), JSON.stringify(next));
    } catch {
      // Ignore quota/storage failures so study sessions remain usable.
    }
  }
  return next;
}
