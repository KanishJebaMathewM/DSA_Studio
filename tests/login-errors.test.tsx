import type { ReactNode } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Route } from "../src/routes/login";

const mocks = vi.hoisted(() => ({
  useSearch: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({
    options,
    useSearch: mocks.useSearch,
  }),

  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    isAuthenticated: false,
  }),
}));

vi.mock("@/components/auth/OAuthSignInButtons", () => ({
  OAuthSignInButtons: () => null,
}));

const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

function renderLogin(error?: string) {
  mocks.useSearch.mockReturnValue({
    next: "/",
    error,
  });

  const LoginPage = Route.options.component;

  if (!LoginPage) {
    throw new Error("Login component is unavailable");
  }

  return render(<LoginPage />);
}

afterEach(() => {
  cleanup();
});

describe("Login error handling", () => {
  it.each(["__proto__", "constructor", "toString", "unknown_error"])(
    "shows the generic fallback for %s",
    (error) => {
      renderLogin(error);

      expect(screen.getByRole("alert").textContent).toBe(FALLBACK_MESSAGE);
    },
  );

  it("displays the correct message for a known error", () => {
    renderLogin("authentication_failed");

    expect(screen.getByRole("alert").textContent).toBe("Authentication failed. Please try again.");
  });

  it("does not show an alert when no error is present", () => {
    renderLogin();

    expect(screen.queryByRole("alert")).toBeNull();
  });
});
