import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function preencherPedido(page: Page, necessidade: string) {
  await page.goto('/');
  await page.getByTestId('destination-centro-saude-ilhavo').click();
  const consulta = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);
  await page.getByTestId('consultation-at').fill(consulta);
  await page.getByTestId(`need-${necessidade}`).check();
}

for (const necessidade of ['maca', 'cuidados']) {
  test(`TC-UC02-02 — Apenas operador profissional para ${necessidade}`, async ({ page }) => {
    await preencherPedido(page, necessidade);
    await page.getByTestId('submit-pedido').click();

    await expect(page.getByTestId('transport-option')).toHaveCount(1);
    await expect(page.getByTestId('select-transport-operador-profissional')).toBeVisible();
  });
}

test('TC-UC02-04 — Aviso TNUD / Táxi Municipal antes da confirmação', async ({ page }) => {
  await preencherPedido(page, 'bengala');
  await page.getByTestId('public-support-request').check();
  await page.getByTestId('submit-pedido').click();

  const aviso = page.getByTestId('public-support-guidance');
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText('TNUD');
  await expect(aviso).toContainText('Táxi Saúde');
  await expect(page.getByTestId('request-status')).toHaveText('A escolher o meio');
});

test('UC-02-S2 — Recalcula o transporte mantendo a referência do pedido', async ({ page }) => {
  await preencherPedido(page, 'bengala');
  await page.getByTestId('submit-pedido').click();

  await expect(page.getByTestId('transport-option')).toHaveCount(3);
  const referencia = await page.getByTestId('request-id').innerText();
  await page.getByTestId('select-transport-voluntario').check();

  await page.getByTestId('need-bengala').uncheck();
  await page.getByTestId('need-maca').check();
  await page.getByTestId('update-mobility').click();

  await expect(page.getByTestId('mobility-profile')).toHaveText('Maca');
  await expect(page.getByTestId('request-id')).toHaveText(referencia);
  await expect(page.getByTestId('transport-option')).toHaveCount(1);
  await expect(page.getByTestId('select-transport-operador-profissional')).toBeVisible();
  await expect(page.getByTestId('confirm-selection')).toBeDisabled();
});