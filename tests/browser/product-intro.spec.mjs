import { expect, test } from "@playwright/test";
import http from "node:http";

const STORAGE_KEY = "dsa-studio:product-intro-v1";
const MOCK_USER_ID = "22222222-2222-4222-8222-222222222222";
const MOCK_RETURNING_ID = "33333333-3333-4333-8333-333333333333";

function makeMockJwt(userId, email) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    sub: userId,
    aud: "authenticated",
    role: "authenticated",
    email,
    exp: Math.floor(Date.now() / 1000) + 3600,
    iat: Math.floor(Date.now() / 1000),
    user_metadata: { full_name: "Demo Tester", user_name: "demo-tester" },
  });
  return `${header}.${payload}.test-signature`;
}

function makeSupabaseCookieValue(userId, email) {
  const accessToken = makeMockJwt(userId, email);
  const session = {
    access_token: accessToken,
    refresh_token: "mock-refresh-token",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user: {
      id: userId,
      aud: "authenticated",
      role: "authenticated",
      email,
      app_metadata: { provider: "github", providers: ["github"] },
      user_metadata: { full_name: "Demo Tester", user_name: "demo-tester" },
      created_at: "2026-01-01T00:00:00.000Z",
    },
  };
  return "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
}

function startMockSupabaseServer(port = 54321) {
  const profiles = new Map([
    [MOCK_USER_ID, { id: MOCK_USER_ID, product_intro_seen_at: null }],
    [
      MOCK_RETURNING_ID,
      { id: MOCK_RETURNING_ID, product_intro_seen_at: "2026-12-20T09:00:00.000Z" },
    ],
  ]);

  const userFromAuth = (req) => {
    const auth = req.headers.authorization ?? "";
    const token = auth.replace(/^Bearer\s+/i, "");
    const parts = token.split(".");
    if (parts.length < 2) return null;
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
      return {
        id: payload.sub,
        aud: "authenticated",
        role: "authenticated",
        email: payload.email ?? "demo@example.test",
        app_metadata: { provider: "github", providers: ["github"] },
        user_metadata: payload.user_metadata ?? {},
        created_at: "2026-01-01T00:00:00.000Z",
      };
    } catch {
      return null;
    }
  };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "*");
    res.setHeader("access-control-allow-methods", "GET,POST,PATCH,OPTIONS");
    res.setHeader("content-type", "application/json");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === "/auth/v1/user") {
      const user = userFromAuth(req);
      if (!user) {
        res.writeHead(401);
        res.end(JSON.stringify({ message: "Invalid JWT" }));
        return;
      }
      res.writeHead(200);
      res.end(JSON.stringify(user));
      return;
    }

    if (url.pathname === "/rest/v1/profiles") {
      const user = userFromAuth(req);
      const idFilter = url.searchParams.get("id")?.replace(/^eq\./, "") ?? user?.id;
      const row = idFilter ? profiles.get(idFilter) : undefined;
      if (!user || !row || user.id !== row.id) {
        res.writeHead(404);
        res.end(JSON.stringify({ message: "Not found" }));
        return;
      }

      if (req.method === "GET") {
        const accept = req.headers.accept ?? "";
        res.writeHead(200);
        res.end(JSON.stringify(accept.includes("vnd.pgrst.object") ? row : [row]));
        return;
      }

      if (req.method === "PATCH") {
        let raw = "";
        req.on("data", (chunk) => {
          raw += chunk;
        });
        req.on("end", () => {
          const patch = raw ? JSON.parse(raw) : {};
          const nullOnly = url.searchParams.get("product_intro_seen_at") === "is.null";
          if (nullOnly && row.product_intro_seen_at !== null) {
            res.writeHead(200);
            res.end(JSON.stringify([]));
            return;
          }
          if (typeof patch.product_intro_seen_at === "string") {
            row.product_intro_seen_at = patch.product_intro_seen_at;
          }
          profiles.set(row.id, row);
          const accept = req.headers.accept ?? "";
          res.writeHead(200);
          res.end(JSON.stringify(accept.includes("vnd.pgrst.object") ? row : [row]));
        });
        return;
      }
    }

    if (url.pathname === "/rest/v1/user_progress") {
      res.writeHead(200);
      res.end(JSON.stringify([]));
      return;
    }

    res.writeHead(200);
    res.end(JSON.stringify([]));
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => {
      resolve({
        profiles,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

test("first visit walks through the interactive showcase, completes, and does not replay", async ({
  page,
}) => {
  await page.goto("/");
  const overlay = page.getByTestId("product-intro-overlay");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("data-scene-id", "workspace");
  await expect(dialog.getByRole("button", { name: "Unmute sound effects" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await expect(dialog.getByText("Your entire DSA workspace.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Skip" })).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Continue" })).toBeInViewport();

  // Seen record is already persisted before completion
  const seenBeforeFinish = await page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, STORAGE_KEY);
  expect(seenBeforeFinish?.seen).toBe(true);

  // Scene 02: Lab interactive stepper + 2D/3D toggle
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "lab");
  await dialog.getByRole("button", { name: /Next step/ }).click();
  await expect(dialog.getByText(/Step 4 \/ 5/)).toBeVisible();
  await dialog.getByRole("button", { name: "3D + time" }).click();
  await expect(dialog.getByRole("button", { name: "3D + time" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Scene 03: Library carries same problem
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "library");
  await expect(dialog.getByText("Shortest Route to Harbor")).toBeVisible();

  // Scene 04: Annotated whiteboard
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "whiteboard");
  await dialog.getByRole("button", { name: "Hide annotations" }).click();
  await expect(dialog.getByRole("button", { name: "Show annotations" })).toBeVisible();
  await dialog.getByRole("button", { name: "Show annotations" }).click();

  // Scene 05: Study session -> progress + SM-2 revision
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "study");
  await dialog.getByRole("button", { name: /Easy/ }).click();
  await expect(dialog.getByText("15 / 42")).toBeVisible();
  await expect(dialog.getByText(/Next review in 4 days/)).toBeVisible();

  // Scene 06: Extras labels sign-in required features
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "extras");
  await expect(dialog.getByText("Sign-in required")).toHaveCount(2);

  // Scene 07: Finish into workspace
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog).toHaveAttribute("data-scene-id", "start");
  await dialog.getByRole("button", { name: "Continue to Workspace" }).click();
  await expect(overlay).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();

  // Repeat visit skips intro
  await page.reload();
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
});

test("refresh mid-intro still counts as seen and does not replay", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("product-intro-overlay")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
});

