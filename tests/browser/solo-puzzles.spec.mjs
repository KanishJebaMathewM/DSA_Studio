import { expect, test } from "@playwright/test";

const signal = /SignalWindow|signal-window\//;
const launch = /LaunchOrder|launch-order\//;

async function openPicker(page, touch) {
  await page.goto("/", { waitUntil: "networkidle" });
  const open = page.getByRole("button", { name: "Mini games", exact: true });
  if (touch) await open.tap();
  else {
    await open.focus();
    await page.keyboard.press("Enter");
  }
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Mini games" })).toBeVisible();
  return dialog;
}

async function tabTo(page, button) {
  for (let i = 0; i < 12; i++) {
    if (await button.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  await expect(button).toBeFocused();
}

test("complete both untimed tutorials with reduced motion and load only the chosen game", async ({
  page,
  context,
  isMobile,
}) => {
  const assets = [];
  const errors = [];
  context.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (
      /SignalWindow|LaunchOrder|PuzzleFrame|puzzle-frame|signal-window\/|launch-order\//.test(path)
    )
      assets.push(path);
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: "reduce" });
  const dialog = await openPicker(page, isMobile);
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const button = (name) => dialog.getByRole("button", { name });
  async function activate(name, key = "Enter") {
    const target = button(name);
    if (isMobile) await target.tap();
    else {
      await tabTo(page, target);
      await page.keyboard.press(key);
    }
  }
  const status = dialog.getByRole("status");
  expect(assets).toEqual([]);
  const games = [/Signal Window/, /Launch Order/];
  if (isMobile) games.reverse();
  for (const [index, name] of games.entries()) {
    const isSignal = name.test("Signal Window");
    await expect(button(name).locator("img")).toHaveJSProperty("complete", true);
    expect(
      await button(name)
        .locator("img")
        .evaluate((img) => img.naturalWidth),
    ).toBeGreaterThan(0);
    await activate(name);
    await expect(dialog.getByRole("combobox", { name: "Choose round" })).toHaveValue("0");
    expect(assets.some((path) => (isSignal ? signal : launch).test(path))).toBe(true);
    if (index === 0)
      expect(assets.some((path) => (isSignal ? launch : signal).test(path))).toBe(false);
    await expect(dialog.locator("canvas")).toHaveCount(0);
    if (isSignal) {
      await expect(status).toContainText("3 short");
      await activate("Extend right");
      await expect(status).toContainText("2 over target");
      await activate("Shrink left", "Space");
      await expect(status).toContainText("9 = 9");
    } else {
      await activate(/Blueprint/);
      await activate(/Power/, "Space");
      await activate(/Launch/);
      await expect(status).toHaveText("Launch is blocked. Missing prerequisite: C (Controls).");
      await expect(dialog.getByRole("listitem")).toHaveText(["A", "B"]);
      await activate(/Controls/);
      await activate(/Launch/, "Space");
      await expect(dialog.getByRole("listitem")).toHaveText(["A", "B", "C", "D"]);
    }
    await expect(status).toContainText("Round complete");
    await expect(button("Next round")).toBeFocused();
    await activate("Next round");
    await expect(dialog.getByRole("combobox")).toHaveValue("1");
    await activate("Restart");
    await expect(dialog.locator("h2[tabindex]")).toBeFocused();
    await activate("All games");
    await expect(button(name)).toBeFocused();
  }
  if (isMobile) await activate("Close mini games");
  else await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Mini games", exact: true })).toBeFocused();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  expect(errors).toEqual([]);
});

test("a failed implementation request can be retried after playing the other puzzle", async ({
  page,
  isMobile,
}) => {
  const dialog = await openPicker(page, isMobile);
  const first = isMobile ? /Signal Window/ : /Launch Order/;
  const second = isMobile ? /Launch Order/ : /Signal Window/;
  await dialog.getByRole("button", { name: first }).click();
  await expect(dialog.getByRole("combobox")).toBeVisible();
  await dialog.getByRole("button", { name: "All games" }).click();
  const chunk = isMobile ? "LaunchOrder" : "SignalWindow";
  // Production can request both a modulepreload and the import itself.
  const request = new RegExp("/" + chunk + "(?:-[\\w-]+\\.js|\\.tsx)");
  await page.route(request, (route) => route.abort());
  await dialog.getByRole("button", { name: second }).click();
  const alert = dialog.getByRole("alert");
  await expect(alert).toContainText("Couldn’t load the game");
  const retry = alert.getByRole("button", { name: "Try again" });
  await expect(retry).toBeInViewport();
  await page.unroute(request);
  await retry.click();
  await expect(dialog.getByRole("combobox")).toHaveValue("0");
  await expect(alert).toHaveCount(0);
  await expect(dialog.locator(isMobile ? ".launch-tasks" : ".signal-array")).toHaveCSS(
    "display",
    "grid",
  );
});

test("narrow and short layouts keep the board, explanations and controls reachable", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 320, height: 568 } : { width: 768, height: 600 });
  const dialog = await openPicker(page, isMobile);
  const activate = async (name) => {
    const target = dialog.getByRole("button", { name });
    if (isMobile) await target.tap();
    else await target.click();
  };
  for (const name of [/Launch Order/, /Signal Window/]) {
    await activate(name);
    const rounds = dialog.getByRole("combobox");
    await expect(rounds).toBeVisible();
    if (name.test("Launch Order")) {
      await activate(/Blueprint/);
      await activate(/Power/);
      await activate(/Launch/);
      await expect(dialog.getByRole("status")).toBeInViewport({ ratio: 1 });
    }
    await rounds.selectOption("4");
    expect(
      await dialog.evaluate((el) =>
        [el, ...el.querySelectorAll(".puzzle-body, .launch-tasks, .signal-array")].every(
          (part) => part.scrollWidth <= part.clientWidth,
        ),
      ),
    ).toBe(true);
    if (name.test("Launch Order")) await activate(/Landing gear/);
    await activate("Restart");
    if (name.test("Launch Order")) {
      await expect(dialog.locator(".launch-tasks")).toHaveJSProperty("scrollTop", 0);
    }
    await activate("All games");
  }
});

test("closing a puzzle preserves the active study problem and timer", async ({ page }) => {
  await page.goto("/study", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Start session" }).click();
  const problem = page.locator("#study-current");
  await expect(problem).toBeVisible();
  const title = await problem.innerText();
  await page.getByText("Focus timer", { exact: true }).click();
  await page.getByRole("button", { name: "Start timer" }).click();
  const open = page.getByRole("button", { name: "Mini games", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Signal Window/ }).click();
  await dialog.getByRole("button", { name: "Extend right" }).press("Space");
  await expect(dialog.getByRole("status")).toContainText("Too large");
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
  await expect(problem).toHaveText(title);
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  await expect(page).toHaveURL(/\/study$/);
});
