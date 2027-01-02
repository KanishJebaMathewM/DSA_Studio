import { expect, test } from "@playwright/test";

test("spin, zoom and harvest on a persistent Earth", async ({ page }) => {
  test.slow();
  await page.goto("/");
  const picker = page.getByRole("button", { name: "Mini games", exact: true });
  const game = page.getByRole("button", { name: /Pocket Earth/ });
  await picker.click();
  await game.click();
  const field = page.locator(".farm-panel");
  await expect(field.getByText("Congo Grove")).toBeVisible({ timeout: 30000 });
  const canvas = page.locator(".arcade-stage canvas");
  await expect(canvas).toBeInViewport();
  const size = await canvas.boundingBox();
  expect(size.height).toBeGreaterThan(150);
  expect(size.width).toBeGreaterThan(200);
  await page.getByRole("button", { name: "Explore region" }).click();
  await page.getByRole("button", { name: "Night view" }).click();
  await expect(page.getByRole("button", { name: "Day view" })).toBeVisible();
  await expect(page.getByRole("button", { name: "View globe" })).toBeVisible();
  const center = { x: size.x + size.width * 0.5, y: size.y + size.height * 0.5 };
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x - 80, center.y + 20, { steps: 3 });
  await page.mouse.up();
  await page.getByRole("button", { name: "View globe" }).click();
  await expect(page.getByRole("button", { name: "Explore region" })).toBeVisible();
  await field.getByRole("button", { name: /^Farm/ }).click();
  await field.getByRole("button", { name: "Next region" }).click();
  await field.getByRole("button", { name: "Next region" }).click();
  await expect(field.getByText("Danube Vale")).toBeVisible();
  await field.getByRole("button", { name: /Pumpkins/ }).click();
  await field.getByRole("button", { name: "Plant pumpkins" }).click();
  await expect(field.getByRole("button", { name: /Growing pumpkins/ })).toBeDisabled();
  await page.getByRole("button", { name: "Close mini games" }).click();
  // Advance the saved clock by an hour with the arcade closed.
  await page.evaluate(() => {
    const key = "dsa-studio:pocket-earth:v1";
    const farm = JSON.parse(localStorage.getItem(key));
    farm.epoch -= 3600000;
    localStorage.setItem(key, JSON.stringify(farm));
  });
  await page.reload();
  await picker.click();
  await game.click();
  await expect(field.getByText("Congo Grove")).toBeVisible({ timeout: 30000 });
  await field.getByRole("button", { name: /^Farm/ }).click();
  await field.getByRole("button", { name: "Next region" }).click();
  await field.getByRole("button", { name: "Next region" }).click();
  await field.getByRole("button", { name: "Collect 240 & replant" }).click();
  await expect(page.locator(".farm-balance")).toContainText("240");
  await field.getByRole("button", { name: "Next region" }).click();
  await field.getByRole("button", { name: "Unlock for 30 coins" }).click();
  await expect(page.locator(".farm-balance")).toContainText("210");
  await expect(field.getByText("Ready to plant")).toBeVisible();
});

test("fund the first city upgrade entirely from an offline ferry", async ({ page }) => {
  test.slow();
  await page.goto("/");
  const open = async () => {
    await page.getByRole("button", { name: "Mini games", exact: true }).click();
    await page.getByRole("button", { name: /Pocket Earth/ }).click();
    const stage = page.getByRole("dialog").locator(".arcade-stage");
    const region = stage.locator(".farm-panel").getByText("Congo Grove", { exact: true });
    await expect(region).toBeVisible({ timeout: 30000 });
    await expect(stage.locator("canvas")).toHaveAccessibleDescription(/Pocket Earth.*Congo Grove/);
  };
  await open();
  await page.getByRole("button", { name: "Send ferry" }).click();
  await expect(page.getByRole("button", { name: "View globe" })).toBeVisible();
  await page.getByRole("button", { name: "Close mini games" }).click();
  await page.evaluate(() => {
    const key = "dsa-studio:pocket-earth:v1";
    const data = JSON.parse(localStorage.getItem(key));
    data.cities[0].departed -= 30000;
    localStorage.setItem(key, JSON.stringify(data));
  });
  await open();
  await page.getByRole("button", { name: "Collect 12 coins" }).click();
  await page.getByRole("button", { name: "Build for 12 coins" }).click();
  await expect(page.locator(".farm-balance")).toContainText("0 coins");
  await expect(page.getByText("Freight dock")).toBeVisible();
  await expect(page.getByText("+24 / trip")).toBeVisible();
  await page.getByRole("button", { name: "Next region" }).click();
  await expect(page.getByText("Wind park")).toBeVisible();
});

