export const MAX_NOTE_TITLE = 100;
export const MAX_NOTE_TEXT = 20_000;
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_BOARD_STROKES = 600;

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
  strokes: BoardStroke[];
  attachments: NoteAttachment[];
}

export interface PersonalNote extends NoteDraft {
  owner: string;
  revision: number;
  updatedAt: number;
}

export interface NoteSummary {
  id: string;
  kind: NoteDraft["kind"];
  title: string;
  preview: string;
  searchText: string;
  hasBoard: boolean;
  attachmentCount: number;
  updatedAt: number;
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
  return {
    id: note.id,
    kind: note.kind,
    title: note.title,
    preview: note.text.trim().replace(/\s+/g, " ").slice(0, 200),
    searchText: [note.text, ...note.attachments.map(({ name }) => name)].join(" "),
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

export async function listPersonalNotes(owner: string) {
  const notes: PersonalNote[] = await readNotes((store) => store.index("owner").getAll(owner));
  return notes.map(summarizeNote).sort((a, b) => b.updatedAt - a.updatedAt);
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

export async function savePersonalNote(owner: string, draft: NoteDraft, revision: number | null) {
  const note: PersonalNote = {
    ...draft,
    title: draft.title.trim() || (draft.kind === "board" ? "Untitled board" : "Untitled note"),
    owner,
    revision: (revision ?? 0) + 1,
    updatedAt: Date.now(),
  };
  await writeNote(owner, note.id, revision, (store) => store.put(note));
  return summarizeNote(note);
}

export function deletePersonalNote(owner: string, id: string, revision: number) {
  return writeNote(owner, id, revision, (store) => store.delete([owner, id]));
}
