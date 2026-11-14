import { test, expect } from '@playwright/test';

test.describe('Academic Workspace and Canvas Views', () => {
  test('should load the workspace /app interface when authenticated', async ({ page }) => {
    // Seed authenticated user into browser storage
    await page.addInitScript(() => {
      const user = {
        id: 'test-scholar-001',
        email: 'scholar@university.edu',
        fullName: 'Dr. Scholar',
        createdAt: new Date().toISOString(),
        isGuest: false,
        authProvider: 'email'
      };
      window.localStorage.setItem('rr_user_session', JSON.stringify(user));
      window.localStorage.setItem('rr_user', JSON.stringify(user));
    });

    await page.goto('/app');
    await page.waitForLoadState('domcontentloaded');

    // Confirm URL stays on /app
    await expect(page).toHaveURL(/.*app/);

    // Verify main interactive shell elements
    const body = page.locator('body');
    await expect(body).toBeVisible();

    // Verify interactive elements (buttons, inputs, links) exist in canvas
    const interactive = page.locator('button, a, input');
    expect(await interactive.count()).toBeGreaterThan(5);
  });

  test('should load split workspace interface', async ({ page }) => {
    await page.goto('/split');
    await page.waitForLoadState('domcontentloaded');

    const body = page.locator('body');
    await expect(body).toBeVisible();
  });
});
