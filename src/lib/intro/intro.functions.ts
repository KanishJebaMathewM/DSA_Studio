import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { authMiddleware } from "../auth/auth.middleware";

export interface IntroSeenState {
  seenAt: string | null;
  viewCount: number;
}

const markIntroSeenSchema = z
  .object({
    seenAt: z.iso.datetime({ offset: true }).optional(),
    minCount: z.number().int().min(1).max(100).optional(),
  })
  .optional();

/**
 * Load the authenticated user's persisted product tour timestamp and view count.
 * Owner-only RLS on public.profiles enforces user isolation.
 */
export const getIntroSeenState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<IntroSeenState> => {
    const { supabase, user } = context;

    const { data, error } = await supabase
      .from("profiles")
      .select("intro_seen_at, intro_view_count")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("[Intro] Load seen state failed", { code: error.code });
      throw new Error("Unable to load intro state.");
    }

    const seenAt = typeof data?.intro_seen_at === "string" ? data.intro_seen_at : null;
    const rawCount = typeof data?.intro_view_count === "number" ? data.intro_view_count : 0;
    return { seenAt, viewCount: Math.max(0, rawCount) };
  });

/**
 * Persist intro_seen_at (preserving the earliest timestamp) and monotonically
 * advance intro_view_count for the authenticated user.
 */
export const markIntroSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { seenAt?: string; minCount?: number } | undefined) => {
    const parsed = markIntroSeenSchema.parse(input);
    return { seenAt: parsed?.seenAt, minCount: parsed?.minCount };
  })
  .handler(async ({ context, data }): Promise<IntroSeenState> => {
    const { supabase, user } = context;
    const candidate = data.seenAt ?? new Date().toISOString();

    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("intro_seen_at, intro_view_count")
      .eq("id", user.id)
      .maybeSingle();

    if (readError) {
      console.error("[Intro] Read existing seen state failed", { code: readError.code });
      throw new Error("Unable to verify intro state.");
    }

    const existingSeenAt =
      typeof existing?.intro_seen_at === "string" ? existing.intro_seen_at : null;
    const existingCount =
      typeof existing?.intro_view_count === "number" ? Math.max(0, existing.intro_view_count) : 0;

    const nextSeenAt = existingSeenAt ?? candidate;
    const nextCount =
      data.minCount !== undefined ? Math.max(existingCount, data.minCount) : existingCount + 1;

    if (existingSeenAt === nextSeenAt && existingCount === nextCount) {
      return { seenAt: existingSeenAt, viewCount: existingCount };
    }

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({
        intro_seen_at: nextSeenAt,
        intro_view_count: nextCount,
      })
      .eq("id", user.id)
      .select("intro_seen_at, intro_view_count")
      .maybeSingle();

    if (updateError) {
      console.error("[Intro] Save seen state failed", { code: updateError.code });
      throw new Error("Unable to save intro state.");
    }

    return {
      seenAt: typeof updated?.intro_seen_at === "string" ? updated.intro_seen_at : nextSeenAt,
      viewCount:
        typeof updated?.intro_view_count === "number" ? updated.intro_view_count : nextCount,
    };
  });
