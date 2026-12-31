import { expect, test } from "@playwright/test";

// The Snow toggle lives in the Theme Library popover (compact mobile layout).
test.describe("snowfall visibility pause (desktop)", () => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false });

  test("snowfall pauses and resumes with document visibility state", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });

    // Open the Theme Library popover.
    const themeLibraryTrigger = page.getByRole("button", { name: /Open theme library/i });
    await expect(themeLibraryTrigger).toBeVisible();
    await themeLibraryTrigger.click();

    // Wait for the Snowfall switch to hydrate before interacting with it.
    const snowToggle = page.getByRole("switch", { name: /Snowfall/i });
    await expect(snowToggle).toBeVisible();

    await expect(snowToggle).toHaveAttribute("aria-checked", "false");
    await snowToggle.click();
    await expect(snowToggle).toHaveAttribute("aria-checked", "true");

    const snowfallLayer = page.locator(".snowfall-layer");
    const particle = page.locator(".snow-particle").first();
    await expect(snowfallLayer).toBeVisible();
    await expect(particle).toBeVisible();

    // Visible document → running (real computed animation-play-state).
    await expect
      .poll(() => snowfallLayer.evaluate((el) => el.style.getPropertyValue("--play")))
      .toBe("running");
    await expect
      .poll(() => particle.evaluate((el) => getComputedStyle(el).animationPlayState))
      .toBe("running");

    // Document becomes hidden → paused. The Snowfall handler sets --play on the
    // layer; the CSS rule animation-play-state: var(--play) on particles makes the
    // computed animation-play-state reflect the pause.
    await page.evaluate(() => {
      let state = "visible";
      Object.defineProperty(document, "visibilityState", {
        get: () => state,
        configurable: true,
      });
      state = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect
      .poll(() => snowfallLayer.evaluate((el) => el.style.getPropertyValue("--play")))
      .toBe("paused");
    await expect
      .poll(() => particle.evaluate((el) => getComputedStyle(el).animationPlayState))
      .toBe("paused");

    // Document becomes visible again → running.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        get: () => "visible",
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect
      .poll(() => snowfallLayer.evaluate((el) => el.style.getPropertyValue("--play")))
      .toBe("running");
    await expect
      .poll(() => particle.evaluate((el) => getComputedStyle(el).animationPlayState))
      .toBe("running");
  });
});
