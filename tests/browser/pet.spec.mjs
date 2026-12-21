import { expect, test } from "@playwright/test";

const SAMPLE_PROBLEM_IDS = [
  "fizz-buzz",
  "count-primes",
  "palindrome-number",
  "two-sum",
  "flood-fill",
  "number-of-islands",
  "max-area-of-island",
  "island-perimeter",
  "number-of-enclaves",
  "rotting-oranges",
  "01-matrix",
  "surrounded-regions",
  "word-search",
  "shortest-bridge",
  "number-of-provinces",
  "clone-graph",
  "employee-importance",
  "is-graph-bipartite",
  "keys-and-rooms",
  "all-paths-from-source-to-target",
  "course-schedule",
  "course-schedule-ii",
];

function buildProgress(ids, completedAtIso) {
  const map = {};
  for (const id of ids) {
    map[id] = {
      completed: true,
      bookmarked: false,
      needsRevision: false,
      notes: "",
      whiteboard: "",
      completedAt: completedAtIso,
      lastRevisedAt: null,
    };
  }
  return JSON.stringify(map);
}

test("Byte floating widget opens, reacts, closes via Escape, and respects light/dark themes", async ({
  page,
}, testInfo) => {
  const isMobile = testInfo.project.name === "mobile";
  await page.goto("/", { waitUntil: "domcontentloaded" });

  const roamer = page.getByTestId("dsa-pet-roamer");
  await expect(roamer).toBeVisible();

  const trigger = roamer.getByRole("button", { name: /Open Gizmo/ });
  await expect(trigger).toBeInViewport();

  // Check collapsed widget fits comfortably without horizontal overflow.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.screenshot({
    path: `test-results/after-collapsed-${testInfo.project.name}-light.png`,
  });

  await trigger.click();
  const panel = page.getByRole("region", { name: "Gizmo companion panel" });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Gizmo" })).toBeVisible();
  await expect(panel.getByRole("progressbar")).toBeVisible();

  const panelBox = await panel.boundingBox();
  const viewport = page.viewportSize();
  expect(panelBox).not.toBeNull();
  expect(panelBox.x).toBeGreaterThanOrEqual(0);
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width + 1);
  expect(panelBox.y).toBeGreaterThanOrEqual(0);
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(viewport.height + 1);

  // Interactive tap triggers playful reaction & dialogue.
  await panel.getByRole("button", { name: "Tap Gizmo to say hi" }).click();
  await expect(panel.getByText("Have you tried turning O(n²) off and on again?")).toBeVisible();
  await page.waitForTimeout(180);

  await page.screenshot({
    path: `test-results/after-${testInfo.project.name}-light.png`,
  });

  // Switch to dark mode and let theme transitions settle before capture.
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `test-results/after-${testInfo.project.name}-dark.png`,
  });

  // Escape closes and returns focus to trigger button.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.screenshot({
    path: `test-results/after-collapsed-${testInfo.project.name}-dark.png`,
  });

  if (isMobile) {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
  }
});

test("Byte visually renders happy, sleepy, missing, thinking, grad-cap, and celebration moods", async ({
  page,
  viewport,
}) => {
  test.skip(viewport.width < 1000, "Mood gallery screenshots run on desktop.");

  const now = Date.now();
  const iso = (daysAgo) => new Date(now - daysAgo * 86_400_000).toISOString();

  // 1. Happy + Star Pin (10 solved recently)
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.evaluate(
    (payload) => localStorage.setItem("dsa-sheet-progress-v1", payload),
    buildProgress(SAMPLE_PROBLEM_IDS.slice(0, 10), iso(0.1)),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  const panel = page.getByRole("region", { name: "Gizmo companion panel" });
  await expect(panel.getByText("Happy")).toBeVisible();
  await page.waitForTimeout(260);
  await page.screenshot({ path: "test-results/mood-happy-desktop.png" });

  // 2. Graduation cap cosmetic (22 solved recently)
  await page.evaluate(
    (payload) => {
      localStorage.setItem("dsa-sheet-progress-v1", payload);
    },
    buildProgress(SAMPLE_PROBLEM_IDS.slice(0, 22), iso(0.1)),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel.getByText("Gizmo is Level 3!")).toBeVisible();
  await page.waitForTimeout(260);
  await page.screenshot({ path: "test-results/cosmetic-gradcap-desktop.png" });

  // 3. Sleepy (4 days inactive)
  await page.evaluate(
    (payload) => {
      localStorage.setItem("dsa-sheet-progress-v1", payload);
    },
    buildProgress(SAMPLE_PROBLEM_IDS.slice(0, 3), iso(4)),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel.getByText("Sleepy")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/mood-sleepy-desktop.png" });

  // 4. Missing you (9 days inactive)
  await page.evaluate(
    (payload) => {
      localStorage.setItem("dsa-sheet-progress-v1", payload);
    },
    buildProgress(SAMPLE_PROBLEM_IDS.slice(0, 3), iso(9)),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel.getByText("Missing you")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/mood-missing-desktop.png" });

  // 5. Problem-solve celebration on /problems (real checkbox solve!)
  await page.evaluate(() => localStorage.removeItem("dsa-sheet-progress-v1"));
  await page.goto("/problems", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("dsa-pet-roamer")).toBeVisible();
  const firstCheckbox = page.getByRole("checkbox", { name: /Mark .* as completed/ }).first();
  await expect(firstCheckbox).toBeVisible();
  await firstCheckbox.click();
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel.getByText("Excited")).toBeVisible();
  await page.waitForTimeout(240);
  await page.screenshot({ path: "test-results/mood-celebration-desktop.png" });

  // 6. Thinking mood on /study (start a study session!)
  await page.goto("/study", { waitUntil: "domcontentloaded" });
  await expect(page.getByTestId("dsa-pet-roamer")).toBeVisible();
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByRole("heading", { name: "Session queue" })).toBeVisible();
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(panel.getByText("Thinking")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "test-results/mood-thinking-desktop.png" });
});

test("Byte respects prefers-reduced-motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const rootGroup = page.locator('[data-testid="dsa-pet-widget"] .byte-layer-root').first();
  await expect(rootGroup).toBeVisible();
  const animationName = await rootGroup.evaluate((el) => getComputedStyle(el).animationName);
  expect(animationName).toBe("none");
});

test("Byte avoids overlapping the break reminder when both are visible", async ({ page }) => {
  await page.addInitScript(() => {
    const key = "dsa-studio:break-time";
    if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, String(30 * 60_000));
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const reminder = page.getByRole("complementary", { name: "Break reminder" });
  await expect(reminder).toBeVisible({ timeout: 30_000 });
  const roamer = page.getByTestId("dsa-pet-roamer");
  await expect(roamer).toBeVisible();
  await expect
    .poll(async () => {
      const reminderBox = await reminder.boundingBox();
      const roamerBox = await roamer.boundingBox();
      if (!reminderBox || !roamerBox) return false;
      return roamerBox.y + roamerBox.height <= reminderBox.y + 1;
    })
    .toBe(true);
});
