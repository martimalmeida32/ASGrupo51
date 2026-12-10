import { useEffect, useState } from 'react';
import type { PedidoResponse } from './types';

type Meio = PedidoResponse['options'][number];

type PedidoCoord = {
  requestId: string;
  destination: string;
  municipality: string | null;
  status: string;
  consultationAt: string;
  mobilityProfile: string;
};

type Painel = {
  requests: PedidoCoord[];
  withoutOptionCount: number;
};

async function lerResposta<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error ?? 'Não foi possível concluir a operação.');
  }
  return data;
}

async function carregarPedidos(signal?: AbortSignal) {
  return lerResposta<Painel>(await fetch('/coordenacao/pedidos', { signal }));
}

export default function PainelCoordenacao() {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [concelho, setConcelho] = useState('');
  const [hospital, setHospital] = useState('');
  const [estado, setEstado] = useState('');
  const [pedido, setPedido] = useState<PedidoCoord | null>(null);
  const [options, setOptions] = useState<Meio[]>([]);
  const [optionId, setOptionId] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    carregarPedidos(controller.signal).then(setPainel).catch((cause) => {
      if (!controller.signal.aborted) {
        setErro(cause instanceof Error ? cause.message : 'Erro ao carregar pedidos.');
      }
    });
    return () => controller.abort();
  }, []);

  const pedidos = painel?.requests ?? [];
  const concelhos = [...new Set(pedidos.flatMap((item) => item.municipality ? [item.municipality] : []))].sort();
  const hospitais = [...new Set(pedidos.map((item) => item.destination))].sort();
  const estados = [...new Set(pedidos.map((item) => item.status))].sort();
  const visiveis = pedidos.filter((item) =>
    (!concelho || item.municipality === concelho) &&
    (!hospital || item.destination === hospital) &&
    (!estado || item.status === estado)
  );

  async function abrirPedido(item: PedidoCoord) {
    setOcupado(true);
    setErro('');
    setMensagem('');
    setPedido(item);
    setOptions([]);
    setOptionId('');
    try {
      const response = await fetch(`/coordenacao/pedidos/${encodeURIComponent(item.requestId)}/opcoes`);
      setOptions((await lerResposta<{ options: Meio[] }>(response)).options);
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Erro ao consultar meios.');
    } finally {
      setOcupado(false);
    }
  }

  async function atribuir() {
    if (!pedido || !optionId) return;

    setOcupado(true);
    setErro('');
    setMensagem('');
    try {
      const response = await fetch(`/coordenacao/pedidos/${encodeURIComponent(pedido.requestId)}/atribuicao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionId })
      });
      const confirmed = await lerResposta<PedidoResponse>(response);
      setMensagem(`Pedido ${confirmed.requestId} confirmado.`);
      setPedido(null);
      setOptions([]);
      setOptionId('');
      setPainel(await carregarPedidos());
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Erro ao atribuir o meio.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main>
      <h1>Painel de coordenação da IPSS</h1>
      <a href="/">Voltar ao portal do utente</a>

      <p>Pedidos sem opção: <strong data-testid="contador-sem-opcao">{painel?.withoutOptionCount ?? '—'}</strong></p>
      {erro && <p role="alert">{erro}</p>}
      {mensagem && <p role="status">{mensagem}</p>}
      {!painel && !erro && <p>A carregar pedidos…</p>}

      <fieldset>
        <legend>Filtrar pedidos</legend>
        <label>
          Concelho
          <select aria-label="Concelho" value={concelho} onChange={(event) => setConcelho(event.target.value)}>
            <option value="">Todos</option>
            {concelhos.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Hospital
          <select aria-label="Hospital" value={hospital} onChange={(event) => setHospital(event.target.value)}>
            <option value="">Todos</option>
            {hospitais.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>
          Estado
          <select aria-label="Estado" value={estado} onChange={(event) => setEstado(event.target.value)}>
            <option value="">Todos</option>
            {estados.map((value) => <option key={value}>{value}</option>)}
          </select>
        </label>
      </fieldset>

      {painel && visiveis.length === 0 && <p>Não há pedidos para estes filtros.</p>}
      <ol aria-label="Pedidos de transporte">
        {visiveis.map((item) => (
          <li key={item.requestId} data-testid={`pedido-coordenacao-${item.requestId}`}>
            <strong>{item.requestId}</strong> — {item.status} — {item.destination}
            <p>{item.municipality ?? 'Concelho não indicado'} · {item.mobilityProfile}</p>
            <time dateTime={item.consultationAt}>
              {new Date(item.consultationAt).toLocaleString('pt-PT')}
            </time>
            {(item.status === 'Sem opção' || item.status === 'A escolher o meio') && (
              <button type="button" disabled={ocupado} onClick={() => abrirPedido(item)}>
                Ver meios disponíveis
              </button>
            )}
          </li>
        ))}
      </ol>

      {pedido && (
        <section aria-label={`Atribuir meio ao pedido ${pedido.requestId}`}>
          <h2>Atribuir meio ao pedido {pedido.requestId}</h2>
          {ocupado && <p>A processar…</p>}
          {!ocupado && !erro && options.length === 0 && <p>Sem meios disponíveis.</p>}
          <label>
            Meio de transporte
            <select aria-label="Meio de transporte" value={optionId} disabled={ocupado} onChange={(event) => setOptionId(event.target.value)}>
              <option value="">Selecionar meio</option>
              {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <button type="button" disabled={!optionId || ocupado} onClick={atribuir}>
            Confirmar atribuição
          </button>
        </section>
      )}
    </main>
  );
}
