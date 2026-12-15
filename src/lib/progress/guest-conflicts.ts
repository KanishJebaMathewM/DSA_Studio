import type { ProgressEntry } from "../progress-store";

export type GuestConflictChoice = "keep-account" | "use-guest" | "merge";

export interface GuestProgressConflict {
  problemId: string;
  guest: ProgressEntry;
  account: ProgressEntry;
}

function timestampsEqual(first: string | null, second: string | null): boolean {
  if (first === second) return true;
  if (first === null || second === null) return false;

  const firstTime = Date.parse(first);
  const secondTime = Date.parse(second);

  return Number.isFinite(firstTime) && firstTime === secondTime;
}

export function progressEntriesEqual(first: ProgressEntry, second: ProgressEntry): boolean {
  return (
    first.completed === second.completed &&
    first.bookmarked === second.bookmarked &&
    first.needsRevision === second.needsRevision &&
    first.notes === second.notes &&
    timestampsEqual(first.completedAt, second.completedAt) &&
    timestampsEqual(first.lastRevisedAt, second.lastRevisedAt)
  );
}

function latestTimestamp(first: string | null, second: string | null): string | null {
  if (!first) return second;
  if (!second) return first;

  return Date.parse(first) >= Date.parse(second) ? first : second;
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
    completedAt: latestTimestamp(account.completedAt, guest.completedAt),
    lastRevisedAt: latestTimestamp(account.lastRevisedAt, guest.lastRevisedAt),
  };
}
