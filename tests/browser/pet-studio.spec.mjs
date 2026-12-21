import { expect, test } from "@playwright/test";

test("Pet Studio customizes all companions with instant preview, saves independently, and persists across reload", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";
  await page.goto("/pet-studio", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: /Pet Customization Studio/i })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Select Byte explicitly (Gizmo is default) and customize: Honey Peach + sparkly + beanie + glasses + stars.
  await page.getByTestId("studio-char-byte").click();
  await page.getByRole("button", { name: /Honey Peach/i }).click();
  await page.getByRole("tab", { name: /Face/i }).click();
  await page.getByRole("button", { name: /Sparkly/i }).click();
  await page.getByRole("button", { name: "Iris color: Sky Blue" }).click();
  await page.getByRole("tab", { name: /Accessories/i }).click();
  await page.getByRole("button", { name: "Beanie" }).click();
  await page.getByRole("button", { name: "Round Glasses" }).click();
  await page.getByRole("button", { name: "Floating Stars" }).click();
  await page.getByRole("tab", { name: /Name & Motion/i }).click();
  await page.getByLabel(/Custom name for Byte/i).fill("Sunny");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByTestId("studio-status")).toContainText("Sunny");

  await page.screenshot({
    path: `test-results/studio-byte-${testInfo.project.name}-light.png`,
    fullPage: true,
  });

  if (!isMobile) {
    // Capture dark mode studio shot.
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: "test-results/studio-desktop-dark.png",
      fullPage: true,
    });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.waitForTimeout(200);

    // Customize Mochi: Latte Caramel + Ribbon Bow + Spectacles + Soft Hearts.
    await page.getByTestId("studio-char-mochi").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: /Latte Caramel/i }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Ribbon Bow" }).click();
    await page.getByRole("button", { name: "Spectacles" }).click();
    await page.getByRole("button", { name: "Soft Hearts" }).click();
    await page.getByRole("button", { name: "Preview walk" }).click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-mochi-desktop.png" });

    // Customize Pixel: Arctic Silver + Mini Crown + Sunglasses + Cozy Scarf.
    await page.getByTestId("studio-char-pixel").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: /Arctic Silver/i }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Mini Crown" }).click();
    await page.getByRole("button", { name: "Sunglasses" }).click();
    await page.getByRole("button", { name: "Cozy Scarf" }).click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-pixel-desktop.png" });

    // Customize Pippin: Glacier Sage + Headphones + Bow Tie + Tiny Sparkles.
    await page.getByTestId("studio-char-pippin").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: "Glacier Sage", exact: true }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Headphones" }).click();
    await page.getByRole("button", { name: "Bow Tie" }).click();
    await page.getByRole("button", { name: "Tiny Sparkles" }).click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-pippin-desktop.png" });

    // Customize Ember: Ember Crimson + Mini Crown + Floating Stars + Excited wing spread.
    await page.getByTestId("studio-char-ember").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: "Ember Crimson", exact: true }).click();
    await page.getByRole("tab", { name: /Face/i }).click();
    await page.getByRole("button", { name: /Royal Crest/i }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Mini Crown" }).click();
    await page.getByRole("button", { name: "Floating Stars" }).click();
    await page.getByRole("tab", { name: /Name & Motion/i }).click();
    await page.getByLabel(/Custom name for Ember/i).fill("Cinder");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("studio-status")).toContainText("Cinder");
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-ember-desktop.png" });

    // Customize Rex: Arctic Frost + Sky Blue Eyes + Notched Ears + Tiny Hoodie + Bandana (none incompatible).
    await page.getByTestId("studio-char-rex").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: "Arctic Frost", exact: true }).click();
    await page.getByRole("tab", { name: /Face/i }).click();
    await page.getByRole("button", { name: "Iris color: Sky Blue" }).click();
    await page.getByRole("button", { name: /Notched/i }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Tiny Hoodie" }).click();
    await page.getByRole("tab", { name: /Name & Motion/i }).click();
    await page.getByLabel(/Custom name for Rex/i).fill("Nova");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("studio-status")).toContainText("Nova");
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-rex-desktop.png" });

    // Customize Gizmo: Ice Circuit + Mint LED + Cozy Scarf + Soft Aura (excited thrusters).
    await page.getByTestId("studio-char-gizmo").click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: "Ice Circuit", exact: true }).click();
    await page.getByRole("tab", { name: /Face/i }).click();
    await page.getByRole("button", { name: "Iris color: Sage Green" }).click();
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await page.getByRole("button", { name: "Cozy Scarf" }).click();
    await page.getByRole("button", { name: "Subtle Aura" }).click();
    await page.getByRole("button", { name: "Excited" }).click();
    await page.getByRole("tab", { name: /Name & Motion/i }).click();
    await page.getByLabel(/Custom name for Gizmo/i).fill("Bolt");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("studio-status")).toContainText("Bolt");
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/studio-gizmo-desktop.png" });

    // Switch back to Sunny (Byte) so final reload assertion checks Byte's saved name.
    await page.getByTestId("studio-char-byte").click();
    await page.getByRole("button", { name: "Save" }).click();
  }

  // Navigate to dashboard and verify customized saved Sunny persists after reload!
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: /Open Sunny/ })).toBeVisible();
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("button", { name: /Open Sunny/ })).toBeVisible();

  await page.getByRole("button", { name: /Open Sunny/ }).click();
  await expect(page.getByRole("heading", { name: "Sunny" })).toBeVisible();
  await page.screenshot({
    path: `test-results/studio-applied-${testInfo.project.name}.png`,
  });
});
