import ReafetacoesCoordenacao from './ReafetacoesCoordenacao';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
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

class SessaoExpirada extends Error {}

async function lerResposta<T>(response: Response): Promise<T> {
  if (response.status === 401) throw new SessaoExpirada();
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error ?? 'Não foi possível concluir a operação.');
  }
  return data;
}

async function carregarPedidos(signal?: AbortSignal) {
  return lerResposta<Painel>(await fetch('/coordenacao/pedidos', { signal, cache: 'no-store' }));
}

export default function PainelCoordenacao() {
  const [sessao, setSessao] = useState<'a-verificar' | 'anonima' | 'autenticada'>('a-verificar');
  const [erro, setErro] = useState('');
  const [aEntrar, setAEntrar] = useState(false);
  const voltarAoLogin = useCallback(() => setSessao('anonima'), []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/coordenacao/sessao', { signal: controller.signal, cache: 'no-store' })
      .then((response) => {
        if (response.ok) setSessao('autenticada');
        else if (response.status === 401) voltarAoLogin();
        else throw new Error('Não foi possível verificar a sessão.');
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setErro('Não foi possível verificar a sessão.');
          voltarAoLogin();
        }
      });
    return () => controller.abort();
  }, [voltarAoLogin]);

  async function iniciarSessao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const dados = new FormData(form);
    setAEntrar(true);
    setErro('');
    try {
      const response = await fetch('/coordenacao/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: dados.get('username'),
          password: dados.get('password')
        })
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error ?? 'Não foi possível iniciar sessão.');
      }
      form.reset();
      setSessao('autenticada');
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível iniciar sessão.');
    } finally {
      setAEntrar(false);
    }
  }

  if (sessao === 'a-verificar') return <main><p>A verificar a sessão…</p></main>;
  if (sessao === 'autenticada') return <PainelAutenticado voltarAoLogin={voltarAoLogin} />;

  return (
    <main>
      <h1>Acesso à coordenação da IPSS</h1>
      {erro && <p role="alert">{erro}</p>}
      <form onSubmit={iniciarSessao}>
        <label>
          Utilizador
          <input name="username" autoComplete="username" required />
        </label>
        <label>
          Palavra-passe
          <input name="password" type="password" autoComplete="current-password" required />
        </label>
        <button type="submit" disabled={aEntrar}>Iniciar sessão</button>
      </form>
      <a href="/">Voltar ao portal do utente</a>
    </main>
  );
}