test("export, validate, cancel, restore across tabs, and report unavailable storage", async ({
  context,
  page,
}) => {
  test.slow();
  const openEarth = async (target) => {
    await target.goto("/");
    await target.getByRole("button", { name: "Mini games", exact: true }).click();
    await target.getByRole("button", { name: /Pocket Earth/ }).click();
    const panel = target.locator(".farm-panel");
    await expect(panel.getByText("Congo Grove")).toBeVisible({ timeout: 30000 });
    return panel;
  };

  const panel = await openEarth(page);

  // Seed a richer save so the export contains recognizable progress.
  await page.evaluate(() => {
    const key = "dsa-studio:pocket-earth:v1";
    const data = JSON.parse(localStorage.getItem(key));
    data.coins = 175;
    data.cities[0] = { level: 2, departed: null };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await expect(page.locator(".farm-balance")).toHaveText("175 coins");

  // Export backup JSON file.
  const downloadPromise = page.waitForEvent("download");
  await panel.getByRole("button", { name: "Export save" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("dsa-studio-pocket-earth-backup.json");
  const downloadPath = await download.path();
  const fs = await import("node:fs/promises");
  const exportedJson = await fs.readFile(downloadPath, "utf8");

  // Change current save after export.
  await page.evaluate(() => {
    const key = "dsa-studio:pocket-earth:v1";
    const data = JSON.parse(localStorage.getItem(key));
    data.coins = 5;
    data.cities[0] = { level: 0, departed: null };
    localStorage.setItem(key, JSON.stringify(data));
  });
  await expect(page.locator(".farm-balance")).toHaveText("5 coins");

  // Open a second tab on the same browser context.
  const secondTab = await context.newPage();
  const secondPanel = await openEarth(secondTab);
  await expect(secondTab.locator(".farm-balance")).toHaveText("5 coins");
  await page.bringToFront();
  const resumePageBtn = page.getByRole("button", { name: "Resume", exact: true });
  if (await resumePageBtn.isVisible().catch(() => false)) {
    await resumePageBtn.click();
  }

  // Invalid file leaves current save intact and shows error.
  const input = panel.getByLabel("Pocket Earth backup file");
  await input.setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "wrong", version: 1 })),
  });
  await expect(panel.getByRole("alert")).toContainText("isn't a valid Pocket Earth backup");
  await expect(page.locator(".farm-balance")).toHaveText("5 coins");

  // Valid file shows confirmation summary; Cancel leaves save intact.
  await input.setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(exportedJson),
  });
  const confirmDialog = page.getByRole("alertdialog");
  await expect(confirmDialog).toContainText("Backup to restore · 175 coins");
  await expect(confirmDialog).toContainText("Current save (replaced) · 5 coins");
  await confirmDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(confirmDialog).toBeHidden();
  await expect(page.locator(".farm-balance")).toHaveText("5 coins");

  // Valid file -> Restore backup updates both Tab 1 and already-open Tab 2.
  await input.setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(exportedJson),
  });
  await expect(confirmDialog).toBeVisible();
  await confirmDialog.getByRole("button", { name: "Restore backup" }).click();
  await expect(panel.getByRole("status")).toContainText("Backup restored.");
  await expect(page.locator(".farm-balance")).toHaveText("175 coins");
  await secondTab.bringToFront();
  const resumeBtn = secondTab.getByRole("button", { name: "Resume", exact: true });
  if (await resumeBtn.isVisible().catch(() => false)) {
    await resumeBtn.click();
  }
  await expect(secondTab.locator(".farm-balance")).toHaveText("175 coins");
  await expect(secondPanel.getByText("Skyline")).toBeVisible();

  // Reload confirms persistence.
  await page.reload();
  await openEarth(page);
  await expect(page.locator(".farm-balance")).toHaveText("175 coins");

  // Storage unavailable during restore reports error and leaves save intact.
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function () {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    };
    window.__restoreSetItem = orig;
  });
  const weaker = JSON.parse(exportedJson);
  weaker.garden.coins = 9;
  await page
    .locator(".farm-panel")
    .getByLabel("Pocket Earth backup file")
    .setInputFiles({
      name: "weaker.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(weaker)),
    });
  await page.getByRole("alertdialog").getByRole("button", { name: "Restore backup" }).click();
  await expect(page.locator(".farm-panel").getByRole("alert")).toContainText("Storage unavailable");
  await expect(page.locator(".farm-balance")).toHaveText("175 coins");
  await page.evaluate(() => {
    if (window.__restoreSetItem) Storage.prototype.setItem = window.__restoreSetItem;
  });
});
