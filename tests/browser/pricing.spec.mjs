import { test, expect } from "@playwright/test";

test("pricing keeps Free available and shows the real Pro renewal terms", async ({ page }) => {
  await page.goto("/pricing");
  const free = page.getByRole("region", { name: "Free", exact: true });
  const pro = page.getByRole("region", { name: "Pro", exact: true });
  await expect(free.getByRole("link", { name: "Start practicing" })).toHaveAttribute(
    "href",
    "/practice",
  );
  await expect(pro).toContainText("₹399");
  await expect(pro).toContainText("/ month");
  await expect(pro).toContainText("Renews monthly");
  await expect(page.getByRole("button", { name: /Simulate|Preview Pro/ })).toHaveCount(0);
});

test("a guest visit and forged payment search params do not grant Pro", async ({ page }) => {
  await page.goto("/pricing?paid=true&status=active&subscription_id=sub_example");
  await expect(page.getByRole("heading", { name: "Plans and pricing" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your subscription" })).toHaveCount(0);
  await expect(page.getByText("Pro active", { exact: true })).toHaveCount(0);
});
