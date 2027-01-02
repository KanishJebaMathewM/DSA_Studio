
import { expect, test } from "@playwright/test";

// The Snow toggle lives in the Theme Library popover.
test.describe("snowfall visibility and layering (desktop)", () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    hasTouch: false,
    isMobile: false,
  });

  async function openThemeLibrary(page) {
    const trigger = page.getByRole("button", {
      name: /Open theme library/i,
    });

    await expect(trigger).toBeVisible();
    await trigger.click();
  }

  async function enableSnowfall(page) {
    await page.goto("/", { waitUntil: "networkidle" });
    await openThemeLibrary(page);

    const snowToggle = page.getByRole("switch", {
      name: /Snowfall/i,
    });

    await expect(snowToggle).toBeVisible();

    if ((await snowToggle.getAttribute("aria-checked")) !== "true") {
      await snowToggle.click();
    }

    await expect(snowToggle).toHaveAttribute("aria-checked", "true");

    return snowToggle;
  }

  test("snowfall pauses and resumes with document visibility state", async ({
    page,
  }) => {
    await enableSnowfall(page);

    const snowfallLayer = page.locator(".snowfall-layer");
    const particle = page.locator(".snow-particle").first();

    await expect(snowfallLayer).toBeVisible();
    await expect(particle).toBeVisible();

    // Visible document -> running.
    await expect
      .poll(() =>
        snowfallLayer.evaluate((el) =>
          el.style.getPropertyValue("--play"),
        ),
      )
      .toBe("running");

    await expect
      .poll(() =>
        particle.evaluate(
          (el) => getComputedStyle(el).animationPlayState,
        ),
      )
      .toBe("running");

    // Document becomes hidden -> paused.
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
      .poll(() =>
        snowfallLayer.evaluate((el) =>
          el.style.getPropertyValue("--play"),
        ),
      )
      .toBe("paused");

    await expect
      .poll(() =>
        particle.evaluate(
          (el) => getComputedStyle(el).animationPlayState,
        ),
      )
      .toBe("paused");

    // Document becomes visible again -> running.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        get: () => "visible",
        configurable: true,
      });

      document.dispatchEvent(new Event("visibilitychange"));
    });

    await expect
      .poll(() =>
        snowfallLayer.evaluate((el) =>
          el.style.getPropertyValue("--play"),
        ),
      )
      .toBe("running");

    await expect
      .poll(() =>
        particle.evaluate(
          (el) => getComputedStyle(el).animationPlayState,
        ),
      )
      .toBe("running");
  });

  test("snowfall renders above opaque workspace surfaces without blocking interactions", async ({
    page,
  }) => {
    await enableSnowfall(page);

    // Disable Background Artwork so the test covers the normal workspace.
    const artworkToggle = page.getByRole("switch", {
      name: /Background Artwork/i,
    });

    await expect(artworkToggle).toBeVisible();

    if ((await artworkToggle.getAttribute("aria-checked")) === "true") {
      await artworkToggle.click();
    }

    await expect(artworkToggle).toHaveAttribute("aria-checked", "false");

    const snowfallLayer = page.locator(".snowfall-layer");

    await expect(snowfallLayer).toBeVisible();
    await expect(page.locator(".snow-particle").first()).toBeVisible();

    // Close Theme Library.
    await page.keyboard.press("Escape");

    // Find an actual opaque workspace surface.
    const surfaceFound = await page.locator("#workspace-main").evaluate((main) => {
      const candidates = Array.from(main.querySelectorAll("*"))
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const background = style.backgroundColor;

          const isOpaque =
            background !== "transparent" &&
            background !== "rgba(0, 0, 0, 0)" &&
            !background.endsWith(" / 0)");

          return (
            rect.width > 100 &&
            rect.height > 60 &&
            isOpaque &&
            style.visibility !== "hidden" &&
            style.display !== "none"
          );
        })
        .sort((a, b) => {
          const first = a.getBoundingClientRect();
          const second = b.getBoundingClientRect();

          return (
            second.width * second.height -
            first.width * first.height
          );
        });

      const surface = candidates[0];

      if (!surface) return false;

      surface.setAttribute("data-testid", "snowfall-opaque-surface");
      return true;
    });

    expect(
      surfaceFound,
      "Expected an opaque workspace surface with a visible background",
    ).toBe(true);

    const surface = page.getByTestId("snowfall-opaque-surface");
    await expect(surface).toBeVisible();

    // Verify stacking ancestry, not just numeric z-index values.
    const layering = await snowfallLayer.evaluate((layer) => {
      const backdrop = document.querySelector(".workspace-backdrop");
      const workspace = document.querySelector("#workspace-main")
        ?.closest(".z-10");

      return {
        position: getComputedStyle(layer).position,
        zIndex: Number(getComputedStyle(layer).zIndex),
        pointerEvents: getComputedStyle(layer).pointerEvents,
        workspaceZIndex: workspace
          ? Number(getComputedStyle(workspace).zIndex)
          : -1,
        insideBackdrop: Boolean(backdrop?.contains(layer)),
        sharesParentWithWorkspace:
          Boolean(workspace && layer.parentElement === workspace.parentElement),
      };
    });

    expect(layering.position).toBe("fixed");
    expect(layering.insideBackdrop).toBe(false);
    expect(layering.sharesParentWithWorkspace).toBe(true);
    expect(layering.zIndex).toBeGreaterThan(layering.workspaceZIndex);
    expect(layering.pointerEvents).toBe("none");

    // Verify that a snow particle actually overlaps the opaque surface.
    // The sibling stacking-context assertions above establish that the
    // snowfall layer is painted above the workspace.
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const surface = document.querySelector(
              '[data-testid="snowfall-opaque-surface"]',
            );

            const particles = Array.from(
              document.querySelectorAll(".snow-particle"),
            );

            if (!surface || particles.length === 0) return false;

            const surfaceRect = surface.getBoundingClientRect();

            return particles.some((particle) => {
              const rect = particle.getBoundingClientRect();

              return (
                rect.width > 0 &&
                rect.height > 0 &&
                rect.right > surfaceRect.left &&
                rect.left < surfaceRect.right &&
                rect.bottom > surfaceRect.top &&
                rect.top < surfaceRect.bottom
              );
            });
          }),
        { timeout: 15000 },
      )
      .toBe(true);

    // Verify that clicks pass through the snowfall layer.
    const control = page
      .locator("#workspace-main")
      .locator("button:visible:not(:disabled), a:visible")
      .first();

    await expect(control).toBeVisible();

    // Store click delivery on window so it survives SPA route changes.
    await page.evaluate(() => {
      window.__snowfallClickDelivered = false;
    });

    await control.evaluate((element) => {
      element.addEventListener(
        "click",
        () => {
          window.__snowfallClickDelivered = true;
        },
        { once: true },
      );
    });

    await control.click();

    await expect
      .poll(() =>
        page.evaluate(() => window.__snowfallClickDelivered),
      )
      .toBe(true);
  });
});
