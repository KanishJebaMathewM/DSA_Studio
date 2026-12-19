import type { ProgressEntry } from "../progress-store";

export type GuestConflictChoice = "keep-account" | "use-guest" | "merge";

export interface GuestProgressConflict {
  problemId: string;
  guest: ProgressEntry;
  account: ProgressEntry;
}

function compareTimestamps(first: string, second: string): number | null {
  const pattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})$/i;

  const a = pattern.exec(first);
  const b = pattern.exec(second);

  if (!a || !b) return null;

  const firstSecond = Date.parse(a[1] + a[3]);
  const secondSecond = Date.parse(b[1] + b[3]);

  if (!Number.isFinite(firstSecond) || !Number.isFinite(secondSecond)) {
    return null;
  }

  if (firstSecond !== secondSecond) {
    return firstSecond < secondSecond ? -1 : 1;
  }

  const firstFraction = a[2] ?? "";
  const secondFraction = b[2] ?? "";
  const length = Math.max(firstFraction.length, secondFraction.length);

  const left = firstFraction.padEnd(length, "0");
  const right = secondFraction.padEnd(length, "0");

  return left === right ? 0 : left < right ? -1 : 1;
}

function timestampsEqual(first: string | null, second: string | null): boolean {
  if (first === second) return true;
  if (first === null || second === null) return false;

  return compareTimestamps(first, second) === 0;
}

export function progressEntriesEqual(first: ProgressEntry, second: ProgressEntry): boolean {
  return (
    first.completed === second.completed &&
    first.bookmarked === second.bookmarked &&
    first.needsRevision === second.needsRevision &&
    first.notes === second.notes &&
    first.whiteboard === second.whiteboard &&
    timestampsEqual(first.completedAt, second.completedAt) &&
    timestampsEqual(first.lastRevisedAt, second.lastRevisedAt)
  );
}

function latestTimestamp(first: string | null, second: string | null): string | null {
  if (!first) return second;
  if (!second) return first;

  const order = compareTimestamps(first, second);
  return order !== null && order >= 0 ? first : second;
}

export function resolveGuestConflict(
  guest: ProgressEntry,
  account: ProgressEntry,
  choice: GuestConflictChoice,
): ProgressEntry {
  if (choice === "keep-account") {
    return { ...account };
  }

  if (choice === "use-guest") {
    return { ...guest };
  }

  let notes = account.notes;

  if (!account.notes.trim()) {
    notes = guest.notes;
  } else if (
    guest.notes.trim() &&
    guest.notes !== account.notes &&
    !account.notes.endsWith(`\n\n--- Guest notes ---\n${guest.notes}`)
  ) {
    notes = `${account.notes}\n\n--- Guest notes ---\n${guest.notes}`;
  }

  return {
    completed: account.completed || guest.completed,
    bookmarked: account.bookmarked || guest.bookmarked,
    needsRevision: account.needsRevision || guest.needsRevision,
    notes,
    whiteboard: account.whiteboard || guest.whiteboard,
    completedAt: latestTimestamp(account.completedAt, guest.completedAt),
    lastRevisedAt: latestTimestamp(account.lastRevisedAt, guest.lastRevisedAt),
  };
}
