import { expect, test } from "@playwright/test";

test("Gizmo Muse/Dots mini robot showcase across moods, Studio colors, and floating widgets", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";

  if (!isMobile) {
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("companion-card-gizmo")).toBeVisible();
    await page.screenshot({ path: "test-results/gizmo-gallery-light.png", fullPage: true });

    await page.goto("/pet-studio", { waitUntil: "domcontentloaded" });
    await page.getByTestId("studio-char-gizmo").click();
    const previewCard = page.getByRole("region", { name: "Live companion preview" });

    // 1. Default ultra-cute Muse/Dots idle pose (cyan LED eyes + porcelain shell)
    await page.waitForTimeout(240);
    await previewCard.screenshot({ path: "test-results/gizmo-idle.png" });

    // 2. Excited radiant smile eyes + rosy blush + hover halo
    await previewCard.getByRole("button", { name: "Excited" }).click();
    await page.waitForTimeout(240);
    await previewCard.screenshot({ path: "test-results/gizmo-excited.png" });

    // 3. Thinking dot-dot-dot OLED screen animation
    await previewCard.getByRole("button", { name: "Thinking" }).click();
    await page.waitForTimeout(220);
    await previewCard.screenshot({ path: "test-results/gizmo-thinking.png" });

    // 4. Missing-you glowing heart LED eyes
    await previewCard.getByRole("button", { name: "Missing" }).click();
    await page.waitForTimeout(220);
    await previewCard.screenshot({ path: "test-results/gizmo-missing.png" });

    // 5. Sleepy cozy arcs
    await previewCard.getByRole("button", { name: "Sleepy" }).click();
    await page.waitForTimeout(220);
    await previewCard.screenshot({ path: "test-results/gizmo-sleepy.png" });

    // 6. Hover / flight with soft cyan levitation halo
    await previewCard.getByRole("button", { name: "Preview flight" }).click();
    await page.waitForTimeout(240);
    await previewCard.screenshot({ path: "test-results/gizmo-hover.png" });
    await previewCard.getByRole("button", { name: "Land" }).click();

    // 7. Customized Gizmo in Pet Studio (berry pink LEDs + Lavender Core + Sparkly eyes)
    await page.getByRole("button", { name: "Lavender Core", exact: true }).click();
    await page.getByRole("tab", { name: /Face/i }).click();
    await page.getByRole("button", { name: "Iris color: Soft Berry" }).click();
    await page.getByRole("button", { name: /Sparkly/i }).click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/gizmo-studio-custom.png" });

    // Save default cute Gizmo to check floating widget
    await page.getByRole("button", { name: "Reset" }).click();
    await page.getByRole("button", { name: "Save" }).click();
  }

  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByTestId("dsa-pet-roamer")).toBeVisible();
  const petNavBtn = page
    .locator("header")
    .first()
    .getByRole("button", { name: /Coding companion:/i });
  await petNavBtn.click();
  const popover = page.getByTestId("pet-navbar-popover");
  await expect(popover).toBeVisible();
  await popover.getByRole("button", { name: "Gizmo" }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-companion-id", "gizmo");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(240);
  await page.screenshot({ path: `test-results/widget-gizmo-${testInfo.project.name}.png` });

  if (!isMobile) {
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({ path: "test-results/widget-gizmo-desktop-dark.png" });
  }
});
