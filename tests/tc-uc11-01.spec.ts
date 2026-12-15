import { expect, test } from '@playwright/test';
import { credenciaisParceiro } from './parceiro-fixture';
import { iniciarSessaoCoordenacao } from './coordenacao-fixture';

test('TC-UC11-01 — Registo de viatura adaptada compatível e janela horária de disponibilidade', async ({ page, request }) => {
  // Each test controls its own clock because earlier Playwright tests may change the shared API clock.
  const clock = await request.post('/test/clock', {
    data: { now: '2026-11-20T16:00:00Z' }
  });
  expect(clock.ok()).toBeTruthy();

  await page.goto('/parceiro');
  await page.getByLabel('Utilizador', { exact: true }).fill(credenciaisParceiro.username);
  await page.getByLabel('Palavra-passe', { exact: true }).fill(credenciaisParceiro.password);
  await page.getByRole('button', { name: 'Iniciar sessão' }).click();
  await expect(page.getByRole('heading', { name: 'Gestão da frota' })).toBeVisible();

  await page.getByLabel('Matrícula', { exact: true }).fill('12-AB-34');
  await page.getByLabel('Tipo de viatura', { exact: true }).fill('Carrinha');
  await page.getByLabel('Capacidade para cadeiras de rodas', { exact: true }).fill('2');
  await page.getByLabel('Zonas de serviço (separadas por vírgulas)', { exact: true }).fill('Aveiro');
  await page.getByLabel('Rampa elevatória').check();
  await page.getByLabel('Ponto de oxigénio').check();
  for (const day of ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira']) {
    await expect(
  page.getByRole('checkbox', { name: day, exact: true })
).toBeChecked();
    await expect(page.getByLabel(`${day} hora de início`)).toHaveValue('08:00');
    await expect(page.getByLabel(`${day} hora de fim`)).toHaveValue('17:00');
  }
  await page.getByRole('button', { name: 'Registar viatura', exact: true }).last().click();

  const vehicleRow = page.getByTestId('partner-vehicle-12-AB-34');
  await expect(vehicleRow).toBeVisible();
  await expect(vehicleRow.getByText('Disponível')).toBeVisible();
  await expect(vehicleRow).toContainText('2 cadeira(s) de rodas');
  await expect(vehicleRow).toContainText('Ponto de oxigénio');

  const created = await request.post('/pedidos', {
    data: {
      submissionId: 'tc-uc11-01-pedido',
      requesterType: 'familiar-cuidador',
      userId: 'MC-0142',
      destinationId: 'hospital-infante-d-pedro',
      consultationAt: '2026-11-25T10:30',
      mobilityNeeds: ['cadeira-de-rodas', 'oxigenio']
    }
  });
  expect(created.status()).toBe(201);
  const pedido = await created.json();
  const optionsResponse = await request.get(`/pedidos/${pedido.requestId}/opcoes`);
  expect(optionsResponse.ok()).toBe(true);
  const { options } = await optionsResponse.json();
  expect(options.some((option: { id: string; label: string }) =>
    option.id.startsWith('viatura-adaptada:') && option.label.includes('12-AB-34')
  )).toBe(true);

  // Uma viatura concreta exige justificação e pode ficar ocupada enquanto o painel está aberto.
  const meio = options.find((option: { id: string; label: string }) =>
    option.id.startsWith('viatura-adaptada:') && option.label.includes('12-AB-34')
  );
  expect(meio).toBeDefined();

  async function criarPedidoDeContingencia() {
    const response = await request.post('/pedidos', {
      data: {
        requesterType: 'familiar-cuidador',
        userId: 'MC-0142',
        destinationId: 'hospital-infante-d-pedro',
        consultationAt: '2026-11-26T10:30',
        mobilityNeeds: ['bengala']
      }
    });
    expect(response.status()).toBe(201);
    return (await response.json()).requestId;
  }

  const primeiro = await criarPedidoDeContingencia();
  const segundo = await criarPedidoDeContingencia();
  await iniciarSessaoCoordenacao(page.request);
  await page.goto('/coordenacao');
  await page.getByTestId(`pedido-coordenacao-${segundo}`)
    .getByRole('button', { name: 'Ver meios disponíveis' }).click();

  const meios = page.getByLabel('Meio de transporte');
  const confirmar = page.getByRole('button', { name: 'Confirmar atribuição' });
  await meios.selectOption(meio.id);
  await expect(confirmar).toBeDisabled();
  await page.getByRole('checkbox', { name: 'Atribuição direta fora de cascata' }).check();
  await expect(confirmar).toBeDisabled();
  await page.getByLabel('Justificação', { exact: true }).fill('Teste de contingência.');
  await expect(confirmar).toBeEnabled();

  const reserva = await page.request.post(`/coordenacao/pedidos/${primeiro}/atribuicao`, {
    data: { optionId: meio.id, foraDaCascata: true, justificacao: 'Primeiro pedido.' }
  });
  expect(reserva.status()).toBe(201);

  const conflito = page.waitForResponse((response) =>
    response.request().method() === 'POST' &&
    new URL(response.url()).pathname === `/coordenacao/pedidos/${segundo}/atribuicao`
  );
  await confirmar.click();
  expect((await conflito).status()).toBe(409);
  await expect(page.getByRole('alert')).toHaveText('Viatura indisponível: já alocada a outro pedido');
  await expect(meios.locator(`option[value="${meio.id}"]`)).toHaveCount(0);

  await meios.selectOption('voluntario');
  await confirmar.click();
  await expect(page.getByRole('status')).toHaveText(`Pedido ${segundo} confirmado.`);
});