test("Skip dismisses the intro and persists seen across reloads", async ({ page }) => {
  await page.goto("/");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Skip" }).click();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);

  const stored = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
    STORAGE_KEY,
  );
  expect(stored.seen).toBe(true);
  expect(stored.status).toBe("skipped");

  await page.reload();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
});

test("concurrent tabs show the intro in at most one tab", async ({ context }) => {
  const pageA = await context.newPage();
  const pageB = await context.newPage();

  await Promise.all([pageA.goto("/"), pageB.goto("/")]);
  await pageA.waitForTimeout(800);
  await pageB.waitForTimeout(800);

  const countA = await pageA.getByTestId("product-intro-overlay").count();
  const countB = await pageB.getByTestId("product-intro-overlay").count();
  expect(countA + countB).toBe(1);
});

test("unavailable storage continues directly into the workspace", async ({ page }) => {
  await page.addInitScript(() => {
    const deny = () => {
      throw new DOMException("Access denied", "SecurityError");
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => ({
        getItem: deny,
        setItem: deny,
        removeItem: deny,
        clear: deny,
        key: deny,
        get length() {
          deny();
        },
      }),
    });
  });

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
});

test("animation bundle failure continues directly into the workspace", async ({ page }) => {
  await page.route("**/assets/ProductIntroShowcase-*.js", (route) => route.abort());
  await page.route("**/src/components/intro/ProductIntroShowcase.tsx*", (route) => route.abort());

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Browse problems" })).toBeVisible();
  await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
});

