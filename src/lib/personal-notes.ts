export const MAX_NOTE_TITLE = 100;
export const MAX_NOTE_TEXT = 20_000;
export const MAX_NOTE_TAGS = 10;
export const MAX_NOTE_TAG_LENGTH = 32;
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_BOARD_STROKES = 600;
export const MAX_STROKE_POINTS = 2048;

export type InkColor = "ink" | "accent" | "green" | "amber";
export type BoardTool = InkColor | "eraser";
export type BoardPoint = [x: number, y: number];

export interface BoardStroke {
  tool: BoardTool;
  width: number;
  points: BoardPoint[];
}

export interface NoteAttachment {
  id: string;
  name: string;
  blob: Blob;
}

export interface NoteDraft {
  id: string;
  kind: "note" | "board";
  title: string;
  text: string;
  tags?: string[];
  strokes: BoardStroke[];
  attachments: NoteAttachment[];
}

export interface PersonalNote extends NoteDraft {
  tags: string[];
  owner: string;
  revision: number;
  updatedAt: number;
}

export interface NoteSummary {
  id: string;
  kind: NoteDraft["kind"];
  title: string;
  tags: string[];
  preview: string;
  searchText: string;
  hasBoard: boolean;
  attachmentCount: number;
  updatedAt: number;
}

export function normalizeNoteTag(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").slice(0, MAX_NOTE_TAG_LENGTH);
}

export function normalizeNoteTags(tags: readonly string[] | undefined): string[] {
  if (!tags?.length) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== "string") continue;
    const tag = normalizeNoteTag(raw);
    if (!tag) continue;
    const key = tag.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
    if (result.length >= MAX_NOTE_TAGS) break;
  }
  return result;
}

export function parseNoteTagInput(raw: string): string[] {
  return raw
    .split(",")
    .map((part) => normalizeNoteTag(part))
    .filter(Boolean);
}

export function noteTagsEqual(a: readonly string[] | undefined, b: readonly string[] | undefined) {
  const left = normalizeNoteTags(a);
  const right = normalizeNoteTags(b);
  if (left.length !== right.length) return false;
  return left.every((tag, index) => tag === right[index]);
}

export function listAvailableNoteTags(notes: readonly NoteSummary[]): string[] {
  const byKey = new Map<string, string>();
  for (const note of notes) {
    for (const tag of normalizeNoteTags(note.tags)) {
      const key = tag.toLocaleLowerCase();
      if (!byKey.has(key)) byKey.set(key, tag);
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.localeCompare(b));
}

export function filterPersonalNotes(
  notes: readonly NoteSummary[],
  query: string,
  activeTags: readonly string[],
): NoteSummary[] {
  const term = query.trim().toLocaleLowerCase();
  const required = activeTags
    .map((tag) => normalizeNoteTag(tag).toLocaleLowerCase())
    .filter(Boolean);
  return notes.filter((note) => {
    if (required.length > 0) {
      const noteKeys = new Set(normalizeNoteTags(note.tags).map((tag) => tag.toLocaleLowerCase()));
      if (!required.every((tag) => noteKeys.has(tag))) return false;
    }
    if (!term) return true;
    return (note.title + " " + note.searchText).toLocaleLowerCase().includes(term);
  });
}

const STORE = "notes";

function openNotes(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("dsa-studio-personal-notes", 1);
    request.onupgradeneeded = () => {
      const notes = request.result.createObjectStore(STORE, { keyPath: ["owner", "id"] });
      notes.createIndex("owner", "owner");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function summarizeNote(note: PersonalNote): NoteSummary {
  const tags = normalizeNoteTags(note.tags);
  return {
    id: note.id,
    kind: note.kind,
    title: note.title,
    tags,
    preview: note.text.trim().replace(/\s+/g, " ").slice(0, 200),
    searchText: [note.text, ...tags, ...note.attachments.map(({ name }) => name)].join(" "),
    hasBoard: note.strokes.length > 0,
    attachmentCount: note.attachments.length,
    updatedAt: note.updatedAt,
  };
}

async function readNotes<T>(read: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openNotes();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = read(db.transaction(STORE).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function readPersonalNotes(owner: string): Promise<PersonalNote[]> {
  const notes: PersonalNote[] = await readNotes((store) => store.index("owner").getAll(owner));
  return notes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function visitPersonalNotes(
  owner: string,
  visit: (note: PersonalNote) => void,
): Promise<void> {
  const db = await openNotes();
  try {
    await new Promise<void>((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).index("owner").openCursor(owner);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        try {
          visit(cursor.value as PersonalNote);
          cursor.continue();
        } catch (error) {
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}

export async function listPersonalNotes(owner: string) {
  return (await readPersonalNotes(owner)).map(summarizeNote);
}

export function getPersonalNote(owner: string, id: string): Promise<PersonalNote | undefined> {
  return readNotes((store) => store.get([owner, id]));
}

export class NoteConflictError extends Error {
  constructor() {
    super("This item changed in another tab. Reopen it to see the latest saved version.");
  }
}

async function writeNote(
  owner: string,
  id: string,
  revision: number | null,
  write: (store: IDBObjectStore) => void,
) {
  const db = await openNotes();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const request = store.get([owner, id]);
      let conflict = false;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(conflict ? new NoteConflictError() : tx.error);
      request.onsuccess = () => {
        const current: PersonalNote | undefined = request.result;
        if ((current?.revision ?? null) !== revision) {
          conflict = true;
          tx.abort();
          return;
        }
        write(store);
      };
    });
  } finally {
    db.close();
  }
}

function storedNote(owner: string, draft: NoteDraft, revision: number): PersonalNote {
  return {
    ...draft,
    title: draft.title.trim() || (draft.kind === "board" ? "Untitled board" : "Untitled note"),
    tags: normalizeNoteTags(draft.tags),
    owner,
    revision,
    updatedAt: Date.now(),
  };
}

export async function savePersonalNote(owner: string, draft: NoteDraft, revision: number | null) {
  const note = storedNote(owner, draft, (revision ?? 0) + 1);
  await writeNote(owner, note.id, revision, (store) => store.put(note));
  return summarizeNote(note);
}

export async function restorePersonalNoteCopies(owner: string, drafts: readonly NoteDraft[]) {
  const copies = drafts.map((draft) => storedNote(owner, { ...draft, id: crypto.randomUUID() }, 1));
  const db = await openNotes();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite");
      const store = transaction.objectStore(STORE);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Could not restore notes."));

      // add() preserves existing entries even in the event of an ID collision.
      try {
        for (const note of copies) store.add(note);
      } catch (error) {
        transaction.abort();
        reject(error);
      }
    });
  } finally {
    db.close();
  }
  return copies.map(summarizeNote);
}

export function deletePersonalNote(owner: string, id: string, revision: number) {
  return writeNote(owner, id, revision, (store) => store.delete([owner, id]));
}
