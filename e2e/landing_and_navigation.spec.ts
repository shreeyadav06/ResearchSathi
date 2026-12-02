import { test, expect } from '@playwright/test';

test.describe('Landing Page and Public Navigation', () => {
  test('should render clean Neo-Brutalist landing page with Companion Panda mascot widget', async ({ page }) => {
    await page.goto('/');

    // Check title or main heading
    await expect(page).toHaveTitle(/ResearchSathi/i);

    // Strip verification: no hallucinated SaaS claims or testimonials
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).not.toContain('500,000+ researchers');
    expect(bodyText).not.toContain('320 million academic papers');
    expect(bodyText).not.toContain('Dr. Elena Rostova');
    expect(bodyText).not.toContain('Marcus Chen');

    // Unified Neo-Brutalist theme is locked and legacy theme switcher is gone
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'neo-brutalism');
    await expect(page.locator('[data-testid="theme-switcher"]')).toHaveCount(0);

    // Companion Panda header/hero SVG renders cleanly
    await expect(page.locator('[data-testid="mascot-logo"]').first()).toBeVisible();

    // Floating Mascot Widget: opens helper drawer on click, minimizes with persistence across reload, restores cleanly
    const widget = page.locator('[data-testid="floating-mascot-widget"]');
    await expect(widget).toBeVisible();
    const trigger = page.locator('[data-testid="floating-mascot-trigger"]');
    await expect(trigger).toBeVisible();

    await trigger.click();
    await expect(page.locator('[data-testid="mascot-helper-panel"]')).toBeVisible();

    await page.locator('[data-testid="mascot-minimize-btn"]').click();
    const restoreBtn = page.locator('[data-testid="mascot-restore-btn"]');
    await expect(restoreBtn).toBeVisible();

    await page.reload();
    await expect(page.locator('[data-testid="mascot-restore-btn"]')).toBeVisible();

    await page.locator('[data-testid="mascot-restore-btn"]').click();
    await expect(page.locator('[data-testid="floating-mascot-trigger"]')).toBeVisible();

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
