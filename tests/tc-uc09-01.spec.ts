import { test, expect } from '@playwright/test';

const candidatura = {
  name: 'Beatriz Santos',
  cc: '14589234',
  nif: '234567890',
  email: 'beatriz@example.com',
  phone: '910000000',
  municipality: 'Ílhavo',
  availability: 'Terças e quintas, 09:00-13:00',
  serviceAreas: 'Aveiro e Ílhavo',
  vehicleDetails: 'Ligeiro de passageiros',
  criminalRecordDeclaration: true
};

const documento = {
  name: 'carta-teste.pdf',
  mimeType: 'application/pdf',
  buffer: Buffer.from('%PDF-1.4\nDocumento fictício de teste\n%%EOF')
};

test('TC-UC09-01 — Submissão de candidatura pela interface', async ({ page }) => {
  await page.goto('/');

  await page.getByTestId('tab-voluntario').click();

  await page.getByLabel('Nome completo').fill(candidatura.name);
  await page.getByLabel('Cartão de cidadão').fill(candidatura.cc);
  await page.getByLabel('NIF', { exact: true }).fill(candidatura.nif);
  await page.getByLabel('E-mail').fill(candidatura.email);
  await page.getByLabel('Telemóvel').fill(candidatura.phone);
  await page.getByLabel('Concelho de residência').fill(candidatura.municipality);
  await page.getByLabel('Disponibilidade horária').fill(candidatura.availability);
  await page.getByLabel('Concelhos de atuação').fill(candidatura.serviceAreas);
  await page.getByLabel('Características da viatura').fill(candidatura.vehicleDetails);

  await page.getByLabel('Carta de condução').setInputFiles(documento);

  await page.getByLabel('Declaro ausência de antecedentes impeditivos.').check();

  await page.getByRole('button', {
    name: 'Submeter Candidatura'
  }).click();

  await expect(page.getByText('Candidatura registada')).toBeVisible();

  await expect(page.getByText('Referência: #CAND-052')).toBeVisible();

  await expect(page.getByText('Estado: Pendente de Validação Documental')).toBeVisible();

  await expect(page.getByText('Candidatura recebida. Checklist:', {
    exact: false
  })).toBeVisible();

  await expect(page.getByText('Nova candidatura disponível para triagem.')).toBeVisible();
});

test('TC-UC09-01 — Submissão de candidatura pela API', async ({ request }) => {
  const response = await request.post('/api/volunteer-applications', {
    data: {
      ...candidatura,
      documents: [{
        type: 'carta-conducao',
        name: documento.name,
        content: documento.buffer.toString('base64')
      }]
    }
  });

  expect(response.status()).toBe(201);

  const result = await response.json();

  expect(result.applicationId).toMatch(/^CAND-\d+$/);
  expect(result.status).toBe('Pendente de Validação Documental');
  expect(result.confirmation).toContain('Checklist');
  expect(result.coordination).toBe('Nova candidatura disponível para triagem.');
});