import { z } from "zod";

const problemIdSchema = z
  .string()
  .refine((value) => value.trim().length > 0 && !value.includes("\0"), "Invalid problem ID.");

const timestampSchema = z.iso.datetime({ offset: true }).nullable();

const notesSchema = z
  .string()
  .refine((value) => !value.includes("\0"), "Notes contain an invalid character.");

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

export const saveProgressSchema = z.strictObject({
  expectedUserId: z.uuid(),

  problemId: problemIdSchema,

  patch: progressPatchSchema,
});

export type ProgressSessionInput = z.infer<typeof progressSessionSchema>;

export type SaveProgressInput = z.infer<typeof saveProgressSchema>;
export const saveProgressMutationSchema = saveProgressSchema.extend({
  operationId: z.uuid(),
});

export const resetProgressMutationSchema = progressSessionSchema.extend({
  operationId: z.uuid(),
});
