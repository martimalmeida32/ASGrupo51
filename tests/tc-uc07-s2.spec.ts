import { expect, test } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { credenciaisCoordenacao, iniciarSessaoCoordenacao } from './coordenacao-fixture';

async function criarPedido(api: APIRequestContext, consultationAt: string) {
  const response = await api.post('/pedidos', {
    data: {
      requesterType: 'familiar-cuidador',
      userId: 'MC-0142',
      destinationId: 'hospital-infante-d-pedro',
      consultationAt,
      mobilityNeeds: ['bengala']
    }
  });
  expect(response.status()).toBe(201);
  return (await response.json()).requestId as string;
}

async function abrirAtribuicao(page: Page, requestId: string) {
  await page.goto('/coordenacao');
  await page.getByTestId(`pedido-coordenacao-${requestId}`)
    .getByRole('button', { name: 'Ver meios disponíveis' }).click();
}

function dataFutura(dias: number) {
  return new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

test('TC-UC07-02 — Justifica a atribuição direta e regista o técnico autenticado', async ({ page }) => {
  await iniciarSessaoCoordenacao(page.request);
  const requestId = await criarPedido(page.request, dataFutura(35));
  const endereco = `/coordenacao/pedidos/${requestId}/atribuicao`;

  const semJustificacao = await page.request.post(endereco, {
    data: { optionId: 'viatura-adaptada', foraDaCascata: true, justificacao: '   ' }
  });
  expect(semJustificacao.status()).toBe(400);
  const pedidoPendente = await page.request.get(`/pedidos/${requestId}`);
  expect(await pedidoPendente.json()).toMatchObject({ trips: [], audit: [] });

  await abrirAtribuicao(page, requestId);
  await page.getByLabel('Meio de transporte').selectOption('viatura-adaptada');
  const confirmar = page.getByRole('button', { name: 'Confirmar atribuição' });
  await expect(confirmar).toBeDisabled();

  await page.getByRole('checkbox', { name: 'Atribuição direta fora de cascata' }).check();
  await expect(confirmar).toBeDisabled();

  const motivo = 'Garantia de pontualidade em exame hospitalar crítico';
  await page.getByLabel('Justificação', { exact: true }).fill(motivo);
  await confirmar.click();
  await expect(page.getByRole('status')).toHaveText(`Pedido ${requestId} confirmado.`);

  const response = await page.request.get(`/pedidos/${requestId}`);
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({
    status: 'Confirmado',
    selection: { optionId: 'viatura-adaptada' },
    audit: [expect.objectContaining({
      actor: credenciaisCoordenacao.username,
      action: 'ATRIBUICAO_FORA_DA_CASCATA',
      justification: motivo
    })]
  });
});

test('UC-07 — Só permite atribuir o operador profissional quando fica no topo da cascata', async ({ page }) => {
  const api = page.request;
  await iniciarSessaoCoordenacao(api);
  const consulta = dataFutura(49);
  const requestId = await criarPedido(api, consulta);
  const endereco = `/coordenacao/pedidos/${requestId}/atribuicao`;
  const data = { optionId: 'operador-profissional' };

  const comVoluntarioDisponivel = await api.post(endereco, { data });
  expect(comVoluntarioDisponivel.status()).toBe(400);

  const pedidoVoluntario = await criarPedido(api, consulta);
  const voluntario = await api.post(`/coordenacao/pedidos/${pedidoVoluntario}/atribuicao`, {
    data: { optionId: 'voluntario' }
  });
  expect(voluntario.status()).toBe(201);

  const comViaturaDisponivel = await api.post(endereco, { data });
  expect(comViaturaDisponivel.status()).toBe(400);
  expect(await comViaturaDisponivel.json()).toMatchObject({
    error: 'Ainda há um meio de nível superior disponível na cascata.'
  });
  const pendente = await api.get(`/pedidos/${requestId}`);
  expect(await pendente.json()).toMatchObject({ status: 'A escolher o meio', trips: [], audit: [] });

  await abrirAtribuicao(page, requestId);
  const profissional = page.getByLabel('Meio de transporte').locator('option[value="operador-profissional"]');
  await expect(profissional).toBeDisabled();

  const pedidoViatura = await criarPedido(api, consulta);
  const viatura = await api.post(`/coordenacao/pedidos/${pedidoViatura}/atribuicao`, {
    data: { optionId: 'viatura-adaptada' }
  });
  expect(viatura.status()).toBe(201);

  await abrirAtribuicao(page, requestId);
  await expect(profissional).toBeEnabled();
  const confirmado = await api.post(endereco, { data });
  expect(confirmado.status()).toBe(201);
  expect(await confirmado.json()).toMatchObject({ status: 'Confirmado', selection: data });
});

test('TC-UC07-03 — Recusa uma viatura já atribuída e atualiza as alternativas', async ({ page, request }) => {
  await iniciarSessaoCoordenacao(request);
  await iniciarSessaoCoordenacao(page.request);
  const consulta = dataFutura(42);
  const primeiro = await criarPedido(request, consulta);
  const segundo = await criarPedido(page.request, consulta);

  await abrirAtribuicao(page, segundo);
  const meios = page.getByLabel('Meio de transporte');
  await meios.selectOption('viatura-adaptada');
  await page.getByRole('checkbox', { name: 'Atribuição direta fora de cascata' }).check();
  await page.getByLabel('Justificação', { exact: true }).fill('Contingência do segundo pedido.');

  const reserva = await request.post(`/coordenacao/pedidos/${primeiro}/atribuicao`, {
    data: {
      optionId: 'viatura-adaptada',
      foraDaCascata: true,
      justificacao: 'Contingência do primeiro pedido.'
    }
  });
  expect(reserva.status()).toBe(201);

  const resposta = page.waitForResponse((response) =>
    response.request().method() === 'POST' &&
    new URL(response.url()).pathname === `/coordenacao/pedidos/${segundo}/atribuicao`
  );
  const confirmar = page.getByRole('button', { name: 'Confirmar atribuição' });
  await confirmar.click();

  expect((await resposta).status()).toBe(409);
  await expect(page.getByRole('alert')).toHaveText('Viatura indisponível: já alocada a outro pedido');
  await expect(meios).toHaveValue('');
  await expect(meios.locator('option[value="viatura-adaptada"]')).toHaveCount(0);
  await expect(confirmar).toBeDisabled();

  const pendente = await page.request.get(`/pedidos/${segundo}`);
  expect(await pendente.json()).toMatchObject({ status: 'A escolher o meio', trips: [], audit: [] });

  await meios.selectOption('voluntario');
  await confirmar.click();
  await expect(page.getByRole('status')).toHaveText(`Pedido ${segundo} confirmado.`);
});
