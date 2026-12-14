import PainelCoordenacao from './PainelCoordenacao';
import PartnerPortal from './PartnerPortal';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ConflitoDeAlocacao, atualizarDadosPedido, criarPedido, obterOpcoes, obterPedido, selecionarTransporte } from './api';
import { enqueuePedido, listarPedidosPendentes, removerPedidoPendente } from './offline';
import type { PedidoPendente } from './offline';
import TechnicianConsole from './TechnicianConsole';
import VolunteerApplication from './VolunteerApplication';
import VolunteerValidation from './VolunteerValidation';
import VolunteerActivation from './VolunteerActivation';
import type { CreatePedidoInput, PedidoResponse, RequesterType } from './types';
import {
  CUSTOM_DESTINATION_ID,
  DESTINATIONS,
  IPSS_SUPPORT_PHONE,
  MOBILITY_NEEDS,
  PUBLIC_SUPPORT_LABEL
} from '../shared/rules.js';

function formatDateTime(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) return iso;
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} às ${iso.slice(11, 16)}`;
}

interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  prompt(): Promise<void>;
}

export default function App() {
  if (window.location.pathname === '/coordenacao') return <PainelCoordenacao />;
  if (window.location.pathname === '/parceiro') return <PartnerPortal />;
  return <PortalUtente />;
}

function PortalUtente() {
  const submissionId = useRef(
    globalThis.crypto?.randomUUID?.() ?? `sub-${Date.now()}`
  );
  const [channel, setChannel] = useState<
    'utente' | 'telefone' | 'voluntario' | 'validacao' | 'ativacao'
  >('utente');
  const [requesterType, setRequesterType] = useState<RequesterType>('proprio-utente');
  const [userId] = useState('MC-0142');
  const [search, setSearch] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [customDestination, setCustomDestination] = useState<string | null>(null);
  const [consultationAt, setConsultationAt] = useState('');
  const [mobilityNeeds, setMobilityNeeds] = useState<string[]>([]);
  const [recorrenciaSemanal, setRecorrenciaSemanal] = useState(false);
  const [publicSupportRequest, setPublicSupportRequest] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pending, setPending] = useState<PedidoPendente[]>([]);
  const [syncMessage, setSyncMessage] = useState('');
  const [selectedOptionId, setSelectedOptionId] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [selectionLoading, setSelectionLoading] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PedidoResponse | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const syncing = useRef(false);
  const pedidoId = result?.requestId;
  const pedidoEstado = result?.status;

  useEffect(() => {
    if (!pedidoId) return;

    const url = new URL(window.location.href);
    url.searchParams.set('pedido', pedidoId);
    window.history.replaceState(window.history.state, '', url);
  }, [pedidoId]);

  useEffect(() => {
    const referencia = pedidoId ??
      new URLSearchParams(window.location.search).get('pedido');

    if (!referencia || channel !== 'utente' || !online || loading ||
      selectionLoading || pedidoEstado === 'Confirmado') {
      return;
    }

    const controller = new AbortController();
    let emCurso = false;

    async function consultar() {
      if (!referencia || emCurso || controller.signal.aborted) return;
      emCurso = true;

      try {
        const pedido = await obterPedido(referencia, controller.signal);
        if (controller.signal.aborted) return;

        if (!pedidoId) {
          setRequesterType(pedido.requesterType);
          setDestinationId(pedido.destinationId);
          setCustomDestination(pedido.customDestination ? pedido.destination : null);
          setConsultationAt(pedido.consultationAt.slice(0, 16));
          setMobilityNeeds(pedido.mobilityNeeds);
          setPublicSupportRequest(pedido.publicSupportEligible);
          setError('');
          setResult(pedido);
        } else if (pedido.status === 'Confirmado') {
          setResult(pedido);
        }
      } catch {
        if (!pedidoId && !controller.signal.aborted) {
          setError('Não foi possível consultar o pedido. A tentar novamente…');
        }
      } finally {
        emCurso = false;
      }
    }

    void consultar();
    const timer = window.setInterval(() => void consultar(), 5000);
    const aoVoltar = () => void consultar();
    window.addEventListener('focus', aoVoltar);

    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', aoVoltar);
    };
  }, [pedidoId, pedidoEstado, channel, online, loading, selectionLoading]);

  const filteredDestinations = DESTINATIONS.filter((destination) =>
    destination.name.toLocaleLowerCase('pt-PT').includes(search.toLocaleLowerCase('pt-PT'))
  );
  const selectedDestination =
    destinationId === CUSTOM_DESTINATION_ID
      ? { id: CUSTOM_DESTINATION_ID, name: customDestination ?? '' }
      : DESTINATIONS.find((destination) => destination.id === destinationId);
  const customSearch = search.trim();
  const showCustomOption =
    customSearch.length > 0 &&
    !DESTINATIONS.some(
      (destination) => destination.name.toLocaleLowerCase('pt-PT') === customSearch.toLocaleLowerCase('pt-PT')
    );

  function selectCatalogDestination(id: string) {
    setDestinationId(id);
    setCustomDestination(null);
  }

  function selectCustomDestination() {
    setDestinationId(CUSTOM_DESTINATION_ID);
    setCustomDestination(customSearch);
  }

  function toggleNeed(id: string) {
    setMobilityNeeds((current) =>
      current.includes(id) ? current.filter((need) => need !== id) : [...current, id]
    );
  }

  const refreshPending = useCallback(async () => {
    try {
      setPending(await listarPedidosPendentes());
    } catch {
      setPending([]);
    }
  }, []);

  const syncPendingRequests = useCallback(async () => {
    if (syncing.current || !navigator.onLine) return;
    syncing.current = true;

    try {
      const items = await listarPedidosPendentes();
      if (items.length === 0) {
        setPending([]);
        return;
      }

      setSyncMessage('A sincronizar pedidos guardados…');
      for (const item of items) {
        const created = await criarPedido(item.input);
        const disponibilidade = await obterOpcoes(created.requestId);
        setResult({ ...created, ...disponibilidade });
        setSelectedOptionId('');
        setSelectionError('');
        await removerPedidoPendente(item.id);
      }
      setPending(await listarPedidosPendentes());
      setSyncMessage('Pedidos sincronizados com sucesso.');
    } catch {
      setSyncMessage('Não foi possível sincronizar. O pedido permanece guardado no dispositivo.');
      await refreshPending();
    } finally {
      syncing.current = false;
    }
  }, [refreshPending]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void syncPendingRequests();
    };
    const handleOffline = () => setOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    setOnline(navigator.onLine);
    void refreshPending().then(syncPendingRequests);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshPending, syncPendingRequests]);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => setInstallPrompt(null);

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');

    if (!destinationId) {
      setError('Selecione uma unidade de saúde de destino.');
      return;
    }
    if (!consultationAt) {
      setError('Indique a data e a hora da consulta.');
      return;
    }
    if (mobilityNeeds.length === 0) {
      setError('Indique pelo menos uma necessidade de mobilidade.');
      return;
    }

    setSelectedOptionId('');
    setSelectionError('');

    const input: CreatePedidoInput = {
      submissionId: submissionId.current,
      requesterType,
      userId,
      destinationId,
      consultationAt,
      mobilityNeeds,
      recorrenciaSemanal,
      customDestination: customDestination ?? undefined,
      publicSupportRequest
    };

    if (!navigator.onLine) {
      setLoading(true);
      try {
        await enqueuePedido(input);
        await refreshPending();
        setSyncMessage('Pedido guardado no dispositivo — Pendente de sincronização.');
      } catch {
        setError('Não foi possível guardar o pedido no dispositivo.');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const created = await criarPedido(input);
      const disponibilidade = await obterOpcoes(created.requestId);
      setResult({ ...created, ...disponibilidade });
      setSyncMessage('');
    } catch (cause) {
      if (!navigator.onLine || cause instanceof TypeError) {
        try {
          await enqueuePedido(input);
          await refreshPending();
          setSyncMessage('Pedido guardado no dispositivo — Pendente de sincronização.');
          return;
        } catch {
          setError('Não foi possível guardar o pedido no dispositivo.');
          return;
        }
      }
      setError(cause instanceof Error ? cause.message : 'Não foi possível registar o pedido.');
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdateRequest() {
    if (!result || selectionLoading || loading) return;

    if (mobilityNeeds.length === 0) {
      setSelectionError('Indique pelo menos uma necessidade de mobilidade.');
      return;
    }

    setSelectionError('');
    setSelectionLoading(true);
    try {
      const updated = await atualizarDadosPedido(result.requestId, {
        destinationId,
        customDestination: customDestination ?? undefined,
        consultationAt,
        mobilityNeeds,
        publicSupportRequest
      });
      setResult(updated);
      setSelectedOptionId('');
    } catch (cause) {
      setSelectionError(
        cause instanceof Error ? cause.message : 'Não foi possível atualizar o pedido.'
      );
    } finally {
      setSelectionLoading(false);
    }
  }

  async function handleConfirmSelection() {
    if (!result || !selectedOptionId) {
      setSelectionError('Selecione uma opção de transporte.');
      return;
    }

    setSelectionError('');
    setSelectionLoading(true);
    try {
      const updated = await selecionarTransporte(result.requestId, selectedOptionId);
      setResult({
        ...updated,
        options: updated.options.length > 0 ? updated.options : result.options
      });
    } catch (cause) {
      if (cause instanceof ConflitoDeAlocacao) {
        setResult((current) =>
          current?.requestId === result.requestId
            ? (cause.pedido ?? { ...current, options: cause.options })
            : current
        );
        setSelectedOptionId('');
      }
      setSelectionError(cause instanceof Error ? cause.message : 'Não foi possível confirmar a marcação.');
    } finally {
      setSelectionLoading(false);
    }
  }

  return (
    <main className="app">
      <header className="topbar">
        <span className="brand">MobiCare</span>
        <span data-testid="authenticated-user" className="user">
          António Silva · Cartão {userId === 'MC-0142' ? '#MC-0142' : userId}
        </span>
      </header>

      <nav className="channel-tabs" aria-label="Canal de atendimento">
        <button
          type="button"
          className={channel === 'utente' ? 'option selected' : 'option'}
          onClick={() => setChannel('utente')}
          data-testid="tab-utente"
        >
          Portal do utente
        </button>
        <button
          type="button"
          className={channel === 'telefone' ? 'option selected' : 'option'}
          onClick={() => setChannel('telefone')}
          data-testid="tab-telefone"
        >
          Consola telefónica
        </button>
        <button
          type="button"
          className={channel === 'voluntario' ? 'option selected' : 'option'}
          onClick={() => setChannel('voluntario')}
          data-testid="tab-voluntario"
        >
          Candidatura a voluntário
        </button>
        <button
          type="button"
          className={channel === 'validacao' ? 'option selected' : 'option'}
          onClick={() => setChannel('validacao')}
          data-testid="tab-validacao"
        >
          Validação documental
        </button>
        <button
          type="button"
          className={channel === 'ativacao' ? 'option selected' : 'option'}
          onClick={() => setChannel('ativacao')}
          data-testid="tab-ativacao"
        >
          Formação e ativação
        </button>
      </nav>

      <p
        className={online ? 'connection online' : 'connection offline'}
        data-testid="connection-status"
      >
        {online ? 'Ligação disponível' : 'Sem ligação — pedidos guardados no dispositivo'}
      </p>

      {installPrompt ? (
        <button
          type="button"
          className="install-button"
          onClick={handleInstall}
          data-testid="install-button"
        >
          Instalar aplicação
        </button>
      ) : null}

      {pending.length > 0 || syncMessage ? (
        <section className="card" aria-live="polite" data-testid="offline-panel">
          <h2>Pedidos guardados localmente</h2>
          {syncMessage ? <p className="selected" data-testid="sync-message">{syncMessage}</p> : null}
          <ul className="options-list" data-testid="pending-requests">
            {pending.map((item) => (
              <li
                key={item.id}
                data-testid="pending-request"
                data-submission-id={item.input.submissionId}
              >
                <strong>{formatDateTime(item.input.consultationAt)}</strong>
                <span>Pendente de sincronização</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {channel === 'utente' ? (
        <>
          <h1>Pedir acompanhamento a consulta</h1>
          <p className="lead">
            Registe o destino, a data da consulta e as necessidades de mobilidade.
          </p>

          <form onSubmit={handleSubmit} className="card">
            <fieldset>
              <legend>Quem está a pedir?</legend>
              <label className="choice">
                <input
                  type="radio"
                  name="requester"
                  value="proprio-utente"
                  checked={requesterType === 'proprio-utente'}
                  onChange={() => setRequesterType('proprio-utente')}
                  data-testid="requester-self"
                />
                Próprio utente
              </label>
              <label className="choice">
                <input
                  type="radio"
                  name="requester"
                  value="familiar-cuidador"
                  checked={requesterType === 'familiar-cuidador'}
                  onChange={() => setRequesterType('familiar-cuidador')}
                  data-testid="requester-family"
                />
                Familiar ou cuidador
              </label>
            </fieldset>

            <fieldset>
              <legend>Unidade de saúde de destino</legend>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pesquisar hospital ou centro de saúde"
                aria-label="Pesquisar unidade de saúde"
                data-testid="destination-search"
              />
              <ul className="options-list">
                {filteredDestinations.map((destination) => (
                  <li key={destination.id}>
                    <button
                      type="button"
                      className={destination.id === destinationId ? 'option selected' : 'option'}
                      onClick={() => selectCatalogDestination(destination.id)}
                      data-testid={`destination-${destination.id}`}
                    >
                      {destination.name}
                    </button>
                  </li>
                ))}
                {showCustomOption ? (
                  <li>
                    <button
                      type="button"
                      className={destinationId === CUSTOM_DESTINATION_ID ? 'option selected' : 'option'}
                      onClick={selectCustomDestination}
                      data-testid="destination-custom"
                    >
                      Usar «{customSearch}» como destino não listado
                    </button>
                  </li>
                ) : null}
              </ul>
              {selectedDestination ? (
                <p className="selected" data-testid="selected-destination">
                  Destino selecionado: {selectedDestination.name}
                </p>
              ) : null}
            </fieldset>

            <fieldset>
              <legend>Data e hora da consulta</legend>
              <input
                type="datetime-local"
                value={consultationAt}
                onChange={(event) => setConsultationAt(event.target.value)}
                data-testid="consultation-at"
              />
              <label className="choice">
                <input
                  type="checkbox"
                  checked={recorrenciaSemanal}
                  onChange={(event) => setRecorrenciaSemanal(event.target.checked)}
                  data-testid="recorrencia-semanal"
                />
                Repetir semanalmente por 4 semanas
              </label>
            </fieldset>

            <fieldset>
              <legend>Necessidades de mobilidade</legend>
              <div className="needs">
                {MOBILITY_NEEDS.map((need) => (
                  <label className="choice" key={need.id}>
                    <input
                      type="checkbox"
                      checked={mobilityNeeds.includes(need.id)}
                      onChange={() => toggleNeed(need.id)}
                      data-testid={`need-${need.id}`}
                    />
                    {need.label}
                  </label>
                ))}
              </div>
              <label className="choice">
                <input
                  type="checkbox"
                  checked={publicSupportRequest}
                  onChange={(event) => setPublicSupportRequest(event.target.checked)}
                  data-testid="public-support-request"
                />
                {PUBLIC_SUPPORT_LABEL}
              </label>
            </fieldset>

            {error ? (
              <p role="alert" className="error" data-testid="validation-error">
                {error}
              </p>
            ) : null}
            {error.includes('Antecedência') ? (
              <p className="error" data-testid="ipss-contact">
                Para casos excecionais, contacte a IPSS:{' '}
                <a href={`tel:${IPSS_SUPPORT_PHONE.replace(/\s/g, '')}`} data-testid="ipss-phone">
                  {IPSS_SUPPORT_PHONE}
                </a>
              </p>
            ) : null}

            <button type="submit" className="primary" disabled={loading} data-testid="submit-pedido">
              {loading ? 'A registar…' : 'Confirmar Pedido'}
            </button>
          </form>

          {result ? (
            <section className="card result" aria-live="polite">
              <h2>Pedido registado</h2>
              <dl>
                <dt>Número do pedido</dt>
                <dd data-testid="request-id">#{result.requestId}</dd>
                <dt>Estado</dt>
                <dd data-testid="request-status">{result.status}</dd>
                {result.selection ? (
                  <>
                    <dt>Transporte atribuído</dt>
                    <dd>
                      {result.options.find((option) => option.id === result.selection?.optionId)?.label
                        ?? result.selection.optionId}
                    </dd>
                  </>
                ) : null}
                <dt>Perfil de mobilidade</dt>
                <dd data-testid="mobility-profile">{result.mobilityProfile}</dd>
              </dl>
              {result.status === 'Sem opção' ? (
                <p role="status" data-testid="ipss-referral">
                  Sem opção automática disponível — encaminhado para a coordenação da IPSS
                </p>
              ) : null}
              <p className="success" data-testid="notification-status">
                Coordenação da IPSS notificada — {result.notification?.recipient ?? 'coordenacao@acompanhar.pt'}
              </p>
              {result.validationLabel ? (
                <p className="selected" data-testid="validation-label">
                  {result.validationLabel}
                </p>
              ) : null}
              {result.publicSupportEligible ? (
                <>
                  <p className="badge" data-testid="public-support-flag">
                    Encaminhado para triagem prévia
                  </p>
                  <p className="success" data-testid="public-support-message">
                    {result.publicSupportMessage}
                  </p>
                  <p data-testid="public-support-guidance">
                    Recorra primeiro ao transporte não urgente do SNS (TNUD) ou ao Táxi Saúde
                    Municipal (+65), antes de confirmar uma opção da rede MobiCare.
                  </p>
                </>
              ) : null}
              {result.requests && result.requests.length > 1 ? (
                <section className="series">
                  <h3>Pedidos da série</h3>
                  <p className="selected" data-testid="series-id">
                    Série: {result.seriesId}
                  </p>
                  <ol className="options-list" data-testid="series-requests">
                    {result.requests.map((request) => (
                      <li key={request.requestId} data-testid="series-request">
                        <strong data-testid="series-request-id">#{request.requestId}</strong>
                        <span data-testid="series-request-date">
                          {formatDateTime(request.consultationAt)}
                        </span>
                        <span>{request.status}</span>
                        {request.validationLabel ? (
                          <span className="selected" data-testid="series-validation-label">
                            {request.validationLabel}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
              <h3>Opções de transporte compatíveis</h3>
              <ol className="options-list" data-testid="transport-options">
                {result.options.map((option) => (
                  <li key={option.id} data-testid="transport-option">
                    <input
                      type="radio"
                      name="transport-option"
                      value={option.id}
                      checked={selectedOptionId === option.id}
                      onChange={() => setSelectedOptionId(option.id)}
                      aria-label={`Selecionar ${option.label}`}
                      data-testid={`select-transport-${option.id}`}
                    />
                    <strong>{option.label}</strong>
                    {option.recommended ? <span className="badge">Recomendado</span> : null}
                    <span className="cost">Custo para o utente: {option.cost}</span>
                  </li>
                ))}
              </ol>
              {result.status === 'A escolher o meio' ? (
                <div className="selection">
                  {selectionError ? (
                    <p role="alert" className="error" data-testid="selection-error">
                      {selectionError}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    disabled={selectionLoading || loading}
                    onClick={handleUpdateRequest}
                    data-testid="update-mobility"
                  >
                    Atualizar pedido e recalcular opções
                  </button>
                  <button
                    type="button"
                    className="primary"
                    disabled={selectionLoading || !selectedOptionId}
                    onClick={handleConfirmSelection}
                    data-testid="confirm-selection"
                  >
                    {selectionLoading ? 'A confirmar…' : 'Confirmar marcação'}
                  </button>
                </div>
              ) : null}
              {result.trips.length > 0 ? (
                <section className="trips">
                  <h3>Viagens criadas</h3>
                  <ul className="options-list" data-testid="trips">
                    {result.trips.map((trip) => (
                      <li
                        key={trip.tripId}
                        data-testid={`trip-${trip.direction.toLowerCase()}`}
                      >
                        <strong>#{trip.tripId}</strong>
                        <span>{trip.direction === 'OUTBOUND' ? 'Ida' : 'Regresso'}</span>
                        <span>{trip.status}</span>
                        {trip.pickupAt ? <span>Recolha: {formatDateTime(trip.pickupAt)}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </section>
          ) : null}
        </>
      ) : channel === 'telefone' ? (
        <TechnicianConsole />
      ) : channel === 'voluntario' ? (
        <VolunteerApplication />
      ) : channel === 'validacao' ? (
        <VolunteerValidation />
      ) : (
        <VolunteerActivation />
      )}
    </main>
  );
}
