import { z } from "zod";
import type { CommunityRole } from "./community";

const applicationDraftSchema = z.object({
  version: z.literal(1),
  name: z.string().max(100),
  answers: z.object({
    ambassador: z.string().max(1800),
    contributor: z.string().max(1800),
  }),
});

export type CommunityApplicationDraft = z.infer<typeof applicationDraftSchema>;

export function communityDraftKey(userId: string): string {
  return `dsa-studio:community-application-draft:${userId}`;
}

export function emptyCommunityDraft(fallbackName = ""): CommunityApplicationDraft {
  return {
    version: 1,
    name: fallbackName.slice(0, 100),
    answers: { ambassador: "", contributor: "" },
  };
}

export function hasRoleDraft(
  draft: CommunityApplicationDraft,
  role: CommunityRole,
  fallbackName = "",
): boolean {
  return Boolean(draft.answers[role].length > 0 || draft.name !== fallbackName.slice(0, 100));
}

export function parseCommunityDraft(raw: string | null): CommunityApplicationDraft | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = applicationDraftSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function loadCommunityDraft(
  userId: string | undefined,
  fallbackName = "",
): CommunityApplicationDraft {
  if (!userId || typeof window === "undefined") return emptyCommunityDraft(fallbackName);
  try {
    const saved = parseCommunityDraft(window.sessionStorage.getItem(communityDraftKey(userId)));
    if (!saved) return emptyCommunityDraft(fallbackName);
    return {
      version: 1,
      name: saved.name,
      answers: saved.answers,
    };
  } catch {
    return emptyCommunityDraft(fallbackName);
  }
}

export function saveCommunityDraft(
  userId: string | undefined,
  draft: CommunityApplicationDraft,
  fallbackName = "",
): void {
  if (!userId || typeof window === "undefined") return;
  try {
    const key = communityDraftKey(userId);
    const normalizedFallback = fallbackName.slice(0, 100);
    const isEmpty =
      draft.name === normalizedFallback &&
      !draft.answers.ambassador.trim() &&
      !draft.answers.contributor.trim();
    if (isEmpty) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage failures so the application form stays usable.
  }
}

export function clearCommunityDraftRole(
  userId: string | undefined,
  draft: CommunityApplicationDraft,
  role: CommunityRole,
  fallbackName = "",
): CommunityApplicationDraft {
  const otherRole: CommunityRole = role === "ambassador" ? "contributor" : "ambassador";
  const nextAnswers = { ...draft.answers, [role]: "" };
  const keepName = Boolean(nextAnswers[otherRole].trim());
  const next: CommunityApplicationDraft = {
    version: 1,
    name: keepName ? draft.name : fallbackName.slice(0, 100),
    answers: nextAnswers,
  };
  if (!keepName && !nextAnswers[otherRole] && userId && typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(communityDraftKey(userId));
    } catch {
      // Ignore storage failures.
    }
  } else {
    saveCommunityDraft(userId, next, fallbackName);
  }
  return next;
}
