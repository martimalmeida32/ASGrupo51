import { test, expect } from '@playwright/test';

const documento = Buffer.from(
  '%PDF-1.4\nDocumento fictício\n%%EOF'
);

test.beforeEach(async ({ request }) => {
  const response = await request.post('/test/clock', {
    data: { now: '2026-11-20T11:00:00Z' }
  });

  expect(response.ok()).toBeTruthy();
});

async function criarCandidatura(request: any) {
  const response = await request.post('/api/volunteer-applications', {
    data: {
      name: 'João Pinho',
      cc: '12345678',
      nif: '123456789',
      email: 'joao@example.com',
      phone: '910000001',
      municipality: 'Aveiro',
      availability: 'Dias úteis',
      serviceAreas: 'Aveiro',
      vehicleDetails: 'Ligeiro',
      criminalRecordDeclaration: true,
      documents: [
        {
          type: 'carta-conducao',
          name: 'carta.pdf',
          content: documento.toString('base64')
        },
        {
          type: 'seguro',
          name: 'seguro.pdf',
          content: documento.toString('base64')
        }
      ]
    }
  });

  expect(response.status()).toBe(201);

  return (await response.json()).applicationId;
}

test('TC-UC09-03 — Rejeição de seguro caducado pela API', async ({ request }) => {
  const id = await criarCandidatura(request);

  const response = await request.post(
    `/api/volunteer-applications/${id}/insurance-review`,
    {
      data: { expiresAt: '2026-10-31' }
    }
  );

  expect(response.status()).toBe(200);

  const result = await response.json();

  expect(result.documentStatus).toBe('Recusado');
  expect(result.applicationStatus).toBe('Pendente de Correção');
  expect(result.reason).toBe('Seguro Caducado');
  expect(result.message).toContain('5 dias úteis');
});

test('TC-UC09-03 — Rejeição de seguro caducado pela interface', async ({ page, request }) => {
  const id = await criarCandidatura(request);

  await page.goto('/');
  await page.getByTestId('tab-validacao').click();

  await page.getByLabel('Referência da candidatura').fill(id);
  await page.getByLabel('Data de validade do seguro').fill('2026-10-31');

  await page.getByRole('button', {
    name: 'Validar Seguro'
  }).click();

  const resultado = page.getByRole('status');

  await expect(resultado).toContainText('Recusado');
  await expect(resultado).toContainText('Pendente de Correção');
  await expect(resultado).toContainText('Seguro Caducado');
  await expect(resultado).toContainText('5 dias úteis');
});