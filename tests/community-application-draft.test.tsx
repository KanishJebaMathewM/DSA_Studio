import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  communityDraftKey,
  loadCommunityDraft,
  saveCommunityDraft,
} from "@/lib/community-application-draft";
import { Route } from "@/routes/apply";

const mocks = vi.hoisted(() => ({
  auth: {
    user: { id: "user-a", name: "User A" },
    isAuthenticated: true,
    isLoading: false,
  },
  online: true,
  search: { role: "ambassador" as "ambassador" | "contributor", ref: undefined },
  membership: vi.fn(),
  submit: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options, useSearch: () => mocks.search }),
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/AppShell", () => ({
  AppShell: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/components/CommunityGithubAccess", () => ({
  CommunityGithubAccess: () => <button type="button">Connect GitHub</button>,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/use-online", () => ({ useOnline: () => mocks.online }));
vi.mock("@/lib/community.functions", () => ({
  resolveCommunityMembership: mocks.membership,
  submitCommunityApplication: mocks.submit,
}));

const readyMembership = {
  verifiedGithubLogin: "user-a-gh",
  githubId: "301",
  referralCode: null,
  roles: [],
};

function renderApply() {
  const client = new QueryClient();
  const Page = Route.options.component!;
  return render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  sessionStorage.clear();
  mocks.auth.user = { id: "user-a", name: "User A" };
  mocks.search.role = "ambassador";
  mocks.online = true;
  mocks.membership.mockReset().mockResolvedValue({ status: "ready", membership: readyMembership });
  mocks.submit.mockReset();
});

afterEach(cleanup);

describe("community application draft persistence (#249)", () => {
  it("restores role-specific draft after reload and keeps accounts isolated", async () => {
    const view = renderApply();
    const answer = "I will organize weekly mock interviews and study sessions on campus.";
    const nameInput = (await screen.findByLabelText("Name")) as HTMLInputElement;
    const answerInput = screen.getByLabelText(
      /Who would you bring together/,
    ) as HTMLTextAreaElement;

    fireEvent.change(nameInput, { target: { value: "Anjali Custom" } });
    fireEvent.change(answerInput, { target: { value: answer } });

    // Unmount and remount to simulate a page reload for the same account.
    view.unmount();
    const reloaded = renderApply();
    expect(((await screen.findByLabelText("Name")) as HTMLInputElement).value).toBe(
      "Anjali Custom",
    );
    expect(
      (screen.getByLabelText(/Who would you bring together/) as HTMLTextAreaElement).value,
    ).toBe(answer);

    // Switch account -> must not leak user-a's draft.
    reloaded.unmount();
    mocks.auth.user = { id: "user-b", name: "User B" };
    renderApply();
    expect(((await screen.findByLabelText("Name")) as HTMLInputElement).value).toBe("User B");
    expect(
      (screen.getByLabelText(/Who would you bring together/) as HTMLTextAreaElement).value,
    ).toBe("");
  });

  it("keeps draft on failed submit, clears only submitted role on success, and supports discard", async () => {
    const ambassadorAnswer = "Ambassador plan with at least thirty characters for campus learners.";
    const contributorAnswer =
      "Contributor plan with at least thirty characters for improving DSA Studio.";
    saveCommunityDraft("user-a", {
      version: 1,
      name: "Anjali A",
      answers: { ambassador: ambassadorAnswer, contributor: contributorAnswer },
    });

    mocks.submit.mockRejectedValueOnce(new Error("Network error")).mockResolvedValueOnce({
      ok: true,
      membership: {
        ...readyMembership,
        roles: [{ role: "ambassador", acceptedAt: "2026-12-27" }],
      },
    });

    renderApply();
    await screen.findByRole("button", { name: "Submit application" });
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));
    await screen.findByRole("alert");

    // Failed submission retains the draft in sessionStorage.
    expect(loadCommunityDraft("user-a").answers.ambassador).toBe(ambassadorAnswer);

    // Successful submission clears only the submitted role and preserves contributor draft.
    fireEvent.click(screen.getByRole("button", { name: "Submit application" }));
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: /You're a DSA Studio ambassador/ })).toBeTruthy(),
    );
    const afterSuccess = loadCommunityDraft("user-a");
    expect(afterSuccess.answers.ambassador).toBe("");
    expect(afterSuccess.answers.contributor).toBe(contributorAnswer);

    // Discard clears the remaining contributor draft.
    cleanup();
    mocks.search.role = "contributor";
    renderApply();
    fireEvent.click(await screen.findByRole("button", { name: "Discard draft" }));
    expect(sessionStorage.getItem(communityDraftKey("user-a"))).toBeNull();
  });

  it("preserves a deliberately cleared name on reload when an answer draft is saved", async () => {
    const view = renderApply();
    const answer = "I will run weekly problem-solving clinics for first-year students.";
    const nameInput = (await screen.findByLabelText("Name")) as HTMLInputElement;
    const answerInput = screen.getByLabelText(
      /Who would you bring together/,
    ) as HTMLTextAreaElement;

    expect(nameInput.value).toBe("User A");
    fireEvent.change(nameInput, { target: { value: "" } });
    fireEvent.change(answerInput, { target: { value: answer } });

    view.unmount();
    renderApply();
    expect(((await screen.findByLabelText("Name")) as HTMLInputElement).value).toBe("");
    expect(
      (screen.getByLabelText(/Who would you bring together/) as HTMLTextAreaElement).value,
    ).toBe(answer);
  });

  it("persists a name-only clear across reload and lets Discard restore the profile name", async () => {
    const view = renderApply();
    const nameInput = (await screen.findByLabelText("Name")) as HTMLInputElement;
    expect(nameInput.value).toBe("User A");

    fireEvent.change(nameInput, { target: { value: "" } });
    expect(sessionStorage.getItem(communityDraftKey("user-a"))).not.toBeNull();
    expect(screen.getByRole("button", { name: "Discard draft" })).toBeTruthy();

    // Reload with only the name cleared -> empty name must remain cleared.
    view.unmount();
    renderApply();
    expect(((await screen.findByLabelText("Name")) as HTMLInputElement).value).toBe("");

    // Discard restores the profile fallback name and deletes the draft entry.
    fireEvent.click(screen.getByRole("button", { name: "Discard draft" }));
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("User A");
    expect(sessionStorage.getItem(communityDraftKey("user-a"))).toBeNull();
  });
});
