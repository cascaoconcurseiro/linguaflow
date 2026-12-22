import { expect, test } from '@playwright/test';

for (const width of [375, 1366]) {
  test(`Estudo editorial em ${width}px: dica, resposta e avaliação`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    await page.route('https://**/*', route => route.abort());
    await page.route('**/dashboard/dashboard.html?view=study', async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/src="js\/core\/app\.js[^"]*"/, 'src="/tests/fixtures/editorial-preview.js"');
      await route.fulfill({ response, body });
    });
    await page.goto('/dashboard/dashboard.html?view=study');
    const reveal = page.locator('#reveal-btn');
    await expect(reveal).toBeVisible();
    await expect(reveal).toHaveText('Revelar resposta');
    await expect(reveal).toHaveAttribute('aria-keyshortcuts', 'Space');
    const key = await reveal.evaluate(el => getComputedStyle(el, '::after').content);
    if (width === 375) expect(key).toBe('none');
    else {
      expect(key).toContain('Espaço');
      expect(await reveal.evaluate(el => getComputedStyle(el, '::after').display)).not.toBe('none');
    }
    const word = await page.locator('.study-word-only').boundingBox();
    expect(word.y).toBeGreaterThan(210);
    expect((await reveal.boundingBox()).y).toBeLessThan(740);
    if (width === 375) await page.locator('#hint-btn').click();
    else await page.keyboard.press('h');
    await expect(page.locator('#pump-context-hint')).toBeVisible();
    if (width === 375) await reveal.click();
    else await page.keyboard.press('Space');
    await expect(page.locator('#pump-translation')).toBeVisible();
    await expect(page.locator('.grade-btn')).toHaveCount(4);
    for (const button of await page.locator('.grade-btn').all()) {
      await expect(button).toBeInViewport({ ratio: 0.98 });
      expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  });
}
