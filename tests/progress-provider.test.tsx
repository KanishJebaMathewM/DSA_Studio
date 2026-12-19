import { createOfflineQueue as createTestImportQueue } from "../src/lib/progress/offline-queue";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect } from "react";

import { AuthContext } from "../src/lib/auth/auth-context";

import { ProgressSyncProvider } from "../src/lib/progress/ProgressSyncProvider";

import {
  defaultEntry,
  useProgress,
  useProgressAccess,
  useProgressActions,
} from "../src/lib/progress-store";

import { createOfflineQueue } from "../src/lib/progress/offline-queue";

import type { AuthContextType } from "../src/lib/auth/types";

import type { ProgressEntry } from "../src/lib/progress-store";

// ==========================================
// MOCK TRANSPORT
// ==========================================

const transport = vi.hoisted(() => ({
  load: vi.fn(),
  save: vi.fn(),
  reset: vi.fn(),
}));

vi.mock("../src/lib/progress/progress-transport", () => ({
  supabaseProgressTransport: transport,
}));

const USER_A = "00000000-0000-4000-8000-000000000064";

const USER_B = "00000000-0000-4000-8000-000000000065";

const GUEST_KEY = "dsa-sheet-progress-v1";
const DRAWING = JSON.stringify([{ tool: "pen", color: "#1d4ed8", size: 3, points: [[100, 200]] }]);

const server = new Map<string, Map<string, ProgressEntry>>();

// ==========================================
// MOCK AUTHENTICATION
// ==========================================

function auth(id: string | null): AuthContextType {
  return {
    user: id
      ? ({
          id,
        } as NonNullable<AuthContextType["user"]>)
      : null,

    status: id ? "authenticated" : "unauthenticated",

    error: null,

    isAuthenticated: !!id,

    isLoading: false,

    signInWithOAuth: vi.fn(async () => {}),

    signOut: vi.fn(async () => {}),
  };
}

// ==========================================
// TEST COMPONENT
// ==========================================

function Probe() {
  const progress = useProgress();
  const { ready } = useProgressAccess();
  const actions = useProgressActions();

  return (
    <>
      <a href="/visualizations/bfs">Learn BFS</a>

      <output data-testid="note">{progress["two-sum"]?.notes ?? "empty"}</output>
      <output data-testid="drawing">{progress["two-sum"]?.whiteboard ?? ""}</output>

      <button type="button" disabled={!ready} onClick={() => actions.setNotes("two-sum", "edited")}>
        Edit note
      </button>
      <button
        type="button"
        disabled={!ready}
        onClick={() => void actions.setWhiteboard("two-sum", DRAWING)}
      >
        Save drawing
      </button>
    </>
  );
}

function DraftProbe() {
  const { setNotes } = useProgressActions();

  useEffect(() => {
    return () => {
      setNotes("two-sum", "Private unsaved draft");
    };
  }, [setNotes]);

  return <div>Draft editor</div>;
}

function DraftGate() {
  const { ready, owner } = useProgressAccess();

  return ready ? <DraftProbe key={owner} /> : null;
}
function Tree({ id }: { id: string | null }) {
  return (
    <AuthContext.Provider value={auth(id)}>
      <ProgressSyncProvider>
        <Probe />
      </ProgressSyncProvider>
    </AuthContext.Provider>
  );
}

// ==========================================
// TEST SETUP
// ==========================================

