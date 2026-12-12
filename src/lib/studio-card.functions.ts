import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "./auth/auth.middleware";
import { names, handleFor } from "./studio-card";

const ids = z
  .array(z.object({ site: z.enum(names), handle: z.string().min(1).max(60) }))
  .min(1)
  .max(names.length)
  .refine(
    (rows) =>
      new Set(rows.map((x) => x.site)).size === rows.length &&
      rows.every((x) => handleFor(x.site, x.handle) === x.handle),
  );

export const fetchCardStats = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: z.input<typeof ids>) => ids.parse(input))
  .handler(async ({ data }) => {
    const { importStats } = await import("./studio-card.server");
    return Promise.all(
      data.map(async ({ site, handle }) => {
        try {
          return await importStats(site, handle);
        } catch {
          return null;
        }
      }),
    );
  });