test("deep links and shared routes bypass the intro completely", async ({ page }) => {
  for (const path of [
    "/problems?problem=binary-search",
    "/visualizations/binary-search",
    "/s/invalid-demo-token",
    "/auth/callback",
  ]) {
    await page.goto(path);
    await expect(page.getByTestId("product-intro-overlay")).toHaveCount(0);
  }
});

test("keyboard navigation and reduced-motion mode work cleanly with no overflow", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  const overlay = page.getByTestId("product-intro-overlay");
  const dialog = page.getByRole("dialog");
  await expect(overlay).toHaveAttribute("data-reduced-motion", "true");
  await expect(
    dialog.getByRole("button", { name: "Auto-advance paused for reduced motion" }),
  ).toBeDisabled();

  await page.keyboard.press("ArrowRight");
  await expect(dialog).toHaveAttribute("data-scene-id", "lab");
  await page.keyboard.press("ArrowLeft");
  await expect(dialog).toHaveAttribute("data-scene-id", "workspace");

  // Verify no horizontal overflow on desktop or narrow mobile viewports
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await expect(dialog.getByRole("button", { name: "Skip" })).toBeInViewport();
  await expect(dialog.getByRole("button", { name: "Continue" })).toBeInViewport();

  await page.keyboard.press("Escape");
  await expect(overlay).toHaveCount(0);
});

test("guest-to-login reconciles local seen state and returning account skips intro on a new browser", async ({
  browser,
}) => {
  test.skip(
    !process.env.PRODUCT_INTRO_MOCK_SUPABASE,
    "Set PRODUCT_INTRO_MOCK_SUPABASE=1 against a build using VITE_SUPABASE_URL=http://127.0.0.1:54321",
  );

  const mock = await startMockSupabaseServer(54321);
  try {
    // 1. Guest watches/skips intro in context A, then logs in as MOCK_USER_ID
    const guestContext = await browser.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    });
    const guestPage = await guestContext.newPage();
    await guestPage.goto("/");
    await expect(guestPage.getByTestId("product-intro-overlay")).toBeVisible();
    await guestPage.getByRole("button", { name: "Skip" }).click();
    await expect(guestPage.getByTestId("product-intro-overlay")).toHaveCount(0);

    await guestContext.addCookies([
      {
        name: "sb-127-auth-token",
        value: makeSupabaseCookieValue(MOCK_USER_ID, "guest-to-login@example.test"),
        url: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
      },
    ]);
    await guestPage.goto("/");
    await expect(guestPage.getByTestId("product-intro-overlay")).toHaveCount(0);
    await expect
      .poll(() => mock.profiles.get(MOCK_USER_ID)?.product_intro_seen_at ?? null)
      .not.toBeNull();
    await guestContext.close();

    // 2. Returning account opens a brand new browser context (empty localStorage)
    const freshContext = await browser.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
    });
    await freshContext.addCookies([
      {
        name: "sb-127-auth-token",
        value: makeSupabaseCookieValue(MOCK_RETURNING_ID, "returning@example.test"),
        url: process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000",
      },
    ]);
    const freshPage = await freshContext.newPage();
    await freshPage.goto("/");
    await expect(freshPage.getByRole("link", { name: "Browse problems" })).toBeVisible();
    await expect(freshPage.getByTestId("product-intro-overlay")).toHaveCount(0);
    await expect
      .poll(() => freshPage.evaluate((key) => Boolean(localStorage.getItem(key)), STORAGE_KEY))
      .toBe(true);
    await freshContext.close();
  } finally {
    await mock.close();
  }
});