beforeEach(() => {
  localStorage.clear();

  vi.resetAllMocks();

  server.clear();

  vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);

  server.set(
    USER_A,
    new Map([
      [
        "two-sum",
        {
          ...defaultEntry(),
          notes: "private A",
        },
      ],
    ]),
  );

  server.set(
    USER_B,
    new Map([
      [
        "two-sum",
        {
          ...defaultEntry(),
          notes: "private B",
        },
      ],
    ]),
  );

  transport.load.mockImplementation(async (userId: string) => {
    const records = server.get(userId) ?? new Map();

    return Array.from(records, ([problemId, entry]) => ({
      problemId,
      entry: { ...entry },
    }));
  });

  transport.save.mockImplementation(
    async (operation: {
      expectedUserId: string;
      problemId: string;
      patch: Partial<ProgressEntry>;
      expectedCloud?: ProgressEntry | null;
    }) => {
      const records = server.get(operation.expectedUserId) ?? new Map<string, ProgressEntry>();
      const current = records.get(operation.problemId) ?? null;

      if (operation.expectedCloud !== undefined) {
        const expected = operation.expectedCloud;

        const matches =
          expected === null
            ? current === null
            : current !== null &&
              expected.completed === current.completed &&
              expected.bookmarked === current.bookmarked &&
              expected.needsRevision === current.needsRevision &&
              expected.notes === current.notes &&
              expected.whiteboard === current.whiteboard &&
              expected.completedAt === current.completedAt &&
              expected.lastRevisedAt === current.lastRevisedAt;

        if (!matches) {
          return {
            applied: false,
            record: current ? { problemId: operation.problemId, entry: { ...current } } : null,
          };
        }
      }

      const entry = {
        ...defaultEntry(),
        ...current,
        ...operation.patch,
      };

      records.set(operation.problemId, entry);
      server.set(operation.expectedUserId, records);

      const record = {
        problemId: operation.problemId,
        entry: { ...entry },
      };

      return operation.expectedCloud === undefined ? record : { applied: true, record };
    },
  );

  transport.reset.mockImplementation(async (operation: { expectedUserId: string }) => {
    server.get(operation.expectedUserId)?.clear();
  });

  localStorage.setItem(
    GUEST_KEY,
    JSON.stringify({
      "two-sum": {
        ...defaultEntry(),
        notes: "guest note",
      },
    }),
  );
});

afterEach(() => {
  cleanup();

  vi.restoreAllMocks();
});

// ==========================================
// FRONTEND INTEGRATION TESTS
// ==========================================

