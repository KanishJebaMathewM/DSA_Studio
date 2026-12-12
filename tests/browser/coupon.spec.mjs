import { test, expect } from "@playwright/test";
test("sample coupon can be corrected and removed", async ({ page }) => {
  await page.goto("/pricing");
  const code = page.getByLabel("Coupon code");
  const checkout = page.getByRole("button", { name: /Simulate .* checkout/ });
  const original = await checkout.innerText();
  await code.fill("invalid");
  await code.press("Enter");
  await expect(page.getByText(/Unknown code/)).toBeVisible();
  await code.fill(" studio20 ");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(checkout).not.toHaveText(original);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(checkout).toHaveText(original);
});
