
import { expect, test } from "@playwright/test";

// The Snow toggle lives in the Theme Library popover.
test.describe("snowfall visibility and layering (desktop)", () => {
  test.use({
    viewport: { width: 1440, height: 900 },
    hasTouch: false,
    isMobile: false,
  });

  async function enableSnowfall(page) {
    await page.goto("/", { waitUntil: "networkidle" });

    const themeLibraryTrigger = page.getByRole("button", {
      name: /Open theme library/i,
    });

    await expect(themeLibraryTrigger).toBeVisible();
    await themeLibraryTrigger.click();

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

    const snowfallLayer = page.locator(".snowfall-layer");

    await expect(snowfallLayer).toBeVisible();
    await expect(page.locator(".snow-particle").first()).toBeVisible();

    // Close Theme Library before testing workspace interactions.
    await page.keyboard.press("Escape");

    // Find an opaque, visible workspace surface.
    const surfaceFound = await page.locator("#workspace-main").evaluate((main) => {
      const candidates = Array.from(main.querySelectorAll("*"))
        .filter((element) => {
          const rect = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const background = style.backgroundColor;

          return (
            rect.width > 100 &&
            rect.height > 60 &&
            background !== "transparent" &&
            background !== "rgba(0, 0, 0, 0)" &&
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

      surface.setAttribute("data-testid", "snowfall-workspace-surface");
      return true;
    });

    expect(
      surfaceFound,
      "Expected a visible workspace surface with a background",
    ).toBe(true);

    const surface = page.getByTestId("snowfall-workspace-surface");
    await expect(surface).toBeVisible();

    // Verify the snowfall layer is above the workspace stacking layer.
    const layering = await snowfallLayer.evaluate((layer) => {
      const workspace = document.querySelector("#workspace-main")
        ?.closest(".z-10");

      return {
        position: getComputedStyle(layer).position,
        zIndex: Number(getComputedStyle(layer).zIndex),
        pointerEvents: getComputedStyle(layer).pointerEvents,
        workspaceZIndex: workspace
          ? Number(getComputedStyle(workspace).zIndex)
          : -1,
      };
    });

    expect(layering.position).toBe("fixed");
    expect(layering.zIndex).toBeGreaterThan(layering.workspaceZIndex);
    expect(layering.pointerEvents).toBe("none");

    // Find a real interactive workspace control.
    const control = page
      .locator("#workspace-main")
      .locator("button:visible:not(:disabled), a:visible")
      .first();

    await expect(control).toBeVisible();

    // Attach a listener so we can verify that the actual click reaches it.
    await control.evaluate((element) => {
      element.addEventListener(
        "click",
        () => {
          element.setAttribute("data-snowfall-clicked", "true");
        },
        { once: true },
      );
    });

    await control.click();

    await expect(control).toHaveAttribute(
      "data-snowfall-clicked",
      "true",
    );
  });
});
