import { expect, test } from "@playwright/test";

const palettes = [
  { id: "muted-plum", name: "Muted Plum", light: "#79546f", dark: "#d1a9ca" },
  { id: "warm-paper", name: "Warm Paper", light: "#8b5c27", dark: "#e4bb82" },
];

function luminance(hex) {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((channel) => parseInt(channel, 16) / 255);
  const [r, g, b] = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

for (const palette of palettes) {
  test(`${palette.name} is selectable, accessible and persists across workspace routes`, async ({
    page,
  }, testInfo) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    const root = page.locator("html");
    const library = page.getByRole("button", { name: "Open theme library" });
    const statusBefore = await root.evaluate((element) =>
      getComputedStyle(element).getPropertyValue("--easy"),
    );
    // The server renders the header before the client restores theme preferences.
    // The toggle's icon is deliberately absent until that restoration completes.
    await expect(
      page.getByRole("button", { name: "Switch to night mode" }).locator("svg"),
    ).toBeVisible({ timeout: 30_000 });
    await library.click();
    await expect(library).toHaveAttribute("aria-expanded", "true");
    const option = page.getByRole("button", { name: new RegExp(palette.name) });
    await expect(option).toBeVisible();
    await expect(option.locator("[data-theme-preview]")).toHaveCSS(
      "background-color",
      palette.id === "muted-plum" ? "rgb(248, 243, 247)" : "rgb(246, 240, 229)",
    );
    if (testInfo.project.name === "mobile") {
      await option.tap();
    } else {
      await option.focus();
      await option.press("Enter");
    }
    await expect(option).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Background Artwork", { exact: true })).toHaveCount(0);
    await expect(root).toHaveAttribute("data-theme-artwork", "false");
    await expect(root).toHaveAttribute("data-theme", palette.id);
    await page.keyboard.press("Escape");
    expect(
      await root.evaluate((element) => getComputedStyle(element).getPropertyValue("--easy")),
    ).toBe(statusBefore);

    for (const mode of ["light", "dark"]) {
      if (mode === "dark") {
        const toggle = page.getByRole("button", { name: "Switch to night mode" });
        await expect(toggle.locator("svg")).toBeVisible({ timeout: 30_000 });
        await toggle.click();
        await expect(root).toHaveClass(/\bdark\b/);
      }
      for (const route of ["/", "/practice", "/visualizations"]) {
        await page.goto(route);
        await expect(root).toHaveAttribute("data-theme", palette.id);
        await expect(root).toHaveAttribute("data-theme-artwork", "false");
        const tokens = await root.evaluate((element) => {
          const styles = getComputedStyle(element);
          // CSS minifiers may represent the same color as shorthand hex or a
          // named color. Normalize each rendered token to six-digit sRGB hex.
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 1;
          const context = canvas.getContext("2d");
          function readColor(key) {
            const token = styles.getPropertyValue(`--${key}`).trim();
            if (!CSS.supports("color", token))
              throw new Error(`Invalid color for --${key}: ${token}`);
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = token;
            context.fillRect(0, 0, 1, 1);
            const rgb = Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
            return `#${rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
          }
          return Object.fromEntries(
            [
              "primary",
              "primary-foreground",
              "card",
              "foreground",
              "muted",
              "muted-foreground",
              "input",
              "background",
              "ring",
            ].map((key) => [key, readColor(key)]),
          );
        });
        expect(tokens.primary).toBe(palette[mode]);
        expect(contrast(tokens.primary, tokens["primary-foreground"])).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens.foreground, tokens.card)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens["muted-foreground"], tokens.muted)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(tokens.ring, tokens.card)).toBeGreaterThanOrEqual(3);
        expect(contrast(tokens.input, tokens.background)).toBeGreaterThanOrEqual(3);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          page.viewportSize().width,
        );
      }
    }
  });
}
