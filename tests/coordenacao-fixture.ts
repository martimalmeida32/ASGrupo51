import type { APIRequestContext } from '@playwright/test';

export const credenciaisCoordenacao = {
  username: 'coordenacao-teste',
  password: 'somente-playwright-uc07'
};

export async function iniciarSessaoCoordenacao(request: APIRequestContext) {
  const response = await request.post('/coordenacao/login', {
    data: credenciaisCoordenacao
  });

  if (response.status() !== 204) {
    throw new Error(`O início de sessão de teste devolveu HTTP ${response.status()}.`);
  }
}
