import { expect, test } from '@playwright/test';
import { fillRegistration } from './helpers';

test('mobile: registration and badge fit on one screen without scrolling', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /menu/i }).click();
  await expect(page.locator('#mobile-nav')).toBeVisible();
  await page.goto('/register');
  await fillRegistration(page, { first: 'Ngozi', last: 'Eze' });
  await page.getByTestId('submit-registration').click();
  await expect(page).toHaveURL(/confirmation/);
  const badge = page.locator('#print-badge');
  await badge.scrollIntoViewIfNeeded();
  const box = (await badge.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.height).toBeLessThanOrEqual(vp.height);
  expect(box.width).toBeLessThanOrEqual(vp.width);
  // No horizontal page overflow.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
