import { readdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

let errors: string[];

function trackErrors(page: Page) {
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    const expectedNotFound = message.text().includes('Failed to load resource') && /\/404$/.test(message.location().url);
    if (message.type() === 'error' && !expectedNotFound) errors.push(message.text());
  });
}

async function expectNoOverflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.innerWidth);
}

async function contrastRatio(page: Page, selector: string) {
  return page.locator(selector).first().evaluate(element => {
    const style = getComputedStyle(element);
    const channels = (value: string) => value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
    const luminance = (value: string) => {
      const [red, green, blue] = channels(value).map(channel => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const foreground = luminance(style.color);
    const background = luminance(style.backgroundColor);
    return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
  });
}

test.beforeEach(({ page }) => {
  errors = [];
  trackErrors(page);
});

test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('home omits the projects CTA and preserves CV and contact links', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.profile-action.primary')).toHaveCount(0);
  await expect(page.locator('[data-code-target="action-projects"]')).toHaveCount(0);
  await expect(page.locator('.profile-action.secondary')).toHaveCount(1);
  await expect(page.locator('.profile-action.secondary')).toHaveAttribute('href', '/Kamil-Ayupov-CV.pdf');
  await expect(page.locator('[data-code-target="contact-email"]')).toHaveAttribute('href', 'mailto:ayupovkamil@gmail.com');
  await expect(page.locator('[data-code-target="contact-github"]')).toHaveAttribute('href', 'https://github.com/rmirsh');
  await expect(page.locator('[data-code-target="contact-linkedin"]')).toHaveAttribute('href', 'https://www.linkedin.com/in/kamil-ai-engineer/');
  await expect(page.locator('.profile-actions svg.lucide')).toHaveCount(1);
  await expect(page.locator('.contact-actions svg.lucide')).toHaveCount(3);
  expect(await page.locator('.profile-actions svg, .contact-actions svg').evaluateAll(elements =>
    elements.every(element => element.getAttribute('aria-hidden') === 'true'),
  )).toBe(true);
  await expect(page.locator('.profile-actions')).not.toContainText('→');
  await expect(page.locator('.profile-actions')).not.toContainText('↓');
  for (const contact of await page.locator('.contact-actions a').all()) {
    expect(await contact.evaluate(element => getComputedStyle(element).borderBottomStyle)).toBe('solid');
    expect(await contact.evaluate(element => getComputedStyle(element).borderBottomColor)).not.toBe('rgba(0, 0, 0, 0)');
  }
  await expect(page.locator('.tech-button')).toHaveCount(23);
  await expect(page.locator('.stack-category')).toHaveCount(3);
  await expectNoOverflow(page);
});

test('home code panel preserves escaped HTML-like source with syntax colors', async ({ page }) => {
  await page.goto('/');
  const panel = page.locator('.code-panel');
  await expect(panel.locator('.syn-tag').first()).toBeVisible();
  await expect(panel.locator('.syn-attr').first()).toBeVisible();
  await expect(panel.locator('.syn-string').first()).toBeVisible();
  await expect(panel.locator('.syn-bracket').first()).toBeVisible();
  await expect(panel.locator('.syn-comment').first()).toContainText('<!-- index.astro -->');
  await expect(panel.locator('[data-line-id="home-section"]')).toContainText('<section class="about">');
  expect(await panel.locator('[data-line-id="home-section"]').evaluate(element => element.innerHTML)).toContain('&lt;');
});

test('desktop hover, focus, pin restoration, repeat click and Escape work without page scrolling', async ({ page }) => {
  await page.goto('/');
  const openai = page.locator('[data-code-target="tech-openai"]');
  const python = page.locator('[data-code-target="tech-python"]');
  const detail = page.locator('[data-code-detail]');
  const initialScroll = await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0);

  await openai.hover();
  await expect(detail).toBeVisible();
  await expect(detail).toContainText('OpenAI API');
  await expect(page.locator('.code-line[data-target="tech-openai"]')).toHaveClass(/is-active/);
  await page.mouse.move(0, 0);
  await expect(detail).toBeHidden();

  await openai.focus();
  await expect(detail).toBeVisible();
  await page.locator('.display-text').click();
  await expect(detail).toBeHidden();

  await openai.click();
  await expect(openai).toHaveAttribute('aria-pressed', 'true');
  await python.hover();
  await expect(detail).toContainText('Python');
  await page.mouse.move(0, 0);
  await expect(detail).toContainText('OpenAI API');
  await expect(openai).toHaveAttribute('aria-pressed', 'true');

  await openai.click();
  await expect(openai).toHaveAttribute('aria-pressed', 'false');
  await openai.click();
  await page.keyboard.press('Escape');
  await expect(openai).toHaveAttribute('aria-pressed', 'false');
  await expect(detail).toBeHidden();
  expect(await page.evaluate(() => document.scrollingElement?.scrollTop ?? 0)).toBe(initialScroll);
  await expect(page.locator('[aria-live]')).toHaveCount(0);
});

