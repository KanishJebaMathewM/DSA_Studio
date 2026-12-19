import { describe, expect, it } from "vitest";
import { publishSheetSchema, saveSheetSchema, shareTokenSchema, sheetAlias } from "@/lib/sheets";

describe("sheet validation", () => {
  it("normalizes draft fields and validates catalog identifiers", () => {
    expect(
      saveSheetSchema.parse({
        title: " Sorting ",
        description: " Notes ",
        problemIds: ["gfg-bfs", "gfg-bfs"],
      }),
    ).toMatchObject({ title: "Sorting", description: "Notes", problemIds: ["gfg-bfs"] });
    expect(
      saveSheetSchema.safeParse({ title: "Sheet", description: "", problemIds: ["missing"] })
        .success,
    ).toBe(false);
    expect(
      saveSheetSchema.safeParse({
        title: "Sheet",
        description: "",
        problemIds: [],
        id: "10000000-0000-4000-8000-000000000101",
      }).success,
    ).toBe(false);
  });

  it("supports custom names with a high-entropy suffix and rejects hash-style links", () => {
    expect(sheetAlias(" Trees & Graphs ")).toBe("trees-graphs");
    expect(shareTokenSchema.safeParse("trees-graphs-" + "ab".repeat(24)).success).toBe(true);
    expect(shareTokenSchema.safeParse("a".repeat(64)).success).toBe(false);
    expect(
      publishSheetSchema.safeParse({
        id: "10000000-0000-4000-8000-000000000101",
        updatedAt: "2026-12-08T12:00:00.123456+00:00",
        alias: "week-1",
      }).success,
    ).toBe(true);
  });
});
