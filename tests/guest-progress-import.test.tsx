import {
  progressEntriesEqual as preciseEntriesEqual,
  resolveGuestConflict as resolvePreciseConflict,
} from "../src/lib/progress/guest-conflicts";

import { describe, expect, it } from "vitest";
import { defaultEntry } from "../src/lib/progress-store";
import { planGuestImport, parseGuestProgress } from "../src/lib/progress/guest-migration";

const USER_ID = "00000000-0000-4000-8000-000000000064";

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

    expect(planGuestImport(guest, cloud, USER_ID).entries).toEqual([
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

    expect(planGuestImport(progress, progress, USER_ID).entries).toEqual([]);
  });
});

describe("guest import cloud validation", () => {
  it.each(["invalid\u0000note", "\uD800", "\uDC00"])(
    "excludes invalid notes without blocking valid records",
    (notes) => {
      const guest = {
        "invalid-record": {
          ...defaultEntry(),
          notes,
        },
        "binary-search": {
          ...defaultEntry(),
          completed: true,
        },
      };

      const original = JSON.stringify(guest);
      const result = planGuestImport(guest, {}, USER_ID);

      expect(result.excluded).toEqual(["invalid-record"]);
      expect(result.entries).toEqual([
        {
          problemId: "binary-search",
          patch: guest["binary-search"],
        },
      ]);
      expect(JSON.stringify(guest)).toBe(original);
    },
  );

  it("accepts valid Unicode notes", () => {
    const guest = {
      "two-sum": {
        ...defaultEntry(),
        notes: "Practice \uD83D\uDE00 \u4F60\u597D",
      },
    };

    const result = planGuestImport(guest, {}, USER_ID);

    expect(result.excluded).toEqual([]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].patch.notes).toBe(guest["two-sum"].notes);
  });

  it("excludes invalid timestamps and problem IDs", () => {
    const guest = {
      "invalid-date": {
        ...defaultEntry(),
        completedAt: "not-a-date",
      },
      "invalid\u0000id": {
        ...defaultEntry(),
        completed: true,
      },
      "valid-record": {
        ...defaultEntry(),
        bookmarked: true,
      },
    };

    const result = planGuestImport(guest, {}, USER_ID);

    expect(result.excluded).toEqual(["invalid-date", "invalid\u0000id"]);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].problemId).toBe("valid-record");
  });
});

describe("guest progress conflict resolution", () => {
  it("does not report equivalent timestamp formats as conflicts", () => {
    const guestEntry = {
      ...defaultEntry(),
      completed: true,
      completedAt: "2026-12-13T10:00:00.123Z",
      lastRevisedAt: "2026-12-13T11:00:00.123Z",
    };

    const accountEntry = {
      ...guestEntry,
      completedAt: "2026-12-13T10:00:00.123+00:00",
      lastRevisedAt: "2026-12-13T16:30:00.123+05:30",
    };

    const result = planGuestImport({ "two-sum": guestEntry }, { "two-sum": accountEntry }, USER_ID);

    expect(result.conflicts).toEqual([]);
    expect(result.entries).toEqual([]);
  });

  it.each(["completedAt", "lastRevisedAt"] as const)(
    "detects genuinely different %s timestamps",
    (field) => {
      const guestEntry = {
        ...defaultEntry(),
        completed: true,
        [field]: "2026-12-13T10:00:00.123Z",
      };

      const accountEntry = {
        ...guestEntry,
        [field]: "2026-12-13T10:00:00.124+00:00",
      };

      const result = planGuestImport(
        { "two-sum": guestEntry },
        { "two-sum": accountEntry },
        USER_ID,
      );

      expect(result.conflicts).toHaveLength(1);
    },
  );

  it("distinguishes null timestamps from recorded timestamps", () => {
    const guestEntry = {
      ...defaultEntry(),
      completed: true,
      completedAt: "2026-12-13T10:00:00.123Z",
    };

    const accountEntry = {
      ...guestEntry,
      completedAt: null,
    };

    const result = planGuestImport({ "two-sum": guestEntry }, { "two-sum": accountEntry }, USER_ID);

    expect(result.conflicts).toHaveLength(1);
  });

  const guest = {
    "two-sum": {
      ...defaultEntry(),
      completed: true,
      notes: "Guest note",
    },
  };

  const cloud = {
    "two-sum": {
      ...defaultEntry(),
      bookmarked: true,
      notes: "Account note",
    },
  };

  it("detects conflicts and preserves account progress by default", () => {
    const result = planGuestImport(guest, cloud, USER_ID);

    expect(result.conflicts).toHaveLength(1);
    expect(result.entries).toEqual([]);
    expect(result.existing).toBe(1);
  });

  it("supports explicitly choosing guest progress", () => {
    const result = planGuestImport(guest, cloud, USER_ID, {
      "two-sum": "use-guest",
    });

    expect(result.entries).toEqual([
      {
        problemId: "two-sum",
        patch: guest["two-sum"],
      },
    ]);
  });

  it("merges compatible fields and preserves both notes", () => {
    const result = planGuestImport(guest, cloud, USER_ID, {
      "two-sum": "merge",
    });

    expect(result.entries).toHaveLength(1);
    expect(result.entries[0].patch.completed).toBe(true);
    expect(result.entries[0].patch.bookmarked).toBe(true);
    expect(result.entries[0].patch.notes).toContain("Guest note");
    expect(result.entries[0].patch.notes).toContain("Account note");
  });

  it("does not report identical records as conflicts", () => {
    const result = planGuestImport(guest, guest, USER_ID);

    expect(result.conflicts).toEqual([]);
    expect(result.entries).toEqual([]);
  });

  it("preserves both original data sources", () => {
    const beforeGuest = JSON.stringify(guest);
    const beforeCloud = JSON.stringify(cloud);

    planGuestImport(guest, cloud, USER_ID, {
      "two-sum": "merge",
    });

    expect(JSON.stringify(guest)).toBe(beforeGuest);
    expect(JSON.stringify(cloud)).toBe(beforeCloud);
  });
});

