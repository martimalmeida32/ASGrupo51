import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { iniciarSessaoCoordenacao } from './coordenacao-fixture';
import { dadosCarrinha, iniciarSessaoParceiro } from './parceiro-fixture';

async function pedido(request: APIRequestContext, consultationAt: string) {
  const response = await request.post('/pedidos', {
    data: {
      requesterType: 'familiar-cuidador',
      userId: 'MC-0142',
      destinationId: 'hospital-infante-d-pedro',
      consultationAt,
      mobilityNeeds: ['cadeira-de-rodas', 'oxigenio']
    }
  });
  expect(response.status()).toBe(201);
  return (await response.json()).requestId as string;
}

async function opcoes(request: APIRequestContext, requestId: string) {
  const response = await request.get(`/pedidos/${requestId}/opcoes`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()).options as Array<{ id: string }>;
}

async function registarViatura(request: APIRequestContext, matricula: string) {
  const clock = await request.post('/test/clock', { data: { now: '2026-11-20T16:00:00Z' } });
  expect(clock.ok()).toBeTruthy();
  await iniciarSessaoParceiro(request);

  const response = await request.post('/parceiro/viaturas', { data: dadosCarrinha(matricula) });
  expect(response.status()).toBe(201);
  return (await response.json()).vehicle.vehicleId as string;
}

test('UC-11-S2 — Bloqueia a janela do serviço e mantém os horários livres', async ({ request }) => {
  const vehicleId = await registarViatura(request, '77-AS-01');
  const optionId = `viatura-adaptada:${vehicleId}`;
  const sobreposto = await pedido(request, '2026-11-27T10:00');
  const fora = await pedido(request, '2026-11-27T14:00');
  expect((await opcoes(request, sobreposto)).some((item) => item.id === optionId)).toBe(true);

  const bloqueio = await request.post(`/parceiro/viaturas/${vehicleId}/bloqueios`, {
    data: { startsAt: '2026-11-27T09:00', endsAt: '2026-11-27T09:30', reason: 'Manutenção' }
  });
  expect(bloqueio.status()).toBe(201);
  expect((await opcoes(request, sobreposto)).some((item) => item.id === optionId)).toBe(false);
  expect((await opcoes(request, fora)).some((item) => item.id === optionId)).toBe(true);

  const tentativa = await request.post(`/pedidos/${sobreposto}/selecao`, { data: { optionId } });
  expect(tentativa.status()).toBe(409);
  expect((await tentativa.json()).options.some((item: { id: string }) => item.id === optionId)).toBe(false);

  const confirmed = await request.post(`/pedidos/${fora}/selecao`, { data: { optionId } });
  expect(confirmed.status()).toBe(201);
  const original = await confirmed.json();
  const refs = original.trips.map((trip: { tripId: string }) => trip.tripId);

  const conflito = await request.post(`/parceiro/viaturas/${vehicleId}/bloqueios`, {
    data: { startsAt: '2026-11-27T13:00', endsAt: '2026-11-27T13:30', reason: 'Outra manutenção' }
  });
  expect(conflito.status()).toBe(409);
  expect((await conflito.json()).tripIds).toEqual(refs);

  const depois = await (await request.get(`/pedidos/${fora}`)).json();
  expect(depois.status).toBe('Confirmado');
  expect(depois.trips).toEqual(original.trips);

  const extremo = await request.post(`/parceiro/viaturas/${vehicleId}/bloqueios`, {
    data: { startsAt: '2026-11-27T14:45', endsAt: '2026-11-27T15:00', reason: 'Manutenção após o serviço' }
  });
  expect(extremo.status()).toBe(201);
  const { vehicle } = await extremo.json();
  expect(vehicle.blocks.map((block: { reason: string }) => block.reason)).toEqual([
    'Manutenção', 'Manutenção após o serviço'
  ]);
});

test('TC-UC11-02 — Sinaliza a avaria e reafeta a viagem sem a duplicar', async ({ request, page }) => {
  const vehicleId = await registarViatura(request, '77-AS-02');
  const optionId = `viatura-adaptada:${vehicleId}`;
  const primeiro = await pedido(request, '2026-11-25T09:00');
  const segundo = await pedido(request, '2026-11-25T14:00');
  const viagens: string[] = [];

  for (const id of [primeiro, segundo]) {
    const confirmed = await request.post(`/pedidos/${id}/selecao`, { data: { optionId } });
    expect(confirmed.status()).toBe(201);
    const { trips } = await confirmed.json();
    viagens.push(trips.find((trip: { direction: string }) => trip.direction === 'OUTBOUND').tripId);
  }

  await iniciarSessaoCoordenacao(page.request);
  await page.goto('/coordenacao');

  const avaria = { reason: 'Avaria mecânica na rampa' };
  const path = `/parceiro/viaturas/${vehicleId}/avaria`;
  const reported = await request.post(path, { data: avaria });
  expect(reported.ok()).toBeTruthy();
  expect(await reported.json()).toMatchObject({ vehicle: { status: 'INOPERACIONAL' }, alerts: 4 });
  expect(await (await request.post(path, { data: avaria })).json()).toMatchObject({ alerts: 0 });

  const novoPedido = await pedido(request, '2026-11-25T16:00');
  expect((await opcoes(request, novoPedido)).some((item) => item.id === optionId)).toBe(false);

  const primeiroAlerta = page.getByTestId(`reafetacao-${viagens[0]}`);
  const segundoAlerta = page.getByTestId(`reafetacao-${viagens[1]}`);
  await expect(primeiroAlerta).toContainText('Reafetação urgente por avaria');
  await expect(segundoAlerta).toBeVisible();

  await primeiroAlerta.getByRole('button', { name: 'Reafetar', exact: true }).click();
  await page.getByLabel('Alternativa para reafetação').selectOption('voluntario');
  await page.getByRole('button', { name: 'Confirmar reafetação' }).click();
  await expect(primeiroAlerta).toHaveCount(0);
  await expect(segundoAlerta).toBeVisible();

  const updated = await (await request.get(`/pedidos/${primeiro}`)).json();
  expect(updated.trips).toHaveLength(2);
  expect(updated.trips).toEqual(expect.arrayContaining([expect.objectContaining({
    tripId: viagens[0],
    transportOptionId: 'voluntario',
    partnerVehicleId: null
  })]));
});
