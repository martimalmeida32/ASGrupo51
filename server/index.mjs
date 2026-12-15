import express from 'express';
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import {
  addDaysToDateTime,
  consultaFimPrevisto,
  CUSTOM_DESTINATION_ID,
  CUSTOM_DESTINATION_LABEL,
  CONFIRMED_STATUS,
  CONFIRMED_STATUS_LABEL,
  DESTINATIONS,
  EMERGENCY_112_MESSAGE,
  INITIAL_STATUS,
  INITIAL_STATUS_LABEL,
  MOBILITY_NEED_IDS,
  PUBLIC_SUPPORT_LABEL,
  PUBLIC_SUPPORT_MESSAGE,
  getCompatibleOptions,
  mobilityProfileLabel,
  normalizeDateTime,
  regressoTriggerAt,
  shouldFlagPublicSupport,
  validateAdvance
} from '../shared/rules.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const databaseFile = process.env.MOBICARE_DB ?? join(root, 'data', 'mobicare.db');
const port = Number(process.env.PORT ?? 3001);

if (process.env.MOBICARE_RESET_DB === '1') {
  rmSync(databaseFile, { force: true });
}
mkdirSync(dirname(databaseFile), { recursive: true });

const db = new DatabaseSync(databaseFile);
db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS trip_requests (
    request_id TEXT PRIMARY KEY,
    submission_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    requester_type TEXT NOT NULL,
    destination_id TEXT NOT NULL,
    destination TEXT NOT NULL,
    consultation_at TEXT NOT NULL,
    mobility_profile TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    series_id TEXT,
    custom_destination INTEGER NOT NULL DEFAULT 0,
    validation_label TEXT,
    public_support_flag INTEGER NOT NULL DEFAULT 0,
    planned_end TEXT
  );
  CREATE TABLE IF NOT EXISTS notifications (
    notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL REFERENCES trip_requests(request_id),
    recipient TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trips (
    trip_id TEXT PRIMARY KEY,
    request_id TEXT NOT NULL REFERENCES trip_requests(request_id),
    direction TEXT NOT NULL,
    transport_option_id TEXT NOT NULL,
    status TEXT NOT NULL,
    pickup_at TEXT,
    triggered_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (request_id, direction)
  );
  CREATE TABLE IF NOT EXISTS sms_messages (
    sms_id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT NOT NULL REFERENCES trip_requests(request_id),
    recipient TEXT NOT NULL,
    message TEXT NOT NULL,
    sent_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS utentes (
    card_id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    mobility_profile TEXT NOT NULL
  );
  INSERT OR IGNORE INTO utentes (card_id, name, phone, mobility_profile)
    VALUES ('MC-0205', 'Maria Ferreira', '912345678', '["acompanhante"]');
  INSERT OR IGNORE INTO utentes (card_id, name, phone, mobility_profile)
    VALUES ('MC-0087', 'Utente Registado', '913000087', '["bengala"]');
  CREATE TABLE IF NOT EXISTS volunteer_applications (
  application_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  cc TEXT NOT NULL,
  nif TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  municipality TEXT NOT NULL,
  availability TEXT NOT NULL,
  service_areas TEXT NOT NULL,
  vehicle_details TEXT NOT NULL,
  criminal_record_declaration INTEGER NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS volunteer_documents (
  document_id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES volunteer_applications(application_id),
  document_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_content BLOB NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS volunteer_notifications (
  notification_id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id TEXT NOT NULL REFERENCES volunteer_applications(application_id),
  recipient TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_institutions (
  partner_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  municipality TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_vehicles (
  vehicle_id TEXT PRIMARY KEY,
  partner_id TEXT NOT NULL REFERENCES partner_institutions(partner_id),
  registration TEXT NOT NULL UNIQUE,
  vehicle_type TEXT NOT NULL,
  has_ramp INTEGER NOT NULL DEFAULT 0,
  wheelchair_capacity INTEGER NOT NULL DEFAULT 0,
  supports_stretcher INTEGER NOT NULL DEFAULT 0,
  supports_oxygen INTEGER NOT NULL DEFAULT 0,
  service_areas TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'DISPONIVEL',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS partner_vehicle_blocks (
  block_id INTEGER PRIMARY KEY,
  vehicle_id TEXT NOT NULL REFERENCES partner_vehicles(vehicle_id) ON DELETE CASCADE,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  reason TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_vehicle_blocks
  ON partner_vehicle_blocks(vehicle_id, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS trip_reassignments (
  alert_id INTEGER PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(trip_id),
  vehicle_id TEXT NOT NULL REFERENCES partner_vehicles(vehicle_id),
  reason TEXT NOT NULL,
  created_at TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_trip_reassignment
  ON trip_reassignments(trip_id) WHERE resolved_at IS NULL;

CREATE TABLE IF NOT EXISTS vehicle_availability (
  availability_id INTEGER PRIMARY KEY AUTOINCREMENT,
  vehicle_id TEXT NOT NULL REFERENCES partner_vehicles(vehicle_id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK(day_of_week BETWEEN 1 AND 7),
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  UNIQUE(vehicle_id, day_of_week)
);
INSERT OR IGNORE INTO partner_institutions (partner_id, name, municipality)
  VALUES ('santa-casa-aveiro', 'Santa Casa da Misericórdia de Aveiro', 'Aveiro');
  CREATE TABLE IF NOT EXISTS audit_log (
    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id TEXT REFERENCES trip_requests(request_id),
    card_id TEXT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    justification TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);
const documentColumns = db.prepare(
  'PRAGMA table_info(volunteer_documents)'
).all().map(column => column.name);

if (!documentColumns.includes('issued_at')) {
  db.exec('ALTER TABLE volunteer_documents ADD COLUMN issued_at TEXT');
}

if (!documentColumns.includes('expires_at')) {
  db.exec('ALTER TABLE volunteer_documents ADD COLUMN expires_at TEXT');
}

if (!documentColumns.includes('rejection_reason')) {
  db.exec('ALTER TABLE volunteer_documents ADD COLUMN rejection_reason TEXT');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS volunteers (
  volunteer_id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL UNIQUE
    REFERENCES volunteer_applications(application_id),
  status TEXT NOT NULL,
  credential TEXT NOT NULL UNIQUE,
  activated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS volunteer_training (
  application_id TEXT PRIMARY KEY
    REFERENCES volunteer_applications(application_id),
  interview_approved INTEGER NOT NULL DEFAULT 0,
  training_completed INTEGER NOT NULL DEFAULT 0,
  training_hours REAL NOT NULL DEFAULT 0,
  training_date TEXT,
  supervised_trip_completed INTEGER NOT NULL DEFAULT 0
);
  CREATE TABLE IF NOT EXISTS volunteer_audit_log (
    audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
    application_id TEXT NOT NULL,
    document_id TEXT,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    justification TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);
const columns = db.prepare('PRAGMA table_info(trip_requests)').all().map((column) => column.name);
if (!columns.includes('series_id')) db.exec('ALTER TABLE trip_requests ADD COLUMN series_id TEXT');
if (!columns.includes('custom_destination')) {
  db.exec('ALTER TABLE trip_requests ADD COLUMN custom_destination INTEGER NOT NULL DEFAULT 0');
}
if (!columns.includes('validation_label')) {
  db.exec('ALTER TABLE trip_requests ADD COLUMN validation_label TEXT');
}
if (!columns.includes('public_support_flag')) {
  db.exec('ALTER TABLE trip_requests ADD COLUMN public_support_flag INTEGER NOT NULL DEFAULT 0');
}
if (!columns.includes('planned_end')) {
  db.exec('ALTER TABLE trip_requests ADD COLUMN planned_end TEXT');
}
const tripColumns = db.prepare('PRAGMA table_info(trips)').all().map((column) => column.name);
if (!tripColumns.includes('triggered_at')) {
  db.exec('ALTER TABLE trips ADD COLUMN triggered_at TEXT');
}
if (!tripColumns.includes('partner_vehicle_id')) {
  db.exec('ALTER TABLE trips ADD COLUMN partner_vehicle_id TEXT REFERENCES partner_vehicles(vehicle_id)');
}
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_partner_vehicles_partner
    ON partner_vehicles(partner_id, status);
  CREATE INDEX IF NOT EXISTS idx_trips_partner_vehicle
    ON trips(partner_vehicle_id, pickup_at);
`);

const pedidoSchema = z.object({
  submissionId: z.string().min(1).optional(),
  requesterType: z.enum(['proprio-utente', 'familiar-cuidador']),
  userId: z.string().min(1),
  destinationId: z.string().min(1),
  consultationAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  mobilityNeeds: z.array(z.enum(MOBILITY_NEED_IDS)).min(1),
  recorrenciaSemanal: z.boolean().optional(),
  customDestination: z.string().min(1).optional(),
  publicSupportRequest: z.boolean().optional()
});

let clockOverride = null;

function nowIso() {
  if (clockOverride) return clockOverride;
  const configured = process.env.MOBICARE_NOW;
  if (configured) {
    const date = new Date(configured);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  return new Date().toISOString();
}

function isTestEnvironment() {
  return process.env.MOBICARE_TEST_CLOCK === '1';
}

function statusLabel(status) {
  if (status === SEM_OPCAO_STATUS) return 'Sem opção';
  if (status === INITIAL_STATUS) return INITIAL_STATUS_LABEL;
  if (status === CONFIRMED_STATUS) return CONFIRMED_STATUS_LABEL;
  return status;
}

function buildTrips(requestId) {
  return db
    .prepare(
      `SELECT t.trip_id, t.direction, t.transport_option_id, t.status,
              t.pickup_at, t.triggered_at, t.created_at, t.partner_vehicle_id,
              v.registration AS partner_vehicle_registration
       FROM trips t
       LEFT JOIN partner_vehicles v ON v.vehicle_id = t.partner_vehicle_id
       WHERE t.request_id = ? ORDER BY t.trip_id`
    )
    .all(requestId)
    .map((trip) => ({
      tripId: trip.trip_id,
      direction: trip.direction,
      transportOptionId: trip.transport_option_id,
      status: trip.status,
      pickupAt: trip.pickup_at,
      triggeredAt: trip.triggered_at,
      createdAt: trip.created_at,
      partnerVehicleId: trip.partner_vehicle_id ?? null,
      partnerVehicleRegistration: trip.partner_vehicle_registration ?? null
    }));
}

function buildNotifications(requestId) {
  return db
    .prepare(
      'SELECT recipient, message, created_at FROM notifications WHERE request_id = ? ORDER BY notification_id'
    )
    .all(requestId)
    .map((notification) => ({
      recipient: notification.recipient,
      message: notification.message,
      sentAt: notification.created_at
    }));
}

function buildSmsConfirmation(requestId) {
  const sms = db
    .prepare(
      'SELECT recipient, message, sent_at FROM sms_messages WHERE request_id = ? ORDER BY sms_id DESC LIMIT 1'
    )
    .get(requestId);
  return sms
    ? { recipient: sms.recipient, message: sms.message, sentAt: sms.sent_at }
    : null;
}

function buildAudit(requestId) {
  return db
    .prepare(
      `SELECT card_id, actor, action, justification, created_at
       FROM audit_log WHERE request_id = ? ORDER BY audit_id`
    )
    .all(requestId)
    .map((item) => ({
      cardId: item.card_id,
      actor: item.actor,
      action: item.action,
      justification: item.justification,
      createdAt: item.created_at
    }));
}
function normalizarTexto(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function zonaDoPedido(row) {
  const areas = {
    'hospital-infante-d-pedro': 'Aveiro',
    'centro-saude-aveiro': 'Aveiro',
    'centro-saude-ilhavo': 'Ílhavo',
    'hospital-sao-joao': 'Porto'
  };
  return areas[row.destination_id] ?? row.destination;
}

function janelaDoPedido(row) {
  const start = new Date(normalizeDateTime(row.consultation_at));
  if (Number.isNaN(start.getTime())) return null;
  const startMinutes = start.getUTCHours() * 60 + start.getUTCMinutes() - 45;
  const endMinutes = start.getUTCHours() * 60 + start.getUTCMinutes() + 45;
  return {
    date: start.toISOString().slice(0, 10),
    dayOfWeek: start.getUTCDay() === 0 ? 7 : start.getUTCDay(),
    startMinutes,
    endMinutes,
    timestamp: start.toISOString()
  };
}

function viaturaCompativelComPedido(vehicle, needs) {
  if (needs.includes('cadeira-de-rodas') &&
      (!vehicle.has_ramp || vehicle.wheelchair_capacity < 1)) return false;
  if (needs.includes('oxigenio') && !vehicle.supports_oxygen) return false;
  if (needs.includes('maca') && !vehicle.supports_stretcher) return false;
  return true;
}

function minutosHora(value) {
  const [hours, minutes] = String(value).split(':').map(Number);
  return hours * 60 + minutes;
}

function listarViaturasParceiroCompativeis(needs, row, { ignorarDisponibilidadePontual = false } = {}) {
  const window = janelaDoPedido(row);
  if (!window) return [];
  const zone = normalizarTexto(zonaDoPedido(row));
  const vehicles = db.prepare(`
    SELECT v.*, p.name AS partner_name
    FROM partner_vehicles v
    JOIN partner_institutions p ON p.partner_id = v.partner_id
    WHERE v.status = 'DISPONIVEL' OR ? = 1
    ORDER BY v.registration
  `).all(Number(ignorarDisponibilidadePontual));
  return vehicles.filter((vehicle) => {
    if (!viaturaCompativelComPedido(vehicle, needs)) return false;
    const areas = JSON.parse(vehicle.service_areas || '[]').map(normalizarTexto);
    if (!areas.some((area) => zone.includes(area) || area.includes(zone))) return false;
    const availability = db.prepare(`
      SELECT start_time, end_time FROM vehicle_availability
      WHERE vehicle_id = ? AND day_of_week = ?
    `).get(vehicle.vehicle_id, window.dayOfWeek);
    if (!availability ||
        window.startMinutes < minutosHora(availability.start_time) ||
        window.endMinutes > minutosHora(availability.end_time)) return false;
    if (ignorarDisponibilidadePontual) return true;
    const blocked = db.prepare(`
      SELECT 1 FROM partner_vehicle_blocks
      WHERE vehicle_id = ?
        AND unixepoch(starts_at) < unixepoch(?) + 45 * 60
        AND unixepoch(ends_at) > unixepoch(?) - 45 * 60
      LIMIT 1
    `).get(vehicle.vehicle_id, window.timestamp, window.timestamp);
    if (blocked) return false;

    const occupied = db.prepare(`
      SELECT 1
      FROM trips t JOIN trip_requests r ON r.request_id = t.request_id
      WHERE t.partner_vehicle_id = ?
        AND t.status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
        AND t.request_id <> ?
        AND ABS(unixepoch(r.consultation_at) - unixepoch(?)) < 90 * 60
      LIMIT 1
    `).get(vehicle.vehicle_id, row.request_id, window.timestamp);
    return !occupied;
  });
}

function obterOpcoesCompativeis(needs, row, filtrosParceiro) {
  const options = getCompatibleOptions(needs);
  const partnerIndex = options.findIndex((option) => option.id === 'viatura-adaptada');
  if (partnerIndex >= 0) {
    const fleetCount = db.prepare('SELECT COUNT(*) AS total FROM partner_vehicles').get().total;
    if (fleetCount > 0) {
      const vehicles = listarViaturasParceiroCompativeis(needs, row, filtrosParceiro).map((vehicle) => ({
        id: `viatura-adaptada:${vehicle.vehicle_id}`,
        label: `Viatura Adaptada — ${vehicle.registration} (${vehicle.partner_name})`,
        cost: 'A confirmar',
        recommended: false
      }));
      options.splice(partnerIndex, 1, ...vehicles);
    }
  }

  if (!options.some(option => option.id === 'voluntario')) {
    return options;
  }

  if (needs.some(need => need !== 'bengala')) {
    return options;
  }

  const volunteers = db.prepare(`
    SELECT v.volunteer_id, v.application_id,
           a.availability, a.service_areas, a.vehicle_details
    FROM volunteers v
    JOIN volunteer_applications a
      ON a.application_id = v.application_id
    WHERE v.status = 'Ativo'
      AND a.status = 'Ativo'
  `).all();

  const normalize = value => String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const destination = normalize(row.destination);
  const consultation = new Date(
    normalizeDateTime(row.consultation_at)
  );

  const days = [
    'domingo', 'segunda', 'terca', 'quarta',
    'quinta', 'sexta', 'sabado'
  ];

  const day = days[consultation.getUTCDay()];
  const minutes =
    consultation.getUTCHours() * 60 +
    consultation.getUTCMinutes();

  const compatible = volunteers.filter(volunteer => {
    if (!documentosValidados(volunteer.application_id)) {
      return false;
    }

    const areas = normalize(volunteer.service_areas)
      .split(/\s+e\s+|[,;]/)
      .map(area => area.trim())
      .filter(Boolean);

    const availability = normalize(volunteer.availability);

    const interval = availability.match(
      /(\d{2}):(\d{2})\s*[-–]\s*(\d{2}):(\d{2})/
    );

    if (!interval || !availability.includes(day)) {
      return false;
    }

    const start = Number(interval[1]) * 60 + Number(interval[2]);
    const end = Number(interval[3]) * 60 + Number(interval[4]);

    return (
      areas.some(area => destination.includes(area)) &&
      normalize(volunteer.vehicle_details).includes('ligeiro') &&
      minutes - 45 >= start &&
      minutes + 45 <= end
    );
  });

  const additional = compatible.map(volunteer => ({
    id: volunteer.volunteer_id,
    label: `Voluntário ${volunteer.volunteer_id}`,
    cost: '0,00 €',
    recommended: false
  }));

  return [
    ...options.filter(option => option.id === 'voluntario'),
    ...additional,
    ...options.filter(option => option.id !== 'voluntario')
  ];
}
function obterOpcoesComVoluntarios(needs, row, permitirEncaminhado = false, reafetar = false) {
  if (row.status === SEM_OPCAO_STATUS && !permitirEncaminhado) return [];
  const options = obterOpcoesCompativeis(needs, row);

  if ((!reafetar && row.status !== INITIAL_STATUS && row.status !== SEM_OPCAO_STATUS) || options.length === 0) {
    return options;
  }

  const reservasSobrepostas = db.prepare(`
    SELECT DISTINCT t.transport_option_id
    FROM trips t
    JOIN trip_requests pedido ON pedido.request_id = t.request_id
    WHERE t.status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
      AND t.request_id <> ?
      AND ABS(unixepoch(pedido.consultation_at) - unixepoch(?)) < 90 * 60
  `).all(row.request_id, normalizeDateTime(row.consultation_at));

  const meiosOcupados = new Set(
    reservasSobrepostas.map((reserva) => reserva.transport_option_id)
  );

  return options.filter((option) =>
    option.id.startsWith('viatura-adaptada:') || !meiosOcupados.has(option.id)
  );
}

const SEM_OPCAO_STATUS = 'SEM_OPCAO';
const SEM_OPCAO_MESSAGE =
  'Sem opção automática disponível — encaminhado para a coordenação da IPSS';

function encaminharSemOpcao(row) {
  const update = db.prepare(`
    UPDATE trip_requests SET status = ?
    WHERE request_id = ? AND status = ?
  `).run(SEM_OPCAO_STATUS, row.request_id, INITIAL_STATUS);

  if (update.changes > 0) {
    db.prepare(`
      INSERT INTO notifications (request_id, recipient, message, created_at)
      VALUES (?, ?, ?, ?)
    `).run(row.request_id, 'coordenacao@acompanhar.pt', SEM_OPCAO_MESSAGE, nowIso());
  }

  return db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(row.request_id);
}

function rowToPedido(row) {
  const needs = JSON.parse(row.mobility_profile);
  const notifications = buildNotifications(row.request_id);
  const notification = notifications[0] ?? null;
  const trips = buildTrips(row.request_id);

  return {
    requestId: row.request_id,
    requesterType: row.requester_type,
    destinationId: row.destination_id,
    mobilityNeeds: needs,
    status: statusLabel(row.status),
    mobilityProfile: mobilityProfileLabel(needs),
    destination: row.destination,
    consultationAt: row.consultation_at,
    plannedEnd: row.planned_end ?? consultaFimPrevisto(row.consultation_at),
    seriesId: row.series_id ?? `SER-${row.request_id}`,
    customDestination: Boolean(row.custom_destination),
    validationLabel: row.validation_label ?? null,
    publicSupportEligible: Boolean(row.public_support_flag),
    publicSupportMessage: row.public_support_flag ? PUBLIC_SUPPORT_MESSAGE : null,
    notification,
    notifications,
    smsConfirmation: buildSmsConfirmation(row.request_id),
    audit: buildAudit(row.request_id),
    options: obterOpcoesComVoluntarios(needs, row),
    selection: trips[0]
      ? {
        optionId: trips[0].transportOptionId,
        confirmedAt: trips[0].createdAt
      }
      : null,
    trips
  };
}

function buildSeriesResponse(row) {
  const pedido = rowToPedido(row);
  const rows = db
    .prepare('SELECT * FROM trip_requests WHERE series_id = ? OR request_id = ? ORDER BY request_id')
    .all(pedido.seriesId, row.request_id);

  return { ...pedido, requests: rows.map((item) => rowToPedido(item)) };
}

function findPedido(requestId) {
  const row = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(requestId);
  return row ? rowToPedido(row) : null;
}

function findSubmission(submissionId) {
  const row = db.prepare('SELECT * FROM trip_requests WHERE submission_id = ?').get(submissionId);
  return row ? buildSeriesResponse(row) : null;
}

function enviarSms(requestId, recipient, message, sentAt) {
  db.prepare(
    'INSERT INTO sms_messages (request_id, recipient, message, sent_at) VALUES (?, ?, ?, ?)'
  ).run(requestId, recipient, message, sentAt);
}

function processarRegressos() {
  const startedAt = Date.now();
  const now = nowIso();
  const candidatos = db
    .prepare(
      `SELECT t.trip_id, t.request_id, t.transport_option_id, t.pickup_at,
              r.consultation_at, r.planned_end, r.destination, r.mobility_profile, r.user_id,
              v.registration AS partner_vehicle_registration
       FROM trips t
       JOIN trip_requests r ON r.request_id = t.request_id
       LEFT JOIN partner_vehicles v ON v.vehicle_id = t.partner_vehicle_id
       WHERE t.direction = 'RETURN'
         AND t.status = 'ESTAFETA_FLEXIVEL'
         AND t.triggered_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM trip_reassignments a
           WHERE a.trip_id = t.trip_id AND a.resolved_at IS NULL
         )
         AND r.status = ?
         AND EXISTS (
           SELECT 1 FROM trips o
           WHERE o.request_id = t.request_id
             AND o.direction = 'OUTBOUND'
             AND o.status = 'CONCLUIDA'
         )
       ORDER BY t.trip_id`
    )
    .all(CONFIRMED_STATUS);
  let acionados = 0;

  for (const trip of candidatos) {
    const trigger = regressoTriggerAt(trip.consultation_at);
    const plannedEnd = trip.planned_end ?? consultaFimPrevisto(trip.consultation_at);
    if (!trigger || !plannedEnd || Date.parse(now) < Date.parse(trigger)) continue;

    const options = getCompatibleOptions(JSON.parse(trip.mobility_profile));
    const driver = options.find((option) => option.id === trip.transport_option_id);
    const driverLabel = trip.partner_vehicle_registration
      ? `Viatura Adaptada — ${trip.partner_vehicle_registration}`
      : driver?.label ?? trip.transport_option_id;
    const pickupTime = plannedEnd.slice(11, 16);
    const sentAt = now;

    db.exec('BEGIN');
    try {
      const atualizacao = db
        .prepare(
          `UPDATE trips
           SET status = 'EM_ROTA', pickup_at = ?, triggered_at = ?
           WHERE trip_id = ? AND triggered_at IS NULL`
        )
        .run(plannedEnd, sentAt, trip.trip_id);
      if (atualizacao.changes === 0) {
        db.exec('ROLLBACK');
        continue;
      }

      const insertNotification = db.prepare(
        'INSERT INTO notifications (request_id, recipient, message, created_at) VALUES (?, ?, ?, ?)'
      );
      insertNotification.run(
        trip.request_id,
        destinatarioDoMeio(trip.transport_option_id),
        `Regresso ${trip.trip_id} ativado: inicie a deslocação para ${trip.destination} com recolha prevista às ${pickupTime}.`,
        sentAt
      );
      insertNotification.run(
        trip.request_id,
        'utente@acompanhar.pt',
        `O seu regresso ${trip.trip_id} foi acionado. Recolha prevista às ${pickupTime} por ${driverLabel}.`,
        sentAt
      );
      insertNotification.run(
        trip.request_id,
        'familiar@acompanhar.pt',
        `O regresso de ${trip.user_id} foi acionado. Recolha prevista às ${pickupTime} por ${driverLabel}.`,
        sentAt
      );

      const sms = `MobiCare: regresso ativado, recolha prevista às ${pickupTime} por ${driverLabel}.`;
      enviarSms(trip.request_id, '+351912000014', sms, sentAt);
      enviarSms(trip.request_id, '+351912000015', sms, sentAt);
      db.exec('COMMIT');
      acionados += 1;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return { now, candidatos: candidatos.length, acionados, durationMs: Date.now() - startedAt };
}
function validarRegistoCriminal(issuedAt) {
  const issued = Date.parse(`${issuedAt}T00:00:00Z`);
  const today = Date.parse(`${nowIso().slice(0, 10)}T00:00:00Z`);

  if (!Number.isFinite(issued)) {
    return false;
  }

  const ageInDays = (today - issued) / 86400000;

  return ageInDays >= 0 && ageInDays < 90;
}
function validarSeguroAutomovel(expiresAt) {
  const expiry = Date.parse(`${expiresAt}T00:00:00Z`);
  const today = Date.parse(`${nowIso().slice(0, 10)}T00:00:00Z`);

  return Number.isFinite(expiry) && expiry >= today;
}
function documentosValidados(applicationId) {
  const required = [
    'carta-conducao',
    'seguro',
    'termo-adesao',
    'registo-criminal'
  ];

  const documents = db.prepare(`
    SELECT document_type, status, issued_at, expires_at
    FROM volunteer_documents
    WHERE application_id = ?
    ORDER BY created_at DESC, rowid DESC
  `).all(applicationId);

  return required.every(type => {
    const document = documents.find(
      doc => doc.document_type === type
    );

    if (!document || document.status !== 'Aprovado') {
      return false;
    }

    if (type === 'seguro') {
      return validarSeguroAutomovel(document.expires_at);
    }

    if (type === 'registo-criminal') {
      return validarRegistoCriminal(document.issued_at);
    }

    return true;
  });
}
const app = express();
app.post('/api/volunteer-applications', express.json({ limit: '8mb' }), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2),
    cc: z.string().regex(/^\d{8}$/),
    nif: z.string().regex(/^\d{9}$/),
    email: z.string().email(),
    phone: z.string().min(9),
    municipality: z.string().min(2),
    availability: z.string().min(1),
    serviceAreas: z.string().min(1),
    vehicleDetails: z.string().min(1),
    criminalRecordDeclaration: z.literal(true),
    documents: z.array(z.object({
      type: z.enum(['carta-conducao', 'seguro', 'termo-adesao']),
      name: z.string().min(1),
      content: z.string().min(1).max(2000000)
    })).min(1).max(3)
  });

  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Dados da candidatura inválidos.'
    });
  }

  const data = parsed.data;

  if (!data.documents.some(doc => doc.type === 'carta-conducao')) {
    return res.status(400).json({
      error: 'É necessário anexar a carta de condução.'
    });
  }

  const status = 'Pendente de Validação Documental';
  const createdAt = nowIso();

  db.exec('BEGIN IMMEDIATE');

  try {
    const row = db.prepare(`
      SELECT MAX(CAST(SUBSTR(application_id, 6) AS INTEGER)) AS last_id
      FROM volunteer_applications
    `).get();

    const nextId = Math.max(row.last_id ?? 51, 51) + 1;
    const applicationId = `CAND-${String(nextId).padStart(3, '0')}`;

    db.prepare(`
      INSERT INTO volunteer_applications
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      applicationId,
      data.name,
      data.cc,
      data.nif,
      data.email,
      data.phone,
      data.municipality,
      data.availability,
      data.serviceAreas,
      data.vehicleDetails,
      1,
      status,
      createdAt
    );

    for (const document of data.documents) {
      db.prepare(`
        INSERT INTO volunteer_documents
        (document_id, application_id, document_type, file_name,
        file_content, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        applicationId,
        document.type,
        document.name,
        Buffer.from(document.content, 'base64'),
        'Pendente',
        createdAt
      );
    }

    const confirmation =
      'Candidatura recebida. Checklist: carta de condução, ' +
      'seguro automóvel, registo criminal e termo de adesão.';

    const coordination =
      'Nova candidatura disponível para triagem.';

    const notification = db.prepare(`
      INSERT INTO volunteer_notifications
      (application_id, recipient, message, created_at)
      VALUES (?, ?, ?, ?)
    `);

    notification.run(applicationId, data.email, confirmation, createdAt);
    notification.run(applicationId, 'Coordenacao IPSS', coordination, createdAt);

    db.exec('COMMIT');

    return res.status(201).json({
      applicationId,
      status,
      confirmation,
      coordination
    });

  } catch {
    db.exec('ROLLBACK');

    return res.status(500).json({
      error: 'Não foi possível registar a candidatura.'
    });
  }
});
app.post(
  '/api/volunteer-applications/:id/criminal-record',
  express.json({ limit: '3mb' }),
  (req, res) => {
    if (!isTestEnvironment() && process.env.MOBICARE_DEMO !== '1') {
      return res.status(403).json({
        error: 'Funcionalidade disponível apenas em demonstração.'
      });
    }

    const schema = z.object({
      issuedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      name: z.string().min(1),
      content: z.string().min(1).max(2000000)
    });

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Documento inválido.'
      });
    }

    const applicationId = req.params.id;
    const data = parsed.data;

    const application = db.prepare(`
      SELECT application_id
      FROM volunteer_applications
      WHERE application_id = ?
    `).get(applicationId);

    if (!application) {
      return res.status(404).json({
        error: 'Candidatura não encontrada.'
      });
    }

    if (!validarRegistoCriminal(data.issuedAt)) {
      db.prepare(`
        UPDATE volunteer_applications
        SET status = ?
        WHERE application_id = ?
      `).run('Documentação Pendente', applicationId);

      return res.status(422).json({
        error: 'Certificado inválido: a data de emissão tem de ser inferior a 90 dias',
        status: 'Documentação Pendente',
        interviewAllowed: false
      });
    }

    db.prepare(`
      INSERT INTO volunteer_documents
      (document_id, application_id, document_type,
       file_name, file_content, status, created_at, issued_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      applicationId,
      'registo-criminal',
      data.name,
      Buffer.from(data.content, 'base64'),
      'Pendente',
      nowIso(),
      data.issuedAt
    );

    return res.status(201).json({
      message: 'Certificado submetido para validação.',
      interviewAllowed: false
    });
  }
);
app.post(
  '/api/volunteer-applications/:id/insurance-review',
  express.json(),
  (req, res) => {
    if (!isTestEnvironment() && process.env.MOBICARE_DEMO !== '1') {
      return res.status(403).json({
        error: 'Funcionalidade disponível apenas em demonstração.'
      });
    }

    const schema = z.object({
      expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
    });

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Data de validade inválida.'
      });
    }

    const applicationId = req.params.id;
    const expiresAt = parsed.data.expiresAt;

    const application = db.prepare(`
      SELECT application_id, email, phone
      FROM volunteer_applications
      WHERE application_id = ?
    `).get(applicationId);

    if (!application) {
      return res.status(404).json({
        error: 'Candidatura não encontrada.'
      });
    }

    const document = db.prepare(`
      SELECT document_id
      FROM volunteer_documents
      WHERE application_id = ?
      AND document_type = 'seguro'
      ORDER BY created_at DESC
      LIMIT 1
    `).get(applicationId);

    if (!document) {
      return res.status(404).json({
        error: 'Seguro automóvel não encontrado.'
      });
    }

    if (validarSeguroAutomovel(expiresAt)) {
      db.prepare(`
        UPDATE volunteer_documents
        SET status = ?, expires_at = ?, rejection_reason = NULL
        WHERE document_id = ?
      `).run('Aprovado', expiresAt, document.document_id);

      return res.json({
        documentStatus: 'Aprovado'
      });
    }

    const reason = 'Seguro Caducado';

    const message =
      'Submeta uma nova apólice válida em 5 dias úteis.';

    db.exec('BEGIN IMMEDIATE');

    try {
      db.prepare(`
        UPDATE volunteer_documents
        SET status = ?, expires_at = ?, rejection_reason = ?
        WHERE document_id = ?
      `).run(
        'Recusado',
        expiresAt,
        reason,
        document.document_id
      );

      db.prepare(`
        UPDATE volunteer_applications
        SET status = ?
        WHERE application_id = ?
      `).run('Pendente de Correção', applicationId);

      db.prepare(`
        INSERT INTO volunteer_audit_log
        (application_id, document_id, actor, action,
         justification, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        applicationId,
        document.document_id,
        'Técnico IPSS (demonstração)',
        'Rejeição de documento',
        reason,
        nowIso()
      );

      const notify = db.prepare(`
        INSERT INTO volunteer_notifications
        (application_id, recipient, message, created_at)
        VALUES (?, ?, ?, ?)
      `);

      notify.run(applicationId, application.email, message, nowIso());
      notify.run(applicationId, application.phone, message, nowIso());

      db.exec('COMMIT');

      return res.json({
        documentStatus: 'Recusado',
        applicationStatus: 'Pendente de Correção',
        reason,
        message
      });
    } catch {
      db.exec('ROLLBACK');

      return res.status(500).json({
        error: 'Erro na validação do seguro.'
      });
    }
  }
);
app.post(
  '/api/volunteer-applications/:id/documents/approve',
  express.json(),
  (req, res) => {
    if (!isTestEnvironment() && process.env.MOBICARE_DEMO !== '1') {
      return res.status(403).json({
        error: 'Funcionalidade disponível apenas em demonstração.'
      });
    }

    const schema = z.object({
      type: z.enum([
        'carta-conducao',
        'termo-adesao',
        'registo-criminal'
      ]),
      reviewed: z.literal(true)
    });

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Confirme a revisão do documento.'
      });
    }

    const applicationId = req.params.id;

    const document = db.prepare(`
      SELECT *
      FROM volunteer_documents
      WHERE application_id = ?
      AND document_type = ?
      ORDER BY created_at DESC, rowid DESC
      LIMIT 1
    `).get(applicationId, parsed.data.type);

    if (!document) {
      return res.status(404).json({
        error: 'Documento não encontrado.'
      });
    }

    if (
      document.document_type === 'registo-criminal' &&
      !validarRegistoCriminal(document.issued_at)
    ) {
      return res.status(422).json({
        error: 'Certificado inválido.'
      });
    }

    db.exec('BEGIN IMMEDIATE');

    try {
      db.prepare(`
        UPDATE volunteer_documents
        SET status = ?, rejection_reason = NULL
        WHERE document_id = ?
      `).run('Aprovado', document.document_id);

      db.prepare(`
        INSERT INTO volunteer_audit_log
        (application_id, document_id, actor, action,
         justification, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        applicationId,
        document.document_id,
        'Técnico IPSS (demonstração)',
        'Aprovação documental',
        'Documento revisto',
        nowIso()
      );

      db.exec('COMMIT');

      return res.json({
        documentStatus: 'Aprovado',
        eligible: documentosValidados(applicationId)
      });
    } catch {
      db.exec('ROLLBACK');

      return res.status(500).json({
        error: 'Não foi possível aprovar o documento.'
      });
    }
  }
);
app.post(
  '/api/volunteer-applications/:id/training',
  express.json(),
  (req, res) => {
    if (!isTestEnvironment() && process.env.MOBICARE_DEMO !== '1') {
      return res.status(403).json({
        error: 'Funcionalidade disponível apenas em demonstração.'
      });
    }

    const schema = z.object({
      interviewApproved: z.boolean(),
      trainingCompleted: z.boolean(),
      trainingHours: z.number().min(0).max(100),
      trainingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      supervisedTripCompleted: z.boolean()
    });

    const parsed = schema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        error: 'Dados de formação inválidos.'
      });
    }

    const applicationId = req.params.id;
    const data = parsed.data;

    if (!documentosValidados(applicationId)) {
      return res.status(422).json({
        error: 'A documentação ainda não está validada.'
      });
    }

    db.prepare(`
      INSERT INTO volunteer_training
      (application_id, interview_approved,
       training_completed, training_hours,
       training_date, supervised_trip_completed)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(application_id) DO UPDATE SET
        interview_approved = excluded.interview_approved,
        training_completed = excluded.training_completed,
        training_hours = excluded.training_hours,
        training_date = excluded.training_date,
        supervised_trip_completed = excluded.supervised_trip_completed
    `).run(
      applicationId,
      Number(data.interviewApproved),
      Number(data.trainingCompleted),
      data.trainingHours,
      data.trainingDate,
      Number(data.supervisedTripCompleted)
    );

    return res.json({
      message: 'Formação registada com sucesso.'
    });
  }
);
app.post(
  '/api/volunteer-applications/:id/activate',
  (req, res) => {
    if (!isTestEnvironment() && process.env.MOBICARE_DEMO !== '1') {
      return res.status(403).json({
        error: 'Funcionalidade disponível apenas em demonstração.'
      });
    }

    const applicationId = req.params.id;

    const training = db.prepare(`
      SELECT *
      FROM volunteer_training
      WHERE application_id = ?
    `).get(applicationId);

    if (
      !documentosValidados(applicationId) ||
      !training ||
      !training.interview_approved ||
      !training.training_completed ||
      training.training_hours < 4 ||
      !training.supervised_trip_completed ||
      training.training_date > nowIso().slice(0, 10)
    ) {
      return res.status(422).json({
        error: 'O candidato ainda não reúne os requisitos de ativação.'
      });
    }

    const existing = db.prepare(`
      SELECT volunteer_id, status, credential
      FROM volunteers
      WHERE application_id = ?
    `).get(applicationId);

    if (existing) {
      return res.json({
        volunteerId: existing.volunteer_id,
        status: existing.status,
        credential: existing.credential
      });
    }

    db.exec('BEGIN IMMEDIATE');

    try {
      const row = db.prepare(`
        SELECT MAX(CAST(SUBSTR(volunteer_id, 5) AS INTEGER)) AS last_id
        FROM volunteers
      `).get();

      const nextId = Math.max(row.last_id ?? 54, 54) + 1;
      const volunteerId = `VOL-${String(nextId).padStart(3, '0')}`;
      const credential = randomUUID();

      db.prepare(`
        INSERT INTO volunteers
        (volunteer_id, application_id, status, credential, activated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        volunteerId,
        applicationId,
        'Ativo',
        credential,
        nowIso()
      );

      db.prepare(`
        UPDATE volunteer_applications
        SET status = 'Ativo'
        WHERE application_id = ?
      `).run(applicationId);

      db.prepare(`
        INSERT INTO volunteer_audit_log
        (application_id, actor, action, justification, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        applicationId,
        'Coordenador IPSS (demonstração)',
        'Ativação de voluntário',
        'Requisitos de ativação cumpridos',
        nowIso()
      );

      db.exec('COMMIT');

      return res.status(201).json({
        volunteerId,
        status: 'Ativo',
        credential
      });

    } catch {
      db.exec('ROLLBACK');

      return res.status(500).json({
        error: 'Não foi possível ativar o voluntário.'
      });
    }
  }
);
app.use(express.json());

const coordinationCookie = 'mobicare_coordenacao';
const coordinationSessionMs = 30 * 60 * 1000;
const coordinationSessions = new Map();
let failedLogins = 0;
let loginWindowEndsAt = 0;

function coordinationToken(req) {
  return (req.headers.cookie ?? '').match(
    /(?:^|;\s*)mobicare_coordenacao=([a-f0-9]{64})(?:;|$)/
  )?.[1];
}

function coordinationCookieOptions(req) {
  return { httpOnly: true, sameSite: 'strict', secure: req.secure, path: '/coordenacao' };
}

function credentialsMatch(received, expected) {
  const digest = (value) => createHash('sha256').update(value, 'utf8').digest();
  return timingSafeEqual(digest(received), digest(expected));
}

function requireCoordination(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const token = coordinationToken(req);
  const session = token ? coordinationSessions.get(token) : undefined;
  if (!session || session.expiresAt <= Date.now()) {
    if (token) coordinationSessions.delete(token);
    return res.status(401).json({ error: 'Inicia sessão como técnico da coordenação.' });
  }
  req.coordinationSession = session;
  return next();
}

const partnerCookie = 'mobicare_parceiro';
const partnerSessions = new Map();
function partnerToken(req) {
  return (req.headers.cookie ?? '').match(
    /(?:^|;\s*)mobicare_parceiro=([a-f0-9]{64})(?:;|$)/
  )?.[1];
}
function requirePartner(req, res, next) {
  res.set('Cache-Control', 'no-store');
  const token = partnerToken(req);
  const session = token ? partnerSessions.get(token) : undefined;
  if (!session || session.expiresAt <= Date.now()) {
    if (token) partnerSessions.delete(token);
    return res.status(401).json({ error: 'Inicia sessão como gestor de parceiro.' });
  }
  req.partnerSession = session;
  return next();
}
function mapearViatura(vehicle) {
  const availability = db.prepare(`
    SELECT day_of_week AS dayOfWeek, start_time AS startTime, end_time AS endTime
    FROM vehicle_availability WHERE vehicle_id = ? ORDER BY day_of_week
  `).all(vehicle.vehicle_id);
  return {
    vehicleId: vehicle.vehicle_id,
    partnerId: vehicle.partner_id,
    partnerName: vehicle.partner_name,
    registration: vehicle.registration,
    vehicleType: vehicle.vehicle_type,
    hasRamp: Boolean(vehicle.has_ramp),
    wheelchairCapacity: vehicle.wheelchair_capacity,
    supportsStretcher: Boolean(vehicle.supports_stretcher),
    supportsOxygen: Boolean(vehicle.supports_oxygen),
    serviceAreas: JSON.parse(vehicle.service_areas || '[]'),
    status: vehicle.status,
    availability,
    blocks: db.prepare(`
      SELECT block_id AS blockId, starts_at AS startsAt, ends_at AS endsAt, reason
      FROM partner_vehicle_blocks WHERE vehicle_id = ? ORDER BY starts_at
    `).all(vehicle.vehicle_id)
  };
}
function viaturaDoParceiro(vehicleId, partnerId) {
  return db.prepare(`
    SELECT v.*, p.name AS partner_name
    FROM partner_vehicles v JOIN partner_institutions p ON p.partner_id = v.partner_id
    WHERE v.vehicle_id = ? AND v.partner_id = ?
  `).get(vehicleId, partnerId);
}
const vehicleInputSchema = z.object({
  registration: z.string().trim().min(3).max(16).regex(/^[A-Za-z0-9 -]+$/),
  vehicleType: z.string().trim().min(2).max(80),
  hasRamp: z.boolean(),
  wheelchairCapacity: z.number().int().min(0).max(8),
  supportsStretcher: z.boolean(),
  supportsOxygen: z.boolean(),
  serviceAreas: z.array(z.string().trim().min(2).max(80)).min(1),
  availability: z.array(z.object({
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  })).min(1)
}).refine((value) => {
  const days = value.availability.map((slot) => slot.dayOfWeek);
  return new Set(days).size === days.length && value.availability.every(
    (slot) => slot.endTime > slot.startTime
  );
}, { message: 'Define uma janela válida e única para cada dia.' });

app.post('/parceiro/login', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const username = process.env.PARCEIRO_USERNAME;
  const password = process.env.PARCEIRO_PASSWORD;
  if (!username || !password || password.length < 12) {
    return res.status(503).json({ error: 'O acesso do parceiro ainda não foi configurado.' });
  }
  const parsed = z.object({
    username: z.string().min(1).max(128),
    password: z.string().min(1).max(256)
  }).safeParse(req.body);
  if (!parsed.success ||
      !credentialsMatch(parsed.data.username, username) ||
      !credentialsMatch(parsed.data.password, password)) {
    return res.status(401).json({ error: 'Credenciais inválidas.' });
  }
  const partnerId = process.env.PARCEIRO_ID ?? 'santa-casa-aveiro';
  const partner = db.prepare('SELECT partner_id, name FROM partner_institutions WHERE partner_id = ?')
    .get(partnerId);
  if (!partner) return res.status(403).json({ error: 'Instituição parceira não configurada.' });
  const previous = partnerToken(req);
  if (previous) partnerSessions.delete(previous);
  const now = Date.now();
  for (const [token, session] of partnerSessions) {
    if (session.expiresAt <= now) partnerSessions.delete(token);
  }
  const token = randomBytes(32).toString('hex');
  partnerSessions.set(token, {
    username,
    partnerId: partner.partner_id,
    partnerName: partner.name,
    expiresAt: now + 30 * 60 * 1000
  });
  res.cookie(partnerCookie, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/parceiro',
    maxAge: 30 * 60 * 1000
  });
  return res.status(204).end();
});
app.post('/parceiro/logout', (req, res) => {
  const token = partnerToken(req);
  if (token) partnerSessions.delete(token);
  res.clearCookie(partnerCookie, {
    httpOnly: true,
    sameSite: 'strict',
    secure: req.secure,
    path: '/parceiro'
  });
  res.set('Cache-Control', 'no-store');
  return res.status(204).end();
});
app.use(['/parceiro/sessao', '/parceiro/viaturas', '/parceiro/servicos'], requirePartner);
app.get('/parceiro/sessao', (req, res) => res.json({
  partner: { id: req.partnerSession.partnerId, name: req.partnerSession.partnerName }
}));
app.get('/parceiro/viaturas', (req, res) => {
  const vehicles = db.prepare(`
    SELECT v.*, p.name AS partner_name
    FROM partner_vehicles v JOIN partner_institutions p ON p.partner_id = v.partner_id
    WHERE v.partner_id = ? ORDER BY v.registration
  `).all(req.partnerSession.partnerId);
  return res.json({ vehicles: vehicles.map(mapearViatura) });
});
function guardarDisponibilidade(vehicleId, slots) {
  db.prepare('DELETE FROM vehicle_availability WHERE vehicle_id = ?').run(vehicleId);
  const insert = db.prepare(`
    INSERT INTO vehicle_availability (vehicle_id, day_of_week, start_time, end_time)
    VALUES (?, ?, ?, ?)
  `);
  for (const slot of slots) insert.run(vehicleId, slot.dayOfWeek, slot.startTime, slot.endTime);
}
app.post('/parceiro/viaturas', (req, res) => {
  const parsed = vehicleInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dados da viatura inválidos.', details: parsed.error.issues });
  const data = parsed.data;
  const now = nowIso();
  const vehicleId = randomUUID();
  try {
    db.prepare(`
      INSERT INTO partner_vehicles (
        vehicle_id, partner_id, registration, vehicle_type, has_ramp,
        wheelchair_capacity, supports_stretcher, supports_oxygen, service_areas,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'DISPONIVEL', ?, ?)
    `).run(
      vehicleId, req.partnerSession.partnerId, data.registration.toUpperCase(),
      data.vehicleType, Number(data.hasRamp), data.wheelchairCapacity,
      Number(data.supportsStretcher), Number(data.supportsOxygen),
      JSON.stringify(data.serviceAreas), now, now
    );
    guardarDisponibilidade(vehicleId, data.availability);
  } catch (error) {
    if (String(error?.message ?? '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma viatura com essa matrícula.' });
    }
    throw error;
  }
  return res.status(201).json({
    vehicle: mapearViatura(viaturaDoParceiro(vehicleId, req.partnerSession.partnerId))
  });
});
app.put('/parceiro/viaturas/:id', (req, res) => {
  const existing = viaturaDoParceiro(req.params.id, req.partnerSession.partnerId);
  if (!existing) return res.status(404).json({ error: 'Viatura não encontrada nesta instituição.' });
  const parsed = vehicleInputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Dados da viatura inválidos.', details: parsed.error.issues });
  const data = parsed.data;
  try {
    db.prepare(`
      UPDATE partner_vehicles SET registration = ?, vehicle_type = ?, has_ramp = ?,
        wheelchair_capacity = ?, supports_stretcher = ?, supports_oxygen = ?,
        service_areas = ?, updated_at = ?
      WHERE vehicle_id = ? AND partner_id = ?
    `).run(
      data.registration.toUpperCase(), data.vehicleType, Number(data.hasRamp),
      data.wheelchairCapacity, Number(data.supportsStretcher), Number(data.supportsOxygen),
      JSON.stringify(data.serviceAreas), nowIso(), req.params.id, req.partnerSession.partnerId
    );
    guardarDisponibilidade(req.params.id, data.availability);
  } catch (error) {
    if (String(error?.message ?? '').includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma viatura com essa matrícula.' });
    }
    throw error;
  }
  return res.json({ vehicle: mapearViatura(viaturaDoParceiro(req.params.id, req.partnerSession.partnerId)) });
});
const motivoIndisponibilidade = z.string().trim().min(1).max(500);
const dataDeBloqueio = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value;
  });

app.post('/parceiro/viaturas/:id/bloqueios', (req, res) => {
  const vehicle = viaturaDoParceiro(req.params.id, req.partnerSession.partnerId);
  if (!vehicle) return res.status(404).json({ error: 'Viatura não encontrada nesta instituição.' });

  const result = z.object({
    startsAt: dataDeBloqueio,
    endsAt: dataDeBloqueio,
    reason: motivoIndisponibilidade
  }).refine((block) => block.startsAt < block.endsAt).safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({ error: 'Indica um período válido e o motivo do bloqueio.' });
  }

  const { startsAt, endsAt, reason } = result.data;
  const inicio = normalizeDateTime(startsAt);
  const fim = normalizeDateTime(endsAt);

  db.exec('BEGIN IMMEDIATE');
  try {
    const affected = db.prepare(`
      SELECT t.trip_id AS tripId
      FROM trips t JOIN trip_requests p ON p.request_id = t.request_id
      WHERE t.partner_vehicle_id = ?
        AND t.status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
        AND unixepoch(?) < unixepoch(p.consultation_at) + 45 * 60
        AND unixepoch(?) > unixepoch(p.consultation_at) - 45 * 60
      ORDER BY t.trip_id
    `).all(vehicle.vehicle_id, inicio, fim);

    if (affected.length > 0) {
      const tripIds = affected.map((trip) => trip.tripId);
      db.exec('ROLLBACK');
      return res.status(409).json({
        error: `O bloqueio sobrepõe-se a viagens por realizar: ${tripIds.join(', ')}.`,
        tripIds
      });
    }

    db.prepare(`
      INSERT INTO partner_vehicle_blocks (vehicle_id, starts_at, ends_at, reason)
      VALUES (?, ?, ?, ?)
    `).run(vehicle.vehicle_id, inicio, fim, reason);

    const updated = mapearViatura(vehicle);
    db.exec('COMMIT');
    return res.status(201).json({ vehicle: updated });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
});

app.post('/parceiro/viaturas/:id/avaria', (req, res) => {
  const result = z.object({ reason: motivoIndisponibilidade }).safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Indica o motivo da avaria.' });

  db.exec('BEGIN IMMEDIATE');
  try {
    const vehicle = viaturaDoParceiro(req.params.id, req.partnerSession.partnerId);
    if (!vehicle) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Viatura não encontrada nesta instituição.' });
    }

    const now = nowIso();
    const update = db.prepare(`
      UPDATE partner_vehicles SET status = 'INOPERACIONAL', updated_at = ?
      WHERE vehicle_id = ? AND status = 'DISPONIVEL'
    `).run(now, vehicle.vehicle_id);

    let alerts = 0;
    if (update.changes > 0) {
      const trips = db.prepare(`
        SELECT trip_id, request_id FROM trips
        WHERE partner_vehicle_id = ?
          AND status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
      `).all(vehicle.vehicle_id);

      const addAlert = db.prepare(`
        INSERT INTO trip_reassignments (trip_id, vehicle_id, reason, created_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(trip_id) WHERE resolved_at IS NULL DO NOTHING
      `);
      const notify = db.prepare(`
        INSERT INTO notifications (request_id, recipient, message, created_at)
        VALUES (?, ?, ?, ?)
      `);

      for (const trip of trips) {
        const added = addAlert.run(trip.trip_id, vehicle.vehicle_id, result.data.reason, now);
        if (!added.changes) continue;

        alerts += 1;
        notify.run(
          trip.request_id, 'coordenacao@acompanhar.pt',
          `Reafetação urgente por avaria — viagem ${trip.trip_id}, viatura ${vehicle.registration}.`,
          now
        );
      }
    }

    const updated = mapearViatura(viaturaDoParceiro(vehicle.vehicle_id, req.partnerSession.partnerId));
    db.exec('COMMIT');
    return res.json({ vehicle: updated, alerts });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
});

app.get('/parceiro/servicos', (req, res) => {
  const trips = db.prepare(`
    SELECT t.trip_id, t.request_id, t.direction, t.status, t.pickup_at,
           p.destination, p.consultation_at, v.registration, v.vehicle_id
    FROM trips t
    JOIN partner_vehicles v ON v.vehicle_id = t.partner_vehicle_id
    JOIN trip_requests p ON p.request_id = t.request_id
    WHERE v.partner_id = ? ORDER BY COALESCE(t.pickup_at, p.consultation_at), t.trip_id
  `).all(req.partnerSession.partnerId).map((trip) => ({
    tripId: trip.trip_id,
    requestId: trip.request_id,
    direction: trip.direction,
    status: trip.status,
    pickupAt: trip.pickup_at,
    destination: trip.destination,
    consultationAt: trip.consultation_at,
    registration: trip.registration,
    vehicleId: trip.vehicle_id
  }));
  return res.json({ trips });
});

app.post('/coordenacao/login', (req, res) => {
  res.set('Cache-Control', 'no-store');
  const username = process.env.COORDENACAO_USERNAME;
  const password = process.env.COORDENACAO_PASSWORD;

  if (!username || !password || password.length < 12) {
    return res.status(503).json({ error: 'O acesso da coordenação ainda não foi configurado.' });
  }

  const now = Date.now();
  if (now >= loginWindowEndsAt) {
    failedLogins = 0;
    loginWindowEndsAt = now + 60_000;
  }
  if (failedLogins >= 5) {
    return res.status(429).json({ error: 'Demasiadas tentativas. Tenta novamente dentro de um minuto.' });
  }

  const parsed = z.object({
    username: z.string().min(1).max(128),
    password: z.string().min(1).max(256)
  }).safeParse(req.body);

  if (!parsed.success ||
    !credentialsMatch(parsed.data.username, username) ||
    !credentialsMatch(parsed.data.password, password)) {
    failedLogins++;
    return res.status(401).json({ error: 'Credenciais inválidas.' });
  }

  const previous = coordinationToken(req);
  if (previous) coordinationSessions.delete(previous);
  for (const [token, { expiresAt }] of coordinationSessions) {
    if (expiresAt <= now) coordinationSessions.delete(token);
  }

  failedLogins = 0;
  const token = randomBytes(32).toString('hex');
  coordinationSessions.set(token, { username, expiresAt: now + coordinationSessionMs });
  res.cookie(coordinationCookie, token, {
    ...coordinationCookieOptions(req),
    maxAge: coordinationSessionMs
  });
  return res.status(204).end();
});

app.post('/coordenacao/logout', (req, res) => {
  const token = coordinationToken(req);
  if (token) coordinationSessions.delete(token);
  res.clearCookie(coordinationCookie, coordinationCookieOptions(req));
  res.set('Cache-Control', 'no-store');
  return res.status(204).end();
});

app.use(
  ['/coordenacao/pedidos', '/coordenacao/fila', '/coordenacao/sessao', '/coordenacao/reafetacoes'],
  requireCoordination
);

app.get('/coordenacao/sessao', (_req, res) => res.status(204).end());
app.get('/utentes', (req, res) => {
  const query = String(req.query.q ?? '').trim().toLocaleLowerCase('pt-PT');
  const digits = query.replace(/\D/g, '');
  const utentes = db
    .prepare('SELECT card_id, name, phone, mobility_profile FROM utentes')
    .all()
    .filter((utente) => {
      if (!query) return true;
      return (
        utente.card_id.toLocaleLowerCase('pt-PT').includes(query) ||
        utente.name.toLocaleLowerCase('pt-PT').includes(query) ||
        utente.phone.includes(digits)
      );
    })
    .map((utente) => ({
      cardId: utente.card_id,
      name: utente.name,
      phone: utente.phone,
      mobilityNeeds: JSON.parse(utente.mobility_profile),
      mobilityProfile: mobilityProfileLabel(JSON.parse(utente.mobility_profile))
    }));
  return res.json({ utentes });
});

const utenteSchema = z.object({
  name: z.string().min(2),
  phone: z.string().min(9),
  mobilityNeeds: z.array(z.enum(MOBILITY_NEED_IDS)).min(1)
});

app.post('/utentes', (req, res) => {
  const parsed = utenteSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Dados de inscrição inválidos.',
      details: parsed.error.issues.map((issue) => issue.message)
    });
  }

  const usedCards = new Set(
    db.prepare('SELECT card_id FROM utentes').all().map((row) => row.card_id)
  );
  let nextNumber = 310;
  while (usedCards.has(`MC-${String(nextNumber).padStart(4, '0')}`)) nextNumber += 1;
  const cardId = `MC-${String(nextNumber).padStart(4, '0')}`;
  const needs = [...new Set(parsed.data.mobilityNeeds)];
  const phone = parsed.data.phone.replace(/\s/g, '');
  const createdAt = nowIso();

  db.prepare(
    'INSERT INTO utentes (card_id, name, phone, mobility_profile) VALUES (?, ?, ?, ?)'
  ).run(cardId, parsed.data.name.trim(), phone, JSON.stringify(needs));

  return res.status(201).json({
    cardId,
    name: parsed.data.name.trim(),
    phone,
    mobilityNeeds: needs,
    mobilityProfile: mobilityProfileLabel(needs),
    active: true,
    createdAt
  });
});

