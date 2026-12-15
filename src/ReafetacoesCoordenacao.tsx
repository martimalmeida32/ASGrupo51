import { useEffect, useRef, useState } from 'react';
import type { PedidoResponse } from './types';

type Alerta = {
  alertId: number;
  tripId: string;
  requestId: string;
  direction: 'OUTBOUND' | 'RETURN';
  registration: string;
  reason: string;
  destination: string;
  serviceAt: string | null;
};

type Meio = PedidoResponse['options'][number];

export default function ReafetacoesCoordenacao() {
  const [alerts, setAlerts] = useState<Alerta[]>([]);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [options, setOptions] = useState<Meio[]>([]);
  const [optionId, setOptionId] = useState('');
  const [justification, setJustification] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [som, setSom] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const vistos = useRef(new Set<number>());

  useEffect(() => {
    const controller = new AbortController();
    let emCurso = false;

    async function consultar() {
      if (emCurso) return;
      emCurso = true;
      try {
        const response = await fetch('/coordenacao/reafetacoes', {
          cache: 'no-store', signal: controller.signal
        });
        if (!response.ok) return;

        const data = await response.json() as { alerts: Alerta[] };
        if (controller.signal.aborted) return;
        setAlerts(data.alerts);

        const context = audio.current;
        if (context?.state === 'running') {
          if (data.alerts.some((alert) => !vistos.current.has(alert.alertId))) {
            const oscillator = context.createOscillator();
            const volume = context.createGain();
            oscillator.frequency.value = 740;
            volume.gain.value = 0.12;
            oscillator.connect(volume);
            volume.connect(context.destination);
            oscillator.start();
            oscillator.stop(context.currentTime + 0.25);
          }
          data.alerts.forEach((alert) => vistos.current.add(alert.alertId));
        }
      } catch {
        // A próxima consulta volta a tentar obter os alertas.
      } finally {
        emCurso = false;
      }
    }

    void consultar();
    const timer = window.setInterval(() => void consultar(), 2000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => () => {
    const context = audio.current;
    if (context) void context.close().catch(() => undefined);
  }, []);

  async function ativarSom() {
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      setSom(audio.current.state === 'running');
    } catch {
      setErro('Não foi possível ativar o som neste navegador.');
    }
  }

  async function abrir(id: number) {
    setOcupado(true);
    setSelecionado(id);
    setOptions([]);
    setOptionId('');
    setJustification('');
    setErro('');
    setMensagem('');

    try {
      const response = await fetch(`/coordenacao/reafetacoes/${id}/opcoes`, { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Não foi possível obter alternativas.');
      setOptions(result.options);
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível obter alternativas.');
    } finally {
      setOcupado(false);
    }
  }

  async function confirmar() {
    if (!selecionado || !optionId || ocupado) return;
    setOcupado(true);
    setErro('');

    try {
      const response = await fetch(`/coordenacao/reafetacoes/${selecionado}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionId, justification })
      });
      const result = await response.json();
      if (response.status === 409 && Array.isArray(result.options)) {
        setOptions(result.options);
        setOptionId('');
        setJustification('');
      }
      if (!response.ok) throw new Error(result.error ?? 'Não foi possível reafetar a viagem.');

      setAlerts((current) => current.filter((alert) => alert.alertId !== selecionado));
      setSelecionado(null);
      setMensagem(`Viagem ${result.tripId} reafectada.`);
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível reafetar a viagem.');
    } finally {
      setOcupado(false);
    }
  }

  const selecionadoVisivel = alerts.some((alert) => alert.alertId === selecionado);
  const primeiraViatura = options.findIndex((option) =>
    option.id === 'viatura-adaptada' || option.id.startsWith('viatura-adaptada:')
  );
  const viaturaSelecionada = optionId === 'viatura-adaptada' || optionId.startsWith('viatura-adaptada:');
  const exigeJustificacao = viaturaSelecionada && primeiraViatura > 0;

  return (
    <section aria-label="Reafetações urgentes">
      <h2>Reafetações urgentes</h2>
      <button type="button" disabled={som} onClick={() => void ativarSom()}>
        {som ? 'Som dos alertas ativo' : 'Ativar som dos alertas'}
      </button>
      {erro && <p role="alert">{erro}</p>}
      {mensagem && <p role="status">{mensagem}</p>}
      {alerts.length === 0 ? <p>Sem reafetações pendentes.</p> : (
        <ul>
          {alerts.map((alert) => (
            <li key={alert.alertId} className="reafetacao-urgente" data-testid={`reafetacao-${alert.tripId}`}>
              <strong>Reafetação urgente por avaria</strong>
              <p>
                {alert.tripId} · {alert.requestId} · {alert.direction === 'OUTBOUND' ? 'Ida' : 'Regresso'} · {alert.registration} · {alert.destination}
                {alert.serviceAt && ` · ${alert.serviceAt.slice(0, 16).replace('T', ' ')}`}
              </p>
              <p>{alert.reason}</p>
              <button type="button" disabled={ocupado} onClick={() => void abrir(alert.alertId)}>Reafetar</button>
            </li>
          ))}
        </ul>
      )}
      {selecionadoVisivel && (
        <fieldset disabled={ocupado}>
          <legend>Meio alternativo</legend>
          {options.length === 0 && !ocupado && <p>Sem meios alternativos disponíveis.</p>}
          <label>
            Alternativa para reafetação
            <select value={optionId} onChange={(event) => {
              setOptionId(event.target.value);
              setJustification('');
            }}>
              <option value="">Selecionar meio</option>
              {options.map((option, index) => (
                <option key={option.id} value={option.id} disabled={option.id === 'operador-profissional' && index > 0}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {exigeJustificacao && (
            <label>
              Justificação da reafetação
              <input value={justification} maxLength={500} onChange={(event) => setJustification(event.target.value)} />
            </label>
          )}
          <button
            type="button"
            disabled={!optionId || (exigeJustificacao && !justification.trim())}
            onClick={() => void confirmar()}
          >
            Confirmar reafetação
          </button>
        </fieldset>
      )}
    </section>
  );
}
