import { expect, test } from "@playwright/test";

test("plays Signal Grid vs Computer via keyboard and touch across difficulties", async ({
  page,
  isMobile,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const open = page.getByRole("button", { name: "Mini games", exact: true });
  await open.click();

  const dialog = page.getByRole("dialog");
  const card = dialog.getByRole("button", { name: /Signal Grid/ });
  await expect(card).toBeVisible();
  await expect
    .poll(() =>
      card.locator("img").evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0),
    )
    .toBe(true);

  await card.click();
  const game = dialog.getByTestId("signal-grid");
  await expect(game).toBeVisible();
  await expect(dialog.locator("canvas")).toHaveCount(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  await expect(game.getByTestId("signal-grid-difficulty-desc")).toContainText("Tactical:");
  await game.getByRole("button", { name: "Casual" }).click();
  await expect(game.getByTestId("signal-grid-difficulty-desc")).toContainText("Casual:");

  const board = game.getByTestId("signal-grid-board");
  if (isMobile) {
    await board.getByRole("button", { name: /Row 1, Column 1,/ }).tap();
  } else {
    const first = board.getByRole("button", { name: /Row 1, Column 1,/ });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  }

  // Computer completes its turn promptly and both sides have claimed a node.
  await expect(game.locator('[data-owner="player"]')).toHaveCount(1);
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(1);

  // Switch back to Tactical and leave mid-turn without losing the workspace.
  await game.getByRole("button", { name: "Tactical" }).click();
  await expect(game.locator('[data-owner="player"]')).toHaveCount(0);
  await board.getByRole("button", { name: /Row 1, Column 2,/ }).click();
  await game.getByRole("button", { name: "All games" }).click();
  await expect(dialog.getByRole("heading", { name: "Mini games" })).toBeVisible();
  await page.getByRole("button", { name: "Close mini games" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test("cancels a pending computer turn on Restart or mode switch", async ({ page }) => {
  await page.clock.install();
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Mini games", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Signal Grid/ }).click();

  const game = dialog.getByTestId("signal-grid");
  await expect(game).toBeVisible();

  await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
  await game.getByRole("button", { name: /Row 2, Column 2,/ }).click();
  await expect(game.getByTestId("signal-grid-status")).toContainText("Computer is choosing");
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(0);

  await game.getByRole("button", { name: "Restart" }).click();
  await page.clock.fastForward(300);

  await expect(game.locator('[data-owner="player"]')).toHaveCount(0);
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(0);

  // Switch mode while the computer is waiting; the new Pass & Play board must stay untouched.
  await game.getByRole("button", { name: /Row 2, Column 2,/ }).click();
  await expect(game.getByTestId("signal-grid-status")).toContainText("Computer is choosing");
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(0);

  await game.getByRole("button", { name: "Pass & Play" }).click();
  await page.clock.fastForward(300);
  await page.clock.resume();

  await expect(game).toHaveAttribute("data-mode", "local");
  await expect(game.locator('[data-owner="player"]')).toHaveCount(0);
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(0);
  await expect(game.getByTestId("signal-grid-status")).toContainText("Your turn");
});

test("remains scrollable and playable on a short 640x320 viewport", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Mini games", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Signal Grid/ }).click();

  const game = dialog.getByTestId("signal-grid");
  await expect(game).toBeVisible();

  const bottomCell = game.getByRole("button", { name: /Row 4, Column 4,/ });
  await bottomCell.scrollIntoViewIfNeeded();
  await bottomCell.click();

  await expect(game.locator('[data-owner="player"]')).toHaveCount(1);
  await expect(game.locator('[data-owner="computer"]')).toHaveCount(1);
});
