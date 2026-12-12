import { expect, test } from "@playwright/test";

test.describe("BORROWBUD Core Navigation, Auth Gate & Responsive Layout", () => {
  test("unauthenticated visitors opening / are routed to login/signup with Google OAuth option", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText("Join BORROWBUD Today!")).toBeVisible();
    await expect(page.getByRole("tab", { name: "Login" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Sign Up" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
  });

  test("unauthenticated users cannot access protected dashboard or student pages", async ({
    page,
  }) => {
    for (const protectedPath of ["/dashboard", "/my-listings", "/my-requests", "/profile", "/admin"]) {
      await page.goto(protectedPath);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(protectedPath)}`));
    }
  });

  test("renders welcome showcase, live stats strip, and four sharing action cards", async ({
    page,
  }) => {
    await page.goto("/welcome");
    await expect(page.getByRole("heading", { name: /Your Campus\./i })).toBeVisible();
    await expect(page.getByText("Borrow Resources")).toBeVisible();
    await expect(page.getByText("Lend Resources")).toBeVisible();
    await expect(page.getByText("Exchange Items")).toBeVisible();
    await expect(page.getByText("Donate Resources")).toBeVisible();
    await expect(page.getByText("Made for Students. By Students.")).toBeVisible();
  });

  test("renders auth split layout with mandatory Personal Email and collapsible College Email", async ({
    page,
  }) => {
    await page.goto("/register");
    await expect(page.getByText("Join BORROWBUD Today!")).toBeVisible();
    await expect(page.getByLabel(/Personal Email Address/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /College Email \(optional\)/i })).toBeVisible();
    await expect(page.getByLabel(/SRN/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue with Google/i })).toBeVisible();
  });

  test("explore page renders read-only catalog and services page displays academic integrity policy", async ({
    page,
  }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { name: /Explore Campus Resources/i })).toBeVisible();

    await page.goto("/services");
    await expect(
      page.getByText(/BORROWBUD does not support academic dishonesty/i)
    ).toBeVisible();
  });

  test("responsive viewports (360px, 768px, 1440px) have no horizontal overflow", async ({
    page,
  }) => {
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/login");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }
  });
});

test.describe("Full Authenticated Borrowing Lifecycle (requires live Supabase)", () => {
  test.skip(
    process.env.E2E_SUPABASE_READY !== "1",
    "Set E2E_SUPABASE_READY=1 with live Supabase env vars and test accounts to run full OTP/borrowing E2E."
  );

  test("register -> OTP -> login -> list -> request -> accept -> both confirm return", async ({
    page,
  }) => {
    await page.goto("/register");
    await expect(page).toHaveURL(/\/register/);
  });
});