describe("fractional timestamp precision", () => {
  const base = {
    completed: true,
    bookmarked: false,
    needsRevision: false,
    notes: "",
    completedAt: "2026-12-13T10:00:00.123Z",
    lastRevisedAt: "2026-12-13T10:00:00.123Z",
  };

  it("recognizes equivalent timestamps across timezone offsets", () => {
    expect(
      preciseEntriesEqual(base, {
        ...base,
        completedAt: "2026-12-13T15:30:00.123000+05:30",
      }),
    ).toBe(true);
  });

  it("distinguishes and correctly orders sub-millisecond timestamps", () => {
    const newer = {
      ...base,
      completedAt: "2026-12-13T10:00:00.123001+00:00",
      lastRevisedAt: "2026-12-13T10:00:00.123001+00:00",
    };

    expect(preciseEntriesEqual(base, newer)).toBe(false);

    const merged = resolvePreciseConflict(newer, base, "merge");

    expect(merged.completedAt).toBe(newer.completedAt);
    expect(merged.lastRevisedAt).toBe(newer.lastRevisedAt);
  });
});

describe("whiteboard guest import conflicts", () => {
  const drawingA = JSON.stringify([
    { tool: "pen", color: "#1d4ed8", size: 3, points: [[100, 200]] },
  ]);

  const drawingB = JSON.stringify([
    { tool: "pen", color: "#ef4444", size: 3, points: [[200, 300]] },
  ]);

  const base = {
    completed: false,
    bookmarked: false,
    needsRevision: false,
    notes: "",
    whiteboard: "",
    completedAt: null,
    lastRevisedAt: null,
  };

  it("detects different guest and account drawings", () => {
    expect(
      preciseEntriesEqual({ ...base, whiteboard: drawingA }, { ...base, whiteboard: drawingB }),
    ).toBe(false);
  });

  it("preserves account drawings by default and during merge", () => {
    const guest = { ...base, whiteboard: drawingA };
    const account = { ...base, whiteboard: drawingB };

    expect(resolvePreciseConflict(guest, account, "keep-account").whiteboard).toBe(drawingB);
    expect(resolvePreciseConflict(guest, account, "merge").whiteboard).toBe(drawingB);
    expect(resolvePreciseConflict(guest, account, "use-guest").whiteboard).toBe(drawingA);
  });

  it("preserves a guest drawing when the account has no drawing", () => {
    expect(
      resolvePreciseConflict({ ...base, whiteboard: drawingA }, base, "merge").whiteboard,
    ).toBe(drawingA);
  });
});
