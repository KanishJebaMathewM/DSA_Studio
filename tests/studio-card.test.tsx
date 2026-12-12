import { afterEach, expect, it, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { cardSchema, handleFor, importStats, type Card } from "@/lib/studio-card";
import { ProfileCard } from "@/components/profile/ProfileCard";

const card: Card = {
  name: "Ada",
  photo: "",
  tagline: "Learning graphs",
  palette: "Lagoon",
  links: [{ site: "GitHub", handle: "ada", stars: 42, value: 5 }],
  stats: { solved: 30, total: 100, activeDays: 5, currentStreak: 3, longestStreak: 4 },
};
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("limits published fields and destinations", () => {
  expect(handleFor("LeetCode", "https://leetcode.com/u/ada/")).toBe("ada");
  expect(handleFor("CodeChef", "@ada")).toBe("ada");
  expect(handleFor("GitHub", "https://github.com/../other")).toBe("");
  expect(cardSchema.parse({ ...card, email: "private", notes: "draft" })).toEqual(card);
  expect(cardSchema.safeParse({ ...card, photo: "https://example.com/image" }).success).toBe(false);
  expect(
    cardSchema.safeParse({ ...card, links: [{ ...card.links[0], handle: "../private" }] }).success,
  ).toBe(false);
});
it("flips between platform links and a practice snapshot", () => {
  render(<ProfileCard card={card} />);
  expect(screen.getByRole("link").getAttribute("href")).toBe("https://github.com/ada");
  fireEvent.click(screen.getByRole("button", { name: "Flip to Studio stats" }));
  expect(screen.getByLabelText("Coding profiles").hasAttribute("inert")).toBe(true);
  expect(screen.getByLabelText("Studio progress").hasAttribute("inert")).toBe(false);
  expect(screen.getByText("30")).toBeTruthy();
});
it("sums stars across repository pages and loads Codeforces rating", async () => {
  const fetch = vi.fn();
  for (const payload of [
    { public_repos: 101 },
    Array(100).fill({ stargazers_count: 1 }),
    [{ stargazers_count: 20 }],
    { result: [{ rating: 1410 }] },
  ])
    fetch.mockResolvedValueOnce({ ok: true, json: async () => payload });
  vi.stubGlobal("fetch", fetch);
  expect(await importStats("GitHub", "ada")).toEqual({ value: 101, stars: 120 });
  expect(await importStats("Codeforces", "ada")).toEqual({ value: 1410, stars: null });
  await expect(importStats("GitHub", "bad/url")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(4);
});
