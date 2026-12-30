import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_STUDY_HISTORY,
  loadStudyHistory,
  parseStudyHistory,
  recordStudyHistoryEntry,
  studyHistoryEntryKey,
  studyHistoryKey,
  summarizeStudySession,
} from "../src/lib/study-session-history";
import { ALL_PLACEMENTS } from "../src/data/problems";
import type { StudySession } from "../src/lib/study-session";

afterEach(() => {
  localStorage.clear();
});

function makeSession(
  id: string,
  mode: StudySession["mode"],
  statuses: Array<"done" | "skipped" | "queued">,
): StudySession {
  const items = statuses.map((status, index) => ({
    problemId: ALL_PLACEMENTS[index].problemId,
    topicSlug: ALL_PLACEMENTS[index].topicSlug,
    kind: (index === 1 ? "revision" : "new") as "new" | "revision",
    status,
  }));
  if (mode === "sheet") {
    return { version: 1, id, mode: "sheet", sheetTitle: "Blind 75", items };
  }
  return { version: 1, id, mode, items };
}

describe("study session history", () => {
  it("persists two completed sessions across reload and avoids duplicates on re-record", () => {
    const first = summarizeStudySession(
      makeSession("sess-1", "mixed", ["done", "done", "skipped"]),
      "completed",
      "2026-12-26T10:00:00.000Z",
    );
    const second = summarizeStudySession(
      makeSession("sess-2", "new", ["done", "skipped"]),
      "completed",
      "2026-12-27T11:30:00.000Z",
    );

    recordStudyHistoryEntry("guest", first);
    recordStudyHistoryEntry("guest", second);
    // Simulate reload where the finished session effect runs again with the same session id.
    recordStudyHistoryEntry("guest", { ...second, finishedAt: "2026-12-27T11:35:00.000Z" });

    const reloaded = loadStudyHistory("guest");
    expect(reloaded).toHaveLength(2);
    expect(reloaded.map((entry) => entry.id)).toEqual(["sess-2", "sess-1"]);
    expect(reloaded[0]).toMatchObject({
      mode: "new",
      outcome: "completed",
      solved: 1,
      reviewed: 0,
      skipped: 1,
      total: 2,
    });
    expect(reloaded[1]).toMatchObject({
      mode: "mixed",
      outcome: "completed",
      solved: 1,
      reviewed: 1,
      skipped: 1,
      total: 3,
    });
  });

  it("distinguishes an interrupted session from a completed session", () => {
    const interrupted = summarizeStudySession(
      makeSession("sess-early", "mixed", ["done", "queued", "queued"]),
      "ended_early",
      "2026-12-27T12:00:00.000Z",
    );
    recordStudyHistoryEntry("guest", interrupted);

    const saved = loadStudyHistory("guest");
    expect(saved).toHaveLength(1);
    expect(saved[0].outcome).toBe("ended_early");
    expect(saved[0].solved).toBe(1);
    expect(saved[0].reviewed).toBe(0);
    expect(saved[0].skipped).toBe(0);
    expect(saved[0].total).toBe(3);
  });

  it("keeps guest and account histories strictly separate when switching accounts", () => {
    const guestEntry = summarizeStudySession(makeSession("guest-1", "new", ["done"]), "completed");
    const accountA = summarizeStudySession(
      makeSession("acct-a-1", "sheet", ["done", "done"]),
      "completed",
    );
    const accountB = summarizeStudySession(
      makeSession("acct-b-1", "revision", ["skipped"]),
      "ended_early",
    );

    recordStudyHistoryEntry("guest", guestEntry);
    recordStudyHistoryEntry("account:user-a", accountA);
    recordStudyHistoryEntry("account:user-b", accountB);

    expect(loadStudyHistory("guest").map((e) => e.id)).toEqual(["guest-1"]);
    expect(loadStudyHistory("account:user-a")).toMatchObject([
      { id: "acct-a-1", mode: "sheet", sheetTitle: "Blind 75" },
    ]);
    expect(loadStudyHistory("account:user-b")).toMatchObject([
      { id: "acct-b-1", mode: "revision", outcome: "ended_early" },
    ]);
  });

  it("enforces bounded history size and recovers from malformed storage", () => {
    expect(parseStudyHistory("not-json")).toEqual([]);
    expect(parseStudyHistory(JSON.stringify({ nope: true }))).toEqual([]);

    for (let i = 0; i < MAX_STUDY_HISTORY + 5; i++) {
      const entry = summarizeStudySession(
        makeSession(`sess-${i}`, "new", ["done"]),
        "completed",
        `2026-12-27T10:${String(i % 60).padStart(2, "0")}:00.000Z`,
      );
      recordStudyHistoryEntry("guest", entry);
    }
    const stored = loadStudyHistory("guest");
    expect(stored).toHaveLength(MAX_STUDY_HISTORY);
    expect(stored[0].id).toBe(`sess-${MAX_STUDY_HISTORY + 4}`);

    localStorage.clear();
    localStorage.setItem(studyHistoryKey("guest"), "{broken");
    expect(loadStudyHistory("guest")).toEqual([]);

    const validEntry = summarizeStudySession(
      makeSession("sess-valid", "new", ["done"]),
      "completed",
      "2026-12-27T13:00:00.000Z",
    );
    recordStudyHistoryEntry("guest", validEntry);
    localStorage.setItem(studyHistoryEntryKey("guest", "sess-corrupt"), "{broken");
    expect(loadStudyHistory("guest").map((e) => e.id)).toEqual(["sess-valid"]);
  });

  it("preserves both entries when two tabs finish different sessions concurrently", () => {
    const entryA = summarizeStudySession(
      makeSession("tab-a-session", "new", ["done", "skipped"]),
      "completed",
      "2026-12-30T14:00:00.000Z",
    );
    const entryB = summarizeStudySession(
      makeSession("tab-b-session", "mixed", ["done", "done"]),
      "completed",
      "2026-12-30T14:00:01.000Z",
    );

    // Seed a shared legacy entry that both tabs initially see.
    const initial = summarizeStudySession(
      makeSession("initial-legacy", "revision", ["done"]),
      "completed",
      "2026-12-30T13:00:00.000Z",
    );
    localStorage.setItem(studyHistoryKey("guest"), JSON.stringify([initial]));

    const originalGetItem = Storage.prototype.getItem;
    let interleaved = false;
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (
      this: Storage,
      key: string,
    ) {
      const value = originalGetItem.call(this, key);
      if (!interleaved && key === studyHistoryKey("guest")) {
        interleaved = true;
        // Simulate Tab B completing and persisting after Tab A has already read the legacy key.
        recordStudyHistoryEntry("guest", entryB);
      }
      return value;
    });

    try {
      recordStudyHistoryEntry("guest", entryA);
    } finally {
      spy.mockRestore();
    }

    const reloaded = loadStudyHistory("guest");
    expect(interleaved).toBe(true);
    expect(reloaded.map((e) => e.id)).toEqual(["tab-b-session", "tab-a-session", "initial-legacy"]);

    // Re-recording an existing legacy entry must not duplicate or overwrite it.
    recordStudyHistoryEntry("guest", {
      ...initial,
      finishedAt: "2026-12-30T15:00:00.000Z",
    });
    expect(loadStudyHistory("guest").map((e) => e.id)).toEqual([
      "tab-b-session",
      "tab-a-session",
      "initial-legacy",
    ]);
  });

  it("uses a bounded stable fallback ID for long legacy sessions without id", () => {
    const legacyItems = ALL_PLACEMENTS.slice(0, 25).map((placement, idx) => ({
      problemId: placement.problemId,
      topicSlug: placement.topicSlug,
      kind: (idx % 2 === 0 ? "new" : "revision") as "new" | "revision",
      status: "done" as const,
    }));
    const legacySession: StudySession = {
      version: 1,
      mode: "sheet",
      sheetTitle: "Long Legacy Sheet With Many Problems",
      items: legacyItems,
    };

    const first = summarizeStudySession(legacySession, "completed", "2026-12-28T10:00:00.000Z");
    const second = summarizeStudySession(legacySession, "completed", "2026-12-28T10:05:00.000Z");

    expect(first.id.length).toBeLessThanOrEqual(128);
    expect(first.id).toBe(second.id);

    recordStudyHistoryEntry("guest", first);
    recordStudyHistoryEntry("guest", second);
    const reloaded = loadStudyHistory("guest");
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].id).toBe(first.id);
    expect(reloaded[0].total).toBe(25);
  });
});
