import { test, expect } from '@playwright/test';

test.describe('Console and Runtime Cleanliness', () => {
  const routesToVerify = ['/', '/pricing', '/login', '/signup', '/projects', '/split', '/split-academic-workspace'];

  for (const route of routesToVerify) {
    test(`should render route "${route}" with zero unhandled runtime exceptions`, async ({ page }) => {
      const pageErrors: Error[] = [];
      page.on('pageerror', (err) => {
        pageErrors.push(err);
      });

      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');

      // Assert zero uncaught exceptions thrown during initial load and hydration
      expect(pageErrors).toHaveLength(0);
    });
  }
});
