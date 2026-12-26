import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { authMiddleware } from "../auth/auth.middleware";

const introAccountSchema = z.object({
  expectedUserId: z.string().uuid(),
});

export interface AccountIntroState {
  seen: boolean;
  seenAt: string | null;
}

function assertExpectedUser(actualUserId: string, expectedUserId: string): void {
  if (actualUserId !== expectedUserId) {
    throw new Error("Authentication session mismatch.");
  }
}

export const getProductIntroState = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: unknown) => introAccountSchema.parse(input))
  .handler(async ({ context, data }): Promise<AccountIntroState> => {
    const { supabase, user } = context;
    assertExpectedUser(user.id, data.expectedUserId);

    const { data: row, error } = await supabase
      .from("profiles")
      .select("product_intro_seen_at")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      console.error("[ProductIntro] Load failed", { code: error.code });
      throw new Error("Unable to load intro state.");
    }

    const seenAt =
      row && typeof row.product_intro_seen_at === "string" ? row.product_intro_seen_at : null;

    return { seen: Boolean(seenAt), seenAt };
  });

export const markProductIntroSeen = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: unknown) => introAccountSchema.parse(input))
  .handler(async ({ context, data }): Promise<AccountIntroState> => {
    const { supabase, user } = context;
    assertExpectedUser(user.id, data.expectedUserId);

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({ product_intro_seen_at: new Date().toISOString() })
      .eq("id", user.id)
      .is("product_intro_seen_at", null)
      .select("product_intro_seen_at")
      .maybeSingle();

    if (updateError) {
      console.error("[ProductIntro] Save failed", { code: updateError.code });
      throw new Error("Unable to save intro state.");
    }

    if (updated && typeof updated.product_intro_seen_at === "string") {
      return { seen: true, seenAt: updated.product_intro_seen_at };
    }

    // Preserve the earliest seen timestamp when already recorded by another device.
    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("product_intro_seen_at")
      .eq("id", user.id)
      .maybeSingle();

    if (readError) {
      console.error("[ProductIntro] Verify failed", { code: readError.code });
      throw new Error("Unable to verify intro state.");
    }

    const seenAt =
      existing && typeof existing.product_intro_seen_at === "string"
        ? existing.product_intro_seen_at
        : null;

    return { seen: Boolean(seenAt), seenAt };
  });
