import { test, expect } from '@playwright/test';

const aviso =
  'Certificado inválido: a data de emissão tem de ser inferior a 90 dias';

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
      documents: [{
        type: 'carta-conducao',
        name: 'carta.pdf',
        content: documento.toString('base64')
      }]
    }
  });

  expect(response.status()).toBe(201);

  return (await response.json()).applicationId;
}

test('TC-UC09-02 — Rejeição de certificado inválido pela API', async ({ request }) => {
  const id = await criarCandidatura(request);

  const response = await request.post(
    `/api/volunteer-applications/${id}/criminal-record`,
    {
      data: {
        issuedAt: '2026-07-10',
        name: 'registo-criminal.pdf',
        content: documento.toString('base64')
      }
    }
  );

  expect(response.status()).toBe(422);

  const result = await response.json();

  expect(result.error).toBe(aviso);
  expect(result.status).toBe('Documentação Pendente');
  expect(result.interviewAllowed).toBe(false);
});

test('TC-UC09-02 — Rejeição de certificado inválido pela interface', async ({ page, request }) => {
  const id = await criarCandidatura(request);

  await page.goto('/');
  await page.getByTestId('tab-validacao').click();

  await page.getByLabel('Referência da candidatura').fill(id);
  await page.getByLabel('Data de emissão').fill('2026-07-10');

  await page.getByLabel('Certificado de registo criminal').setInputFiles({
    name: 'registo-criminal.pdf',
    mimeType: 'application/pdf',
    buffer: documento
  });

  await page.getByRole('button', {
    name: 'Submeter Documento'
  }).click();

  await expect(page.getByRole('alert')).toHaveText(aviso);
});