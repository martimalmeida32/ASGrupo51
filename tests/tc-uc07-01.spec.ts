import { credenciaisCoordenacao, iniciarSessaoCoordenacao } from './coordenacao-fixture';
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MOBILITY_NEED_IDS } from '../shared/rules.js';

test('TC-UC07-01 — Filtra pedidos e atribui uma viatura parceira', async ({ page, request }) => {
  const wheelchair = MOBILITY_NEED_IDS.find((id: string) => /cadeira|wheelchair/i.test(id));
  if (!wheelchair) throw new Error('O catálogo não tem a opção de cadeira de rodas.');

  const moment = new Date(Date.now() + 28 * 24 * 60 * 60 * 1000);
  moment.setUTCSeconds(0, 0);
  const consultationAt = moment.toISOString().slice(0, 16);
  const dados = {
    requesterType: 'familiar-cuidador',
    userId: 'MC-0142',
    destinationId: 'hospital-infante-d-pedro',
    consultationAt,
    mobilityNeeds: ['bengala']
  };

  await iniciarSessaoCoordenacao(request);
  const inicial = await request.get('/coordenacao/pedidos');
  expect(inicial.ok()).toBe(true);
  const { withoutOptionCount: numeroInicial } = await inicial.json();

  let reservaParceiro = '';
  for (const optionId of ['voluntario', 'viatura-adaptada', 'operador-profissional']) {
    const created = await request.post('/pedidos', { data: dados });
    expect(created.status()).toBe(201);
    const { requestId } = await created.json();

    const selected = await request.post(`/pedidos/${requestId}/selecao`, {
      data: { optionId }
    });
    expect(selected.status()).toBe(201);
    if (optionId === 'viatura-adaptada') reservaParceiro = requestId;
  }

  const created = await request.post('/pedidos', {
    data: { ...dados, mobilityNeeds: [wheelchair] }
  });
  expect(created.status()).toBe(201);
  const target = await created.json();
  expect(target.status).toBe('Sem opção');
  expect(target.trips).toHaveLength(0);

  // Simula a alteração da reserva para o dia seguinte apenas na base de testes.
  const day = 24 * 60 * 60 * 1000;
  const minutes45 = 45 * 60 * 1000;
  const newTime = moment.getTime() + day;
  const database = new DatabaseSync(join(process.cwd(), 'data', 'test.db'));
  try {
    database.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE;');
    try {
      database.prepare(`
        UPDATE trip_requests SET consultation_at = ?, planned_end = ?
        WHERE request_id = ?
      `).run(
        new Date(newTime).toISOString(),
        new Date(newTime + minutes45).toISOString(),
        reservaParceiro
      );
      database.prepare(`
        UPDATE trips SET pickup_at = ?
        WHERE request_id = ? AND direction = 'OUTBOUND'
      `).run(new Date(newTime - minutes45).toISOString().slice(0, 16), reservaParceiro);
      database.exec('COMMIT');
    } catch (error) {
      database.exec('ROLLBACK');
      throw error;
    }
  } finally {
    database.close();
  }

  await page.goto('/coordenacao');
  await page.getByLabel('Utilizador', { exact: true }).fill(credenciaisCoordenacao.username);
  await page.getByLabel('Palavra-passe', { exact: true }).fill(credenciaisCoordenacao.password);
  await page.getByRole('button', { name: 'Iniciar sessão' }).click();
  await expect(page.getByTestId('contador-sem-opcao')).toHaveText(String(numeroInicial + 1));
  await expect(
    page.getByRole('list', { name: 'Pedidos de transporte' }).getByRole('listitem').first()
  ).toHaveAttribute('data-testid', `pedido-coordenacao-${target.requestId}`);
  await page.getByLabel('Concelho', { exact: true }).selectOption({ label: 'Aveiro' });
  await page.getByLabel('Hospital', { exact: true }).selectOption({ label: target.destination });
  await page.getByLabel('Estado', { exact: true }).selectOption({ label: 'Sem opção' });

  const row = page.getByTestId(`pedido-coordenacao-${target.requestId}`);
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Ver meios disponíveis' }).click();
  await page.getByLabel('Meio de transporte').selectOption('viatura-adaptada');
  await page.getByRole('button', { name: 'Confirmar atribuição' }).click();

  await expect(page.getByRole('status')).toHaveText(`Pedido ${target.requestId} confirmado.`);
  await expect(page.getByTestId('contador-sem-opcao')).toHaveText(String(numeroInicial));
  await expect(row).toHaveCount(0);

  const response = await request.get(`/pedidos/${target.requestId}`);
  expect(response.ok()).toBe(true);
  const confirmed = await response.json();
  expect(confirmed.status).toBe('Confirmado');
  expect(confirmed.trips).toHaveLength(2);
  expect(confirmed.notifications.map((item: { recipient: string }) => item.recipient))
    .toEqual(expect.arrayContaining(['parceiro@acompanhar.pt', 'familia@acompanhar.pt']));
});

test('UC-07 — Recusa consulta e atribuição sem sessão', async ({ request }) => {
  const endpoints = [
    '/coordenacao/pedidos',
    '/coordenacao/fila/sem-opcao',
    '/coordenacao/pedidos/PED-112/opcoes'
  ];

  for (const endpoint of endpoints) {
    expect((await request.get(endpoint)).status()).toBe(401);
  }

  const assignment = await request.post('/coordenacao/pedidos/PED-112/atribuicao', {
    data: { optionId: 'viatura-adaptada' }
  });
  expect(assignment.status()).toBe(401);
});
