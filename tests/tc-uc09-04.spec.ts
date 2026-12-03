import { test, expect } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';

const documento = Buffer.from(
  '%PDF-1.4\nDocumento fictício\n%%EOF'
).toString('base64');

async function prepararCandidatura(request: APIRequestContext) {
  const clock = await request.post('/test/clock', {
    data: { now: '2026-11-25T16:00:00Z' }
  });

  expect(clock.ok()).toBeTruthy();

  const response = await request.post('/api/volunteer-applications', {
    data: {
      name: 'Beatriz Santos',
      cc: '14589234',
      nif: '234567890',
      email: 'beatriz@example.com',
      phone: '910000000',
      municipality: 'Ílhavo',
      availability: 'Terças e quintas, 09:00-13:00',
      serviceAreas: 'Aveiro e Ílhavo',
      vehicleDetails: 'Ligeiro',
      criminalRecordDeclaration: true,
      documents: [
        {
          type: 'carta-conducao',
          name: 'carta.pdf',
          content: documento
        },
        {
          type: 'seguro',
          name: 'seguro.pdf',
          content: documento
        },
        {
          type: 'termo-adesao',
          name: 'termo.pdf',
          content: documento
        }
      ]
    }
  });

  expect(response.status()).toBe(201);

  const id = (await response.json()).applicationId;
  const base = `/api/volunteer-applications/${id}`;

  const criminal = await request.post(`${base}/criminal-record`, {
    data: {
      issuedAt: '2026-11-01',
      name: 'registo.pdf',
      content: documento
    }
  });

  expect(criminal.status()).toBe(201);

  const seguro = await request.post(`${base}/insurance-review`, {
    data: { expiresAt: '2027-12-31' }
  });

  expect((await seguro.json()).documentStatus).toBe('Aprovado');

  for (const type of [
    'carta-conducao',
    'termo-adesao',
    'registo-criminal'
  ]) {
    const approval = await request.post(`${base}/documents/approve`, {
      data: { type, reviewed: true }
    });

    expect(approval.ok()).toBeTruthy();
    expect((await approval.json()).documentStatus).toBe('Aprovado');
  }

  return id;
}

test('TC-UC09-04 — Ativação de voluntário pela API', async ({ request }) => {
  const id = await prepararCandidatura(request);
  const base = `/api/volunteer-applications/${id}`;

  const blocked = await request.post(`${base}/activate`);
  expect(blocked.status()).toBe(422);

  const training = await request.post(`${base}/training`, {
    data: {
      interviewApproved: true,
      trainingCompleted: true,
      trainingHours: 4,
      trainingDate: '2026-11-25',
      supervisedTripCompleted: true
    }
  });

  expect(training.ok()).toBeTruthy();

  const activation = await request.post(`${base}/activate`);

  expect(activation.status()).toBe(201);

  const result = await activation.json();

  expect(result.volunteerId).toBe('VOL-055');
  expect(result.status).toBe('Ativo');
  expect(result.credential).toBeTruthy();
  const pedido = await request.post('/pedidos', {
  data: {
    submissionId: 'tc-uc09-04-matching',
    requesterType: 'proprio-utente',
    userId: 'MC-0142',
    destinationId: 'hospital-infante-d-pedro',
    consultationAt: '2026-12-01T11:00',
    mobilityNeeds: ['bengala']
  }
});

expect(pedido.status()).toBe(201);

const pedidoCriado = await pedido.json();

const opcoes = await request.get(
  `/pedidos/${pedidoCriado.requestId}/opcoes`
);

expect(opcoes.ok()).toBeTruthy();

const resultadoOpcoes = await opcoes.json();

expect(resultadoOpcoes.options).toEqual(
  expect.arrayContaining([
    expect.objectContaining({
      id: result.volunteerId
    })
  ])
);

  const repeated = await request.post(`${base}/activate`);
  expect((await repeated.json()).volunteerId).toBe(result.volunteerId);
});

test('TC-UC09-04 — Ativação e credencial digital pela interface', async ({ page, request }) => {
  const id = await prepararCandidatura(request);

  await page.goto('/');
  await page.getByTestId('tab-ativacao').click();

  await page.getByLabel('Referência da candidatura').fill(id);
  await page.getByLabel('Entrevista aprovada').check();
  await page.getByLabel('Formação concluída').check();
  await page.getByLabel('Horas de formação').fill('4');
  await page.getByLabel('Data da formação').fill('2026-11-25');
  await page.getByLabel('Primeira viagem tutelada concluída').check();

  await page.getByRole('button', {
    name: 'Registar Formação'
  }).click();

  await expect(page.getByRole('status')).toHaveText(
    'Formação registada com sucesso.'
  );

  await page.getByRole('button', {
    name: 'Ativar Voluntário'
  }).click();

  await expect(page.getByText('Estado: Ativo')).toBeVisible();

  await expect(
    page.getByAltText('QR Code da credencial digital')
  ).toBeVisible();
});