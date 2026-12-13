import type { ProgressMap } from "../progress-store";
import type { ProgressPatch } from "./progress.types";
import { saveProgressSchema } from "./progress.schemas";

export function parseGuestProgress(raw: string | null): ProgressMap {
  const result: ProgressMap = Object.create(null);

  if (!raw) return result;

  try {
    const parsed: unknown = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return result;
    }

    for (const [id, value] of Object.entries(parsed)) {
      if (!id.trim() || !value || typeof value !== "object" || Array.isArray(value)) {
        continue;
      }

      const entry = {
        completed: value.completed === true,
        bookmarked: value.bookmarked === true,
        needsRevision: value.needsRevision === true,
        notes: typeof value.notes === "string" ? value.notes : "",
        completedAt: typeof value.completedAt === "string" ? value.completedAt : null,
        lastRevisedAt: typeof value.lastRevisedAt === "string" ? value.lastRevisedAt : null,
      };

      if (
        entry.completed ||
        entry.bookmarked ||
        entry.needsRevision ||
        entry.notes.trim() ||
        entry.completedAt ||
        entry.lastRevisedAt
      ) {
        result[id] = entry;
      }
    }
  } catch {
    return result;
  }

  return result;
}

export function planGuestImport(guest: ProgressMap, cloud: ProgressMap, userId: string) {
  const entries: Array<{ problemId: string; patch: ProgressPatch }> = [];
  const excluded: string[] = [];
  let existing = 0;

  for (const [problemId, entry] of Object.entries(guest)) {
    if (Object.hasOwn(cloud, problemId)) {
      existing++;
      continue;
    }

    const validated = saveProgressSchema.safeParse({
      expectedUserId: userId,
      problemId,
      patch: { ...entry },
    });

    if (!validated.success) {
      excluded.push(problemId);
      continue;
    }

    entries.push({
      problemId: validated.data.problemId,
      patch: validated.data.patch,
    });
  }

  return { entries, excluded, existing };
}
