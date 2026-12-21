import { expect, test } from "@playwright/test";

test("Ember (full-body dragon) and Rex (alpha wolf) showcase poses, walk, flight, Studio customization, and floating widgets", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";

  if (!isMobile) {
    // 1. Settings gallery showing Ember & Rex alongside all 7 companions
    await page.goto("/settings", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByRole("heading", { name: /Experience & Personalization/i }),
    ).toBeVisible();
    await expect(page.getByTestId("companion-card-ember")).toBeVisible();
    await expect(page.getByTestId("companion-card-rex")).toBeVisible();
    await page.screenshot({ path: "test-results/showcase-gallery-light.png", fullPage: true });

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({ path: "test-results/showcase-gallery-dark.png", fullPage: true });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));

    // 2. Open Pet Studio for Ember — verify horn options, scale/wing labels & uncropped poses
    await page.goto("/pet-studio", { waitUntil: "domcontentloaded" });
    await page.getByTestId("studio-char-ember").click();
    await expect(page.getByText("Scale color")).toBeVisible();
    await expect(page.getByText("Wing membrane color")).toBeVisible();

    const previewCard = page.getByRole("region", { name: "Live companion preview" });

    // 2a. Ember neutral standing pose (default Forest Emerald)
    await page.waitForTimeout(220);
    await previewCard.screenshot({ path: "test-results/ember-standing.png" });

    // 2b. Ember wings fully spread + roaring flame burst (Excited)
    await previewCard.getByRole("button", { name: "Excited" }).click();
    await page.waitForTimeout(320);
    await previewCard.screenshot({ path: "test-results/ember-wings-spread.png" });

    // 2c. Ember four-legged walking animation (two phases)
    await previewCard.getByRole("button", { name: "Preview walk" }).click();
    await page.waitForTimeout(160);
    await previewCard.screenshot({ path: "test-results/ember-walking-1.png" });
    await page.waitForTimeout(480);
    await previewCard.screenshot({ path: "test-results/ember-walking-2.png" });

    // 2d. Ember soaring flying animation (two wingbeat phases)
    await previewCard.getByRole("button", { name: "Preview flight" }).click();
    await page.waitForTimeout(180);
    await previewCard.screenshot({ path: "test-results/ember-flying-1.png" });
    await page.waitForTimeout(420);
    await previewCard.screenshot({ path: "test-results/ember-flying-2.png" });

    // Stop flight and verify custom horn style + wing membrane customization works!
    await previewCard.getByRole("button", { name: "Land" }).click();
    await page.getByRole("tab", { name: /Face/i }).click();
    await expect(page.getByRole("button", { name: /Battle Swept/i })).toBeVisible();
    await page.getByRole("button", { name: /Royal Crest/i }).click();
    await page.getByRole("tab", { name: /Colors/i }).click();
    await page.getByRole("button", { name: "Ember Crimson", exact: true }).click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: "test-results/ember-studio-custom.png" });

    // Reset back to Forest Emerald so floating widget check verifies classic fierce dragon!
    await page.getByRole("button", { name: "Reset" }).click();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("studio-status")).toContainText("Ember");

    // 3. Switch to Rex — verify coat fur labels, ear details & uncropped poses
    await page.getByTestId("studio-char-rex").click();
    await expect(page.getByText("Coat fur color")).toBeVisible();
    await expect(page.getByText("Undercoat & chest")).toBeVisible();

    // 3a. Rex neutral standing pose (Silver Alpha showing thick layered fur)
    await page.waitForTimeout(220);
    await previewCard.screenshot({ path: "test-results/rex-standing.png" });

    // 3b. Rex detailed fur & excited tail wag + ear detail (Notched + Arctic Frost)
    await page.getByRole("tab", { name: /Face/i }).click();
    await expect(page.getByRole("button", { name: /Lynx Tufted/i })).toBeVisible();
    await page.getByRole("button", { name: /Notched/i }).click();
    await page.getByRole("button", { name: "Iris color: Sky Blue" }).click();
    await page.waitForTimeout(200);
    await previewCard.screenshot({ path: "test-results/rex-fur-detail.png" });

    // 3c. Rex four-legged walking animation (two diagonal gait phases)
    await previewCard.getByRole("button", { name: "Preview walk" }).click();
    await page.waitForTimeout(160);
    await previewCard.screenshot({ path: "test-results/rex-walking-1.png" });
    await page.waitForTimeout(450);
    await previewCard.screenshot({ path: "test-results/rex-walking-2.png" });

    // Verify incompatible face accessories are hidden for Rex!
    await page.getByRole("tab", { name: /Accessories/i }).click();
    await expect(page.getByText("Face accessory")).toHaveCount(0);
    await page.getByRole("button", { name: "Bandana" }).click();
    await page.waitForTimeout(200);
    await page.screenshot({ path: "test-results/rex-studio-custom.png" });

    // Reset back to default Alpha Silver Rex and check both floating widgets on /
    await page.getByRole("button", { name: "Reset" }).click();
    await page.getByRole("button", { name: "Save" }).click();
  }

  // 4. Floating widget check for Ember and Rex on desktop & mobile!
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(page.getByTestId("dsa-pet-roamer")).toBeVisible();
  const petNavBtn = page
    .locator("header")
    .first()
    .getByRole("button", { name: /Coding companion:/i });
  await expect(petNavBtn).toBeVisible();

  await petNavBtn.click();
  const popover = page.getByTestId("pet-navbar-popover");
  await expect(popover).toBeVisible();
  await popover.getByRole("button", { name: "Ember" }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-companion-id", "ember");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(240);
  await page.screenshot({ path: `test-results/widget-ember-${testInfo.project.name}.png` });

  await petNavBtn.click();
  await expect(popover).toBeVisible();
  await popover.getByRole("button", { name: "Rex" }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-companion-id", "rex");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(240);
  await page.screenshot({ path: `test-results/widget-rex-${testInfo.project.name}.png` });

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
