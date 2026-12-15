import IndisponibilidadeViatura from './IndisponibilidadeViatura';
import type { BloqueioViatura } from './IndisponibilidadeViatura';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

type AvailabilitySlot = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
};

type VehicleInput = {
  registration: string;
  vehicleType: string;
  hasRamp: boolean;
  wheelchairCapacity: number;
  supportsStretcher: boolean;
  supportsOxygen: boolean;
  serviceAreas: string[];
  availability: AvailabilitySlot[];
};

type Vehicle = VehicleInput & {
  vehicleId: string;
  partnerName: string;
  status: 'DISPONIVEL' | 'INOPERACIONAL';
  blocks: BloqueioViatura[];
};

type PartnerSession = { id: string; name: string };
type PartnerTrip = {
  tripId: string;
  requestId: string;
  direction: 'OUTBOUND' | 'RETURN';
  status: string;
  pickupAt: string | null;
  destination: string;
  consultationAt: string;
  registration: string;
};

const DIAS = [
  { id: 1, label: 'Segunda-feira' },
  { id: 2, label: 'Terça-feira' },
  { id: 3, label: 'Quarta-feira' },
  { id: 4, label: 'Quinta-feira' },
  { id: 5, label: 'Sexta-feira' },
  { id: 6, label: 'Sábado' },
  { id: 7, label: 'Domingo' }
];

const NOVA_VIATURA: VehicleInput = {
  registration: '',
  vehicleType: 'Carrinha',
  hasRamp: false,
  wheelchairCapacity: 0,
  supportsStretcher: false,
  supportsOxygen: false,
  serviceAreas: ['Aveiro'],
  availability: [1, 2, 3, 4, 5].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: '08:00',
    endTime: '17:00'
  }))
};

async function resposta<T>(response: Response): Promise<T> {
  if (response.status === 401) throw new Error('A sessão expirou. Inicia sessão novamente.');
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error ?? 'Não foi possível concluir a operação.');
  }
  return payload as T;
}

