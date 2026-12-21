import { expect, test } from "@playwright/test";

test("Petting, feeding treats, persistence, and independent SFX settings work cleanly", async ({
  page,
}, testInfo) => {
  // Seed 2 solved guest catalog problems so the user starts with 2 treats.
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const nowIso = new Date().toISOString();
  await page.evaluate((iso) => {
    localStorage.setItem(
      "dsa-sheet-progress-v1",
      JSON.stringify({
        "two-sum": {
          completed: true,
          bookmarked: false,
          needsRevision: false,
          notes: "",
          completedAt: iso,
          lastRevisedAt: null,
        },
        "flood-fill": {
          completed: true,
          bookmarked: false,
          needsRevision: false,
          notes: "",
          completedAt: iso,
          lastRevisedAt: null,
        },
      }),
    );
  }, nowIso);
  await page.reload({ waitUntil: "domcontentloaded" });

  const widget = page.getByTestId("dsa-pet-widget");
  await expect(page.getByTestId("dsa-pet-roamer")).toBeVisible();
  await page.getByRole("button", { name: /Open Gizmo/ }).click();

  const panel = page.getByRole("region", { name: "Gizmo companion panel" });
  await expect(panel).toBeVisible();
  await expect(panel.getByTestId("pet-treat-balance")).toHaveText("×2");

  // Pet interaction plays affectionate reaction without affecting treats.
  await panel.getByRole("button", { name: "Pet Gizmo" }).click();
  await expect(widget).toHaveAttribute("data-interaction", "petting");
  await expect(panel.getByTestId("pet-treat-balance")).toHaveText("×2");
  await page.screenshot({ path: `test-results/pet-interactions-pet-${testInfo.project.name}.png` });

  // Feed 1 treat -> balance drops to ×1 and persists after reload.
  await panel.getByRole("button", { name: /Feed Gizmo Microchip Cookie/ }).click();
  await expect(widget).toHaveAttribute("data-interaction", "eating");
  await expect(panel.getByTestId("pet-treat-balance")).toHaveText("×1");
  await page.screenshot({
    path: `test-results/pet-interactions-feed-${testInfo.project.name}.png`,
  });

  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Open Gizmo/ }).click();
  await expect(page.getByTestId("pet-treat-balance")).toHaveText("×1");

  // Independent companion SFX setting in Experience Settings.
  await page.goto("/settings", { waitUntil: "domcontentloaded" });
  const sfxSwitch = page.getByRole("switch", { name: "Toggle companion sound effects" });
  const musicSwitch = page.getByRole("switch", { name: "Toggle background music" });
  await expect(sfxSwitch).toHaveAttribute("aria-checked", "true");
  await expect(musicSwitch).toHaveAttribute("aria-checked", "false");

  await sfxSwitch.click();
  await expect(sfxSwitch).toHaveAttribute("aria-checked", "false");
  await expect(musicSwitch).toHaveAttribute("aria-checked", "false");

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByRole("switch", { name: "Toggle companion sound effects" }),
  ).toHaveAttribute("aria-checked", "false");
  await expect(page.getByRole("switch", { name: "Toggle background music" })).toHaveAttribute(
    "aria-checked",
    "false",
  );

  // Confirm no horizontal overflow on desktop or mobile.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