app.post('/pedidos', (req, res) => {
  const parsed = pedidoSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Dados do pedido inválidos.',
      details: parsed.error.issues.map((issue) => issue.message)
    });
  }

  const input = parsed.data;
  if (input.submissionId) {
    const existing = findSubmission(input.submissionId);
    if (existing) return res.status(200).json(existing);
  }

  const isCustom = input.destinationId === CUSTOM_DESTINATION_ID;
  const customName = input.customDestination?.trim() ?? '';
  const destination = isCustom
    ? { id: CUSTOM_DESTINATION_ID, name: customName }
    : DESTINATIONS.find((item) => item.id === input.destinationId);
  if (!destination || !destination.name) {
    return res.status(400).json({ error: 'A unidade de saúde selecionada não está no catálogo.' });
  }

  const recurrence = input.recorrenciaSemanal === true;
  const dates = recurrence
    ? Array.from({ length: 5 }, (_, index) => addDaysToDateTime(input.consultationAt, index * 7))
    : [input.consultationAt];
  if (dates.some((date) => !date)) {
    return res.status(400).json({ error: 'Data e hora da consulta inválidas.' });
  }

  const reference = nowIso();
  for (const date of dates) {
    const advance = validateAdvance(normalizeDateTime(date), reference);
    if (!advance.valid) return res.status(422).json({ error: advance.message });
  }

  const createdAt = nowIso();
  const count = db.prepare('SELECT COUNT(*) AS total FROM trip_requests').get().total;
  const requestIds = dates.map((_, index) => `PED-${104 + count + index}`);
  const submissionId = input.submissionId ?? randomUUID();
  const seriesId = recurrence ? `SER-${randomUUID().slice(0, 8)}` : null;
  const publicSupport = shouldFlagPublicSupport(
    destination.id,
    destination.name,
    input.publicSupportRequest
  );
  const validationLabel = [
    isCustom ? CUSTOM_DESTINATION_LABEL : null,
    publicSupport ? PUBLIC_SUPPORT_LABEL : null
  ]
    .filter(Boolean)
    .join(' · ') || null;
  const needs = [...new Set(input.mobilityNeeds)];
  const recipient = 'coordenacao@acompanhar.pt';

  try {
    db.exec('BEGIN');
    dates.forEach((date, index) => {
      const requestId = requestIds[index];
      const consultationAt = normalizeDateTime(date);
      const submissionForRow = index === 0 ? submissionId : `${submissionId}-${index}`;
      db.prepare(
        `INSERT INTO trip_requests (
          request_id, submission_id, user_id, requester_type, destination_id,
          destination, consultation_at, mobility_profile, status, created_at,
          series_id, custom_destination, validation_label, public_support_flag, planned_end
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        requestId,
        submissionForRow,
        input.userId,
        input.requesterType,
        destination.id,
        destination.name,
        consultationAt,
        JSON.stringify(needs),
        INITIAL_STATUS,
        createdAt,
        seriesId,
        isCustom ? 1 : 0,
        validationLabel,
        publicSupport ? 1 : 0,
        consultaFimPrevisto(consultationAt)
      );
      db.prepare(
        'INSERT INTO notifications (request_id, recipient, message, created_at) VALUES (?, ?, ?, ?)'
      ).run(requestId, recipient, `Novo pedido ${requestId} para ${destination.name} em ${consultationAt}.`, createdAt);
    });
    const findRequest = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?');
    for (const requestId of requestIds) {
      const row = findRequest.get(requestId);
      if (obterOpcoesComVoluntarios(needs, row).length === 0) {
        encaminharSemOpcao(row);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const firstRow = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(requestIds[0]);
  return res.status(201).json(buildSeriesResponse(firstRow));
});

app.patch('/pedidos/:id/dados', (req, res) => {
  const requestId = req.params.id;
  const findRequest = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?');
  const current = findRequest.get(requestId);

  if (!current) {
    return res.status(404).json({ error: 'Pedido não encontrado.' });
  }
  if (current.status !== INITIAL_STATUS) {
    return res.status(409).json({
      error: 'O pedido só pode ser corrigido enquanto está a escolher o meio.'
    });
  }

  const parsed = pedidoSchema.safeParse({
    ...req.body,
    userId: current.user_id,
    requesterType: current.requester_type
  });

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Dados do pedido inválidos.',
      details: parsed.error.issues.map((issue) => issue.message)
    });
  }

  const input = parsed.data;
  const isCustom = input.destinationId === CUSTOM_DESTINATION_ID;
  const destination = isCustom
    ? { id: CUSTOM_DESTINATION_ID, name: input.customDestination?.trim() ?? '' }
    : DESTINATIONS.find((item) => item.id === input.destinationId);

  if (!destination?.name) {
    return res.status(400).json({ error: 'A unidade de saúde selecionada não está no catálogo.' });
  }

  const consultationAt = normalizeDateTime(input.consultationAt);
  const dateChanged = Date.parse(consultationAt) !== Date.parse(current.consultation_at);

  if (dateChanged) {
    const advance = validateAdvance(consultationAt, nowIso());
    if (!advance.valid) return res.status(422).json({ error: advance.message });
  }

  const publicSupport = shouldFlagPublicSupport(
    destination.id,
    destination.name,
    input.publicSupportRequest
  );
  const validationLabel = [
    isCustom ? CUSTOM_DESTINATION_LABEL : null,
    publicSupport ? PUBLIC_SUPPORT_LABEL : null
  ].filter(Boolean).join(' · ') || null;
  const needs = [...new Set(input.mobilityNeeds)];

  const updated = db.prepare(
    `UPDATE trip_requests
     SET destination_id = ?, destination = ?, consultation_at = ?, mobility_profile = ?,
         custom_destination = ?, validation_label = ?, public_support_flag = ?, planned_end = ?
     WHERE request_id = ? AND status = ?`
  ).run(
    destination.id,
    destination.name,
    dateChanged ? consultationAt : current.consultation_at,
    JSON.stringify(needs),
    isCustom ? 1 : 0,
    validationLabel,
    publicSupport ? 1 : 0,
    dateChanged ? consultaFimPrevisto(consultationAt) : current.planned_end,
    requestId,
    INITIAL_STATUS
  );

  if (updated.changes === 0) {
    return res.status(409).json({ error: 'O estado do pedido mudou. Volte a consultar o pedido.' });
  }

  return res.json(buildSeriesResponse(findRequest.get(requestId)));
});

function confirmarTransporte(req, res, manual = false) {
  const parsed = z.object({
    optionId: z.string().min(1),
    foraDaCascata: z.boolean().optional(),
    justificacao: z.string().trim().max(500).optional()
  }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Seleção de transporte inválida.',
      details: parsed.error.issues.map((issue) => issue.message)
    });
  }

  const { foraDaCascata, justificacao } = parsed.data;
  const isPartnerVehicle = parsed.data.optionId === 'viatura-adaptada' ||
    parsed.data.optionId.startsWith('viatura-adaptada:');
  const partnerVehicleId = parsed.data.optionId.startsWith('viatura-adaptada:')
    ? parsed.data.optionId.slice('viatura-adaptada:'.length)
    : null;
  const transportOptionId = isPartnerVehicle ? 'viatura-adaptada' : parsed.data.optionId;

  if (foraDaCascata && (!manual || !isPartnerVehicle)) {
    return res.status(400).json({
      error: 'A atribuição direta está reservada à viatura adaptada no painel da coordenação.'
    });
  }

  if (foraDaCascata && !justificacao) {
    return res.status(400).json({ error: 'Indica a justificação da atribuição fora de cascata.' });
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(req.params.id);
    if (!row) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }

    if (buildTrips(row.request_id).length > 0) {
      if (manual) {
        const assignment = db.prepare(`
          SELECT transport_option_id, partner_vehicle_id FROM trips
          WHERE request_id = ? AND direction = 'OUTBOUND'
        `).get(row.request_id);

        if (assignment?.transport_option_id !== transportOptionId ||
            (partnerVehicleId && assignment?.partner_vehicle_id !== partnerVehicleId)) {
          db.exec('ROLLBACK');
          return res.status(409).json({ error: 'O pedido já tem outro meio atribuído.' });
        }
      }

      const confirmed = buildSeriesResponse(row);
      db.exec('COMMIT');
      return res.status(200).json(confirmed);
    }

    if (row.status !== INITIAL_STATUS && !(manual && row.status === SEM_OPCAO_STATUS)) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'O pedido já não está a escolher o meio.' });
    }

    const needs = JSON.parse(row.mobility_profile);
    const options = obterOpcoesComVoluntarios(needs, row, manual);
    const option = options.find((item) => item.id === parsed.data.optionId);

    if (!option) {
      const compatible = obterOpcoesCompativeis(needs, row, { ignorarDisponibilidadePontual: true })
        .some((item) => item.id === parsed.data.optionId);
      if (!manual && compatible && options.length === 0) {
        const referred = buildSeriesResponse(encaminharSemOpcao(row));
        db.exec('COMMIT');
        return res.status(409).json({
          error: SEM_OPCAO_MESSAGE,
          options: [],
          pedido: referred
        });
      }

      db.exec('ROLLBACK');

      if (!compatible) {
        return res.status(400).json({ error: 'Opção de transporte não compatível.' });
      }

      return res.status(409).json({
        error: manual && isPartnerVehicle
          ? 'Viatura indisponível: já alocada a outro pedido'
          : 'O meio selecionado ficou indisponível. Escolha outra opção.',
        options
      });
    }

    const parceiro = options.findIndex((item) =>
      item.id === 'viatura-adaptada' || item.id.startsWith('viatura-adaptada:')
    );
    if (manual && isPartnerVehicle && parceiro > 0 && !foraDaCascata) {
      db.exec('ROLLBACK');
      return res.status(400).json({
        error: 'Há um meio de nível 1 disponível. Justifica a atribuição direta fora de cascata.'
      });
    }

    if (manual && option.id === 'operador-profissional' && options[0].id !== option.id) {
      db.exec('ROLLBACK');
      return res.status(400).json({
        error: 'Ainda há um meio de nível superior disponível na cascata.'
      });
    }

    const createdAt = nowIso();
    const count = db.prepare('SELECT COUNT(*) AS total FROM trips').get().total;
    const pickup = new Date(normalizeDateTime(row.consultation_at));
    pickup.setUTCMinutes(pickup.getUTCMinutes() - 45);
    const pickupAt = pickup.toISOString().slice(0, 16);
    const outboundId = `VG-${201 + count}`;
    const returnId = `VG-${202 + count}`;

    db.prepare('UPDATE trip_requests SET status = ? WHERE request_id = ?').run(
      CONFIRMED_STATUS,
      row.request_id
    );
    const insertTrip = db.prepare(
      `INSERT INTO trips (
        trip_id, request_id, direction, transport_option_id, partner_vehicle_id,
        status, pickup_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertTrip.run(outboundId, row.request_id, 'OUTBOUND', transportOptionId, partnerVehicleId, 'AGENDADA', pickupAt, createdAt);
    insertTrip.run(returnId, row.request_id, 'RETURN', transportOptionId, partnerVehicleId, 'ESTAFETA_FLEXIVEL', null, createdAt);

    const insertNotification = db.prepare(
      'INSERT INTO notifications (request_id, recipient, message, created_at) VALUES (?, ?, ?, ?)'
    );
    insertNotification.run(
      row.request_id,
      isPartnerVehicle
        ? 'parceiro@acompanhar.pt'
        : manual && option.id === 'operador-profissional'
          ? 'operador@acompanhar.pt'
          : 'voluntario@acompanhar.pt',
      `Viagem ${outboundId} atribuída a ${option.label} para ${row.destination}.`,
      createdAt
    );
    insertNotification.run(
      row.request_id,
      'coordenacao@acompanhar.pt',
      `Pedido ${row.request_id} confirmado com ${option.label}; viagens ${outboundId} e ${returnId} criadas.`,
      createdAt
    );
    if (manual) {
      const destinatario = row.requester_type === 'familiar-cuidador'
        ? 'familia@acompanhar.pt'
        : 'utente@acompanhar.pt';

      insertNotification.run(
        row.request_id,
        destinatario,
        `Pedido ${row.request_id} confirmado pela coordenação com ${option.label}.`,
        createdAt
      );
    }
    if (foraDaCascata) {
      db.prepare(`
        INSERT INTO audit_log (
          request_id, card_id, actor, action, justification, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        row.request_id,
        row.user_id,
        req.coordinationSession.username,
        'ATRIBUICAO_FORA_DA_CASCATA',
        justificacao,
        createdAt
      );
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const updated = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(req.params.id);
  return res.status(201).json(buildSeriesResponse(updated));
}

app.post('/pedidos/:id/selecao', (req, res) => confirmarTransporte(req, res));

app.get('/coordenacao/pedidos/:id/opcoes', (req, res) => {
  const row = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Pedido não encontrado.' });

  const pendente = row.status === INITIAL_STATUS || row.status === SEM_OPCAO_STATUS;
  const options = pendente
    ? obterOpcoesComVoluntarios(JSON.parse(row.mobility_profile), row, true)
    : [];

  return res.json({ requestId: row.request_id, options });
});

app.post('/coordenacao/pedidos/:id/atribuicao', (req, res) =>
  confirmarTransporte(req, res, true)
);

app.get('/pedidos/:id/opcoes', (req, res) => {
  const findRequest = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?');
  let row = findRequest.get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Pedido não encontrado.' });

  let pedido = rowToPedido(row);
  if (row.status === INITIAL_STATUS && pedido.options.length === 0) {
    db.exec('BEGIN IMMEDIATE');
    try {
      row = findRequest.get(req.params.id);
      if (row.status === INITIAL_STATUS && rowToPedido(row).options.length === 0) {
        row = encaminharSemOpcao(row);
      }
      pedido = rowToPedido(row);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  return res.json({
    requestId: pedido.requestId,
    options: pedido.options,
    status: pedido.status,
    referralMessage: row.status === SEM_OPCAO_STATUS ? SEM_OPCAO_MESSAGE : null
  });
});

function listarPedidosSemOpcao() {
  return db.prepare(`
    SELECT p.*
    FROM trip_requests p
    JOIN notifications n ON n.request_id = p.request_id AND n.message = ?
    WHERE p.status = ?
    ORDER BY n.rowid DESC
  `).all(SEM_OPCAO_MESSAGE, SEM_OPCAO_STATUS);
}

app.get('/coordenacao/fila/sem-opcao', (_req, res) => {
  return res.json({ requests: listarPedidosSemOpcao().map(rowToPedido) });
});

const concelhoPorDestino = new Map([
  ['hospital-infante-d-pedro', 'Aveiro'],
  ['centro-saude-ilhavo', 'Ílhavo'],
  ['hospital-sao-joao', 'Porto']
]);

function destinatarioDoMeio(optionId) {
  if (optionId === 'viatura-adaptada') return 'parceiro@acompanhar.pt';
  if (optionId === 'operador-profissional') return 'operador@acompanhar.pt';
  return 'voluntario@acompanhar.pt';
}

function obterReafetacaoPendente(alertId) {
  return db.prepare(`
    SELECT p.*, a.alert_id, a.trip_id
    FROM trip_reassignments a JOIN trips t ON t.trip_id = a.trip_id
    JOIN trip_requests p ON p.request_id = t.request_id
    WHERE a.alert_id = ? AND a.resolved_at IS NULL AND t.partner_vehicle_id = a.vehicle_id
      AND t.status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
  `).get(alertId);
}

app.get('/coordenacao/reafetacoes', (_req, res) => {
  const alerts = db.prepare(`
    SELECT a.alert_id AS alertId, a.trip_id AS tripId, t.request_id AS requestId,
      t.direction, v.registration, a.reason, p.destination,
      COALESCE(t.pickup_at, p.planned_end) AS serviceAt
    FROM trip_reassignments a JOIN trips t ON t.trip_id = a.trip_id
    JOIN trip_requests p ON p.request_id = t.request_id
    JOIN partner_vehicles v ON v.vehicle_id = a.vehicle_id
    WHERE a.resolved_at IS NULL AND t.partner_vehicle_id = a.vehicle_id
      AND t.status IN ('AGENDADA', 'ESTAFETA_FLEXIVEL', 'EM_ROTA')
    ORDER BY serviceAt, a.alert_id
  `).all();
  return res.json({ alerts });
});

app.get('/coordenacao/reafetacoes/:id/opcoes', (req, res) => {
  const row = obterReafetacaoPendente(req.params.id);
  if (!row) return res.status(404).json({ error: 'Alerta de reafetação indisponível.' });

  return res.json({
    options: obterOpcoesComVoluntarios(JSON.parse(row.mobility_profile), row, false, true)
  });
});

app.post('/coordenacao/reafetacoes/:id', (req, res) => {
  const result = z.object({
    optionId: z.string().min(1),
    justification: z.string().trim().max(500).optional()
  }).safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: 'Seleção de transporte inválida.' });

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = obterReafetacaoPendente(req.params.id);
    if (!row) {
      db.exec('ROLLBACK');
      return res.status(404).json({ error: 'Alerta de reafetação indisponível.' });
    }

    const options = obterOpcoesComVoluntarios(JSON.parse(row.mobility_profile), row, false, true);
    const option = options.find((item) => item.id === result.data.optionId);
    if (!option) {
      db.exec('ROLLBACK');
      return res.status(409).json({ error: 'O meio selecionado ficou indisponível.', options });
    }

    const prefix = 'viatura-adaptada:';
    const partnerId = option.id.startsWith(prefix) ? option.id.slice(prefix.length) : null;
    const transportId = partnerId ? 'viatura-adaptada' : option.id;
    const firstPartner = options.findIndex((item) =>
      item.id === 'viatura-adaptada' || item.id.startsWith(prefix)
    );
    const operadorBloqueado = transportId === 'operador-profissional' && options[0].id !== option.id;
    const faltaMotivo = transportId === 'viatura-adaptada' && firstPartner > 0 && !result.data.justification;
    if (operadorBloqueado || faltaMotivo) {
      db.exec('ROLLBACK');
      return res.status(400).json({ error: 'Respeita a prioridade ou justifica a escolha direta da viatura.' });
    }

    const now = nowIso();
    const actor = req.coordinationSession.username;
    db.prepare(`
      UPDATE trips SET transport_option_id = ?, partner_vehicle_id = ? WHERE trip_id = ?
    `).run(transportId, partnerId, row.trip_id);
    db.prepare(`
      UPDATE trip_reassignments SET resolved_at = ?, resolved_by = ? WHERE alert_id = ?
    `).run(now, actor, row.alert_id);

    const notify = db.prepare(`
      INSERT INTO notifications (request_id, recipient, message, created_at)
      VALUES (?, ?, ?, ?)
    `);
    const message = `Viagem ${row.trip_id} reafectada a ${option.label} após avaria.`;
    const recipient = row.requester_type === 'familiar-cuidador' ? 'familia@acompanhar.pt' : 'utente@acompanhar.pt';
    notify.run(row.request_id, destinatarioDoMeio(transportId), message, now);
    notify.run(row.request_id, recipient, message, now);

    db.prepare(`
      INSERT INTO audit_log (request_id, card_id, actor, action, justification, created_at)
      VALUES (?, ?, ?, 'REAFETACAO_POR_AVARIA', ?, ?)
    `).run(row.request_id, row.user_id, actor, result.data.justification ?? '', now);

    db.exec('COMMIT');
    return res.json({ tripId: row.trip_id });
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
});

app.get('/coordenacao/pedidos', (_req, res) => {
  const prioritarios = listarPedidosSemOpcao();
  const restantes = db.prepare(`
    SELECT *
    FROM trip_requests
    WHERE status <> ?
    ORDER BY status, consultation_at, request_id
  `).all(SEM_OPCAO_STATUS);

  const requests = [...prioritarios, ...restantes].map((row) => ({
    requestId: row.request_id,
    destination: row.destination,
    municipality: concelhoPorDestino.get(row.destination_id) ?? null,
    status: statusLabel(row.status),
    consultationAt: row.consultation_at,
    mobilityProfile: mobilityProfileLabel(JSON.parse(row.mobility_profile))
  }));

  return res.json({ requests, withoutOptionCount: prioritarios.length });
});

app.get('/pedidos/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?')
    .get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Pedido não encontrado.' });
  return res.json(buildSeriesResponse(row));
});

app.post('/viagens/:id/concluir', (req, res) => {
  const trip = db.prepare('SELECT * FROM trips WHERE trip_id = ?').get(req.params.id);
  if (!trip) return res.status(404).json({ error: 'Viagem não encontrada.' });
  if (trip.direction !== 'OUTBOUND') {
    return res.status(400).json({ error: 'Apenas viagens de ida podem ser concluídas.' });
  }
  db.prepare("UPDATE trips SET status = 'CONCLUIDA' WHERE trip_id = ?").run(trip.trip_id);
  return res.json(findPedido(trip.request_id));
});

app.post('/regressos/processar', (_req, res) => {
  if (!isTestEnvironment()) {
    return res.status(404).json({ error: 'Recurso não encontrado.' });
  }
  return res.json(processarRegressos());
});

app.get('/sms', (_req, res) => {
  if (!isTestEnvironment()) {
    return res.status(404).json({ error: 'Recurso não encontrado.' });
  }
  const messages = db
    .prepare(
      'SELECT request_id, recipient, message, sent_at FROM sms_messages ORDER BY sms_id'
    )
    .all()
    .map((item) => ({
      requestId: item.request_id,
      recipient: item.recipient,
      message: item.message,
      sentAt: item.sent_at
    }));
  return res.json({ messages });
});

app.post('/test/clock', (req, res) => {
  if (!isTestEnvironment()) {
    return res.status(404).json({ error: 'Recurso não encontrado.' });
  }
  const parsed = z.object({ now: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Relógio inválido.' });
  const date = new Date(parsed.data.now);
  if (Number.isNaN(date.getTime())) return res.status(400).json({ error: 'Relógio inválido.' });
  clockOverride = date.toISOString();
  return res.json({ now: clockOverride });
});

const telefoneSchema = z.object({
  cardId: z.string().min(1),
  destinationId: z.string().min(1),
  consultationAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  optionId: z.string().min(1),
  publicSupportRequest: z.boolean().optional(),
  acuteMedicalEmergency: z.boolean().optional(),
  urgencyException: z
    .object({
      authorized: z.literal(true),
      justification: z.string().min(10),
      technician: z.string().min(2).optional()
    })
    .optional()
});

app.post('/pedidos/telefonicos', (req, res) => {
  const parsed = telefoneSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      error: 'Dados do pedido telefónico inválidos.',
      details: parsed.error.issues.map((issue) => issue.message)
    });
  }

  const input = parsed.data;
  if (input.acuteMedicalEmergency === true) {
    return res.status(422).json({ error: EMERGENCY_112_MESSAGE, emergency: true });
  }

  const utente = db
    .prepare('SELECT * FROM utentes WHERE card_id = ?')
    .get(input.cardId);
  if (!utente) return res.status(404).json({ error: 'Utente não encontrado.' });

  const destination = DESTINATIONS.find((item) => item.id === input.destinationId);
  if (!destination) {
    return res.status(400).json({ error: 'A unidade de saúde selecionada não está no catálogo.' });
  }

  const consultationAt = normalizeDateTime(input.consultationAt);
  const advance = validateAdvance(consultationAt, nowIso());
  const urgencyException = input.urgencyException;
  if (!advance.valid && !urgencyException?.authorized) {
    return res.status(422).json({ error: advance.message });
  }

  const needs = JSON.parse(utente.mobility_profile);
  const option = getCompatibleOptions(needs).find((item) => item.id === input.optionId);
  if (!option) return res.status(400).json({ error: 'Opção de transporte não compatível.' });

  const publicSupport = shouldFlagPublicSupport(
    destination.id,
    destination.name,
    input.publicSupportRequest
  );
  const validationLabel = [
    publicSupport ? PUBLIC_SUPPORT_LABEL : null,
    urgencyException ? 'Exceção urgente autorizada pela coordenação' : 'Registo telefónico'
  ]
    .filter(Boolean)
    .join(' · ');
  const createdAt = nowIso();
  const count = db.prepare('SELECT COUNT(*) AS total FROM trip_requests').get().total;
  const requestId = `PED-${104 + count}`;
  const outboundId = `VG-${201 + count * 2}`;
  const returnId = `VG-${202 + count * 2}`;
  const pickup = new Date(consultationAt);
  pickup.setUTCMinutes(pickup.getUTCMinutes() - 45);
  const pickupAt = pickup.toISOString().slice(0, 16);
  const dataHora = `${input.consultationAt.slice(8, 10)}/${input.consultationAt.slice(5, 7)}/${input.consultationAt.slice(0, 4)} às ${input.consultationAt.slice(11, 16)}`;
  const meetingPoint = `Entrada principal de ${destination.name}`;
  const smsMessage = `MobiCare: pedido confirmado para ${dataHora} em ${destination.name}. ${meetingPoint}. Recolha às ${pickupAt.slice(11, 16)}.`;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO trip_requests (
        request_id, submission_id, user_id, requester_type, destination_id,
        destination, consultation_at, mobility_profile, status, created_at,
        series_id, custom_destination, validation_label, public_support_flag, planned_end
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      requestId,
      randomUUID(),
      utente.card_id,
      'tecnico-ipss',
      destination.id,
      destination.name,
      consultationAt,
      utente.mobility_profile,
      CONFIRMED_STATUS,
      createdAt,
      null,
      0,
      validationLabel,
      publicSupport ? 1 : 0,
      consultaFimPrevisto(consultationAt)
    );

    const insertTrip = db.prepare(
      `INSERT INTO trips (
        trip_id, request_id, direction, transport_option_id, status, pickup_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertTrip.run(outboundId, requestId, 'OUTBOUND', option.id, 'AGENDADA', pickupAt, createdAt);
    insertTrip.run(returnId, requestId, 'RETURN', option.id, 'ESTAFETA_FLEXIVEL', null, createdAt);

    const insertNotification = db.prepare(
      'INSERT INTO notifications (request_id, recipient, message, created_at) VALUES (?, ?, ?, ?)'
    );
    insertNotification.run(
      requestId,
      'coordenacao@acompanhar.pt',
      `Pedido telefónico ${requestId} registado para ${utente.name} (${utente.card_id}) com ${option.label}.`,
      createdAt
    );
    insertNotification.run(
      requestId,
      `${utente.phone}@sms`,
      smsMessage,
      createdAt
    );
    enviarSms(requestId, utente.phone, smsMessage, createdAt);
    if (urgencyException) {
      db.prepare(
        `INSERT INTO audit_log (
          request_id, card_id, actor, action, justification, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        requestId,
        utente.card_id,
        urgencyException.technician?.trim() || 'Técnico da IPSS',
        'EXCECAO_BR_01',
        urgencyException.justification.trim(),
        createdAt
      );
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const created = db.prepare('SELECT * FROM trip_requests WHERE request_id = ?').get(requestId);
  return res.status(201).json(buildSeriesResponse(created));
});

app.use('/pedidos', (_req, res) => res.status(404).json({ error: 'Pedido não encontrado.' }));

app.use(express.static(join(root, 'dist')));
app.get(/.*/, (_req, res) => res.sendFile(join(root, 'dist', 'index.html')));

const returnTimer = setInterval(() => processarRegressos(), 1000);
returnTimer.unref();

app.listen(port, '127.0.0.1', () => {
  console.log(`MobiCare API e interface em http://127.0.0.1:${port}`);
});
