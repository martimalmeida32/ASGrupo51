import { useState } from 'react';
import type { FormEvent } from 'react';

export type BloqueioViatura = {
  blockId: number;
  startsAt: string;
  endsAt: string;
  reason: string;
};

type Props = {
  vehicleId: string;
  inoperacional: boolean;
  blocks: BloqueioViatura[];
  atualizar: () => Promise<void>;
};

export default function IndisponibilidadeViatura({ vehicleId, inoperacional, blocks, atualizar }: Props) {
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function guardar(event: FormEvent<HTMLFormElement>, rota: 'bloqueios' | 'avaria') {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setOcupado(true);
    setErro('');
    setMensagem('');

    try {
      const response = await fetch(`/parceiro/viaturas/${encodeURIComponent(vehicleId)}/${rota}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Não foi possível guardar a indisponibilidade.');

      form.reset();
      await atualizar();
      setMensagem(rota === 'bloqueios' ? 'Bloqueio registado.' : 'Avaria registada.');
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : 'Não foi possível guardar a indisponibilidade.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="card">
      <h2>Indisponibilidade da viatura</h2>
      {erro && <p role="alert">{erro}</p>}
      {mensagem && <p role="status">{mensagem}</p>}
      <form onSubmit={(event) => void guardar(event, 'bloqueios')}>
        <fieldset disabled={ocupado}>
          <legend>Bloqueio programado</legend>
          <label>Início do bloqueio <input name="startsAt" type="datetime-local" required /></label>
          <label>Fim do bloqueio <input name="endsAt" type="datetime-local" required /></label>
          <label>Motivo do bloqueio <input name="reason" maxLength={500} required /></label>
          <button type="submit">Guardar bloqueio</button>
        </fieldset>
      </form>
      {blocks.length > 0 && (
        <ul aria-label="Bloqueios programados">
          {blocks.map((block) => (
            <li key={block.blockId}>
              {block.startsAt.slice(0, 16).replace('T', ' ')} – {block.endsAt.slice(0, 16).replace('T', ' ')} · {block.reason}
            </li>
          ))}
        </ul>
      )}
      {!inoperacional && (
        <form onSubmit={(event) => void guardar(event, 'avaria')}>
          <fieldset disabled={ocupado}>
            <legend>Registo de avaria</legend>
            <label>Motivo da avaria <input name="reason" maxLength={500} required /></label>
            <button type="submit">Marcar como inoperacional</button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
