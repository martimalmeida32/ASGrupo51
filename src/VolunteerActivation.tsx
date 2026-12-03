import { useState } from 'react';
import QRCode from 'qrcode';
import {
  aprovarDocumento,
  registarFormacao,
  ativarVoluntario
} from './api';

export default function VolunteerActivation() {
  const [id, setId] = useState('');
  const [interview, setInterview] = useState(false);
  const [training, setTraining] = useState(false);
  const [hours, setHours] = useState(4);
  const [date, setDate] = useState('');
  const [trip, setTrip] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [qr, setQr] = useState('');
  const [volunteerId, setVolunteerId] = useState('');

  async function approve(
    type: 'carta-conducao' | 'termo-adesao' | 'registo-criminal'
  ) {
    setError('');
    setMessage('');

    try {
      if (!id || !reviewed) {
        throw new Error('Confirme a revisão do documento.');
      }

      await aprovarDocumento(id, type);
      setMessage('Documento aprovado.');
      setReviewed(false);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function saveTraining() {
    setError('');
    setMessage('');

    try {
      const result = await registarFormacao(id, {
        interviewApproved: interview,
        trainingCompleted: training,
        trainingHours: hours,
        trainingDate: date,
        supervisedTripCompleted: trip
      });

      setMessage(result.message);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function activate() {
    setError('');
    setMessage('');
    setQr('');
    setVolunteerId('');

    try {
      const result = await ativarVoluntario(id);

      const image = await QRCode.toDataURL(result.credential);

      setVolunteerId(result.volunteerId);
      setQr(image);
      setMessage('Voluntário ativado com sucesso.');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section>
      <h2>Formação e ativação de voluntários</h2>

      <div className="card volunteer-form">

        <label>
          Referência da candidatura
          <input
            value={id}
            placeholder="CAND-052"
            onChange={e => setId(e.target.value)}
          />
        </label>

        <fieldset>
          <legend>Aprovação documental</legend>

          <label>
            <input
              type="checkbox"
              checked={reviewed}
              onChange={e => setReviewed(e.target.checked)}
            />
            Confirmo que revi o documento.
          </label>

          <button type="submit"
            onClick={() => approve('carta-conducao')}>
            Aprovar carta de condução
          </button>

          <br /><br />

          <button type="submit"
            onClick={() => approve('termo-adesao')}>
            Aprovar termo de adesão
          </button>

          <br /><br />

          <button type="submit"
            onClick={() => approve('registo-criminal')}>
            Aprovar registo criminal
          </button>
        </fieldset>

        <fieldset>
          <legend>Entrevista e formação</legend>

          <label>
            <input
              type="checkbox"
              checked={interview}
              onChange={e => setInterview(e.target.checked)}
            />
            Entrevista aprovada
          </label>

          <label>
            <input
              type="checkbox"
              checked={training}
              onChange={e => setTraining(e.target.checked)}
            />
            Formação concluída
          </label>

          <label>
            Horas de formação
            <input
              type="number"
              min="0"
              value={hours}
              onChange={e => setHours(Number(e.target.value))}
            />
          </label>

          <label>
            Data da formação
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
            />
          </label>

          <label>
            <input
              type="checkbox"
              checked={trip}
              onChange={e => setTrip(e.target.checked)}
            />
            Primeira viagem tutelada concluída
          </label>

          <button type="submit" onClick={saveTraining}>
            Registar Formação
          </button>
        </fieldset>

        <button type="submit" onClick={activate}>
          Ativar Voluntário
        </button>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

        {qr && (
          <section className="card">
            <h3>Credencial digital</h3>
            <p>Referência: #{volunteerId}</p>
            <p>Estado: Ativo</p>

            <img
              src={qr}
              alt="QR Code da credencial digital"
              width={180}
            />
          </section>
        )}
      </div>
    </section>
  );
}