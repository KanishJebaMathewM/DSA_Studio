import { expect, test } from "@playwright/test";

test("complete a Lantern Links level with keyboard navigation in Arcade", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "Mini games", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Mini games" })).toBeVisible();

  await dialog.getByRole("button", { name: /Lantern Links/ }).click();
  const game = dialog.getByTestId("lantern-links");
  await expect(game).toBeVisible();
  await expect(dialog.locator("canvas")).toHaveCount(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  const edgeBar = dialog.getByTestId("lantern-links-edges");
  const edge01 = edgeBar.locator('[data-edge-id="0-1"]');
  const edge12 = edgeBar.locator('[data-edge-id="1-2"]');
  const edge02 = edgeBar.locator('[data-edge-id="0-2"]');
  const edge23 = edgeBar.locator('[data-edge-id="2-3"]');

  await edge01.focus();
  await expect(edge01).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("data-links-used", "1");
  await expect(game).toHaveAttribute("data-components", "3");

  await page.keyboard.press("ArrowRight");
  await expect(edge12).toBeFocused();
  await page.keyboard.press("Space");
  await expect(game).toHaveAttribute("data-links-used", "2");
  await expect(game).toHaveAttribute("data-components", "2");

  // Attempt redundant 0-2 loop and confirm link budget stays unchanged and existing path is announced.
  await page.keyboard.press("ArrowRight");
  await expect(edge02).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(game).toHaveAttribute("data-links-used", "2");
  await expect(game).toHaveAttribute("data-components", "2");
  await expect(dialog.getByTestId("lantern-links-message")).toContainText(
    /Already linked .*Hearth → Mill → Market/,
  );
  await expect(
    dialog.getByTestId("lantern-links-board").locator('[data-cycle="true"]').first(),
  ).toBeVisible();

  // Move to 2-3 to connect the final tower.
  await page.keyboard.press("ArrowRight");
  await expect(edge23).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(game).toHaveAttribute("data-links-used", "3");
  await expect(game).toHaveAttribute("data-components", "1");
  await expect(game).toHaveAttribute("data-phase", "won");
  await expect(dialog.getByTestId("lantern-links-win")).toBeVisible();
});
