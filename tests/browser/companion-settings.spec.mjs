import { expect, test } from "@playwright/test";

test("Experience Settings renders all companions, previews each, switches live, toggles visibility, and controls music", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";
  await page.addInitScript(() => {
    // Track Audio instances cleanly without depending on external audio network access.
    window.__dsaAudioStats = { created: 0, plays: 0, pauses: 0, volume: 0 };
    class StubAudio {
      constructor() {
        this.loop = false;
        this.preload = "none";
        this._volume = 0.35;
        window.__dsaAudioStats.created += 1;
      }
      get volume() {
        return this._volume;
      }
      set volume(v) {
        this._volume = v;
        window.__dsaAudioStats.volume = v;
      }
      play() {
        window.__dsaAudioStats.plays += 1;
        return Promise.resolve();
      }
      pause() {
        window.__dsaAudioStats.pauses += 1;
      }
    }
    window.Audio = StubAudio;
  });

  await page.goto("/settings", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { name: /Experience & Personalization/i })).toBeVisible();

  // Verify exact requested display sequence across settings gallery:
  // Gizmo -> Byte -> Pixel -> Mochi -> Pippin -> Rex -> Ember.
  const cardIds = await page
    .locator('[data-testid^="companion-card-"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
  expect(cardIds).toEqual([
    "companion-card-gizmo",
    "companion-card-byte",
    "companion-card-pixel",
    "companion-card-mochi",
    "companion-card-pippin",
    "companion-card-rex",
    "companion-card-ember",
  ]);

  // Confirm music toggle is REMOVED from the navbar while the pet button remains.
  const header = page.locator("header").first();
  await expect(header.getByRole("button", { name: /background music/i })).toHaveCount(0);
  const petNavBtn = header.getByRole("button", { name: /Coding companion:/i });
  await expect(petNavBtn).toBeVisible();
  if (!isMobile) {
    await petNavBtn.click();
    const popover = page.getByTestId("pet-navbar-popover");
    await expect(popover).toBeVisible();
    const quickNames = await popover
      .getByRole("group", { name: "Quick switch companion" })
      .getByRole("button")
      .allTextContents();
    expect(quickNames.map((n) => n.trim())).toEqual([
      "Gizmo",
      "Byte",
      "Pixel",
      "Mochi",
      "Pippin",
      "Rex",
      "Ember",
    ]);
    await page.screenshot({ path: "test-results/navbar-pet-popover-desktop.png" });
    await petNavBtn.click();
  }

  // Confirm no horizontal overflow on settings page.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.screenshot({
    path: `test-results/settings-${testInfo.project.name}-light.png`,
    fullPage: true,
  });

  if (!isMobile) {
    // Capture dark mode settings screenshot.
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.waitForTimeout(250);
    await page.screenshot({
      path: "test-results/settings-desktop-dark.png",
      fullPage: true,
    });
    await page.evaluate(() => document.documentElement.classList.remove("dark"));
    await page.waitForTimeout(200);

    // Preview every character and capture each preview screenshot without changing selection.
    for (const name of ["Byte", "Mochi", "Pixel", "Pippin", "Ember", "Rex", "Gizmo"]) {
      await page.getByRole("button", { name: `Preview ${name}` }).click();
      const dialog = page.getByTestId("companion-preview-dialog");
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "Preview walk" }).click();
      await page.waitForTimeout(280);
      await page.screenshot({
        path: `test-results/preview-${name.toLowerCase()}.png`,
      });
      await dialog.getByRole("button", { name: "Cancel" }).click();
      await expect(dialog).toHaveCount(0);
    }
  }

  // Selection should still be default Gizmo after closing previews.
  const widget = page.getByTestId("dsa-pet-widget");
  await expect(widget).toHaveAttribute("data-companion-id", "gizmo");

  // Choose Mochi and verify floating widget updates & persists across reload.
  await page.getByRole("button", { name: "Select Mochi" }).click();
  await expect(widget).toHaveAttribute("data-companion-id", "mochi");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-companion-id", "mochi");

  // Disable companion completely and verify it stays hidden after reload.
  await page.getByRole("switch", { name: "Enable coding companion" }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveCount(0);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("dsa-pet-widget")).toHaveCount(0);

  // Re-enable restores Mochi immediately.
  await page.getByRole("switch", { name: "Enable coding companion" }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-companion-id", "mochi");

  // Verify Reduced Animations toggle works and persists.
  await page.getByRole("button", { name: /Reduced animations/i }).click();
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-motion-pref", "reduced");
  await expect(page.getByTestId("dsa-pet-widget")).toHaveAttribute("data-movement-mode", "static");

  // Music toggle & volume slider work from Experience Settings, use a single Audio instance,
  // do not restart unnecessarily across navigation, and persist across reload.
  const musicToggle = page.getByRole("switch", { name: "Toggle background music" });
  const volumeSlider = page.getByRole("slider", { name: "Background music volume" });
  await expect(musicToggle).toBeVisible();
  await expect(musicToggle).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("music-volume-value")).toHaveText("35%");

  await musicToggle.click();
  await expect(musicToggle).toHaveAttribute("aria-checked", "true");
  await volumeSlider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByTestId("music-volume-value")).toHaveText("36%");
  const statsBeforeNav = await page.evaluate(() => ({ ...window.__dsaAudioStats }));
  expect(statsBeforeNav.created).toBe(1);
  expect(statsBeforeNav.plays).toBe(1);
  expect(statsBeforeNav.volume).toBeCloseTo(0.36, 2);

  // Navigate to dashboard and back via SPA link — single instance stays playing, zero restarts.
  if (isMobile) {
    await page.getByRole("button", { name: "Toggle Sidebar" }).click();
  }
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await expect(
    page
      .locator("header")
      .first()
      .getByRole("button", { name: /background music/i }),
  ).toHaveCount(0);
  const statsAfterNav = await page.evaluate(() => ({ ...window.__dsaAudioStats }));
  expect(statsAfterNav.created).toBe(1);
  expect(statsAfterNav.plays).toBe(1);

  // Reload preserves enabled state & volume preference cleanly.
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("switch", { name: "Toggle background music" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByTestId("music-volume-value")).toHaveText("36%");
  await page.getByRole("switch", { name: "Toggle background music" }).click();
  await expect(page.getByRole("switch", { name: "Toggle background music" })).toHaveAttribute(
    "aria-checked",
    "false",
  );
  const statsAfterOff = await page.evaluate(() => ({ ...window.__dsaAudioStats }));
  expect(statsAfterOff.created).toBe(1);
  expect(statsAfterOff.pauses).toBeGreaterThanOrEqual(1);
});
