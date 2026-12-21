import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DSAPet } from "@/components/pet/DSAPet";
import { PetStudio } from "@/components/settings/PetStudio";
import { AuthContext } from "@/lib/auth/auth-context";
import type { AuthContextType } from "@/lib/auth/types";
import { CompanionProvider } from "@/lib/pet/companion-context";
import { getCustomizationsStorageKey } from "@/lib/pet/companion-customization";
import { PetActivityProvider } from "@/lib/pet/pet-context";
import { ProgressAccessContext } from "@/lib/progress-store";

const mockNavigate = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string; href: string } }) => unknown;
  }) => select({ location: { pathname: "/", href: "/" } }),
  useNavigate: () => mockNavigate,
  Link: ({
    children,
    to,
    ...rest
  }: {
    children: React.ReactNode;
    to: string;
    [key: string]: unknown;
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/pet/pet.functions", () => ({
  syncPetState: vi.fn(),
  updatePetCosmetic: vi.fn(),
}));

const GUEST_AUTH: AuthContextType = {
  user: null,
  status: "unauthenticated",
  error: null,
  isAuthenticated: false,
  isLoading: false,
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(),
};

function renderStudioWithPet() {
  return render(
    <AuthContext.Provider value={GUEST_AUTH}>
      <ProgressAccessContext.Provider value={{ owner: "guest", ready: true, repository: null }}>
        <CompanionProvider>
          <PetActivityProvider>
            <PetStudio />
            <DSAPet />
          </PetActivityProvider>
        </CompanionProvider>
      </ProgressAccessContext.Provider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  mockNavigate.mockClear();
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
  localStorage.setItem(
    "dsa-sheet-progress-v1",
    JSON.stringify({
      "fizz-buzz": {
        completed: true,
        bookmarked: false,
        needsRevision: false,
        notes: "",
        whiteboard: "",
        completedAt: new Date().toISOString(),
        lastRevisedAt: null,
      },
    }),
  );
});

afterEach(() => {
  cleanup();
});

describe("Pet Customization Studio", () => {
  it("saves independent customizations per character, supports rename, and preserves XP", async () => {
    renderStudioWithPet();

    // Select Byte explicitly (default companion is Gizmo) and customize.
    fireEvent.click(screen.getByTestId("studio-char-byte"));
    fireEvent.click(screen.getByRole("button", { name: "Body color: Warm Peach" }));
    fireEvent.click(screen.getByRole("tab", { name: /Accessories/i }));
    fireEvent.click(screen.getByRole("button", { name: "Beanie" }));
    fireEvent.click(screen.getByRole("button", { name: "Round Glasses" }));
    fireEvent.click(screen.getByRole("tab", { name: /Name & Motion/i }));
    fireEvent.change(screen.getByLabelText(/Custom name for Byte/i), {
      target: { value: "Sunny" },
    });

    expect(screen.getByTestId("studio-unsaved-badge")).toBeTruthy();
    expect(screen.getByTestId("studio-preview-name").textContent).toBe("Sunny");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.queryByTestId("studio-unsaved-badge")).toBeNull();

    // Now switch to Mochi and customize independently.
    fireEvent.click(screen.getByTestId("studio-char-mochi"));
    fireEvent.click(screen.getByRole("tab", { name: /Accessories/i }));
    fireEvent.click(screen.getByRole("button", { name: "Mini Crown" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const stored = JSON.parse(localStorage.getItem(getCustomizationsStorageKey("guest")) ?? "{}");
    expect(stored.byte.customName).toBe("Sunny");
    expect(stored.byte.headAccessory).toBe("beanie");
    expect(stored.byte.faceAccessory).toBe("round-glasses");
    expect(stored.mochi.headAccessory).toBe("crown");

    // Verify floating companion reflects saved Mochi and preserves XP.
    fireEvent.click(screen.getByRole("button", { name: /Open Mochi/ }));
    expect(await screen.findByText("10 XP total")).toBeTruthy();
  });

  it("supports randomize, reset, and cancel without corrupting saved appearance", () => {
    renderStudioWithPet();

    fireEvent.click(screen.getByRole("button", { name: "Randomize" }));
    expect(screen.getByTestId("studio-unsaved-badge")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/settings" });
    expect(localStorage.getItem(getCustomizationsStorageKey("guest"))).toBeNull();

    // Reset works cleanly on default Gizmo preview too.
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByTestId("studio-preview-name").textContent).toBe("Gizmo");
  });
});
