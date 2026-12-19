/**
 * Unit tests for the dirty draft registry in progress-store.
 * No mocks — tests the real implementation.
 */
import { describe, expect, it } from "vitest";

import { hasDirtyDrafts, hasVolatileProgress, registerDirtyDraft } from "../src/lib/progress-store";

describe("dirty draft registry", () => {
  it("hasDirtyDrafts returns false initially", () => {
    expect(hasDirtyDrafts()).toBe(false);
  });

  it("registerDirtyDraft makes hasDirtyDrafts return true", () => {
    const unregister = registerDirtyDraft("two-sum", "account:user-1");
    expect(hasDirtyDrafts()).toBe(true);
    unregister();
  });

  it("unregister cleanup resets hasDirtyDrafts to false", () => {
    const unregister = registerDirtyDraft("two-sum", "account:user-1");
    expect(hasDirtyDrafts()).toBe(true);
    unregister();
    expect(hasDirtyDrafts()).toBe(false);
  });

  it("unregister is idempotent — calling twice does not throw", () => {
    const unregister = registerDirtyDraft("two-sum", "account:user-1");
    unregister();
    expect(() => unregister()).not.toThrow();
    expect(hasDirtyDrafts()).toBe(false);
  });

  it("drafts for different owners are tracked independently", () => {
    const u1 = registerDirtyDraft("two-sum", "account:user-1");
    const u2 = registerDirtyDraft("binary-search", "account:user-2");
    expect(hasDirtyDrafts()).toBe(true);
    u1();
    expect(hasDirtyDrafts()).toBe(true);
    u2();
    expect(hasDirtyDrafts()).toBe(false);
  });

  it("hasVolatileProgress reflects dirty drafts when no cloud repo", () => {
    // No cloud repo attached — hasVolatileProgress relies solely on hasDirtyDrafts.
    const unregister = registerDirtyDraft("two-sum", "account:user-1");
    expect(hasVolatileProgress()).toBe(true);
    unregister();
    expect(hasVolatileProgress()).toBe(false);
  });
});