describe("authenticated progress integration", () => {
  it("syncs an account drawing and restores it from the server for the same account", async () => {
    const first = render(<Tree id={USER_A} />);

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("private A");
    });

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Remind me later",
      }),
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Save drawing",
      }),
    );

    await waitFor(() => {
      expect(server.get(USER_A)?.get("two-sum")?.whiteboard).toBe(DRAWING);
    });

    expect(server.get(USER_B)?.get("two-sum")?.whiteboard).toBe("");
    expect(JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}")["two-sum"].whiteboard).toBe("");

    first.unmount();
    localStorage.clear();

    render(<Tree id={USER_A} />);

    await waitFor(() => {
      expect(screen.getByTestId("drawing").textContent).toBe(DRAWING);
    });
  });

  it("keeps guest progress local without calling the cloud", async () => {
    render(<Tree id={null} />);

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("guest note");
    });

    fireEvent.click(screen.getByText("Edit note"));

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}");

      expect(saved["two-sum"].notes).toBe("edited");
    });

    expect(transport.load).not.toHaveBeenCalled();

    expect(transport.save).not.toHaveBeenCalled();
  });

  it("routes authenticated edits to the correct account without modifying guest data", async () => {
    render(<Tree id={USER_A} />);

    expect(screen.getByTestId("note").textContent).toBe("empty");

    expect(
      (
        screen.getByRole("button", {
          name: "Edit note",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    expect(
      screen.getByRole("link", {
        name: "Learn BFS",
      }),
    ).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("private A");
    });

    fireEvent.click(screen.getByText("Edit note"));

    expect(screen.getByTestId("note").textContent).toBe("edited");

    await waitFor(() => {
      expect(transport.save).toHaveBeenCalledWith(
        expect.objectContaining({
          expectedUserId: USER_A,

          problemId: "two-sum",

          patch: {
            notes: "edited",
          },
        }),
      );
    });

    expect(server.get(USER_A)?.get("two-sum")?.notes).toBe("edited");

    expect(server.get(USER_B)?.get("two-sum")?.notes).toBe("private B");

    const guest = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}");

    expect(guest["two-sum"].notes).toBe("guest note");
  });

  it("removes old account data during account switching and restores guest progress on logout", async () => {
    const view = render(<Tree id={USER_A} />);

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("private A");
    });

    view.rerender(<Tree id={USER_B} />);

    expect(screen.queryByText("private A")).toBeNull();

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("private B");
    });

    view.rerender(<Tree id={null} />);

    expect(screen.queryByText("private B")).toBeNull();

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("guest note");
    });
  });

  it("provides retry and sign-out options when initial cloud loading fails", async () => {
    transport.load.mockRejectedValue(new Error("Network unavailable"));

    render(<Tree id={USER_A} />);

    await waitFor(() => {
      const syncSection = screen.getByRole("region", {
        name: "Progress synchronization",
      });

      expect(within(syncSection).getByRole("status").textContent).toContain(
        "Unable to synchronize",
      );
    });

    expect(screen.getByTestId("note").textContent).toBe("empty");

    expect(
      (
        screen.getByRole("button", {
          name: "Edit note",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);

    expect(
      screen.getByRole("link", {
        name: "Learn BFS",
      }),
    ).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Retry sync",
      }),
    ).toBeTruthy();

    expect(
      screen.getByRole("button", {
        name: "Sign out",
      }),
    ).toBeTruthy();
  });

  it("keeps learning content available when progress loading fails", async () => {
    transport.load.mockRejectedValue(new Error("Progress service unavailable"));

    render(<Tree id={USER_A} />);

    await waitFor(() => {
      const syncSection = screen.getByRole("region", {
        name: "Progress synchronization",
      });

      expect(within(syncSection).getByRole("status").textContent).toContain(
        "Unable to synchronize",
      );
    });

    expect(
      screen
        .getByRole("link", {
          name: "Learn BFS",
        })
        .getAttribute("href"),
    ).toBe("/visualizations/bfs");

    const editButton = screen.getByRole("button", { name: "Edit note" }) as HTMLButtonElement;

    expect(editButton.disabled).toBe(true);

    fireEvent.click(editButton);

    expect(transport.save).not.toHaveBeenCalled();

    const guest = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}");

    expect(guest["two-sum"].notes).toBe("guest note");
  });

  it("keeps teardown drafts in the original account queue", async () => {
    const view = render(
      <AuthContext.Provider value={auth(USER_A)}>
        <ProgressSyncProvider>
          <DraftGate />
        </ProgressSyncProvider>
      </AuthContext.Provider>,
    );

    await screen.findByText("Draft editor");

    // Unmount the entire provider while its
    // descendant still owns a private draft.
    view.unmount();

    const accountQueue = createOfflineQueue(USER_A, localStorage);

    expect(accountQueue.read()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          expectedUserId: USER_A,
          problemId: "two-sum",
          patch: {
            notes: "Private unsaved draft",
          },
        }),
      ]),
    );

    const guest = JSON.parse(localStorage.getItem(GUEST_KEY) ?? "{}");

    expect(guest["two-sum"].notes).toBe("guest note");

    const otherAccountQueue = createOfflineQueue(USER_B, localStorage);

    expect(otherAccountQueue.read()).toHaveLength(0);
  });

  it("renders children when progress is not yet ready", async () => {
    // transport.load never resolves → ready stays false
    transport.load.mockReturnValue(new Promise<never>(() => {}));

    render(<Tree id={USER_A} />);

    // Children are rendered immediately
    expect(screen.getByRole("link", { name: "Learn BFS" })).toBeTruthy();

    // Edit button is disabled while not ready
    expect((screen.getByRole("button", { name: "Edit note" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe("user-controlled guest progress import", () => {
  it("never imports guest notes without consent when saving a decision fails across a reset", async () => {
    const userId = "00000000-0000-4000-8000-000000000099";

    server.set(userId, new Map());

    const original = localStorage.getItem(GUEST_KEY);
    const skipKey = `dsa-studio:guest-import-skipped-v1:${userId}`;
    const originalSetItem = Storage.prototype.setItem;

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === skipKey) {
        throw new DOMException("Storage unavailable", "QuotaExceededError");
      }

      return originalSetItem.call(this, key, value);
    });

    try {
      const view = render(<Tree id={userId} />);

      fireEvent.click(await screen.findByRole("button", { name: /skip/i }));

      expect(setItemSpy).toHaveBeenCalledWith(skipKey, "true");
      expect(localStorage.getItem(skipKey)).toBeNull();
      expect(screen.getByTestId("note").textContent).toBe("empty");
      expect(transport.save).not.toHaveBeenCalled();

      view.unmount();

      await transport.reset({ expectedUserId: userId });

      render(<Tree id={userId} />);

      await screen.findByRole("button", {
        name: /import progress/i,
      });

      expect(screen.getByTestId("note").textContent).toBe("empty");
      expect(transport.save).not.toHaveBeenCalled();
      expect(server.get(userId)?.size).toBe(0);
      expect(localStorage.getItem(GUEST_KEY)).toBe(original);

      fireEvent.click(
        screen.getByRole("button", {
          name: /postpone|later|not now/i,
        }),
      );

      await waitFor(() => {
        expect(
          (
            screen.getByRole("button", {
              name: "Edit note",
            }) as HTMLButtonElement
          ).disabled,
        ).toBe(false);
      });

      fireEvent.click(screen.getByRole("button", { name: "Edit note" }));

      await waitFor(() => {
        expect(server.get(userId)?.get("two-sum")?.notes).toBe("edited");
      });

      expect(localStorage.getItem(GUEST_KEY)).toBe(original);
    } finally {
      setItemSpy.mockRestore();
    }
  });

  function seedGuestProgress() {
    const raw = JSON.stringify({
      "two-sum": {
        ...defaultEntry(),
        notes: "guest note",
      },
      "binary-search": {
        ...defaultEntry(),
        completed: true,
        notes: "Guest binary search",
      },
    });

    localStorage.setItem(GUEST_KEY, raw);
    return raw;
  }

  it("does not import automatically after sign-in", async () => {
    const original = seedGuestProgress();

    render(<Tree id={USER_A} />);

    await screen.findByRole("button", {
      name: /import progress/i,
    });

    expect(transport.save).not.toHaveBeenCalled();
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);
  });

  it("imports missing progress and preserves existing cloud records", async () => {
    const original = seedGuestProgress();

    render(<Tree id={USER_A} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /import progress/i,
      }),
    );

    await waitFor(() => {
      expect(server.get(USER_A)?.get("binary-search")?.completed).toBe(true);
    });

    expect(server.get(USER_A)?.get("two-sum")?.notes).toBe("private A");
    expect(server.get(USER_B)?.get("two-sum")?.notes).toBe("private B");
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: /import progress/i })).toBeNull();
    });
  });

  it("skips import without deleting guest progress", async () => {
    const original = seedGuestProgress();

    render(<Tree id={USER_A} />);

    fireEvent.click(await screen.findByRole("button", { name: /skip/i }));

    expect(transport.save).not.toHaveBeenCalled();
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);

    expect(localStorage.getItem(`dsa-studio:guest-import-skipped-v1:${USER_A}`)).toBe("true");
  });

  it("postpones import without permanently skipping it", async () => {
    const original = seedGuestProgress();

    render(<Tree id={USER_A} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /postpone|later|not now/i,
      }),
    );

    expect(transport.save).not.toHaveBeenCalled();
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);

    expect(localStorage.getItem(`dsa-studio:guest-import-skipped-v1:${USER_A}`)).toBeNull();
  });
});