test('theme and language changes preserve pinning and expose accessible states', async ({ page }) => {
  await page.goto('/');
  const openai = page.locator('[data-code-target="tech-openai"]');
  await openai.click();
  await page.locator('#lang-btn').click();
  await page.locator('#theme-btn').click();

  await expect(openai).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-code-detail]')).toContainText('LLM-приложения');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('#lang-btn')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#lang-btn')).toHaveAttribute('aria-label', /английский/);
  await expect(page.locator('#theme-btn')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#theme-btn')).toHaveAttribute('aria-label', /тёмную/);
  await expect(page.locator('.ide-wrap:not(.theme-transition-snapshot) .section-label .ru')).toHaveText('stack');
  await page.locator('[data-code-target="stack-ai"]').click();
  await expect(page.locator('[data-detail-label]')).toHaveText('stack.ai');
});

test('sequential Astro navigation keeps one active tab and does not duplicate reactions', async ({ page }) => {
  await page.goto('/');
  await page.locator('.tab', { hasText: 'projects.html' }).click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.locator('.tab[aria-current="page"]')).toHaveCount(1);
  await expectNoOverflow(page);

  await page.locator('.tab', { hasText: 'blog/' }).click();
  await expect(page).toHaveURL(/\/blog$/);
  await expect(page.locator('.tab[aria-current="page"]')).toHaveCount(1);
  await expect(page.locator('.code-post-link').first()).toBeVisible();

  await page.locator('.writing-item').first().click();
  await expect(page).toHaveURL(/\/blog\/.+/);
  await expect(page.locator('.post-title')).toBeVisible();
  await expectNoOverflow(page);

  await page.goto('/404');
  await expect(page.locator('.not-found-display')).toHaveText('404');
  await expectNoOverflow(page);

  await page.locator('.tab', { hasText: 'index.html' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.waitForLoadState('networkidle');
  const openai = page.locator('[data-code-target="tech-openai"]');
  await openai.hover();
  await expect(page.locator('[data-code-detail]')).toBeVisible();
  await openai.click();
  await expect(openai).toHaveAttribute('aria-pressed', 'true');
  await openai.click();
  await expect(openai).toHaveAttribute('aria-pressed', 'false');
});

test('content, static code and blog links work without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  trackErrors(page);

  await page.goto('http://127.0.0.1:4327/');
  await expect(page.locator('.display-text')).toContainText('kamil ayupov');
  await expect(page.locator('.tech-button')).toHaveCount(23);
  await expect(page.locator('.profile-action.secondary')).toBeVisible();
  await expect(page.locator('[data-code-target="action-projects"]')).toHaveCount(0);
  await expect(page.locator('.code-line').first()).toBeVisible();
  await expect(page.locator('.ascii-base')).not.toBeEmpty();

  await page.goto('http://127.0.0.1:4327/blog');
  const postCount = readdirSync('src/content/blog').filter(file => file.endsWith('.mdx')).length;
  await expect(page.locator('.code-post-link:visible')).toHaveCount(postCount);
  await expect(page.locator('.code-post-link:visible').first()).toHaveAttribute('href', /\/blog\/.+/);

  await page.goto('http://127.0.0.1:4327/projects');
  const repoCount = await page.locator('.proj').count();
  if (repoCount === 0) await expect(page.locator('.api-fallback')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('GITHUB_TOKEN');
  await context.close();
});

test('ASCII pattern covers the full panel after viewport resizing', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(async () => { await document.fonts.ready; });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 953, height: 932 },
    { width: 2560, height: 1440 },
  ]) {
    await page.setViewportSize(viewport);
    await expect.poll(() => page.locator('.ascii-base').evaluate(element => {
      const panel = element.closest('[data-ascii-panel]')!;
      const probe = document.createElement('span');
      probe.style.whiteSpace = 'pre';
      probe.textContent = '0'.repeat(100);
      element.appendChild(probe);
      const characterWidth = probe.getBoundingClientRect().width / 100;
      probe.remove();
      const lines = element.textContent?.split('\n') ?? [];
      return {
        width: (lines[0]?.length ?? 0) * characterWidth >= panel.clientWidth,
        height: (lines.length - 1) * parseFloat(getComputedStyle(element).lineHeight) >= panel.scrollHeight,
      };
    })).toEqual({ width: true, height: true });
  }
});

