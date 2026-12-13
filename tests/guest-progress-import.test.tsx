import { describe, expect, it } from "vitest";
import { defaultEntry } from "../src/lib/progress-store";
import { buildGuestImport, parseGuestProgress } from "../src/lib/progress/guest-migration";

describe("guest progress import", () => {
  it("handles missing guest data", () => {
    expect(parseGuestProgress(null)).toEqual({});
  });

  it("handles malformed JSON", () => {
    expect(parseGuestProgress("{invalid")).toEqual({});
  });

  it("ignores empty progress records", () => {
    const raw = JSON.stringify({
      "two-sum": defaultEntry(),
    });

    expect(parseGuestProgress(raw)).toEqual({});
  });

  it("retains meaningful guest progress", () => {
    const entry = {
      ...defaultEntry(),
      completed: true,
      bookmarked: true,
      needsRevision: true,
      notes: "Practice again",
    };

    expect(parseGuestProgress(JSON.stringify({ "two-sum": entry }))).toEqual({ "two-sum": entry });
  });

  it("imports missing records without overwriting cloud progress", () => {
    const guest = {
      "two-sum": {
        ...defaultEntry(),
        notes: "Guest note",
      },
      "binary-search": {
        ...defaultEntry(),
        completed: true,
      },
    };

    const cloud = {
      "two-sum": {
        ...defaultEntry(),
        notes: "Cloud note",
      },
    };

    expect(buildGuestImport(guest, cloud)).toEqual([
      {
        problemId: "binary-search",
        patch: guest["binary-search"],
      },
    ]);

    expect(cloud["two-sum"].notes).toBe("Cloud note");
    expect(guest["two-sum"].notes).toBe("Guest note");
  });

  it("does not reimport existing records", () => {
    const progress = {
      "two-sum": {
        ...defaultEntry(),
        completed: true,
      },
    };

    expect(buildGuestImport(progress, progress)).toEqual([]);
  });
});
