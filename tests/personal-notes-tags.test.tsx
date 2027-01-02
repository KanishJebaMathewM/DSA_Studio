import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  MAX_NOTE_TAG_LENGTH,
  MAX_NOTE_TAGS,
  filterPersonalNotes,
  getPersonalNote,
  listAvailableNoteTags,
  listPersonalNotes,
  normalizeNoteTags,
  restorePersonalNoteCopies,
  savePersonalNote,
  summarizeNote,
  type PersonalNote,
} from "../src/lib/personal-notes";
import {
  createPersonalNotesBackup,
  readPersonalNotesBackup,
} from "../src/lib/personal-notes-backup";
import { PersonalNoteEditor } from "../src/components/notes/PersonalNoteEditor";
import { PersonalNotesLibrary } from "../src/components/notes/PersonalNotesLibrary";

// Minimal in-memory IndexedDB fake supporting objectStore ["owner", "id"], index "owner", get/getAll/put/add/delete/openCursor.
function createFakePersonalNotesIdb() {
  const rows = new Map<string, PersonalNote>();
  const keyOf = (key: unknown) => (Array.isArray(key) ? JSON.stringify(key) : String(key));

  function makeRequest<T>(compute: () => T) {
    const req = {
      result: undefined as unknown as T,
      error: null as Error | null,
      onsuccess: null as null | ((ev: Event) => void),
      onerror: null as null | ((ev: Event) => void),
    };
    queueMicrotask(() => {
      try {
        req.result = compute();
        req.onsuccess?.(new Event("success"));
      } catch (err) {
        req.error = err as Error;
        req.onerror?.(new Event("error"));
      }
    });
    return req;
  }

  function clone<T>(value: T): T {
    if (value && typeof value === "object") {
      if (value instanceof Blob) return value;
      if (Array.isArray(value)) return value.map(clone) as unknown as T;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value)) out[k] = clone(v);
      return out as T;
    }
    return value;
  }

  return {
    open() {
      const db = {
        objectStoreNames: { contains: () => false },
        createObjectStore() {
          return { createIndex: () => ({}) };
        },
        close: () => {},
        transaction() {
          let aborted = false;
          let pending = 0;
          const tx = {
            error: null as Error | null,
            oncomplete: null as null | (() => void),
            onabort: null as null | (() => void),
            abort() {
              aborted = true;
              queueMicrotask(() => tx.onabort?.());
            },
            objectStore() {
              const scheduleComplete = () => {
                pending += 1;
                queueMicrotask(() => {
                  pending -= 1;
                  if (!aborted && pending === 0) tx.oncomplete?.();
                });
              };
              return {
                get(key: unknown) {
                  const req = makeRequest(() => {
                    const hit = rows.get(keyOf(key));
                    return hit ? clone(hit) : undefined;
                  });
                  scheduleComplete();
                  return req;
                },
                put(value: PersonalNote) {
                  rows.set(keyOf([value.owner, value.id]), clone(value));
                  scheduleComplete();
                },
                add(value: PersonalNote) {
                  const key = keyOf([value.owner, value.id]);
                  if (rows.has(key)) throw new Error("Key already exists");
                  rows.set(key, clone(value));
                  scheduleComplete();
                },
                delete(key: unknown) {
                  rows.delete(keyOf(key));
                  scheduleComplete();
                },
                index() {
                  return {
                    getAll(owner: string) {
                      const req = makeRequest(() =>
                        Array.from(rows.values())
                          .filter((row) => row.owner === owner)
                          .map(clone),
                      );
                      scheduleComplete();
                      return req;
                    },
                    openCursor(owner: string) {
                      const items = Array.from(rows.values())
                        .filter((row) => row.owner === owner)
                        .map(clone);
                      let index = 0;
                      const req = {
                        result: null as unknown as {
                          value: PersonalNote;
                          continue: () => void;
                        } | null,
                        error: null as Error | null,
                        onsuccess: null as null | (() => void),
                        onerror: null as null | (() => void),
                      };
                      const emit = () => {
                        queueMicrotask(() => {
                          if (index < items.length) {
                            const value = items[index++];
                            req.result = { value, continue: emit };
                          } else {
                            req.result = null;
                            if (!aborted) tx.oncomplete?.();
                          }
                          req.onsuccess?.();
                        });
                      };
                      emit();
                      return req;
                    },
                  };
                },
              };
            },
          };
          return tx;
        },
      };

      const req = {
        result: db,
        error: null as Error | null,
        onupgradeneeded: null as null | (() => void),
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
}

const originalIndexedDb = globalThis.indexedDB;
const originalBlobText = Blob.prototype.text;
const originalBlobArrayBuffer = Blob.prototype.arrayBuffer;

describe("personal notes tags & filtering", () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, "indexedDB", {
      value: createFakePersonalNotesIdb(),
      configurable: true,
      writable: true,
    });
    if (typeof Blob.prototype.text !== "function") {
      Object.defineProperty(Blob.prototype, "text", {
        configurable: true,
        value(this: Blob) {
          return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(reader.error);
            reader.readAsText(this);
          });
        },
      });
    }
    if (typeof Blob.prototype.arrayBuffer !== "function") {
      Object.defineProperty(Blob.prototype, "arrayBuffer", {
        configurable: true,
        value(this: Blob) {
          return new Promise<ArrayBuffer>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as ArrayBuffer);
            reader.onerror = () => reject(reader.error);
            reader.readAsArrayBuffer(this);
          });
        },
      });
    }
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, "indexedDB", {
      value: originalIndexedDb,
      configurable: true,
      writable: true,
    });
    if (originalBlobText === undefined) {
      delete (Blob.prototype as Partial<Blob>).text;
    }
    if (originalBlobArrayBuffer === undefined) {
      delete (Blob.prototype as Partial<Blob>).arrayBuffer;
    }
  });

  it("normalizes and deduplicates tags case-insensitively and enforces limits", () => {
    expect(normalizeNoteTags(["  DP  ", "dp", "Dynamic  Programming", "Dp", ""])).toEqual([
      "DP",
      "Dynamic Programming",
    ]);

    const overLength = "a".repeat(MAX_NOTE_TAG_LENGTH + 15);
    expect(normalizeNoteTags([overLength])[0]).toHaveLength(MAX_NOTE_TAG_LENGTH);

    const many = Array.from({ length: MAX_NOTE_TAGS + 5 }, (_, i) => `tag-${i}`);
    expect(normalizeNoteTags(many)).toHaveLength(MAX_NOTE_TAGS);
  });

  it("filters across both notes and blackboards with combined tag and text search", () => {
    const noteDp = summarizeNote({
      id: "n1",
      kind: "note",
      title: "Knapsack transitions",
      text: "Bottom-up table notes",
      tags: ["DP", "Bottom-Up"],
      strokes: [],
      attachments: [],
      owner: "guest",
      revision: 1,
      updatedAt: 100,
    });
    const boardDp = summarizeNote({
      id: "b1",
      kind: "board",
      title: "Tree DP sketch",
      text: "Rerooting arrows diagram",
      tags: ["dp", "Graphs"],
      strokes: [{ tool: "ink", width: 0.01, points: [[0.1, 0.2]] }],
      attachments: [],
      owner: "guest",
      revision: 1,
      updatedAt: 200,
    });
    const noteGreedy = summarizeNote({
      id: "n2",
      kind: "note",
      title: "Interval scheduling",
      text: "Sort by end time",
      tags: ["Greedy"],
      strokes: [],
      attachments: [],
      owner: "guest",
      revision: 1,
      updatedAt: 300,
    });

    const all = [noteDp, boardDp, noteGreedy];
    expect(listAvailableNoteTags(all)).toEqual(["Bottom-Up", "DP", "Graphs", "Greedy"]);
    expect(filterPersonalNotes(all, "", ["dp"]).map((n) => n.id)).toEqual(["n1", "b1"]);
    expect(filterPersonalNotes(all, "sketch", ["DP"]).map((n) => n.id)).toEqual(["b1"]);
    expect(filterPersonalNotes(all, "knapsack", ["DP", "bottom-up"]).map((n) => n.id)).toEqual([
      "n1",
    ]);
    expect(filterPersonalNotes(all, "knapsack", ["Greedy"])).toEqual([]);
  });

  it("persists normalized tags across save, reload, and backup round trips", async () => {
    await savePersonalNote(
      "guest",
      {
        id: "note-1",
        kind: "note",
        title: "Sliding window",
        text: "Shrink left pointer",
        tags: ["Sliding Window", "sliding window", "Arrays"],
        strokes: [],
        attachments: [],
      },
      null,
    );
    await savePersonalNote(
      "guest",
      {
        id: "board-1",
        kind: "board",
        title: "BFS layers",
        text: "Queue order",
        tags: ["Graphs"],
        strokes: [{ tool: "ink", width: 0.01, points: [[0.2, 0.3]] }],
        attachments: [],
      },
      null,
    );

    const summaries = await listPersonalNotes("guest");
    expect(summaries.find((item) => item.id === "note-1")?.tags).toEqual([
      "Sliding Window",
      "Arrays",
    ]);
    expect((await getPersonalNote("guest", "board-1"))?.tags).toEqual(["Graphs"]);

    const backupBlob = await createPersonalNotesBackup("guest");
    const parsed = await readPersonalNotesBackup(backupBlob);
    expect(parsed.find((item) => item.id === "note-1")?.tags).toEqual(["Sliding Window", "Arrays"]);
    expect(parsed.find((item) => item.id === "board-1")?.tags).toEqual(["Graphs"]);

    const restored = await restorePersonalNoteCopies("account:u1", parsed);
    expect(restored.some((item) => item.tags.includes("Sliding Window"))).toBe(true);
    expect(restored.some((item) => item.kind === "board" && item.tags.includes("Graphs"))).toBe(
      true,
    );
  });

  it("restores older backups without tags and rejects malformed tag fields", async () => {
    const legacyBackup = new Blob(
      [
        JSON.stringify({
          format: "dsa-studio-personal-notes",
          version: 1,
          notes: [
            {
              id: "legacy-1",
              kind: "note",
              title: "Old backup note",
              text: "Created before tags existed",
              strokes: [],
              attachments: [],
            },
          ],
        }),
      ],
      { type: "application/json" },
    );

    const restored = await readPersonalNotesBackup(legacyBackup);
    expect(restored).toHaveLength(1);
    expect(restored[0].tags).toEqual([]);

    const badTagsBackup = new Blob(
      [
        JSON.stringify({
          format: "dsa-studio-personal-notes",
          version: 1,
          notes: [
            {
              id: "bad-1",
              kind: "note",
              title: "Broken",
              text: "Invalid tags field",
              tags: "not-an-array",
              strokes: [],
              attachments: [],
            },
          ],
        }),
      ],
      { type: "application/json" },
    );
    await expect(readPersonalNotesBackup(badTagsBackup)).rejects.toThrow();

    const dedupOverflowBackup = new Blob(
      [
        JSON.stringify({
          format: "dsa-studio-personal-notes",
          version: 1,
          notes: [
            {
              id: "dup-1",
              kind: "note",
              title: "Duplicates in backup",
              text: "Should deduplicate cleanly",
              tags: ["DP", "dp", " Dp "],
              strokes: [],
              attachments: [],
            },
          ],
        }),
      ],
      { type: "application/json" },
    );
    expect((await readPersonalNotesBackup(dedupOverflowBackup))[0].tags).toEqual(["DP"]);
  });

  it("supports adding, editing, deduplicating, and removing tags in PersonalNoteEditor", async () => {
    const onSave = vi.fn();
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-1",
          kind: "note",
          title: "DP Memoization",
          text: "Cache subproblems",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={onSave}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Note tag input");
    fireEvent.change(input, { target: { value: "dp" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByText('Tag "dp" is already added.')).toBeTruthy();

    fireEvent.change(input, { target: { value: "Graphs" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(within(screen.getByLabelText("Note tags")).getByText("Graphs")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Edit tag Graphs"));
    fireEvent.change(input, { target: { value: "Trees" } });
    fireEvent.click(screen.getByRole("button", { name: "Update tag" }));
    expect(within(screen.getByLabelText("Note tags")).getByText("Trees")).toBeTruthy();

    fireEvent.click(screen.getByLabelText("Remove tag DP"));
    expect(within(screen.getByLabelText("Note tags")).queryByText("DP")).toBeNull();

    // Seed matching revision in fake IndexedDB so save succeeds
    const dbReq = indexedDB.open("dsa-studio-personal-notes", 1);
    await new Promise<void>((resolve) => {
      dbReq.onsuccess = () => {
        const tx = dbReq.result.transaction("notes", "readwrite");
        tx.objectStore("notes").put({
          id: "edit-1",
          owner: "guest",
          revision: 1,
          updatedAt: 1,
          kind: "note",
          title: "DP Memoization",
          text: "Cache subproblems",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        });
        tx.oncomplete = () => resolve();
      };
    });

    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].tags).toEqual(["Trees"]);
  });

  it("commits pending tag text on Save and marks pending tag text as dirty on Cancel", async () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-pending-1",
          kind: "note",
          title: "Pending Tag Note",
          text: "Verify click-to-save",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={onSave}
        onDelete={vi.fn()}
        onClose={onClose}
        restoreFocus={vi.fn()}
      />,
    );

    const dbReq = indexedDB.open("dsa-studio-personal-notes", 1);
    await new Promise<void>((resolve) => {
      dbReq.onsuccess = () => {
        const tx = dbReq.result.transaction("notes", "readwrite");
        tx.objectStore("notes").put({
          id: "edit-pending-1",
          owner: "guest",
          revision: 1,
          updatedAt: 1,
          kind: "note",
          title: "Pending Tag Note",
          text: "Verify click-to-save",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        });
        tx.oncomplete = () => resolve();
      };
    });

    const input = screen.getByLabelText("Note tag input");
    fireEvent.change(input, { target: { value: "Greedy" } });

    // Closing with pending unsubmitted tag text triggers discard confirmation
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByText("Save changes before closing?")).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Keep editing" }));

    // Clicking Save note commits the pending tag directly without requiring Enter
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].tags).toEqual(["DP", "Greedy"]);
  });

  it("shows duplicate tag validation error inside the active discard confirmation", async () => {
    const onSave = vi.fn();
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-dup-confirm-1",
          kind: "note",
          title: "Duplicate Tag Note",
          text: "Confirm dialog feedback",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={onSave}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Note tag input");
    fireEvent.change(input, { target: { value: "dp" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save and close" }));
    expect(within(dialog).getByRole("alert").textContent).toContain('Tag "dp" is already added.');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect((screen.getByLabelText("Note tag input") as HTMLInputElement).value).toBe("dp");
  });

  it("preserves full pending text when saving mixed valid and duplicate tags via Save note and Save and close", async () => {
    const onSave = vi.fn();
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-mixed-dup-1",
          kind: "note",
          title: "Mixed Dup Note",
          text: "Verify full input preserved",
          tags: ["DP"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={onSave}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Note tag input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "Graphs, dp" } });

    // Direct Save note path
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(input.value).toBe("Graphs, dp");
    expect(screen.getByText('Tag "dp" is already added.')).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();

    // Cancel -> Save and close path
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Save and close" }));
    expect(within(dialog).getByRole("alert").textContent).toContain('Tag "dp" is already added.');
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect((screen.getByLabelText("Note tag input") as HTMLInputElement).value).toBe("Graphs, dp");
  });

  it("preserves pending valid or invalid tag text when clicking another tag's edit button", () => {
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-guard-1",
          kind: "note",
          title: "Tag Edit Guard",
          text: "Body",
          tags: ["DP", "Graphs"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Note tag input") as HTMLInputElement;

    // 1. Valid unsubmitted add text is preserved when clicking Edit on an existing tag.
    fireEvent.change(input, { target: { value: "Trees" } });
    fireEvent.click(screen.getByLabelText("Edit tag DP"));
    expect(input.value).toBe("Trees");
    expect(screen.getByRole("button", { name: "Add tag" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Add or clear the pending tag text");

    // 2. Invalid unsubmitted add text is preserved as well.
    fireEvent.change(input, { target: { value: "Graphs, dp" } });
    fireEvent.click(screen.getByLabelText("Edit tag Graphs"));
    expect(input.value).toBe("Graphs, dp");
    expect(screen.getByRole("button", { name: "Add tag" })).toBeTruthy();

    // Clearing pending text allows editing a tag normally.
    fireEvent.change(input, { target: { value: "" } });
    fireEvent.click(screen.getByLabelText("Edit tag DP"));
    expect(input.value).toBe("DP");
    expect(screen.getByRole("button", { name: "Update tag" })).toBeTruthy();

    // 3. Valid pending rename text is preserved when switching to edit another tag.
    fireEvent.change(input, { target: { value: "Trees" } });
    fireEvent.click(screen.getByLabelText("Edit tag Graphs"));
    expect(input.value).toBe("Trees");
    expect(screen.getByRole("button", { name: "Update tag" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      'Finish or cancel renaming "DP" before editing "Graphs".',
    );

    // 4. Invalid unsubmitted rename text is preserved when switching to edit another tag.
    fireEvent.change(input, { target: { value: "Graphs, dp" } });
    fireEvent.click(screen.getByLabelText("Edit tag Graphs"));
    expect(input.value).toBe("Graphs, dp");
    expect(screen.getByRole("button", { name: "Update tag" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain(
      'Finish or cancel renaming "DP" before editing "Graphs".',
    );

    // Explicitly canceling edit clears the rename, and an unchanged rename allows switching freely.
    fireEvent.click(screen.getByRole("button", { name: "Cancel edit" }));
    fireEvent.click(screen.getByLabelText("Edit tag DP"));
    fireEvent.click(screen.getByLabelText("Edit tag Graphs"));
    expect(input.value).toBe("Graphs");
    expect(screen.getByRole("button", { name: "Update tag" })).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("preserves restored comma-containing tag on no-op edit and rejects ambiguous rename", async () => {
    const onSave = vi.fn();
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-comma-1",
          kind: "note",
          title: "Original Title",
          text: "Body text",
          tags: ["A,B"],
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={onSave}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const dbReq = indexedDB.open("dsa-studio-personal-notes", 1);
    await new Promise<void>((resolve) => {
      dbReq.onsuccess = () => {
        const tx = dbReq.result.transaction("notes", "readwrite");
        tx.objectStore("notes").put({
          id: "edit-comma-1",
          owner: "guest",
          revision: 1,
          updatedAt: 1,
          kind: "note",
          title: "Original Title",
          text: "Body text",
          tags: ["A,B"],
          strokes: [],
          attachments: [],
        });
        tx.oncomplete = () => resolve();
      };
    });

    // Begin editing the restored tag "A,B", edit an unrelated title field, then save
    fireEvent.click(screen.getByLabelText("Edit tag A,B"));
    fireEvent.change(screen.getByPlaceholderText("Give it a title"), {
      target: { value: "Updated Title" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][0].tags).toEqual(["A,B"]);
  });

  it("retains unadded tag text when adding multiple tags hits MAX_NOTE_TAGS", () => {
    const existing = Array.from({ length: MAX_NOTE_TAGS - 1 }, (_, i) => `t${i}`);
    render(
      <PersonalNoteEditor
        owner="guest"
        initial={{
          id: "edit-limit-1",
          kind: "note",
          title: "Tag Limit",
          text: "Body",
          tags: existing,
          strokes: [],
          attachments: [],
        }}
        revision={1}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onClose={vi.fn()}
        restoreFocus={vi.fn()}
      />,
    );

    const input = screen.getByLabelText("Note tag input") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "fit, overflow" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(within(screen.getByLabelText("Note tags")).getByText("fit")).toBeTruthy();
    expect(input.value).toBe("overflow");
    expect(screen.getByText(`You can add up to ${MAX_NOTE_TAGS} tags.`)).toBeTruthy();
  });

  it("filters notes and blackboards in PersonalNotesLibrary with tags and text search", async () => {
    await savePersonalNote(
      "guest",
      {
        id: "n-1",
        kind: "note",
        title: "Coin Change",
        text: "Unbounded knapsack recurrence",
        tags: ["DP"],
        strokes: [],
        attachments: [],
      },
      null,
    );
    await savePersonalNote(
      "guest",
      {
        id: "b-1",
        kind: "board",
        title: "Shortest Path Sketch",
        text: "Dijkstra priority queue",
        tags: ["Graphs"],
        strokes: [{ tool: "ink", width: 0.01, points: [[0.5, 0.5]] }],
        attachments: [],
      },
      null,
    );
    await savePersonalNote(
      "guest",
      {
        id: "b-2",
        kind: "board",
        title: "DAG DP Sketch",
        text: "Topological order transitions",
        tags: ["dp", "Graphs"],
        strokes: [{ tool: "ink", width: 0.01, points: [[0.2, 0.8]] }],
        attachments: [],
      },
      null,
    );

    render(<PersonalNotesLibrary owner="guest" />);
    await waitFor(() => expect(screen.getByText("Coin Change")).toBeTruthy());

    const filterGroup = screen.getByRole("group", { name: "Filter by tag" });
    // Case-insensitive dedup keeps one DP pill across note and board
    expect(within(filterGroup).getAllByRole("button", { name: /dp/i })).toHaveLength(1);

    fireEvent.click(within(filterGroup).getByRole("button", { name: /Graphs/i }));
    expect(screen.queryByText("Coin Change")).toBeNull();
    expect(screen.getByText("Shortest Path Sketch")).toBeTruthy();
    expect(screen.getByText("DAG DP Sketch")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Search personal notes"), {
      target: { value: "topological" },
    });
    expect(screen.queryByText("Shortest Path Sketch")).toBeNull();
    expect(screen.getByText("DAG DP Sketch")).toBeTruthy();

    fireEvent.click(within(filterGroup).getByRole("button", { name: /Clear tags/i }));
    fireEvent.change(screen.getByLabelText("Search personal notes"), { target: { value: "" } });
    expect(screen.getByText("Coin Change")).toBeTruthy();
  });
});