describe("guest progress import retry", () => {
  it("retains guest data and retries after a failed import", async () => {
    const original = JSON.stringify({
      "binary-search": {
        ...defaultEntry(),
        completed: true,
        notes: "Guest progress",
      },
    });

    localStorage.setItem(GUEST_KEY, original);

    render(<Tree id={USER_A} />);

    const importButton = await screen.findByRole("button", {
      name: "Import progress",
    });

    transport.save.mockRejectedValueOnce(new Error("Temporary network failure"));

    fireEvent.click(importButton);

    const retryButton = await screen.findByRole("button", {
      name: "Retry import",
    });

    expect(localStorage.getItem(GUEST_KEY)).toBe(original);

    fireEvent.click(retryButton);

    await waitFor(() => {
      expect(server.get(USER_A)?.get("binary-search")?.completed).toBe(true);
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    expect(server.get(USER_A)?.get("two-sum")?.notes).toBe("private A");
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);
  });
});

describe("guest import invalid record handling", () => {
  it("reports invalid records and imports subsequent valid records", async () => {
    const raw = JSON.stringify({
      "invalid-record": {
        ...defaultEntry(),
        notes: "Invalid\u0000note",
      },
      "binary-search": {
        ...defaultEntry(),
        completed: true,
      },
    });

    localStorage.setItem(GUEST_KEY, raw);

    render(<Tree id={USER_A} />);

    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText(/1 guest record\(s\) contain invalid data/)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole("button", { name: "Import progress" }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    expect(server.get(USER_A)?.get("binary-search")?.completed).toBe(true);
    expect(server.get(USER_A)?.has("invalid-record")).toBe(false);
    expect(localStorage.getItem(GUEST_KEY)).toBe(raw);
  });
});

describe("guest import rollout compatibility", () => {
  it("enables account editing after a successful read with an unavailable queued import", async () => {
    const queue = createTestImportQueue(USER_A, localStorage);

    queue.enqueuePatch("binary-search", { completed: true }, null);
    const original = queue.read()[0];

    const normalSave = transport.save.getMockImplementation()!;

    transport.save.mockImplementation(
      async (operation: import("../src/lib/progress/cloud-repository").PatchOperation) => {
        if (operation.expectedCloud !== undefined) {
          throw new Error("GUEST_IMPORT_UNAVAILABLE");
        }

        return normalSave(operation);
      },
    );

    render(<Tree id={USER_A} />);

    await waitFor(() => {
      expect(screen.getByTestId("note").textContent).toBe("private A");

      expect(
        (screen.getByRole("button", { name: "Edit note" }) as HTMLButtonElement).disabled,
      ).toBe(false);
    });

    fireEvent.click(screen.getByRole("button", { name: "Edit note" }));

    await waitFor(() => {
      expect(server.get(USER_A)?.get("two-sum")?.notes).toBe("edited");
    });

    expect(queue.read()).toEqual([original]);
    expect(server.get(USER_A)?.has("binary-search")).toBe(false);
  });

  it("does not offer Skip as cancellation of an already confirmed queued import", async () => {
    const original = JSON.stringify({
      "binary-search": {
        ...defaultEntry(),
        completed: true,
        notes: "Guest note",
      },
    });

    localStorage.setItem(GUEST_KEY, original);

    const normalSave = transport.save.getMockImplementation()!;

    transport.save.mockImplementation(
      async (operation: import("../src/lib/progress/cloud-repository").PatchOperation) => {
        if (operation.expectedCloud !== undefined) {
          throw new Error("GUEST_IMPORT_UNAVAILABLE");
        }

        return normalSave(operation);
      },
    );

    render(<Tree id={USER_A} />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Import progress",
      }),
    );

    await screen.findByRole("button", {
      name: "Retry import",
    });

    expect(screen.queryByRole("button", { name: "Skip" })).toBeNull();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Continue in background",
      }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem(GUEST_KEY)).toBe(original);
    expect(createTestImportQueue(USER_A, localStorage).hasPending()).toBe(true);
  });
});
