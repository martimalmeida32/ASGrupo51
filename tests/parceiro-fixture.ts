import type { APIRequestContext } from '@playwright/test';

export const credenciaisParceiro = {
  username: 'gestor-parceiro-teste',
  password: 'somente-playwright-uc11'
};

export async function iniciarSessaoParceiro(request: APIRequestContext) {
  const response = await request.post('/parceiro/login', {
    data: credenciaisParceiro
  });
  if (response.status() !== 204) {
    throw new Error(`O início de sessão do parceiro devolveu HTTP ${response.status()}.`);
  }
}

export const disponibilidadeDiasUteis = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: '08:00',
  endTime: '17:00'
}));

export function dadosCarrinha(registration = '12-AB-34') {
  return {
    registration,
    vehicleType: 'Carrinha',
    hasRamp: true,
    wheelchairCapacity: 2,
    supportsStretcher: false,
    supportsOxygen: true,
    serviceAreas: ['Aveiro'],
    availability: disponibilidadeDiasUteis
  };
}
