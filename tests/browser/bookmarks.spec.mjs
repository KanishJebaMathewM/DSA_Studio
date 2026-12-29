import { expect, test } from "@playwright/test";

test("switch between flat list and topic view by keyboard, deduplicate multi-topic bookmark, and filter consistently", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const entry = (overrides = {}) => ({
      completed: false,
      needsRevision: false,
      bookmarked: true,
      notes: "",
      whiteboard: "",
      completedAt: null,
      lastRevisedAt: null,
      ...overrides,
    });
    localStorage.setItem(
      "dsa-sheet-progress-v1",
      JSON.stringify({
        // Appears in both Two Pointers (canonical first placement) and Linked Lists.
        "linked-list-cycle": entry({ completed: true }),
        // Appears in Prefix Sum (Medium, LeetCode).
        "subarray-sum-equals-k": entry({ completed: false }),
        // Appears in Graphs — BFS & DFS (Easy, GFG).
        "gfg-bfs": entry({ completed: false, needsRevision: true }),
      }),
    );
  });

  await page.goto("/bookmarks");
  await expect(page.getByRole("heading", { level: 2, name: "Bookmarks" })).toBeVisible();

  const status = page.locator("main").getByRole("status");
  await expect(status).toHaveText("Showing 3 of 3 bookmarks");

  const listTab = page.getByRole("tab", { name: "List" });
  const topicTab = page.getByRole("tab", { name: "By topic" });
  await expect(listTab).toHaveAttribute("aria-selected", "true");

  // Multi-topic bookmark appears exactly once in the visible list view.
  await expect(
    page.getByRole("link", { name: "Linked List Cycle (Floyd's)" }).locator("visible=true"),
  ).toHaveCount(1);

  // Switch to topic view using keyboard navigation on the tablist.
  await listTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(topicTab).toHaveAttribute("aria-selected", "true");
  await expect(topicTab).toBeFocused();
  await expect(page).toHaveURL(/view=topic/);
  await expect(status).toHaveText("Showing 3 of 3 bookmarks across 3 topics");

  // Multi-topic bookmark appears once, under Two Pointers (not duplicated under Linked Lists).
  await expect(page.getByRole("heading", { name: /Two Pointers\s*1/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Linked Lists/ })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Linked List Cycle (Floyd's)" }).locator("visible=true"),
  ).toHaveCount(1);

  // Filter by platform = GFG and verify topic view updates counts and groups.
  await page.getByRole("combobox", { name: "Platform" }).click();
  await page.getByRole("option", { name: "GFG" }).click();
  await expect(status).toHaveText("Showing 1 of 3 bookmarks across 1 topic");
  await expect(page.getByRole("heading", { name: /Graphs — BFS & DFS\s*1/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Two Pointers/ })).toHaveCount(0);

  // Empty filter result shows clear empty state in topic view.
  await page.getByRole("combobox", { name: "Difficulty" }).click();
  await page.getByRole("option", { name: "Hard" }).click();
  await expect(status).toHaveText("Showing 0 of 3 bookmarks");
  await expect(page.getByText("No bookmarks match your filters")).toBeVisible();

  // Switch back to List view via keyboard while empty state is active.
  await topicTab.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(listTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("No bookmarks match your filters")).toBeVisible();
  await expect(status).toHaveText("Showing 0 of 3 bookmarks");

  // Return to topic view and clear filters — topic view should remain selected.
  await page.keyboard.press("ArrowRight");
  await expect(topicTab).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Clear filters" }).first().click();
  await expect(page).toHaveURL(/view=topic/);
  await expect(status).toHaveText("Showing 3 of 3 bookmarks across 3 topics");
});