function PainelAutenticado({ voltarAoLogin }: { voltarAoLogin: () => void }) {
  const [painel, setPainel] = useState<Painel | null>(null);
  const [concelho, setConcelho] = useState('');
  const [hospital, setHospital] = useState('');
  const [estado, setEstado] = useState('');
  const [pedido, setPedido] = useState<PedidoCoord | null>(null);
  const [options, setOptions] = useState<Meio[]>([]);
  const [optionId, setOptionId] = useState('');
  const [foraDaCascata, setForaDaCascata] = useState(false);
  const [justificacao, setJustificacao] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    carregarPedidos(controller.signal).then(setPainel).catch((cause) => {
      if (!controller.signal.aborted) {
        if (cause instanceof SessaoExpirada) return voltarAoLogin();
        setErro(cause instanceof Error ? cause.message : 'Erro ao carregar pedidos.');
      }
    });
    return () => controller.abort();
  }, [voltarAoLogin]);

  const pedidos = painel?.requests ?? [];
  const concelhos = [...new Set(pedidos.flatMap((item) => item.municipality ? [item.municipality] : []))].sort();
  const hospitais = [...new Set(pedidos.map((item) => item.destination))].sort();
  const estados = [...new Set(pedidos.map((item) => item.status))].sort();
  const visiveis = pedidos.filter((item) =>
    (!concelho || item.municipality === concelho) &&
    (!hospital || item.destination === hospital) &&
    (!estado || item.status === estado)
  );

  const primeiraViatura = options.findIndex((option) =>
    option.id === 'viatura-adaptada' || option.id.startsWith('viatura-adaptada:')
  );
  const viaturaSelecionada =
    optionId === 'viatura-adaptada' || optionId.startsWith('viatura-adaptada:');
  const exigeContingencia = viaturaSelecionada && primeiraViatura > 0;
  const podeAtribuir = Boolean(optionId) &&
    (!exigeContingencia || foraDaCascata) &&
    (!foraDaCascata || justificacao.trim().length > 0);

  function escolherMeio(id: string) {
    setOptionId(id);
    setForaDaCascata(false);
    setJustificacao('');
  }

  async function abrirPedido(item: PedidoCoord) {
    setOcupado(true);
    setErro('');
    setMensagem('');
    setPedido(item);
    setOptions([]);
    escolherMeio('');
    try {
      const response = await fetch(`/coordenacao/pedidos/${encodeURIComponent(item.requestId)}/opcoes`);
      setOptions((await lerResposta<{ options: Meio[] }>(response)).options);
    } catch (cause) {
      if (cause instanceof SessaoExpirada) return voltarAoLogin();
      setErro(cause instanceof Error ? cause.message : 'Erro ao consultar meios.');
    } finally {
      setOcupado(false);
    }
  }

  async function atribuir() {
    if (!pedido || !podeAtribuir || ocupado) return;

    setOcupado(true);
    setErro('');
    setMensagem('');
    try {
      const response = await fetch(`/coordenacao/pedidos/${encodeURIComponent(pedido.requestId)}/atribuicao`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          optionId,
          ...(foraDaCascata ? { foraDaCascata, justificacao: justificacao.trim() } : {})
        })
      });
      if (response.status === 409) {
        const conflito = await response.clone().json().catch(() => null);
        if (Array.isArray(conflito?.options)) {
          setOptions(conflito.options);
          escolherMeio('');
          setErro(conflito.error ?? 'O meio selecionado ficou indisponível.');
          return;
        }
      }

      const confirmed = await lerResposta<PedidoResponse>(response);
      setMensagem(`Pedido ${confirmed.requestId} confirmado.`);
      setPedido(null);
      setOptions([]);
      setOptionId('');
      setPainel(await carregarPedidos());
    } catch (cause) {
      if (cause instanceof SessaoExpirada) return voltarAoLogin();
      setErro(cause instanceof Error ? cause.message : 'Erro ao atribuir o meio.');
    } finally {
      setOcupado(false);
    }
  }

  async function terminarSessao() {
    setOcupado(true);
    setErro('');
    try {
      const response = await fetch('/coordenacao/logout', { method: 'POST' });
      if (!response.ok) throw new Error('Não foi possível terminar a sessão.');
      voltarAoLogin();
    } catch {
      setErro('Não foi possível terminar a sessão. Tenta novamente.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main>
      <h1>Painel de coordenação da IPSS</h1>
      <a href="/">Voltar ao portal do utente</a>
      <button type="button" disabled={ocupado} onClick={terminarSessao}>Terminar sessão</button>

      <p>Pedidos sem opção: <strong data-testid="contador-sem-opcao">{painel?.withoutOptionCount ?? '—'}</strong></p>
      {erro && <p role="alert">{erro}</p>}
      {mensagem && <p role="status">{mensagem}</p>}
      {!painel && !erro && <p>A carregar pedidos…</p>}

      <ReafetacoesCoordenacao />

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
            <select aria-label="Meio de transporte" value={optionId} disabled={ocupado} onChange={(event) => escolherMeio(event.target.value)}>
              <option value="">Selecionar meio</option>
              {options.map((option, index) => {
                const bloqueadoPelaCascata = option.id === 'operador-profissional' && index > 0;
                return (
                  <option key={option.id} value={option.id} disabled={bloqueadoPelaCascata}>
                    {option.label}{bloqueadoPelaCascata && ' — há um meio prioritário disponível'}
                  </option>
                );
              })}
            </select>
          </label>
          {viaturaSelecionada && (
            <fieldset>
              <legend>Atribuição de contingência</legend>
              {exigeContingencia && (
                <p>Há um meio de nível 1 disponível. Justifica a escolha direta da viatura.</p>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={foraDaCascata}
                  disabled={ocupado}
                  onChange={(event) => setForaDaCascata(event.target.checked)}
                />
                Atribuição direta fora de cascata
              </label>
              {foraDaCascata && (
                <label>
                  Justificação
                  <textarea
                    value={justificacao}
                    maxLength={500}
                    disabled={ocupado}
                    onChange={(event) => setJustificacao(event.target.value)}
                    required
                  />
                </label>
              )}
            </fieldset>
          )}
          <button type="button" disabled={!podeAtribuir || ocupado} onClick={atribuir}>
            Confirmar atribuição
          </button>
        </section>
      )}
    </main>
  );
}
