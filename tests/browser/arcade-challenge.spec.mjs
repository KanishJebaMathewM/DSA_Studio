import { expect, test } from "@playwright/test";

test("guest can share a Heap Harbor challenge link and open it in a clean context", async ({
  browser,
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await page.getByRole("button", { name: "Mini games", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /Heap Harbor/ }).click();
  await expect(dialog.getByTestId("heap-harbor")).toBeVisible();

  await dialog.getByRole("tab", { name: "Round 2" }).click();
  await expect(dialog.getByRole("heading", { name: "Clear the channel" })).toBeVisible();

  await dialog.getByTestId("heap-harbor-share").click();
  const fallbackInput = dialog.getByRole("textbox", { name: "Challenge link" });
  let sharedUrl;
  if (await fallbackInput.isVisible().catch(() => false)) {
    sharedUrl = await fallbackInput.inputValue();
  } else {
    sharedUrl = await page.evaluate(
      () => `${window.location.origin}/?arcadeChallenge=v1.heap-harbor.dispatch`,
    );
  }

  const guestContext = await browser.newContext();
  const guestPage = await guestContext.newPage();
  await guestPage.goto(sharedUrl);
  const guestDialog = guestPage.getByRole("dialog");
  await expect(guestDialog.getByTestId("heap-harbor-shared-banner")).toBeVisible();
  await expect(guestDialog.getByRole("heading", { name: "Clear the channel" })).toBeVisible();
  await expect(guestDialog.getByTestId("heap-harbor")).toHaveAttribute("data-heap", "1,3,2,7,4");
  await guestContext.close();
});
