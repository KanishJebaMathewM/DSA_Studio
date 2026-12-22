import { expect, test } from "@playwright/test";

test("play Circuit Routes without WebGL and return to the picker", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  const workspaceHeading = page.getByRole("heading", { name: "Dashboard" });
  await expect(workspaceHeading).toBeVisible();

  await page.getByRole("button", { name: "Mini games", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Mini games" })).toBeVisible();
  await dialog.getByRole("button", { name: /Circuit Routes/ }).click();

  const game = dialog.getByTestId("circuit-routes");
  await expect(game).toBeVisible();
  await expect(dialog.locator("canvas")).toHaveCount(0);
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

  await dialog.getByRole("button", { name: /^Node B,/ }).click();
  await dialog.getByRole("button", { name: /^Node C,/ }).click();
  await dialog.getByRole("button", { name: /^Node D,/ }).click();
  await dialog.getByRole("button", { name: /^Node E,/ }).click();
  await dialog.getByTestId("circuit-routes-submit").click();
  await expect(game).toHaveAttribute("data-phase", "solved");

  await dialog.getByRole("button", { name: "All games" }).click();
  await expect(dialog.getByRole("heading", { name: "Mini games" })).toBeVisible();
  await page.getByRole("button", { name: "Close mini games" }).click();
  await expect(workspaceHeading).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test("arrow navigation moves browser focus and Enter selects the focused node", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "Mini games", exact: true }).click();

  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Circuit Routes/ }).click();

  const game = dialog.getByTestId("circuit-routes");
  await expect(game).toBeVisible();

  const nodeB = dialog.getByRole("button", { name: /^Node B,/ });
  const nodeC = dialog.getByRole("button", { name: /^Node C,/ });

  await nodeB.click();

  const direction = await page.evaluate(() => {
    const b = document.querySelector('[data-node-id="B"]');
    const c = document.querySelector('[data-node-id="C"]');

    if (!b || !c) throw new Error("Expected nodes B and C");

    const bRect = b.getBoundingClientRect();
    const cRect = c.getBoundingClientRect();

    const dx = cRect.x - bRect.x;
    const dy = cRect.y - bRect.y;

    return Math.abs(dx) >= Math.abs(dy)
      ? dx >= 0
        ? "ArrowRight"
        : "ArrowLeft"
      : dy >= 0
        ? "ArrowDown"
        : "ArrowUp";
  });

  await page.keyboard.press(direction);

  // Verify that browser focus actually moves to node C.
  await expect(nodeC).toBeFocused();

  // Enter must select C, not the previously focused node.
  await page.keyboard.press("Enter");

  await expect(game).toHaveAttribute("data-route", /C$/);
});
