export const INTRO_SEEN_KEY = "dsa-studio:intro-seen-v1";

/**
 * Mark the product tour as exhausted (5/5 guest views) for tests that verify
 * unrelated workspace flows directly on "/".
 */
export async function seedIntroSeen(page) {
  await page.addInitScript((key) => {
    try {
      if (!localStorage.getItem(key)) {
        localStorage.setItem(
          key,
          JSON.stringify({
            version: 1,
            seenAt: "2026-12-25T00:00:00.000Z",
            viewCount: 5,
            outcome: "completed",
            owner: "test-fixture",
          }),
        );
      }
    } catch {
      // Tests that deliberately block storage should continue unaffected.
    }
  }, INTRO_SEEN_KEY);
}
