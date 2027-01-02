import { expect, test } from "@playwright/test";
import { UNIQUE_PROBLEM_IDS } from "../../src/data/problems";

test("keyboard marking the final problem moves focus to All caught up", async ({ page }) => {
  const lastId = UNIQUE_PROBLEM_IDS[UNIQUE_PROBLEM_IDS.length - 1];
  const completedAt = "2026-12-31T10:00:00.000Z";
  await page.addInitScript(
    ({ ids, completedAt }) => {
      localStorage.setItem(
        "dsa-sheet-progress-v1",
        JSON.stringify(Object.fromEntries(ids.map((id) => [id, { completed: true, completedAt }]))),
      );
    },
    { ids: UNIQUE_PROBLEM_IDS.filter((id) => id !== lastId), completedAt },
  );

  await page.goto("/");
  const markSolved = page.getByRole("button", { name: /Mark solved/i });
  await expect(markSolved).toBeVisible();
  await markSolved.focus();
  await page.keyboard.press("Enter");

  await expect(markSolved).toHaveCount(0);
  const heading = page.getByRole("heading", { name: "All caught up" });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAttribute("aria-describedby", "all-caught-up-detail");
  await expect(page.locator("#all-caught-up-detail")).toContainText("All problems completed");
});