function formatarData(value: string | null) {
  if (!value) return 'Por agendar';
  const date = new Date(value.length === 16 ? `${value}:00Z` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('pt-PT');
}

export default function PartnerPortal() {
  const [estado, setEstado] = useState<'a-verificar' | 'anonimo' | 'autenticado'>('a-verificar');
  const [instituicao, setInstituicao] = useState<PartnerSession | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [viaturas, setViaturas] = useState<Vehicle[]>([]);
  const [servicos, setServicos] = useState<PartnerTrip[]>([]);
  const [form, setForm] = useState<VehicleInput>(NOVA_VIATURA);
  const [viaturaSelecionada, setViaturaSelecionada] = useState('');
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [editando, setEditando] = useState(false);

  async function carregarDados() {
    const [fleetResponse, tripsResponse] = await Promise.all([
      fetch('/parceiro/viaturas', { cache: 'no-store' }),
      fetch('/parceiro/servicos', { cache: 'no-store' })
    ]);
    const fleet = await resposta<{ vehicles: Vehicle[] }>(fleetResponse);
    const trips = await resposta<{ trips: PartnerTrip[] }>(tripsResponse);
    setViaturas(fleet.vehicles);
    setServicos(trips.trips);
    setViaturaSelecionada((current) =>
      current && fleet.vehicles.some((item) => item.vehicleId === current)
        ? current
        : fleet.vehicles[0]?.vehicleId ?? ''
    );
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch('/parceiro/sessao', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          setEstado('anonimo');
          return;
        }
        const data = await resposta<{ partner: PartnerSession }>(response);
        setInstituicao(data.partner);
        setEstado('autenticado');
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setErro(cause instanceof Error ? cause.message : 'Não foi possível verificar a sessão.');
          setEstado('anonimo');
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (estado !== 'autenticado') return;
    void carregarDados().catch((cause) => {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível carregar a frota.');
    });
    // A lista de serviços também é atualizada quando o gestor regressa ao portal.
  }, [estado]);

  async function iniciarSessao(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      await resposta(await fetch('/parceiro/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      }));
      const session = await resposta<{ partner: PartnerSession }>(
        await fetch('/parceiro/sessao', { cache: 'no-store' })
      );
      setInstituicao(session.partner);
      setEstado('autenticado');
      setPassword('');
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível iniciar sessão.');
    } finally {
      setOcupado(false);
    }
  }

  async function terminarSessao() {
    await fetch('/parceiro/logout', { method: 'POST' });
    setInstituicao(null);
    setViaturas([]);
    setServicos([]);
    setEstado('anonimo');
  }

  function editarViatura(vehicle: Vehicle) {
    setViaturaSelecionada(vehicle.vehicleId);
    setForm({
      registration: vehicle.registration,
      vehicleType: vehicle.vehicleType,
      hasRamp: vehicle.hasRamp,
      wheelchairCapacity: vehicle.wheelchairCapacity,
      supportsStretcher: vehicle.supportsStretcher,
      supportsOxygen: vehicle.supportsOxygen,
      serviceAreas: [...vehicle.serviceAreas],
      availability: vehicle.availability.map((slot) => ({ ...slot }))
    });
    setEditando(true);
    setMensagem('');
    setErro('');
  }

  function atualizarDisponibilidade(dayOfWeek: number, checked: boolean) {
    setForm((current) => ({
      ...current,
      availability: checked
        ? [...current.availability, { dayOfWeek, startTime: '08:00', endTime: '17:00' }]
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
        : current.availability.filter((slot) => slot.dayOfWeek !== dayOfWeek)
    }));
  }

  function alterarHorario(dayOfWeek: number, field: 'startTime' | 'endTime', value: string) {
    setForm((current) => ({
      ...current,
      availability: current.availability.map((slot) =>
        slot.dayOfWeek === dayOfWeek ? { ...slot, [field]: value } : slot
      )
    }));
  }

  async function guardarViatura(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOcupado(true);
    setErro('');
    setMensagem('');
    const payload: VehicleInput = {
      ...form,
      registration: form.registration.trim().toUpperCase(),
      serviceAreas: form.serviceAreas.map((item) => item.trim()).filter(Boolean)
    };
    try {
      const response = await fetch(
        editando ? `/parceiro/viaturas/${encodeURIComponent(viaturaSelecionada)}` : '/parceiro/viaturas',
        {
          method: editando ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }
      );
      const result = await resposta<{ vehicle: Vehicle }>(response);
      setMensagem(`Viatura ${result.vehicle.registration} ${editando ? 'atualizada' : 'registada'} com sucesso.`);
      setViaturaSelecionada(result.vehicle.vehicleId);
      setEditando(true);
      await carregarDados();
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível guardar a viatura.');
    } finally {
      setOcupado(false);
    }
  }

  function novaViatura() {
    setForm(NOVA_VIATURA);
    setViaturaSelecionada('');
    setEditando(false);
    setErro('');
    setMensagem('');
  }

  if (estado === 'a-verificar') return <main className="app"><p>A verificar a sessão do parceiro…</p></main>;

  if (estado === 'anonimo') {
    return (
      <main className="app partner-app">
        <header className="topbar">
          <span className="brand">MobiCare</span>
          <span className="user">Portal do parceiro</span>
        </header>
        <section className="card partner-login">
          <h1>Gestão de viaturas</h1>
          <p className="lead">Acede com as credenciais institucionais da tua entidade parceira.</p>
          {erro && <p role="alert" className="error">{erro}</p>}
          <form onSubmit={iniciarSessao}>
            <label>
              Utilizador
              <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
            </label>
            <label>
              Palavra-passe
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
            </label>
            <button type="submit" className="primary" disabled={ocupado}>
              {ocupado ? 'A autenticar…' : 'Iniciar sessão'}
            </button>
          </form>
          <p><a href="/">Voltar ao portal MobiCare</a></p>
        </section>
      </main>
    );
  }

  return (
    <main className="app partner-app">
      <header className="topbar">
        <span className="brand">MobiCare</span>
        <span className="user">Gestor de parceiro · {instituicao?.name}</span>
        <button type="button" className="secondary-button" onClick={terminarSessao}>Terminar sessão</button>
      </header>
      <h1>Gestão da frota</h1>
      <p className="lead">Consulta, regista e atualiza as viaturas da tua instituição e acompanha os serviços atribuídos.</p>
      {erro && <p role="alert" className="error">{erro}</p>}
      {mensagem && <p role="status" className="success">{mensagem}</p>}

      <section className="card" aria-labelledby="fleet-list-title">
        <div className="section-heading">
          <h2 id="fleet-list-title">Catálogo de viaturas</h2>
          <button type="button" className="secondary-button" onClick={novaViatura}>Registar viatura</button>
        </div>
        {viaturas.length === 0 ? <p>Ainda não existem viaturas registadas nesta instituição.</p> : (
          <ul className="options-list" data-testid="partner-vehicle-list">
            {viaturas.map((vehicle) => (
              <li key={vehicle.vehicleId} data-testid={`partner-vehicle-${vehicle.registration}`}>
                <strong>{vehicle.registration} · {vehicle.vehicleType}</strong>
                <span className={`vehicle-status ${vehicle.status === 'DISPONIVEL' ? 'available' : 'reafetacao-urgente'}`}>
                  {vehicle.status === 'DISPONIVEL' ? 'Disponível' : 'Inoperacional'}
                </span>
                <span>{vehicle.hasRamp ? 'Com rampa' : 'Sem rampa'} · {vehicle.wheelchairCapacity} cadeira(s) de rodas · {vehicle.supportsOxygen ? 'Ponto de oxigénio' : 'Sem ponto de oxigénio'}</span>
                <span>Zonas: {vehicle.serviceAreas.join(', ')}</span>
                <button type="button" className="secondary-button" onClick={() => editarViatura(vehicle)}>Editar viatura</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="vehicle-form-title">
        <h2 id="vehicle-form-title">{editando ? 'Editar viatura' : 'Registar nova viatura'}</h2>
        <form onSubmit={guardarViatura}>
          <div className="form-grid">
            <label>
              Matrícula
              <input value={form.registration} onChange={(event) => setForm((current) => ({ ...current, registration: event.target.value }))} placeholder="12-AB-34" required />
            </label>
            <label>
              Tipo de viatura
              <input value={form.vehicleType} onChange={(event) => setForm((current) => ({ ...current, vehicleType: event.target.value }))} required />
            </label>
            <label>
              Capacidade para cadeiras de rodas
              <input type="number" min="0" max="8" value={form.wheelchairCapacity} onChange={(event) => setForm((current) => ({ ...current, wheelchairCapacity: Number(event.target.value) }))} required />
            </label>
            <label>
              Zonas de serviço (separadas por vírgulas)
              <input value={form.serviceAreas.join(', ')} onChange={(event) => setForm((current) => ({ ...current, serviceAreas: event.target.value.split(',').map((item) => item.trim()).filter(Boolean) }))} required />
            </label>
          </div>
          <fieldset>
            <legend>Equipamento e compatibilidade</legend>
            <label className="choice">
              <input type="checkbox" checked={form.hasRamp} onChange={(event) => setForm((current) => ({ ...current, hasRamp: event.target.checked }))} />
              Rampa elevatória
            </label>
            <label className="choice">
              <input type="checkbox" checked={form.supportsStretcher} onChange={(event) => setForm((current) => ({ ...current, supportsStretcher: event.target.checked }))} />
              Compatível com maca
            </label>
            <label className="choice">
              <input type="checkbox" checked={form.supportsOxygen} onChange={(event) => setForm((current) => ({ ...current, supportsOxygen: event.target.checked }))} />
              Ponto de oxigénio
            </label>
          </fieldset>
          <fieldset>
            <legend>Disponibilidade semanal</legend>
            <div className="availability-list">
              {DIAS.map((day) => {
                const slot = form.availability.find((item) => item.dayOfWeek === day.id);
                return (
                  <div key={day.id} className="availability-row">
                    <label className="choice">
                      <input type="checkbox" checked={Boolean(slot)} onChange={(event) => atualizarDisponibilidade(day.id, event.target.checked)} />
                      {day.label}
                    </label>
                    {slot ? (
                      <div className="time-fields">
                        <label>Das <input aria-label={`${day.label} hora de início`} type="time" value={slot.startTime} onChange={(event) => alterarHorario(day.id, 'startTime', event.target.value)} required /></label>
                        <label>Às <input aria-label={`${day.label} hora de fim`} type="time" value={slot.endTime} onChange={(event) => alterarHorario(day.id, 'endTime', event.target.value)} required /></label>
                      </div>
                    ) : <span className="muted">Sem disponibilidade</span>}
                  </div>
                );
              })}
            </div>
          </fieldset>
          <div className="button-row">
            <button type="submit" className="primary" disabled={ocupado || !form.availability.length}>
              {ocupado ? 'A guardar…' : editando ? 'Guardar alterações' : 'Registar viatura'}
            </button>
            {editando && <button type="button" className="secondary-button" onClick={novaViatura}>Cancelar edição</button>}
          </div>
        </form>
      </section>

      {editando && viaturas.filter((vehicle) => vehicle.vehicleId === viaturaSelecionada).map((vehicle) => (
        <IndisponibilidadeViatura
          key={vehicle.vehicleId}
          vehicleId={vehicle.vehicleId}
          inoperacional={vehicle.status === 'INOPERACIONAL'}
          blocks={vehicle.blocks}
          atualizar={carregarDados}
        />
      ))}

      <section className="card" aria-labelledby="assigned-trips-title">
        <h2 id="assigned-trips-title">Serviços atribuídos à frota</h2>
        {servicos.length === 0 ? <p>Não existem serviços atribuídos às viaturas desta instituição.</p> : (
          <ul className="options-list" data-testid="partner-assigned-trips">
            {servicos.map((trip) => (
              <li key={trip.tripId}>
                <strong>#{trip.tripId} · {trip.registration}</strong>
                <span>Pedido {trip.requestId} · {trip.direction === 'OUTBOUND' ? 'Ida' : 'Regresso'}</span>
                <span>{trip.destination}</span>
                <span>Recolha: {formatarData(trip.pickupAt)} · {trip.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
