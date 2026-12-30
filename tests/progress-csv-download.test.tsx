import type { ComponentType, ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PROBLEM_MAP, UNIQUE_PROBLEM_IDS } from "../src/data/problems";
import { PROGRESS_CSV_HEADERS } from "../src/lib/progress-csv";
import type { ProgressEntry } from "../src/lib/progress-store";

const sampleId = UNIQUE_PROBLEM_IDS[0];
const sampleProblem = PROBLEM_MAP[sampleId];

const { mockProgress } = vi.hoisted(() => ({
  mockProgress: {} as Record<string, ProgressEntry>,
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    createFileRoute: () => (options: Record<string, unknown>) => ({ options }),
    Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
  };
});

vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));

vi.mock("@/lib/search-context", () => ({
  useGlobalSearch: () => ({ query: "", setQuery: vi.fn() }),
}));

vi.mock("@/lib/progress-store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/progress-store")>();
  return {
    ...actual,
    useProgressAccess: () => ({ owner: "account:user-secret-id", ready: true }),
    useProgress: () => mockProgress,
  };
});

import { Route as ProgressRoute } from "../src/routes/progress";

function readBlobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error ?? new Error("Failed to read Blob"));
    reader.readAsText(blob);
  });
}

function pageOf(route: unknown): ComponentType {
  return (route as { options: { component: ComponentType } }).options.component;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const key of Object.keys(mockProgress)) {
    delete mockProgress[key];
  }
});

describe("progress route CSV download", () => {
  it("downloads a CSV Blob with expected header and excludes private fields", async () => {
    mockProgress[sampleId] = {
      completed: true,
      needsRevision: true,
      bookmarked: true,
      notes: "SECRET_PRIVATE_NOTE_123",
      whiteboard: "SECRET_WHITEBOARD_456",
      completedAt: "2026-12-28T10:15:00.000Z",
      lastRevisedAt: "2026-12-29",
      nextReviewAt: "2027-01-02",
    };
    mockProgress["account:user-secret-id"] = {
      completed: true,
      needsRevision: false,
      bookmarked: false,
      notes: "SECRET_ACCOUNT_NOTE_789",
      whiteboard: "SECRET_ACCOUNT_BOARD_000",
      completedAt: "2026-12-28T11:00:00.000Z",
      lastRevisedAt: null,
      nextReviewAt: null,
    };

    let capturedBlob: Blob | null = null;
    let capturedDownload = "";
    const createObjectURL = vi
      .spyOn(URL, "createObjectURL")
      .mockImplementation((obj: Blob | MediaSource) => {
        capturedBlob = obj as Blob;
        return "blob:progress-csv-test";
      });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      capturedDownload = this.download;
    });

    const Page = pageOf(ProgressRoute);
    render(<Page />);

    const exportButton = await screen.findByRole("button", { name: "Export CSV" });
    await act(async () => {
      fireEvent.click(exportButton);
    });

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(capturedDownload).toMatch(/^dsa-progress-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(capturedBlob).toBeInstanceOf(Blob);
    expect(capturedBlob!.type).toBe("text/csv;charset=utf-8");

    const text = await readBlobText(capturedBlob!);
    const lines = text.split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(PROGRESS_CSV_HEADERS.join(","));
    expect(lines[1]).toContain(sampleProblem.title);
    expect(lines[1]).toContain(sampleProblem.platform);
    expect(lines[1]).toContain(sampleProblem.difficulty);
    expect(lines[1]).toContain("Yes,Yes,Yes,2026-12-28T10:15:00.000Z,2026-12-29,2027-01-02");

    expect(text).not.toContain("SECRET_PRIVATE_NOTE_123");
    expect(text).not.toContain("SECRET_WHITEBOARD_456");
    expect(text).not.toContain("SECRET_ACCOUNT_NOTE_789");
    expect(text).not.toContain("SECRET_ACCOUNT_BOARD_000");
    expect(text).not.toContain("account:user-secret-id");
  });
});
