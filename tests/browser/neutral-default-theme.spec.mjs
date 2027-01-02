import { expect, test } from "@playwright/test";

const routes = [
  { name: "Dashboard", path: "/" },
  { name: "Practice", path: "/practice" },
  { name: "Visualization Lab", path: "/visualizations" },
];

const modes = ["light", "dark"];

async function waitForRouteContent(page, path) {
  if (path === "/") {
    await expect(
      page.getByRole("heading", { name: "What will you practice today?" }),
    ).toBeVisible();
    await expect(page.locator(".dashboard-hero")).toBeVisible();
    await expect(page.locator(".dashboard-goal")).toBeVisible();
    await expect(page.locator(".dashboard-stat")).toHaveCount(4);
    await expect(page.locator(".dashboard-stat").first()).toBeVisible();
    await expect(page.locator(".dashboard-progress")).toBeVisible();
  } else if (path === "/practice") {
    await expect(page.getByRole("heading", { name: "Topics", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Browse all problems" })).toBeVisible();
  } else if (path === "/visualizations") {
    await expect(
      page.getByRole("heading", { name: "Visualization Lab", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Create a custom visualization" })).toBeVisible();
  }
}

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
  await waitForRouteContent(page, path);
}

async function blueIndigoAccents(page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const parse = (value) => {
      if (!context || !value || value === "none") return null;
      const sample = (sentinel) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = sentinel;
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      const first = sample("#000000");
      const second = sample("#ffffff");
      if (first.some((channel, index) => channel !== second[index])) {
        return { unsupported: true };
      }
      const [r, g, b, alpha] = first;
      return { r, g, b, a: alpha / 255 };
    };
    const isBlueIndigo = ({ r, g, b, a }) =>
      a > 0.05 && b > r + 24 && b > g + 12 && b - Math.min(r, g) > 32;
    const selector =
      "a, button, input, select, textarea, [role='button'], [aria-current], header, nav, aside, main section, main article, [class~='bg-card'], [class~='bg-surface'], [class~='bg-background'], [data-slot='card'], [class*='chart' i], svg, svg *, canvas";
    const findings = [];
    for (const element of document.querySelectorAll(selector)) {
      const style = getComputedStyle(element);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (
        !element.checkVisibility({
          checkOpacity: true,
          checkVisibilityCSS: true,
        })
      ) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      if ((rect.width === 0 || rect.height === 0) && !(element instanceof SVGElement)) {
        continue;
      }
      const properties = [
        "color",
        "backgroundColor",
        "borderTopColor",
        "borderRightColor",
        "borderBottomColor",
        "borderLeftColor",
        "outlineColor",
        ...(element instanceof SVGElement ? ["fill", "stroke"] : []),
      ];
      for (const property of properties) {
        const color = parse(style[property]);
        if (color?.unsupported) {
          findings.push({
            element: element.tagName.toLowerCase(),
            label: (element.getAttribute("aria-label") || element.textContent || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 80),
            property,
            value: `unsupported color format: ${style[property]}`,
          });
        } else if (color && isBlueIndigo(color)) {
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
      const gradientStops =
        style.backgroundImage.match(
          /(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^)]*\)/g,
        ) ?? [];
      for (const stop of gradientStops) {
        const color = parse(stop);
        if (color?.unsupported) {
          findings.push({
            element: element.tagName.toLowerCase(),
            label: (element.getAttribute("aria-label") || element.textContent || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 80),
            property: "backgroundImage",
            value: `unsupported color format: ${stop}`,
          });
        } else if (color && isBlueIndigo(color)) {
          findings.push({
            element: element.tagName.toLowerCase(),
            label: (element.getAttribute("aria-label") || element.textContent || "")
              .trim()
              .replace(/\s+/g, " ")
              .slice(0, 80),
            property: "backgroundImage",
            value: style.backgroundImage,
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
      "--surface",
      "--sidebar",
      "--sidebar-primary",
      "--sidebar-accent",
      "--dashboard-sky",
      "--dashboard-sky-bg",
      "--dashboard-sky-surface",
      "--dashboard-goal-surface",
      "--dashboard-violet",
      "--dashboard-violet-bg",
      "--dashboard-violet-surface",
      "--dashboard-green",
      "--dashboard-green-bg",
      "--dashboard-green-surface",
      "--dashboard-amber",
      "--dashboard-amber-bg",
      "--dashboard-amber-surface",
      "--dashboard-progress-ink",
      "--dashboard-progress-wash",
      "--dashboard-hero-bg",
      "--dashboard-hero-action",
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

async function readFocusRing(page) {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return null;
    const style = getComputedStyle(element);
    const alphaOf = (value) => {
      if (!value || value.includes("transparent")) return 0;
      const slash = value.match(/\/\s*([\d.]+)(%?)/);
      if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
      const rgba = value.match(/rgba\([^)]*,\s*([\d.]+)(%?)\)/);
      if (rgba) return Number(rgba[1]) / (rgba[2] ? 100 : 1);
      return 1;
    };
    const outlineVisible =
      style.outlineStyle !== "none" &&
      Number.parseFloat(style.outlineWidth) > 0 &&
      alphaOf(style.outlineColor) > 0;
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const channelSpreadOf = (value) => {
      if (!context || !value) return null;
      const sample = (sentinel) => {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = sentinel;
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        return [...context.getImageData(0, 0, 1, 1).data];
      };
      const first = sample("#000000");
      const second = sample("#ffffff");
      if (first.some((channel, index) => channel !== second[index])) return null;
      return Math.max(first[0], first[1], first[2]) - Math.min(first[0], first[1], first[2]);
    };
    const shadowLayers = style.boxShadow === "none" ? [] : style.boxShadow.split(/,(?![^(]*\))/);
    const visibleShadowColors = shadowLayers
      .filter((layer) => {
        const lengths = [...layer.matchAll(/-?[\d.]+px/g)].map((match) =>
          Number.parseFloat(match[0]),
        );
        return lengths.some((length) => length !== 0);
      })
      .map((layer) => {
        const color = layer.match(
          /(?:rgba?|oklch|oklab|lab|lch|hsl|hsla|color)\([^)]*\)|#[0-9a-f]{3,8}\b/i,
        )?.[0];
        return { layer: layer.trim(), color: color ?? null, spread: channelSpreadOf(color) };
      })
      .filter(({ color }) => !color || alphaOf(color) > 0);
    const shadowVisible =
      style.boxShadow !== "none" &&
      style.boxShadow.split(/,(?![^(]*\))/).some((layer) => {
        const layerLengths = [...layer.matchAll(/-?[\d.]+px/g)].map((match) =>
          Number.parseFloat(match[0]),
        );
        const layerAlphaMatches = [
          ...layer.matchAll(/rgba\([^)]*,\s*([\d.]+)\)|\/\s*([\d.]+)(%?)/g),
        ];
        return (
          layerLengths.some((length) => length !== 0) &&
          (layerAlphaMatches.length === 0
            ? !layer.includes("transparent")
            : layerAlphaMatches.some(
                (match) => Number(match[1] ?? match[2]) / (match[3] ? 100 : 1) > 0,
              ))
        );
      });
    return {
      label: (element.getAttribute("aria-label") || element.textContent || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 80),
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
      outlineSpread: outlineVisible ? channelSpreadOf(style.outlineColor) : null,
      visibleShadowColors,
      focusVisible: outlineVisible || shadowVisible,
    };
  });
}

test("Clean Slate keyboard focus ring is neutral", async ({ page }) => {
  await openWithCleanSlate(page, "/", "dark");
  await page.keyboard.press("Tab");
  const focus = await readFocusRing(page);
  expect(focus).not.toBeNull();
  expect(focus.focusVisible).toBe(true);
  if (focus.outlineSpread !== null) {
    expect(
      focus.outlineSpread,
      `focus outline should stay neutral, got ${focus.outlineColor}`,
    ).toBeLessThanOrEqual(12);
  }
  for (const { layer, color, spread } of focus.visibleShadowColors) {
    expect(color, `visible focus shadow layer should name a colour: ${layer}`).not.toBeNull();
    expect(spread, `focus shadow should stay neutral, got ${color}`).not.toBeNull();
    expect(spread, `focus shadow should stay neutral, got ${color}`).toBeLessThanOrEqual(12);
  }
  expect(await blueIndigoAccents(page)).toEqual([]);
});

test("Clean Slate scan reports colored SVG fill and stroke", async ({ page }) => {
  await openWithCleanSlate(page, "/", "light");
  await page.evaluate(() => {
    const namespace = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(namespace, "svg");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("aria-label", "Colored chart mark");
    const rect = document.createElementNS(namespace, "rect");
    rect.setAttribute("width", "24");
    rect.setAttribute("height", "24");
    rect.setAttribute("fill", "rgb(37, 99, 235)");
    rect.setAttribute("stroke", "rgb(79, 70, 229)");
    rect.setAttribute("stroke-width", "2");
    const line = document.createElementNS(namespace, "line");
    line.setAttribute("x1", "0");
    line.setAttribute("y1", "12");
    line.setAttribute("x2", "24");
    line.setAttribute("y2", "12");
    line.setAttribute("stroke", "rgb(37, 99, 235)");
    line.setAttribute("stroke-width", "2");
    svg.append(rect, line);
    document.querySelector("main").append(svg);
  });
  expect(await blueIndigoAccents(page)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ element: "rect", property: "fill" }),
      expect.objectContaining({ element: "rect", property: "stroke" }),
      expect.objectContaining({ element: "line", property: "stroke" }),
    ]),
  );
});

test("Clean Slate scan reports a coloured gradient", async ({ page }) => {
  await openWithCleanSlate(page, "/", "light");
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.textContent = "Coloured gradient";
    button.style.width = "24px";
    button.style.height = "24px";
    button.style.backgroundImage =
      "linear-gradient(rgb(37, 99, 235), rgb(79, 70, 229))";
    document.querySelector("main").append(button);
  });
  expect(await blueIndigoAccents(page)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ element: "button", property: "backgroundImage" }),
    ]),
  );
});

test("Clean Slate focus scan reports a coloured shadow", async ({ page }) => {
  await openWithCleanSlate(page, "/", "light");
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.textContent = "Coloured focus shadow";
    button.style.boxShadow = "0 0 0 3px rgb(37, 99, 235)";
    button.style.outline = "none";
    document.querySelector("main").append(button);
    button.focus();
  });
  const focus = await readFocusRing(page);
  expect(focus.visibleShadowColors).toEqual(
    expect.arrayContaining([expect.objectContaining({ spread: expect.any(Number) })]),
  );
  expect(focus.visibleShadowColors.some(({ spread }) => spread > 12)).toBe(true);
});
