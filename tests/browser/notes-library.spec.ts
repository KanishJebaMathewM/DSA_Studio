import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function openNotes(page: Page) {
  await page.goto("/notes");
  await expect(page.getByRole("button", { name: "New note", exact: true })).toBeEnabled();
}

test("saves standalone notes and attachments alongside existing problem notes", async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem("dsa-sheet-progress-v1")) {
      localStorage.setItem(
        "dsa-sheet-progress-v1",
        JSON.stringify({
          "two-sum": { notes: "Remember the two-sum complement." },
        }),
      );
    }
  });

  await openNotes(page);
  await page.getByRole("button", { name: "New note", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Queue invariants");
  await dialog.getByLabel("Note text").fill("A FIFO queue removes the oldest element.");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "worksheet.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Queue worksheet"),
  });
  await dialog.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("status")).toHaveText("Note saved.");

  await openNotes(page);
  await page.getByRole("searchbox", { name: "Search personal notes" }).fill("FIFO");
  await page.getByRole("button", { name: /Queue invariants/ }).click();
  await expect(dialog.getByLabel("Note text")).toHaveValue(
    "A FIFO queue removes the oldest element.",
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download worksheet.txt" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("worksheet.txt");
  expect(await readFile(await download.path(), "utf8")).toBe("Queue worksheet");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();

  await page.getByRole("tab", { name: "Problem notes" }).click();
  await expect(page.getByText("Remember the two-sum complement.")).toBeVisible();
});

test("saves and reopens a themed blackboard with undoable strokes", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("dsa-sheet-theme", "dark");
    localStorage.setItem("dsa-studio-theme-preset", "cozy-room");
  });

  await openNotes(page);
  await page.getByRole("button", { name: "New board" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Binary tree sketch");
  const board = dialog.getByRole("img", { name: "Blackboard drawing area" });
  await expect(board).toBeVisible();
  await expect(board.locator("..")).toHaveClass(/bg-surface-muted/);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "cozy-room");
  const painted = () =>
    board.evaluate((element: HTMLCanvasElement) => {
      const { width, height } = element;
      const pixels = element.getContext("2d")!.getImageData(0, 0, width, height).data;
      return pixels.some((value, index) => index % 4 === 3 && value > 0);
    });
  const bounds = (await board.boundingBox())!;
  const startX = bounds.x + bounds.width * 0.25;
  const startY = bounds.y + bounds.height * 0.25;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + 75, startY + 45, { steps: 8 });
  await page.mouse.up();
  await expect.poll(painted).toBe(true);
  await dialog.getByRole("button", { name: "Undo stroke" }).click();
  await expect.poll(painted).toBe(false);
  await dialog.getByRole("button", { name: "Redo stroke" }).click();
  await expect.poll(painted).toBe(true);
  await dialog.getByRole("button", { name: "Save board" }).click();
  await expect(page.getByRole("status")).toHaveText("Board saved.");

  await openNotes(page);
  await page.getByRole("button", { name: /Binary tree sketch/ }).click();
  await expect(dialog.getByLabel("Title")).toHaveValue("Binary tree sketch");
  await expect.poll(painted).toBe(true);

  await dialog.getByRole("button", { name: "Clear board" }).click();
  await expect.poll(painted).toBe(false);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  const confirmation = page.getByRole("alertdialog", { name: "Save changes before closing?" });
  await expect(confirmation).toBeVisible();
  await expect(confirmation.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await confirmation.getByRole("button", { name: "Keep editing" }).click();
  await expect(confirmation).toHaveCount(0);
  await expect.poll(painted).toBe(false);

  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await confirmation.getByRole("button", { name: "Discard changes" }).click();
  await page.getByRole("button", { name: /Binary tree sketch/ }).click();
  await expect.poll(painted).toBe(true);

  await dialog.getByRole("button", { name: "Clear board" }).click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await confirmation.getByRole("button", { name: "Save and close" }).click();
  await expect(page.getByRole("status")).toHaveText("Board saved.");
  await openNotes(page);
  await page.getByRole("button", { name: /Binary tree sketch/ }).click();
  await expect.poll(painted).toBe(false);
});
