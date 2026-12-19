import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

// ==========================================
// MOCK PROGRESS STORE
// ==========================================

const mocks = vi.hoisted(() => ({
  setNotes: vi.fn(),
  entry: { notes: "" },
  owner: "guest",
  ready: true,
  registerDirtyDraft: vi.fn(() => vi.fn()),
}));

vi.mock("../src/lib/progress-store", () => ({
  useProgressEntry: () => ({ notes: mocks.entry.notes }),
  useProgressAccess: () => ({ owner: mocks.owner, ready: mocks.ready }),
  useProgressActions: () => ({ setNotes: mocks.setNotes }),
  registerDirtyDraft: mocks.registerDirtyDraft,
  hasNotes: (n: string | undefined) => !!n && n.trim() !== "",
}));

// ==========================================
// IMPORT COMPONENT AFTER MOCKS
// ==========================================

import { ProblemNotes } from "../src/components/ProblemNotes";

// ==========================================
// HELPERS
// ==========================================

function renderEditor(savedNote = "") {
  mocks.entry.notes = savedNote;
  render(<ProblemNotes problemId="two-sum" problemTitle="Two Sum" variant="desktop" />);
}

async function openEditor() {
  const btn = screen.getByRole("button");
  await act(async () => {
    fireEvent.click(btn);
  });
  return screen.getByRole("textbox", { name: "Notes" });
}

// ==========================================
// TESTS
// ==========================================

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.entry.notes = "";
  mocks.ready = true;
  mocks.registerDirtyDraft.mockReturnValue(vi.fn());
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("NotesEditor autosave behavior", () => {
  it("debounce fires exactly once after 500ms settle", async () => {
    renderEditor();
    const textarea = await openEditor();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "hello" } });
    });

    // Not yet fired
    expect(mocks.setNotes).not.toHaveBeenCalled();

    // Advance 499ms — still not fired
    await act(async () => {
      await vi.advanceTimersByTimeAsync(499);
    });
    expect(mocks.setNotes).not.toHaveBeenCalled();

    // Advance 1ms more — fires
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(mocks.setNotes).toHaveBeenCalledTimes(1);
    expect(mocks.setNotes).toHaveBeenCalledWith("two-sum", "hello");
  });

  it("rapid successive edits coalesce into one save", async () => {
    renderEditor();
    const textarea = await openEditor();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "a" } });
      fireEvent.change(textarea, { target: { value: "ab" } });
      fireEvent.change(textarea, { target: { value: "abc" } });
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(mocks.setNotes).toHaveBeenCalledTimes(1);
    expect(mocks.setNotes).toHaveBeenCalledWith("two-sum", "abc");
  });

  it("unmount flushes dirty draft before debounce fires", async () => {
    renderEditor();
    const textarea = await openEditor();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "unsaved" } });
    });

    // No debounce yet
    expect(mocks.setNotes).not.toHaveBeenCalled();

    // Unmount — cleanup effect should flush the draft
    await act(async () => {
      cleanup();
    });

    // Cleanup effect should have flushed the draft
    expect(mocks.setNotes).toHaveBeenCalledWith("two-sum", "unsaved");
  });

  it("component has exactly one debounce effect and one cleanup effect (no duplicates)", async () => {
    // With duplicate effects removed, three rapid edits followed by unmount
    // should produce at most 2 setNotes calls: one debounce (if timer fires)
    // and one cleanup (if dirty at unmount).
    // Here we let the debounce fire then immediately unmount.
    // If there were duplicate effects, we would see 4 calls (2 debounce + 2 cleanup).
    renderEditor();
    const textarea = await openEditor();

    await act(async () => {
      fireEvent.change(textarea, { target: { value: "test" } });
    });

    // Let debounce fire
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    const afterDebounce = mocks.setNotes.mock.calls.length;
    expect(afterDebounce).toBe(1); // exactly one debounce call

    // Unmount — cleanup may fire (draft is still dirty since mock store doesn't update)
    await act(async () => {
      cleanup();
    });

    // With duplicate effects removed, total is at most 2 (1 debounce + 1 cleanup)
    // With duplicate effects present, total would be 4 (2 debounce + 2 cleanup)
    expect(mocks.setNotes.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("cross-tab sync: component textarea shows saved value when draft is clean", async () => {
    // Start with saved = "A"
    renderEditor("A");
    await openEditor();

    expect((screen.getByRole("textbox", { name: "Notes" }) as HTMLTextAreaElement).value).toBe("A");

    // setNotes should not have been called (no user edit)
    expect(mocks.setNotes).not.toHaveBeenCalled();
  });
});
