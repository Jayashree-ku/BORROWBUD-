import { expect, test } from "@playwright/test";

test.describe("Mocked 6-Digit Email OTP Flow (Test-Runner Only, No Prod Bypass)", () => {
  test("registration redirects to /verify-email with personal email pre-filled", async ({
    page,
  }) => {
    await page.route("**/api/auth/register", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          email: "otp.student@example.com",
          needsOtp: true,
        }),
      });
    });

    await page.goto("/register");
    await page.getByLabel(/Full Name/i).fill("Aarav Sharma");
    await page.getByLabel(/Personal Email Address/i).fill("otp.student@example.com");
    await page.getByLabel(/^Password/i).fill("StrongPass1!");
    await page.getByLabel(/Confirm Password/i).fill("StrongPass1!");
    await page.getByLabel(/SRN/i).fill("SNPSU24CS099");
    await page.getByLabel(/Section/i).fill("A");
    await page.getByLabel(/Class Number/i).fill("12");
    await page.getByLabel(/Contact Number/i).fill("+919876543210");
    await page.getByRole("checkbox").check();

    await page.getByRole("button", { name: /Create Account/i }).click();

    await expect(page).toHaveURL(/\/verify-email\?email=otp\.student%40example\.com/);
    await expect(page.getByLabel(/Personal Email Address/i)).toHaveValue(
      "otp.student@example.com"
    );
  });

  test("supports 6-digit auto-advance, backspace, paste, loading state, invalid OTP, and expired OTP", async ({
    page,
  }) => {
    await page.goto("/verify-email?email=otp.student@example.com");

    // Digit-by-digit auto-advance
    const d1 = page.getByLabel("OTP digit 1");
    const d2 = page.getByLabel("OTP digit 2");
    const d3 = page.getByLabel("OTP digit 3");
    await d1.fill("1");
    await expect(d2).toBeFocused();
    await d2.fill("2");
    await expect(d3).toBeFocused();

    // Backspace on empty digit 3 moves focus back to digit 2
    await d3.press("Backspace");
    await expect(d2).toBeFocused();

    // Multi-digit input / paste fills all 6 digits
    await d1.fill("654321");
    await expect(page.getByLabel("OTP digit 6")).toHaveValue("1");

    // 1. Invalid OTP + loading state verification
    let releaseVerify!: () => void;
    const verifyGate = new Promise<void>((resolve) => {
      releaseVerify = resolve;
    });

    await page.route("**/api/auth/otp", async (route) => {
      const body = route.request().postDataJSON() as { action?: string; token?: string };
      if (body.action === "verify" && body.token === "654321") {
        await verifyGate;
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({
            error: "Invalid verification code. Please check and try again.",
          }),
        });
        return;
      }
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "This 6-digit code has expired or is invalid. Click Resend OTP to receive a new code.",
        }),
      });
    });

    const submitBtn = page.getByRole("button", { name: /Verify & Continue/i });
    await submitBtn.click();

    // Verify loading state disables button while request is in flight
    await expect(submitBtn).toBeDisabled();
    releaseVerify();

    const alertBox = page.locator('[role="alert"]:not(#__next-route-announcer__)');
    await expect(alertBox).toContainText(
      "Invalid verification code. Please check and try again."
    );
    await expect(page).toHaveURL(/\/verify-email/);

    // 2. Expired OTP
    await d1.fill("111111");
    await submitBtn.click();
    await expect(alertBox).toContainText(
      "This 6-digit code has expired or is invalid."
    );
  });

  test("handles resend OTP cooldown, rate limit (429), and already-verified (409) states", async ({
    page,
  }) => {
    await page.goto("/verify-email?email=otp.student@example.com");

    let callCount = 0;
    await page.route("**/api/auth/otp", async (route) => {
      callCount += 1;
      if (callCount === 1) {
        await route.fulfill({
          status: 429,
          contentType: "application/json",
          body: JSON.stringify({
            error: "Please wait 45s before requesting another code.",
          }),
        });
        return;
      }
      if (callCount === 2) {
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({
            error: "This email is already verified. Please sign in with your password.",
            alreadyVerified: true,
          }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          message: "If your signup is pending confirmation, a fresh 6-digit OTP has been sent.",
        }),
      });
    });

    const resendBtn = page.getByRole("button", { name: /Resend OTP/i });
    const alertBox = page.locator('[role="alert"]:not(#__next-route-announcer__)');

    // 1. Rate limit (429)
    await resendBtn.click();
    await expect(alertBox).toContainText(
      "Please wait 45s before requesting another code."
    );

    // 2. Already verified (409) shows Go to Login link
    await resendBtn.click();
    await expect(alertBox).toContainText("already verified");
    await expect(page.getByRole("link", { name: /Go to Login/i })).toBeVisible();

    // 3. Successful resend (200) activates 60s cooldown
    await resendBtn.click();
    await expect(page.getByRole("button", { name: /Resend OTP in \d+s/i })).toBeDisabled();
  });

  test("successful verification UI triggers redirect without forging a Supabase session", async ({
    page,
  }) => {
    await page.goto("/verify-email?email=otp.student@example.com");

    await page.route("**/api/auth/otp", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          userId: "mock-user-id",
          redirectTo: "/dashboard",
        }),
      });
    });

    const dashboardNav = page.waitForRequest((req) => req.url().includes("/dashboard"));
    await page.getByLabel("OTP digit 1").fill("246810");
    await page.getByRole("button", { name: /Verify & Continue/i }).click();

    await expect(page.getByText("Email verified! Welcome to BORROWBUD.")).toBeVisible();
    await dashboardNav;

    // Real Next.js middleware enforces that no fake Supabase session exists and redirects /dashboard -> /login
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/, { timeout: 15000 });
  });
});
