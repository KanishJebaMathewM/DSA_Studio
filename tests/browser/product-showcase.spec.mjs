import { expect, test } from "@playwright/test";
import { INTRO_SEEN_KEY } from "./intro-fixture.mjs";

const SHOWCASE_NAME = "DSA Studio product showcase";

function readSeenRecord(page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, INTRO_SEEN_KEY);
}

test("first visit persists viewCount immediately and stops after 5 guest visits", async ({
  page,
}) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: SHOWCASE_NAME });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("data-scene-id", "welcome");
  await expect(dialog.getByRole("button", { name: "Unmute tour audio" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(dialog.getByText(/demo data/i)).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Skip" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /Continue/ })).toBeVisible();

  // Seen record must be incremented BEFORE finishing or skipping.
  expect((await readSeenRecord(page))?.viewCount).toBe(1);
  expect((await readSeenRecord(page))?.outcome).toBe("presented");

  // Reloads 2..5 still show the tour and advance viewCount.
  for (let visit = 2; visit <= 5; visit++) {
    await page.reload();
    await expect(dialog).toBeVisible();
    expect((await readSeenRecord(page))?.viewCount).toBe(visit);
  }

  // Visit 6 skips the tour automatically and enters the Dashboard.
  await page.reload();
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect((await readSeenRecord(page))?.viewCount).toBe(5);
});

test("Skip records skipped outcome and clicking outside dismisses the popup", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: SHOWCASE_NAME });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Skip" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  expect((await readSeenRecord(page))?.outcome).toBe("skipped");
  expect((await readSeenRecord(page))?.viewCount).toBe(1);

  // Visit 2: clicking the dimmed backdrop outside the popup closes it cleanly.
  await page.reload();
  await expect(dialog).toBeVisible();
  await page.mouse.click(4, 4);
  await expect(dialog).toHaveCount(0);
  expect((await readSeenRecord(page))?.outcome).toBe("skipped");
  expect((await readSeenRecord(page))?.viewCount).toBe(2);
});

test("completing the 7-scene UI tour works as a floating popup with zero horizontal overflow", async ({
  page,
}) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: SHOWCASE_NAME });
  await expect(dialog).toBeVisible();

  const assertNoOverflow = async () => {
    const metrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
  };

  // Floating popup over the visible workspace (not edge-to-edge).
  const box = await dialog.boundingBox();
  const vp = page.viewportSize();
  expect(box?.x).toBeGreaterThan(0);
  expect(box?.y).toBeGreaterThan(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThan(vp?.width ?? 0);
  expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThan(vp?.height ?? 0);

  // Scene 1: Workspace welcome
  await expect(dialog).toHaveAttribute("data-scene-id", "welcome");
  await expect(dialog.getByText("Your entire DSA workspace.")).toBeVisible();
  await assertNoOverflow();

  // Scene 2: Dashboard
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "dashboard");
  await dialog.getByRole("button", { name: /Solved/ }).click();
  await expect(dialog.getByText(/Every checked problem updates/)).toBeVisible();
  await assertNoOverflow();

  // Scene 3: Topics
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "topics");
  await dialog.getByRole("button", { name: /Arrays/ }).click();
  await expect(dialog.getByText("Arrays · Level 1")).toBeVisible();
  await assertNoOverflow();

  // Scene 4: Visualization Lab
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "lab");
  await dialog.getByRole("button", { name: "3D + time" }).click();
  await expect(dialog.getByText("Pinned comparison frame")).toBeVisible();
  await assertNoOverflow();

  // Scene 5: Study tools
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "tools");
  await expect(dialog.getByRole("heading", { name: "Study Sessions" })).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Revision Queue" })).toBeVisible();
  await assertNoOverflow();

  // Scene 6: Extras (Themes, Arcade, Sign-in required labels)
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "extras");
  await expect(dialog.getByRole("heading", { name: "My Sheets & Sharing" })).toBeVisible();
  await expect(dialog.getByText("Sign-in required")).toHaveCount(2);
  await expect(dialog.getByRole("heading", { name: "Mini-Game Arcade" })).toBeVisible();
  await assertNoOverflow();

  // Scene 7: Launch
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "launch");
  await assertNoOverflow();
  await dialog.getByRole("button", { name: "Continue to Workspace" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  expect((await readSeenRecord(page))?.outcome).toBe("completed");
});

test("concurrent tabs coordinate so at most one shows and viewCount increments once", async ({
  context,
}) => {
  const pageA = await context.newPage();
  const pageB = await context.newPage();

  await Promise.all([pageA.goto("/"), pageB.goto("/")]);

  await expect(pageA.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  await expect(pageB.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();

  await expect
    .poll(async () => {
      const a = await pageA.getByRole("dialog", { name: SHOWCASE_NAME }).count();
      const b = await pageB.getByRole("dialog", { name: SHOWCASE_NAME }).count();
      return a + b;
    })
    .toBe(1);

  expect((await readSeenRecord(pageA))?.viewCount).toBe(1);

  await pageA.close();
  await pageB.close();
});

test("unavailable persistent storage skips the showcase and enters the workspace cleanly", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("Storage disabled", "SecurityError");
      },
    });
  });

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: SHOWCASE_NAME })).toHaveCount(0);
});

test("animation bundle failure falls back smoothly into the usable workspace", async ({ page }) => {
  await page.route(/ProductShowcase.*\.js(?:\?|$)/, (route) => route.abort("failed"));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: SHOWCASE_NAME })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();
});

test("shared deep links, direct lessons, workspace routes, and auth query params bypass the showcase", async ({
  page,
}) => {
  for (const path of [
    "/s/demo-shared-link",
    "/visualizations/binary-search",
    "/problems",
    "/?problem=palindrome-number",
    "/?code=oauth-code&next=%2F",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("dialog", { name: SHOWCASE_NAME })).toHaveCount(0);
    expect(await readSeenRecord(page)).toBeNull();
  }
});

test("sound toggle starts muted, only initializes AudioContext on unmute, and toggles back", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__introAudioCount = 0;
    const NativeAudioContext = window.AudioContext;
    if (NativeAudioContext) {
      window.AudioContext = class extends NativeAudioContext {
        constructor(...args) {
          super(...args);
          window.__introAudioCount += 1;
        }
      };
    }
  });

  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: SHOWCASE_NAME });
  await expect(dialog).toBeVisible();
  const soundButton = dialog.getByRole("button", { name: "Unmute tour audio" });
  await expect(soundButton).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.__introAudioCount)).toBe(0);

  await soundButton.click();
  const muteButton = dialog.getByRole("button", { name: "Mute tour audio" });
  await expect(muteButton).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => page.evaluate(() => window.__introAudioCount)).toBe(1);

  await muteButton.click();
  await expect(dialog.getByRole("button", { name: "Unmute tour audio" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
});

test("reduced motion disables animations, starts paused, and supports full keyboard navigation", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: SHOWCASE_NAME });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("data-reduced-motion", "true");
  await expect(dialog.getByRole("button", { name: "Play showcase" })).toBeVisible();
  await expect(dialog.locator(".intro-bar-grow").first()).toHaveCSS("animation-name", "none");

  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-scene-id", "dashboard");
  await page.keyboard.press("End");
  await expect(dialog).toHaveAttribute("data-scene-id", "launch");
  await page.keyboard.press("Home");
  await expect(dialog).toHaveAttribute("data-scene-id", "welcome");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "What will you practice today?" })).toBeVisible();
});