test('reduced motion disables optional animation but keeps panel controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  expect(await page.locator('.cursor').evaluate(element => getComputedStyle(element).animationName)).toBe('none');
  await page.locator('[data-ascii-panel]').hover({ position: { x: 100, y: 100 } });
  await expect(page.locator('.ascii-boost.is-active')).toHaveCount(0);

  const openai = page.locator('[data-code-target="tech-openai"]');
  await openai.hover();
  await expect(page.locator('[data-code-detail]')).toBeVisible();
  await openai.click();
  await expect(openai).toHaveAttribute('aria-pressed', 'true');
});

test('mobile touch keeps content available, has 44px targets and no overflow', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  trackErrors(page);
  await page.goto('http://127.0.0.1:4327/');

  await expect(page.locator('.code-panel')).toBeHidden();
  const cv = page.locator('.profile-action.secondary');
  const cvBox = await cv.boundingBox();
  const actionsWidth = await page.locator('.profile-actions').evaluate(element => element.clientWidth);
  expect(cvBox?.width).toBeCloseTo(actionsWidth, 0);
  const openai = page.locator('[data-code-target="tech-openai"]');
  await openai.tap();
  await expect(openai).toHaveAttribute('aria-pressed', 'true');
  await expect(openai).toHaveClass(/is-pinned/);
  const target = await openai.boundingBox();
  expect(target?.height).toBeGreaterThanOrEqual(44);

  for (const path of ['/', '/projects', '/blog', '/blog/hello-world', '/404']) {
    await page.goto(`http://127.0.0.1:4327${path}`);
    await expectNoOverflow(page);
  }
  await context.close();
});

test('interactive text contrast and focus visibility pass in both themes', async ({ page }) => {
  await page.goto('/');
  const openai = page.locator('[data-code-target="tech-openai"]');

  for (const theme of ['dark', 'light']) {
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme-btn').click();
    await expect(page.locator('.theme-transition-overlay')).toHaveCount(0);
    expect(await contrastRatio(page, '.tech-button')).toBeGreaterThanOrEqual(4.5);
    expect(await contrastRatio(page, '.profile-action.secondary')).toBeGreaterThanOrEqual(4.5);
    await openai.click();
    expect(await contrastRatio(page, '.tech-button[aria-pressed="true"]')).toBeGreaterThanOrEqual(4.5);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Shift+Tab');
    await expect(openai).toBeFocused();
    expect(await openai.evaluate(element => getComputedStyle(element).boxShadow)).not.toBe('none');
    await openai.click();
  }
});
