import { test, expect } from '@playwright/test';

test.describe('Landing Page and Public Navigation', () => {
  test('should render clean landing page without fake metrics and switch themes live', async ({ page }) => {
    await page.goto('/');

    // Check title or main heading
    await expect(page).toHaveTitle(/ResearchSathi/i);

    // Strip verification: no hallucinated SaaS claims or testimonials
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('500,000+ researchers');
    expect(bodyText).not.toContain('320 million academic papers');
    expect(bodyText).not.toContain('Dr. Elena Rostova');
    expect(bodyText).not.toContain('Marcus Chen');

    // Mascot SVG renders cleanly
    await expect(page.locator('[data-testid="panda-mascot"]').first()).toBeVisible();

    // Default theme is neo-brutalism and theme switcher updates data-theme without reload
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'neo-brutalism');
    const switcher = page.locator('[data-testid="theme-switcher"]').first();
    await expect(switcher).toBeVisible();

    await switcher.locator('[data-theme-option="minimalist"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'minimalist');

    await switcher.locator('[data-theme-option="dark-glass"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark-glass');

    await switcher.locator('[data-theme-option="neo-brutalism"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'neo-brutalism');

    // Verify main navigation links and CTA buttons exist
    const navLinks = page.locator('nav a, header a');
    await expect(navLinks.first()).toBeVisible();
    const ctaButtons = page.locator('a[href*="login"], a[href*="signup"], a[href*="projects"], button');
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
