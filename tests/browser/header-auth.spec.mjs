import { expect, test } from "@playwright/test";

test("guests can log in or sign up from the top right and return to the current page", async ({
  page,
}) => {
  await page.goto("/pricing");
  const banner = page.getByRole("banner");
  const entry = banner.getByRole("link", { name: "Log in / Sign up" });
  await expect(entry).toBeInViewport();
  const header = await banner.boundingBox();
  const button = await entry.boundingBox();
  expect(header.x + header.width - button.x - button.width).toBeLessThan(18);
  expect(button.y - header.y).toBeLessThan(20);
  await entry.click();
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get("next")).toBe("/pricing");
  await expect(page.getByRole("button", { name: "Continue with GitHub" })).toBeVisible();
});
