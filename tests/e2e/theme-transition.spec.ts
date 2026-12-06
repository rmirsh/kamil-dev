// tests/e2e/theme-transition.spec.ts
import { expect, test } from '@playwright/test';

test('animated switching fragments content, blocks repeats, persists and cleans up', async ({ page }) => {
  await page.goto('/');
  const button = page.locator('#theme-btn');
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(button).toHaveAttribute('aria-disabled', 'true');
  await expect(button).toBeFocused();
  await expect(page.locator('.theme-transition-glyph')).toHaveCount(96);
  expect(await page.locator('.theme-transition-glyph[data-kind="text"]').count()).toBeGreaterThan(0);
  expect(await page.locator('.theme-transition-glyph[data-kind="panel"]').count()).toBeGreaterThan(0);
  await page.evaluate(() => document.getElementById('theme-btn')!.click());
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
  await expect(button).not.toHaveAttribute('aria-disabled', 'true');
  expect(await page.evaluate(() => localStorage.getItem('theme'))).toBe('light');
  await expect(page.locator('.theme-transition-snapshot [id]')).toHaveCount(0);
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
});

test('navigation cancels the old scene and preserves the selected theme', async ({ page }) => {
  await page.goto('/');
  await page.locator('#theme-btn').click();
  await page.locator('.ide-wrap:not(.theme-transition-snapshot) > .tab-bar .tab', { hasText: 'projects.html' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay, .theme-transition-snapshot')).toHaveCount(0);
  await expect(page.locator('#theme-btn')).not.toHaveAttribute('aria-disabled', 'true');
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('reduced motion and missing Web Animations use instant switching', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0);

  await page.addInitScript(() => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: undefined, configurable: true });
  });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.reload();
  await page.locator('#theme-btn').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0);
});

test('old Shiki colors survive the root theme mutation', async ({ page }) => {
  await page.goto('/blog/2026-09-13-tg123');
  const source = page.locator('.post-content pre span').first();
  const oldColor = await source.evaluate(element => getComputedStyle(element).color);
  await page.locator('#theme-btn').click();
  const oldSnapshotColor = await page.locator('.theme-transition-snapshot .post-content pre span').first()
    .evaluate(element => getComputedStyle(element).color);
  expect(oldSnapshotColor).toBe(oldColor);
  await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
});

test('narrow and wide viewports do not gain horizontal overflow', async ({ page }) => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.locator('#theme-btn').click();
    const dimensions = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
    expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
    await expect(page.locator('.theme-transition-overlay')).toHaveCount(0, { timeout: 2000 });
  }
});
