import type {
  CreatePedidoInput,
  CreateTelephonePedidoInput,
  PedidoResponse,
  TransportOption,
  UtenteCreatedResponse,
  UtenteRegistrationInput,
  UtenteResponse
} from './types';

async function readJson(response: Response) {
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error ?? 'Não foi possível concluir a operação.');
  }
  return payload;
}

export async function criarPedido(input: CreatePedidoInput): Promise<PedidoResponse> {
  const response = await fetch('/pedidos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return (await readJson(response)) as PedidoResponse;
}

export async function pesquisarUtentes(query: string): Promise<UtenteResponse[]> {
  const response = await fetch(`/utentes?q=${encodeURIComponent(query)}`);
  const payload = (await readJson(response)) as { utentes: UtenteResponse[] };
  return payload.utentes;
}

export async function inscreverUtente(
  input: UtenteRegistrationInput
): Promise<UtenteCreatedResponse> {
  const response = await fetch('/utentes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return (await readJson(response)) as UtenteCreatedResponse;
}

export async function registrarPedidoTelefonico(
  input: CreateTelephonePedidoInput
): Promise<PedidoResponse> {
  const response = await fetch('/pedidos/telefonicos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  return (await readJson(response)) as PedidoResponse;
}
export async function obterPedido(
  requestId: string,
  signal: AbortSignal
): Promise<PedidoResponse> {
  const response = await fetch(`/pedidos/${encodeURIComponent(requestId)}`, {
    cache: 'no-store',
    signal
  });
  return (await readJson(response)) as PedidoResponse;
}
export async function obterOpcoes(requestId: string): Promise<{
  options: import('./types').PedidoResponse['options'];
  status: import('./types').PedidoResponse['status'];
}> {
  const response = await fetch(`/pedidos/${encodeURIComponent(requestId)}/opcoes`);

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'Não foi possível consultar as opções de transporte.');
  }

  return response.json();
}

export class ConflitoDeAlocacao extends Error {
  readonly options: import('./types').PedidoResponse['options'];
  readonly pedido?: import('./types').PedidoResponse;

  constructor(
    message: string,
    options: import('./types').PedidoResponse['options'],
    pedido?: import('./types').PedidoResponse
  ) {
    super(message);
    this.options = options;
    this.pedido = pedido;
  }
}

export async function selecionarTransporte(
  requestId: string,
  optionId: string
): Promise<PedidoResponse> {
  const response = await fetch(`/pedidos/${encodeURIComponent(requestId)}/selecao`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ optionId })
  });
  if (response.status === 409) {
    const body = await response.clone().json().catch(() => null);
    if (Array.isArray(body?.options)) {
      throw new ConflitoDeAlocacao(
        body.error ?? 'O meio selecionado ficou indisponível.',
        body.options,
        body.pedido
      );
    }
  }
  return (await readJson(response)) as PedidoResponse;
}
export interface VolunteerApplicationInput {
  name: string;
  cc: string;
  nif: string;
  email: string;
  phone: string;
  municipality: string;
  availability: string;
  serviceAreas: string;
  vehicleDetails: string;
  criminalRecordDeclaration: boolean;
  documents: {
    type: 'carta-conducao' | 'seguro' | 'termo-adesao';
    name: string;
    content: string;
  }[];
}

export interface VolunteerApplicationResponse {
  applicationId: string;
  status: string;
  confirmation: string;
  coordination: string;
}

export async function criarCandidatura(
  input: VolunteerApplicationInput
): Promise<VolunteerApplicationResponse> {
  const response = await fetch('/api/volunteer-applications', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });

  return (await readJson(response)) as VolunteerApplicationResponse;
}
export async function submeterRegistoCriminal(
  applicationId: string,
  issuedAt: string,
  name: string,
  content: string
) {
  const response = await fetch(
    `/api/volunteer-applications/${encodeURIComponent(applicationId)}/criminal-record`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issuedAt, name, content })
    }
  );

  return readJson(response);
}

export async function validarSeguro(
  applicationId: string,
  expiresAt: string
) {
  const response = await fetch(
    `/api/volunteer-applications/${encodeURIComponent(applicationId)}/insurance-review`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ expiresAt })
    }
  );

  return readJson(response);
}
export async function aprovarDocumento(
  applicationId: string,
  type: 'carta-conducao' | 'termo-adesao' | 'registo-criminal'
) {
  const response = await fetch(
    `/api/volunteer-applications/${encodeURIComponent(applicationId)}/documents/approve`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, reviewed: true })
    }
  );

  return readJson(response);
}

export async function registarFormacao(
  applicationId: string,
  data: {
    interviewApproved: boolean;
    trainingCompleted: boolean;
    trainingHours: number;
    trainingDate: string;
    supervisedTripCompleted: boolean;
  }
) {
  const response = await fetch(
    `/api/volunteer-applications/${encodeURIComponent(applicationId)}/training`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    }
  );

  return readJson(response);
}

export async function ativarVoluntario(applicationId: string) {
  const response = await fetch(
    `/api/volunteer-applications/${encodeURIComponent(applicationId)}/activate`,
    {
      method: 'POST'
    }
  );

  return readJson(response);
}

export async function atualizarDadosPedido(
  requestId: string,
  dados: Pick<
    import('./types').CreatePedidoInput,
    'destinationId' | 'customDestination' | 'consultationAt' | 'mobilityNeeds' | 'publicSupportRequest'
  >
): Promise<import('./types').PedidoResponse> {
  const response = await fetch(`/pedidos/${encodeURIComponent(requestId)}/dados`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dados)
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'Não foi possível atualizar o pedido.');
  }

  return response.json();
}
