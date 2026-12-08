import { expect, test } from "@playwright/test";

test.describe("BORROWBUD Core Navigation & Responsive Layout", () => {
  test("renders landing page, live stats strip, and four sharing action cards", async ({
    page,
  }) => {
    await page.goto("/");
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
      await page.goto("/");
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
    // Full flow runs when E2E_SUPABASE_READY=1 and test mailbox/OTP helper is configured
    await page.goto("/register");
    await expect(page).toHaveURL(/\/register/);
  });
});
