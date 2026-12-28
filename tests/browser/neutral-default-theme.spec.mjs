import { expect, test } from "@playwright/test";

const routes = [
  { name: "Dashboard", path: "/" },
  { name: "Practice", path: "/practice" },
  { name: "Visualization Lab", path: "/visualizations" },
];

const modes = ["light", "dark"];

async function openWithCleanSlate(page, path, mode) {
  await page.addInitScript((selectedMode) => {
    localStorage.setItem("dsa-sheet-theme", selectedMode);
    localStorage.setItem("dsa-studio-theme-preset", "clean-slate");
  }, mode);
  await page.goto(path);
  await expect(page.locator("main").first()).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clean-slate");
  if (mode === "dark") {
    await expect(page.locator("html")).toHaveClass(/dark/);
  }
}

async function blueIndigoAccents(page) {
  return page.evaluate(() => {
    const parse = (value) => {
      const match = value.match(/rgba?\(([^)]+)\)/);
      if (!match) return null;
      const parts = match[1].split(/[ ,/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some(Number.isNaN)) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
    };
    const isBlueIndigo = ({ r, g, b, a }) =>
      a > 0.05 && b > r + 24 && b > g + 12 && b - Math.min(r, g) > 32;
    const selector =
      "a, button, input, select, textarea, [role='button'], [aria-current], header, nav, aside";
    const findings = [];
    for (const element of document.querySelectorAll(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") continue;
      const properties = [
        "color",
        "backgroundColor",
        "borderTopColor",
        "borderRightColor",
        "borderBottomColor",
        "borderLeftColor",
        "outlineColor",
      ];
      for (const property of properties) {
        const color = parse(style[property]);
        if (color && isBlueIndigo(color)) {
          findings.push({
            element: element.tagName.toLowerCase(),
            label: (element.getAttribute("aria-label") || element.textContent || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 80),
            property,
            value: style[property],
          });
        }
      }
    }
    return findings;
  });
}

async function neutralTokenChroma(page) {
  return page.evaluate(() => {
    const tokens = [
      "--background",
      "--foreground",
      "--card",
      "--primary",
      "--accent",
      "--ring",
      "--canvas",
      "--sidebar",
      "--sidebar-primary",
      "--sidebar-accent",
    ];
    const style = getComputedStyle(document.documentElement);
    return tokens.map((token) => {
      const value = style.getPropertyValue(token).trim();
      const oklch = value.match(/oklch\(\s*[\d.]+%?\s+([\d.]+)/);
      return { token, value, chroma: oklch ? Number(oklch[1]) : null };
    });
  });
}

for (const mode of modes) {
  for (const route of routes) {
    test(`Clean Slate ${route.name} has no blue or indigo accents in ${mode} mode`, async ({
      page,
    }) => {
      await openWithCleanSlate(page, route.path, mode);
      expect(await blueIndigoAccents(page)).toEqual([]);
      for (const { token, value, chroma } of await neutralTokenChroma(page)) {
        expect(chroma, `${token} should resolve to a neutral token, got ${value}`).not.toBeNull();
        expect(chroma, `${token} should stay neutral, got ${value}`).toBeLessThanOrEqual(0.02);
      }
    });
  }
}

test("Clean Slate stays neutral on a mobile viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openWithCleanSlate(page, "/", "light");
  expect(await blueIndigoAccents(page)).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
});

test("Clean Slate keyboard focus ring is neutral", async ({ page }) => {
  await openWithCleanSlate(page, "/", "dark");
  await page.keyboard.press("Tab");
  const focus = await page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    return {
      label: (element.getAttribute("aria-label") || element.textContent || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 80),
      outlineColor: style.outlineColor,
      outlineStyle: style.outlineStyle,
      boxShadow: style.boxShadow,
    };
  });
  expect(focus).not.toBeNull();
  expect(focus.outlineStyle !== "none" || focus.boxShadow !== "none").toBe(true);
  expect(await blueIndigoAccents(page)).toEqual([]);
});
