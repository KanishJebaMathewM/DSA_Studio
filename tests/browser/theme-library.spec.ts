import { expect, test } from "@playwright/test";

const FULL_ARTWORK_RE = /\/themes\/[^/]+\/(day|night)\.webp$/;

test("opens compactly inside the viewport, avoids inactive full-size artwork, and closes on Escape", async ({
  page,
  viewport,
}) => {
  const themeRequests: string[] = [];
  page.on("request", (req) => {
    if (req.url().includes("/themes/")) {
      themeRequests.push(req.url());
    }
  });

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /Switch to (day|night) mode/ }).locator("svg"),
  ).toBeVisible();

  const trigger = page.getByRole("button", { name: "Open theme library" });
  await trigger.click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  if (box && viewport) {
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  expect(themeRequests.filter((url) => FULL_ARTWORK_RE.test(new URL(url).pathname))).toEqual([]);

  await dialog.getByRole("button", { name: /Copper Canyon/ }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "cozy-room");
  await expect(page.locator("html")).toHaveAttribute("data-theme-artwork", "true");

  await dialog.getByRole("switch", { name: "Background Artwork" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme-artwork", "false");

  await dialog.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("switches themes on Dashboard, Practice, and Visualization Lab without horizontal overflow or header shift", async ({
  page,
}) => {
  const cases = [
    { path: "/", label: /Cedar Vale/, preset: "greenhouse-studio" },
    { path: "/practice", label: /Blue Hour City/, preset: "mountain-observatory" },
    { path: "/visualizations", label: /Clean Slate/, preset: "clean-slate" },
  ];

  for (const { path, label, preset } of cases) {
    await page.goto(path);
    await expect(
      page.getByRole("button", { name: /Switch to (day|night) mode/ }).locator("svg"),
    ).toBeVisible();

    const banner = page.getByRole("banner");
    const initialBox = await banner.boundingBox();

    await page.getByRole("button", { name: "Open theme library" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: label }).click();

    await expect(page.locator("html")).toHaveAttribute("data-theme", preset);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const box = await banner.boundingBox();
    expect(box?.y).toBe(initialBox?.y);
    expect(box?.height).toBe(initialBox?.height);
  }
});

test("keeps every preset scrollable and selectable on a short 640x320 viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /Switch to (day|night) mode/ }).locator("svg"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Open theme library" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();

  const presetsGroup = dialog.getByRole("group", { name: "Theme presets" });
  const groupBox = await presetsGroup.boundingBox();
  expect(groupBox?.height ?? 0).toBeGreaterThanOrEqual(80);
  const effectsBox = await dialog.locator("[data-slot='theme-effects-section']").boundingBox();
  expect(groupBox).not.toBeNull();
  expect(effectsBox).not.toBeNull();
  expect((groupBox?.y ?? 0) + (groupBox?.height ?? 0)).toBeLessThanOrEqual(effectsBox?.y ?? 0);

  const blueHour = dialog.getByRole("button", { name: /Blue Hour City/ });
  await blueHour.scrollIntoViewIfNeeded();
  await blueHour.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "mountain-observatory");

  const copper = dialog.getByRole("button", { name: /Copper Canyon/ });
  await copper.scrollIntoViewIfNeeded();
  await copper.click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "cozy-room");
});
