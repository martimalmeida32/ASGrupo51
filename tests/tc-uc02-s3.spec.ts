import { iniciarSessaoCoordenacao } from './coordenacao-fixture';
import { expect, test } from '@playwright/test';

test('UC-02-S3 — Atualiza as opções quando o meio escolhido fica ocupado', async ({ page }) => {
  const consultationAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);

  await page.goto('/');
  await page.getByTestId('destination-centro-saude-ilhavo').click();
  await page.getByTestId('consultation-at').fill(consultationAt);
  await page.getByTestId('need-bengala').check();
  await page.getByTestId('submit-pedido').click();

  const reference = page.getByTestId('request-id');
  await expect(reference).toHaveText(/^#PED-/);
  const requestId = (await reference.innerText()).replace(/^#/, '');
  await page.getByTestId('select-transport-voluntario').check();

  const competingRequest = await page.request.post('/pedidos', {
    data: {
      requesterType: 'proprio-utente',
      userId: 'MC-0142',
      destinationId: 'centro-saude-ilhavo',
      consultationAt,
      mobilityNeeds: ['bengala']
    }
  });
  expect(competingRequest.status()).toBe(201);

  const { requestId: competingId } = await competingRequest.json();
  const reservation = await page.request.post(`/pedidos/${competingId}/selecao`, {
    data: { optionId: 'voluntario' }
  });
  expect(reservation.status()).toBe(201);

  await page.getByTestId('confirm-selection').click();

  await expect(page.getByTestId('selection-error')).toContainText('ficou indisponível');
  await expect(reference).toHaveText(`#${requestId}`);
  await expect(page.getByTestId('select-transport-voluntario')).toHaveCount(0);
  await expect(page.getByTestId('confirm-selection')).toBeDisabled();

  const pendingRequest = await page.request.get(`/pedidos/${requestId}`);
  expect(pendingRequest.ok()).toBe(true);
  expect(await pendingRequest.json()).toMatchObject({
    status: 'A escolher o meio',
    trips: []
  });

  await page.getByTestId('select-transport-viatura-adaptada').check();
  await page.getByTestId('confirm-selection').click();

  await expect(page.getByTestId('request-status')).toHaveText('Confirmado');
  await expect(page.getByTestId('trip-outbound')).toBeVisible();
  await expect(page.getByTestId('trip-return')).toBeVisible();
});

test('TC-UC02-05 — Encaminha para a IPSS quando não há meios disponíveis', async ({ page }) => {
  const consultationAt = new Date(Date.now() + 21 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 16);

  const dados = {
    requesterType: 'proprio-utente',
    userId: 'MC-0142',
    destinationId: 'centro-saude-ilhavo',
    consultationAt,
    mobilityNeeds: ['bengala']
  };

  for (const optionId of ['voluntario', 'viatura-adaptada', 'operador-profissional']) {
    const created = await page.request.post('/pedidos', { data: dados });
    expect(created.status()).toBe(201);

    const { requestId } = await created.json();
    const confirmed = await page.request.post(`/pedidos/${requestId}/selecao`, {
      data: { optionId }
    });
    expect(confirmed.status()).toBe(201);
  }

  const anterior = await page.request.post('/pedidos', { data: dados });
  expect(anterior.status()).toBe(201);
  const pedidoAnterior = await anterior.json();
  expect(pedidoAnterior.status).toBe('Sem opção');

  await page.goto('/');
  await page.getByTestId('destination-centro-saude-ilhavo').click();
  await page.getByTestId('consultation-at').fill(consultationAt);
  await page.getByLabel(/cadeira de rodas/i).check();
  await page.getByLabel(/oxig/i).check();
  await page.getByTestId('submit-pedido').click();

  await expect(page.getByTestId('request-status')).toHaveText('Sem opção');
  await expect(page.getByTestId('ipss-referral')).toHaveText(
    'Sem opção automática disponível — encaminhado para a coordenação da IPSS'
  );
  await expect(page.getByTestId('transport-option')).toHaveCount(0);
  await expect(page.getByTestId('confirm-selection')).toHaveCount(0);

  const reference = await page.getByTestId('request-id').innerText();
  const requestId = reference.replace(/^#/, '');

  const pedido = await page.request.get(`/pedidos/${requestId}`);
  expect(pedido.ok()).toBe(true);
  expect(await pedido.json()).toMatchObject({
    requestId,
    status: 'Sem opção',
    trips: []
  });

  await iniciarSessaoCoordenacao(page.request);
  const fila = await page.request.get('/coordenacao/fila/sem-opcao');
  expect(fila.ok()).toBe(true);
  const { requests } = await fila.json();
  expect(requests[0]).toMatchObject({ requestId, status: 'Sem opção', trips: [] });
  expect(requests[1].requestId).toBe(pedidoAnterior.requestId);
});
