import { expect, test } from "@playwright/test";

test.use({
  video: "on",
});

test("Byte drags anywhere cleanly without opening panel, persists position, and resets home", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";
  const viewport = page.viewportSize();

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const widget = page.getByTestId("dsa-pet-widget");
  const roamer = page.getByTestId("dsa-pet-roamer");
  const trigger = roamer.getByRole("button", { name: /Open Gizmo/ });
  const panel = page.getByRole("region", { name: "Gizmo companion panel" });

  await expect(roamer).toBeVisible();
  await expect(widget).toHaveAttribute("data-at-default-home", "true");
  const homeBox = await roamer.boundingBox();
  expect(homeBox).not.toBeNull();

  // Drag Byte to a custom upper-right / upper-middle spot.
  const startX = homeBox.x + homeBox.width / 2;
  const startY = homeBox.y + homeBox.height / 2;
  const destX = isMobile ? Math.round(viewport.width * 0.25) : Math.round(viewport.width * 0.72);
  const destY = isMobile ? Math.round(viewport.height * 0.28) : Math.round(viewport.height * 0.22);

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(destX, destY, { steps: 12 });
  await page.mouse.up();

  // Drag must NOT accidentally open the pet panel!
  await expect(panel).toHaveCount(0);
  await expect(widget).toHaveAttribute("data-at-default-home", "false");

  const draggedBox = await roamer.boundingBox();
  expect(draggedBox).not.toBeNull();
  expect(draggedBox.x).toBeGreaterThanOrEqual(0);
  expect(draggedBox.y).toBeGreaterThanOrEqual(0);
  expect(draggedBox.x + draggedBox.width).toBeLessThanOrEqual(viewport.width + 2);
  expect(draggedBox.y + draggedBox.height).toBeLessThanOrEqual(viewport.height + 2);
  expect(Math.hypot(draggedBox.x - homeBox.x, draggedBox.y - homeBox.y)).toBeGreaterThan(100);

  await page.screenshot({
    path: `test-results/drag-01-${testInfo.project.name}-repositioned.png`,
  });

  // Reloading preserves the custom position!
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(roamer).toBeVisible();
  await expect(widget).toHaveAttribute("data-at-default-home", "false");
  const persistedBox = await roamer.boundingBox();
  expect(Math.abs(persistedBox.x - draggedBox.x)).toBeLessThan(8);
  expect(Math.abs(persistedBox.y - draggedBox.y)).toBeLessThan(8);

  // Clicking Byte after drag still opens the smartly positioned panel inside viewport!
  await trigger.click();
  await expect(panel).toBeVisible();
  const panelBox = await panel.boundingBox();
  expect(panelBox).not.toBeNull();
  expect(panelBox.x).toBeGreaterThanOrEqual(0);
  expect(panelBox.y).toBeGreaterThanOrEqual(0);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(viewport.height + 1);

  await page.screenshot({
    path: `test-results/drag-02-${testInfo.project.name}-panel-near-byte.png`,
  });

  // Reset position returns Byte smoothly to its default corner home!
  const resetBtn = panel.getByRole("button", { name: "Reset position" });
  await expect(resetBtn).toBeEnabled();
  await resetBtn.click();
  await expect(widget).toHaveAttribute("data-at-default-home", "true");
  await expect
    .poll(
      async () => {
        const box = await roamer.boundingBox();
        return box
          ? Math.max(Math.abs(box.x - homeBox.x), Math.abs(box.y - homeBox.y))
          : Number.POSITIVE_INFINITY;
      },
      { timeout: 3000 },
    )
    .toBeLessThan(4);
});

test("Static stays fixed, Roaming walks around home, pauses when open, and returns home on Static", async ({
  page,
}, testInfo) => {
  test.slow();
  const isMobile = testInfo.project.name === "mobile";
  const viewport = page.viewportSize();

  await page.goto("/", { waitUntil: "domcontentloaded" });
  const widget = page.getByTestId("dsa-pet-widget");
  const roamer = page.getByTestId("dsa-pet-roamer");
  await expect(roamer).toBeVisible();
  await expect(widget).toHaveAttribute("data-movement-mode", "static");

  const homeBox = await roamer.boundingBox();
  await page.waitForTimeout(1000);
  const stillStaticBox = await roamer.boundingBox();
  expect(Math.abs(stillStaticBox.x - homeBox.x)).toBeLessThan(2);
  expect(Math.abs(stillStaticBox.y - homeBox.y)).toBeLessThan(2);

  // Open panel & toggle Roaming ON.
  await roamer.getByRole("button", { name: /Open Gizmo/ }).click();
  const panel = page.getByRole("region", { name: "Gizmo companion panel" });
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /Roaming/ }).click();
  await expect(widget).toHaveAttribute("data-movement-mode", "roaming");
  await expect(widget).toHaveAttribute("data-roaming-paused", "true");

  // Close the panel via Escape, move pointer away, and blur focus (roaming pauses while hovered or focused).
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await page.mouse.move(10, 10);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });
  await expect(widget).toHaveAttribute("data-roaming-paused", "false");

  let movedDistance = 0;
  let sampleBox = homeBox;
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(700);
    sampleBox = await roamer.boundingBox();
    expect(sampleBox.x).toBeGreaterThanOrEqual(0);
    expect(sampleBox.y).toBeGreaterThanOrEqual(0);
    expect(sampleBox.x + sampleBox.width).toBeLessThanOrEqual(viewport.width + 2);
    expect(sampleBox.y + sampleBox.height).toBeLessThanOrEqual(viewport.height + 2);
    movedDistance = Math.max(
      movedDistance,
      Math.hypot(sampleBox.x - homeBox.x, sampleBox.y - homeBox.y),
    );
    if (movedDistance >= 36) break;
  }
  expect(movedDistance).toBeGreaterThanOrEqual(36);
  await page.screenshot({
    path: `test-results/roam-${testInfo.project.name}-walking.png`,
  });

  // Switch back to Static and verify return to home spot.
  await roamer.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: /Static/ }).click();
  await expect(widget).toHaveAttribute("data-movement-mode", "static");
  await expect
    .poll(
      async () => {
        const box = await roamer.boundingBox();
        return box
          ? Math.max(Math.abs(box.x - homeBox.x), Math.abs(box.y - homeBox.y))
          : Number.POSITIVE_INFINITY;
      },
      { timeout: 3000 },
    )
    .toBeLessThan(4);
});

test("Reduced motion keeps Byte in calm Static mode even if Roaming is saved", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(() => localStorage.setItem("dsa-studio:pet-movement-v1:guest", "roaming"));
  await page.reload({ waitUntil: "domcontentloaded" });

  const widget = page.getByTestId("dsa-pet-widget");
  await expect(widget).toHaveAttribute("data-movement-mode", "static");
  const roamer = page.getByTestId("dsa-pet-roamer");
  const before = await roamer.boundingBox();
  await page.waitForTimeout(1000);
  const after = await roamer.boundingBox();
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});
