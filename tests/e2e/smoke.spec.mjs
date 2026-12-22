import { expect, test } from '@playwright/test';

test('PWA shell renders the dashboard entry point', async ({ page }) => {
  await page.goto('/dashboard/dashboard.html');
  await expect(page).toHaveTitle(/LinguaFlow/i);
  await expect(page.locator('body')).toBeVisible();
});

test('communication check uses issued task content and handles unavailable audio', async ({ page }) => {
  await page.goto('/tests/fixtures/fluency-preview.html');
  await expect(page.getByRole('heading', {name:'Check de comunicação'})).toBeVisible();
  await page.getByRole('button', {name:'Começar check'}).click();
  await expect(page.getByText('Ela mudou o horário da reunião.')).toBeVisible();
  await page.getByRole('button', {name:'Ouvir mensagem em inglês'}).click();
  await expect(page.getByRole('button', {name:'Ouvir mensagem em inglês'})).toHaveText('Tentar ouvir novamente');
  await expect(page.getByRole('status')).toContainText('Nenhuma tentativa foi consumida');
});

for (const width of [375, 1366]) {
  test(`Navegação de ${width}px volta após a aula com player em cache`, async ({page}) => {
    await page.setViewportSize({ width, height: 812 });
    await page.route('https://**/*', route => route.abort());
    await page.route('**/dashboard/dashboard.html', async route => {
      const response = await route.fetch();
      await route.fulfill({response, body:(await response.text()).replace(/<script type="module" src="js\/core\/app.js[^"]*"><\/script>/, '')});
    });
    await page.goto('/dashboard/dashboard.html');
    await page.evaluate(() => {
      document.body.classList.remove('lf-auth-pending');
      document.body.classList.add('lf-focus-mode');
      document.querySelector('#app-root').innerHTML='<div style="display:none"><div class="course-player-shell"></div></div>';
    });
    const nav = page.locator(width === 375 ? '#mobile-nav' : '.nav-links');
    await expect(nav).toBeHidden();
    await page.evaluate(() => document.body.classList.remove('lf-focus-mode'));
    await expect(nav).toBeVisible();
    await expect(nav.locator('button')).toHaveText(['Hoje','Cursos','Leitura','Cofre','Progresso']);
    for (const b of await nav.locator('button').all()) {
      const box=await b.boundingBox();
      expect(box.x+box.width).toBeLessThanOrEqual(width);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
  });
}
