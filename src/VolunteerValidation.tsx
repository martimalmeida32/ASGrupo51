import { useState } from 'react';
import { submeterRegistoCriminal, validarSeguro } from './api';

export default function VolunteerValidation() {
  const [id, setId] = useState('');
  const [issuedAt, setIssuedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function submitCriminalRecord() {
    setError('');
    setMessage('');

    try {
      if (!id || !file || !issuedAt) {
        throw new Error('Preencha todos os campos.');
      }

      if (file.size > 1500000) {
        throw new Error('O documento pode ter até 1,5 MB.');
      }

      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => {
          resolve(String(reader.result).split(',')[1] ?? '');
        };

        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const result = await submeterRegistoCriminal(
        id,
        issuedAt,
        file.name,
        content
      );

      setMessage(result.message);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function reviewInsurance() {
    setError('');
    setMessage('');

    try {
      if (!id || !expiresAt) {
        throw new Error('Preencha todos os campos.');
      }

      const result = await validarSeguro(id, expiresAt);

      setMessage(
        [
          result.documentStatus,
          result.applicationStatus,
          result.reason,
          result.message
        ].filter(Boolean).join(' — ')
      );
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section>
      <h2>Validação documental</h2>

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
          <legend>Registo criminal</legend>

          <label>
            Data de emissão
            <input
              type="date"
              value={issuedAt}
              onChange={e => setIssuedAt(e.target.value)}
            />
          </label>

          <label>
            Certificado de registo criminal
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={e => setFile(e.target.files?.[0] ?? null)}
            />
          </label>

          <button type="submit" onClick={submitCriminalRecord}>
            Submeter Documento
          </button>
        </fieldset>

        <fieldset>
          <legend>Seguro automóvel</legend>

          <label>
            Data de validade do seguro
            <input
              type="date"
              value={expiresAt}
              onChange={e => setExpiresAt(e.target.value)}
            />
          </label>

          <button type="submit" onClick={reviewInsurance}>
            Validar Seguro
          </button>
        </fieldset>

        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}

      </div>
    </section>
  );
}