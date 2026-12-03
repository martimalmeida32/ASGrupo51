import { useState } from 'react';
import type { FormEvent } from 'react';
import { criarCandidatura } from './api';
import type {
  VolunteerApplicationInput,
  VolunteerApplicationResponse
} from './api';

export default function VolunteerApplication() {
  const [result, setResult] =
    useState<VolunteerApplicationResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError('');
    setResult(null);
    setLoading(true);

    const form = new FormData(event.currentTarget);

    try {
      const documents: VolunteerApplicationInput['documents'] = [];

      const types = [
        'carta-conducao',
        'seguro',
        'termo-adesao'
      ] as const;

      for (const type of types) {
        const file = form.get(type);

        if (file instanceof File && file.size > 0) {
          if (file.size > 1500000) {
            throw new Error('Cada documento pode ter até 1,5 MB.');
          }

          const content = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => {
              resolve(String(reader.result).split(',')[1] ?? '');
            };

            reader.onerror = reject;
            reader.readAsDataURL(file);
          });

          documents.push({
            type,
            name: file.name,
            content
          });
        }
      }

      const response = await criarCandidatura({
        name: String(form.get('name')),
        cc: String(form.get('cc')),
        nif: String(form.get('nif')),
        email: String(form.get('email')),
        phone: String(form.get('phone')),
        municipality: String(form.get('municipality')),
        availability: String(form.get('availability')),
        serviceAreas: String(form.get('serviceAreas')),
        vehicleDetails: String(form.get('vehicleDetails')),
        criminalRecordDeclaration:
          form.get('declaration') === 'on',
        documents
      });

      setResult(response);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao submeter candidatura.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <section>
      <h2>Candidatura a voluntário</h2>

      <form onSubmit={submit} className="card volunteer-form">
        <fieldset>
          <legend>Dados pessoais</legend>

          <label>Nome completo
            <input name="name" required />
          </label>

          <label>Cartão de cidadão
            <input name="cc" pattern="[0-9]{8}" required />
          </label>

          <label>NIF
            <input name="nif" pattern="[0-9]{9}" required />
          </label>

          <label>E-mail
            <input name="email" type="email" required />
          </label>

          <label>Telemóvel
            <input name="phone" type="tel" required />
          </label>

          <label>Concelho de residência
            <input name="municipality" required />
          </label>
        </fieldset>

        <fieldset>
          <legend>Disponibilidade</legend>

          <label>Disponibilidade horária
            <input name="availability" required />
          </label>

          <label>Concelhos de atuação
            <input name="serviceAreas" required />
          </label>

          <label>Características da viatura
            <input name="vehicleDetails" required />
          </label>
        </fieldset>

        <fieldset>
          <legend>Documentação</legend>

          <label>Carta de condução
            <input name="carta-conducao"
              type="file" accept=".pdf,.jpg,.jpeg,.png" required />
          </label>

          <label>Seguro automóvel
            <input name="seguro"
              type="file" accept=".pdf,.jpg,.jpeg,.png" />
          </label>

          <label>Termo de adesão
            <input name="termo-adesao"
              type="file" accept=".pdf,.jpg,.jpeg,.png" />
          </label>

          <label>
            <input name="declaration"
              type="checkbox" required />
            Declaro ausência de antecedentes impeditivos.
          </label>
        </fieldset>

        {error && <p role="alert">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading
            ? 'A submeter...'
            : 'Submeter Candidatura'}
        </button>
      </form>

      {result && (
        <section>
          <h3>Candidatura registada</h3>

          <p>Referência: #{result.applicationId}</p>
          <p>Estado: {result.status}</p>
          <p>{result.confirmation}</p>
          <p>{result.coordination}</p>
        </section>
      )}
    </section>
  );
}