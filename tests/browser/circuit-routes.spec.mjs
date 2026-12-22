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
