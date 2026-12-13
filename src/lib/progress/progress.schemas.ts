import { z } from "zod";

const problemIdSchema = z
  .string()
  .refine((value) => value.trim().length > 0 && isValidPostgresText(value), "Invalid problem ID.");
const timestampSchema = z.iso
  .datetime({ offset: true })
  .refine((value) => {
    const offset = /[+-](\d{2}):\d{2}$/.exec(value);

    return offset === null || Number(offset[1]) <= 15;
  }, "Timestamp timezone offset exceeds PostgreSQL limits.")
  .nullable();

function isValidPostgresText(value: string): boolean {
  if (value.includes("\0")) {
    return false;
  }

  for (const character of value) {
    const codeUnit = character.charCodeAt(0);

    if (character.length === 1 && codeUnit >= 0xd800 && codeUnit <= 0xdfff) {
      return false;
    }
  }

  return true;
}

const notesSchema = z.string().refine(isValidPostgresText, "Notes contain an invalid character.");
export const progressSessionSchema = z.strictObject({
  expectedUserId: z.uuid(),
});

export const progressPatchSchema = z
  .strictObject({
    completed: z.boolean().optional(),

    bookmarked: z.boolean().optional(),

    needsRevision: z.boolean().optional(),

    notes: notesSchema.optional(),

    completedAt: timestampSchema.optional(),

    lastRevisedAt: timestampSchema.optional(),
  })
  .refine(
    (patch) => Object.values(patch).some((value) => value !== undefined),
    "At least one progress field is required.",
  );

export const progressEntrySchema = z.strictObject({
  completed: z.boolean(),
  bookmarked: z.boolean(),
  needsRevision: z.boolean(),
  notes: notesSchema,
  completedAt: timestampSchema,
  lastRevisedAt: timestampSchema,
});

export const saveProgressSchema = z.strictObject({
  expectedUserId: z.uuid(),

  problemId: problemIdSchema,

  patch: progressPatchSchema,
  expectedCloud: progressEntrySchema.nullable().optional(),
});

export type ProgressSessionInput = z.infer<typeof progressSessionSchema>;

export type SaveProgressInput = z.infer<typeof saveProgressSchema>;
export const saveProgressMutationSchema = saveProgressSchema.extend({
  operationId: z.uuid(),
});

export const resetProgressMutationSchema = progressSessionSchema.extend({
  operationId: z.uuid(),
});
