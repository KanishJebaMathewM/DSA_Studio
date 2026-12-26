import { expect, test, type Page } from "@playwright/test";

declare const Buffer: {
  from(input: string, encoding: "utf-8"): Uint8Array;
};

const STORAGE_KEY = "dsa-sheet-progress-v1";

function progressEntry(completed = true) {
  return {
    completed,
    needsRevision: false,
    bookmarked: false,
    notes: "",
    completedAt: completed ? "2026-12-20T00:00:00.000Z" : null,
    lastRevisedAt: null,
  };
}

async function seedProgress(
  page: Page,
  progress: Record<string, ReturnType<typeof progressEntry>>,
) {
  await page.goto("/progress");
  await page.evaluate(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), {
    key: STORAGE_KEY,
    value: progress,
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Progress", exact: true, level: 2 }),
  ).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Import behavior" })).toBeVisible();
}

async function selectImportMode(page: Page, name: "Merge" | "Replace local progress") {
  await page.getByRole("combobox", { name: "Import behavior" }).click();
  await page.getByRole("option", { name }).click();
}

async function selectBackup(page: Page, contents: string) {
  await page.locator('input[type="file"]').setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(contents, "utf-8"),
  });
}

async function readProgress(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), STORAGE_KEY);
}

test.describe("Progress backup restore", () => {
  test("merges a valid backup into existing local progress", async ({ page }) => {
    await seedProgress(page, { "two-sum": progressEntry() });
    await selectImportMode(page, "Merge");

    await selectBackup(
      page,
      JSON.stringify({
        version: 1,
        progress: { "3sum": progressEntry() },
      }),
    );

    await expect(page.getByText("Progress imported and merged.")).toBeVisible();
    const recentSection = page.getByRole("heading", { name: "Recently completed" }).locator("..");
    await expect(recentSection.getByRole("link", { name: "3Sum", exact: true })).toBeVisible();
    await expect(recentSection.getByRole("link", { name: "Two Sum", exact: true })).toBeVisible();

    await expect
      .poll(() => readProgress(page))
      .toMatchObject({
        "two-sum": { completed: true },
        "3sum": { completed: true },
      });
  });

  test("cancels replacement without changing local progress", async ({ page }) => {
    await seedProgress(page, { "two-sum": progressEntry() });
    const original = await readProgress(page);
    await selectImportMode(page, "Replace local progress");

    await selectBackup(
      page,
      JSON.stringify({
        version: 1,
        progress: { "3sum": progressEntry() },
      }),
    );

    const dialog = page.getByRole("alertdialog", { name: "Replace local progress?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await expect(dialog).toHaveCount(0);
    expect(await readProgress(page)).toEqual(original);
  });

  test("confirmed replacement restores only the backup progress", async ({ page }) => {
    await seedProgress(page, { "two-sum": progressEntry() });
    await selectImportMode(page, "Replace local progress");

    await selectBackup(
      page,
      JSON.stringify({
        version: 1,
        progress: { "3sum": progressEntry() },
      }),
    );

    const dialog = page.getByRole("alertdialog", { name: "Replace local progress?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Replace progress" }).click();

    await expect(page.getByText("Progress replaced.")).toBeVisible();
    const recentSection = page.getByRole("heading", { name: "Recently completed" }).locator("..");
    await expect(recentSection.getByRole("link", { name: "3Sum", exact: true })).toBeVisible();
    await expect(recentSection.getByRole("link", { name: "Two Sum", exact: true })).toHaveCount(0);

    await expect
      .poll(() => readProgress(page))
      .toEqual({
        "3sum": progressEntry(),
      });
  });

  test("rejects malformed backups and preserves existing progress", async ({ page }) => {
    await seedProgress(page, { "two-sum": progressEntry() });
    const original = await readProgress(page);

    await selectBackup(page, "{not valid json");
    await expect(
      page.getByText("Could not read this file. Choose a valid JSON progress export."),
    ).toBeVisible();
    expect(await readProgress(page)).toEqual(original);

    await selectBackup(page, JSON.stringify({ version: 99, progress: {} }));
    await expect(page.getByText("This file is not a valid DSA progress export.")).toBeVisible();
    expect(await readProgress(page)).toEqual(original);
  });

  test("shows confirmation before replacing local progress", async ({ page }) => {
    await page.goto("/progress");

    await page.getByRole("combobox", { name: "Import behavior" }).click();
    await page.getByRole("option", { name: "Replace local progress" }).click();

    await page.locator('input[type="file"]').setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          progress: {},
        }),
        "utf-8",
      ),
    });

    await expect(page.getByText("Replace local progress?")).toBeVisible();
  });
  test("keeps the latest selected file when reads finish out of order", async ({ page }) => {
    await page.addInitScript(() => {
      const originalText = File.prototype.text;

      File.prototype.text = function (this: File) {
        if (this.name === "older.json") {
          return new Promise<string>((resolve, reject) => {
            setTimeout(() => {
              originalText.call(this).then(resolve, reject);
            }, 1000);
          });
        }

        return originalText.call(this);
      };
    });

    await page.goto("/progress");
    await selectImportMode(page, "Replace local progress");

    const input = page.locator('input[type="file"]');

    await input.setInputFiles({
      name: "older.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          progress: { "valid-palindrome": progressEntry() },
        }),
        "utf-8",
      ),
    });

    await input.setInputFiles({
      name: "newer.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          progress: { "3sum": progressEntry() },
        }),
        "utf-8",
      ),
    });

    const dialog = page.getByRole("alertdialog", {
      name: "Replace local progress?",
    });

    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Replace progress" }).click();

    await expect(page.getByText("Progress replaced.")).toBeVisible();

    await expect
      .poll(() => readProgress(page))
      .toEqual({ "3sum": progressEntry() });
  });

  test("restores keyboard focus to Import after closing the dialog", async ({ page }) => {
    await page.goto("/progress");
    await selectImportMode(page, "Replace local progress");

    await selectBackup(
      page,
      JSON.stringify({
        version: 1,
        progress: {},
      }),
    );

    const dialog = page.getByRole("alertdialog", {
      name: "Replace local progress?",
    });

    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Import" })).toBeFocused();
  });
});
