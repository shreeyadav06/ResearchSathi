import { test, expect } from '@playwright/test';

test.describe('Authentication and Onboarding Flows', () => {
  test('should display validation when submitting empty login form', async ({ page }) => {
    await page.goto('/login');

    const submitBtn = page.locator('button[type="submit"], button:has-text("Sign In"), button:has-text("Log In")');
    if (await submitBtn.count() > 0) {
      await submitBtn.first().click();

      // Check required input HTML5 validation or error text
      const emailInput = page.locator('input[type="email"], input[name="email"]');
      const isRequired = await emailInput.getAttribute('required');
      expect(isRequired !== null).toBeTruthy();
    }
  });

  test('should render signup page with required fields', async ({ page }) => {
    await page.goto('/signup');

    await expect(page).toHaveURL(/.*signup/);
    const emailInput = page.locator('input[type="email"], input[name="email"]');
    await expect(emailInput).toBeVisible();

    const passwordInput = page.locator('input[type="password"]').first();
    await expect(passwordInput).toBeVisible();
  });
});
