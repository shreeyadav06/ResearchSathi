import { test, expect } from '@playwright/test';

test.describe('Landing Page and Public Navigation', () => {
  test('should render the landing page with header and CTA controls', async ({ page }) => {
    await page.goto('/');

    // Check title or main heading
    await expect(page).toHaveTitle(/ResearchRabbit|ResearchSathi/i);

    // Verify main navigation links exist and are visible
    const navLinks = page.locator('nav a, header a');
    await expect(navLinks.first()).toBeVisible();

    // Verify presence of call-to-action buttons
    const ctaButtons = page.locator('a[href*="login"], a[href*="signup"], a[href*="app"], button');
    expect(await ctaButtons.count()).toBeGreaterThan(0);
  });

  test('should navigate to pricing page and render tier options', async ({ page }) => {
    await page.goto('/pricing');

    // Confirm URL
    await expect(page).toHaveURL(/.*pricing/);

    // Verify pricing tiers are rendered
    const tierCards = page.locator('text=/Free|Scholar|Institutional|Pro|Forever/i');
    expect(await tierCards.count()).toBeGreaterThan(0);
  });

  test('should navigate to login page and render authentication form', async ({ page }) => {
    await page.goto('/login');

    await expect(page).toHaveURL(/.*login/);
    const emailInput = page.locator('input[type="email"], input[name="email"], input#email');
    await expect(emailInput).toBeVisible();

    const passwordInput = page.locator('input[type="password"]');
    await expect(passwordInput).toBeVisible();
  });
});
