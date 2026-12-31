import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { CircularState, Donation, Reservation } from '../../types/circular';
import { findMatches } from '../../lib/donations/matching';
import { cancelReservation, confirmPickup, reserve } from '../../lib/donations/reservations';
import { categories, conditions, distanceLabel, field, places, primary, secondary } from './catalog';

export type DialogAction =
  | { kind: 'donation' | 'demand' }
  | { kind: 'reserve' | 'cancel' | 'collect', donationId: string, demandId?: string };

interface DialogProps {
  action: DialogAction;
  state: CircularState;
  onClose: () => void;
  onSave: (next: CircularState) => void;
}

const labels = {
  donation: 'Cadastrar doação',
  demand: 'Cadastrar demanda',
  reserve: 'Reservar doação',
  cancel: 'Cancelar reserva',
  collect: 'Confirmar retirada',
};

function Neighborhood({ label }: { label: string }) {
  return (
    <label>{label}
      <select className={field} name="place" required defaultValue="">
        <option value="" disabled>Selecione um bairro</option>
        {places.map(place => <option key={place.neighborhood}>{place.neighborhood}</option>)}
      </select>
    </label>
  );
}

function RegistrationFields({ offer }: { offer: boolean }) {
  return (
    <>
      <p className="text-slate-600 font-normal">Use apenas dados fictícios. Não inclua nomes reais, contatos ou endereços.</p>
      <label>{offer ? 'Título do objeto' : 'Objeto necessário'}
        <input className={field} name="title" required pattern=".*\S.*" maxLength={80}
          placeholder={offer ? 'Ex. Mesa dobrável' : 'Ex. Mesa para biblioteca'} />
      </label>
      {offer && <label>Descrição
        <textarea className={field} name="description" rows={3} required maxLength={600} />
      </label>}
      <label>Categoria
        <select className={field} name="category" required defaultValue="">
          <option value="" disabled>Selecione uma categoria</option>
          {Object.entries(categories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      {offer ? (
        <>
          <label>Estado de conservação
            <select className={field} name="condition">
              {Object.entries(conditions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>Volume estimado (m³)
            <input className={field} name="volume" type="number" inputMode="decimal" min="0.001" step="0.001" required />
          </label>
        </>
      ) : (
        <label className="flex gap-2 items-center">
          <input name="repair" type="checkbox" className="size-4 accent-mangrove-700" />
          Aceito objetos que precisam de reparos
        </label>
      )}
      <Neighborhood label={offer ? 'Bairro de retirada' : 'Bairro de destino'} />
    </>
  );
}

function ReservationFields({ state, donation, initialId }: {
  state: CircularState, donation: Donation, initialId?: string,
}) {
  const matches = findMatches({ donations: [donation], demands: state.demands });
  const [demandId, setDemandId] = useState(initialId ?? '');
  const selected = matches.find(match => match.demand.id === demandId);
  return (
    <>
      <div className="space-y-1 font-normal text-slate-600">
        <p className="whitespace-pre-wrap text-river-900">{donation.description}</p>
        <p>{categories[donation.category]} · {conditions[donation.condition]}</p>
        <p>{donation.pickup.neighborhood} · {donation.volumeM3.toLocaleString('pt-BR')} m³</p>
      </div>
      <label>Vincular a uma demanda
        <select className={field} name="demandId" value={demandId} onChange={event => setDemandId(event.target.value)}>
          <option value="">Sem demanda cadastrada</option>
          {matches.map(({ demand, distanceKm }) => (
            <option key={demand.id} value={demand.id}>
              {demand.title} · {demand.destination.neighborhood} · {distanceLabel(distanceKm)}
            </option>
          ))}
          {demandId && !selected && <option value={demandId}>Demanda indisponível</option>}
        </select>
      </label>
      {!demandId && (
        <>
          <label>Destinatário fictício
            <input className={field} name="recipient" placeholder="Ex. Grupo A" required maxLength={60} />
          </label>
          <Neighborhood label="Bairro de destino" />
        </>
      )}
      <fieldset className="space-y-2">
        <legend className="mb-2">Forma de retirada</legend>
        <label className="flex items-center gap-2">
          <input type="radio" name="method" value="self" defaultChecked /> Retirada por conta própria
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" name="method" value="transport" /> Transporte
        </label>
        <p className="font-normal text-slate-600">O transporte é uma simulação, sem contratação de frete.</p>
      </fieldset>
    </>
  );
}

export function DonationDialog({ action, state, onClose, onSave }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const donation = 'donationId' in action
    ? state.donations.find(item => item.id === action.donationId) : undefined;

  useEffect(() => {
    const element = ref.current!;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? '').trim();
    const place = places.find(item => item.neighborhood === read('place'));
    try {
      if (action.kind === 'collect') return onSave(confirmPickup(state, action.donationId));
      if (action.kind === 'cancel') return onSave(cancelReservation(state, action.donationId));
      if (action.kind === 'reserve') {
        const pickupMethod = read('method') as Reservation['pickupMethod'];
        const demandId = read('demandId');
        if (demandId) return onSave(reserve(state, action.donationId, { demandId, pickupMethod }));
        if (!place) throw new Error('Selecione o bairro de destino.');
        return onSave(reserve(state, action.donationId, {
          pickupMethod, recipientLabel: read('recipient'), destination: place,
        }));
      }

      const title = read('title');
      const category = read('category') as Donation['category'];
      if (!title || !place) throw new Error('Informe o objeto e o bairro.');
      const id = crypto.randomUUID();
      if (action.kind === 'demand') {
        return onSave({ ...state, demands: [{
          id, title, category, acceptsRepair: data.has('repair'), destination: place, status: 'open',
        }, ...state.demands] });
      }

      const description = read('description');
      const volumeM3 = Number(read('volume'));
      if (!description) throw new Error('Informe uma descrição para o objeto.');
      if (!Number.isFinite(volumeM3) || volumeM3 <= 0) throw new Error('Informe um volume positivo.');
      onSave({ ...state, donations: [{
        id, title, category, description, volumeM3, pickup: place,
        condition: read('condition') as Donation['condition'], status: 'available',
      }, ...state.donations] });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível concluir a operação.');
    }
  }

  return (
    <dialog ref={ref} aria-labelledby="donation-dialog-title" onCancel={onClose}
      className="m-auto w-[min(30rem,92vw)] max-h-[90dvh] rounded-2xl p-5 text-river-900 backdrop:bg-river-950/50">
      <div className="mb-4 flex items-start justify-between gap-2">
        <h3 id="donation-dialog-title" className="text-xl font-bold wrap-anywhere">
          {donation?.title ?? labels[action.kind]}
        </h3>
        <button type="button" aria-label="Fechar" className="p-1" onClick={onClose}><X size={20} /></button>
      </div>
      <form className="flex flex-col gap-4 text-sm font-semibold wrap-anywhere" onSubmit={submit}>
        {(action.kind === 'donation' || action.kind === 'demand') && <RegistrationFields offer={action.kind === 'donation'} />}
        {action.kind === 'reserve' && donation && (
          <ReservationFields state={state} donation={donation} initialId={action.demandId} />
        )}
        {action.kind === 'collect' && <p>O objeto já foi retirado? A retirada encerra a reserva e não pode ser desfeita.</p>}
        {action.kind === 'cancel' && <p>O objeto ficará disponível novamente e a demanda vinculada, se houver, será reaberta.</p>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button className={secondary} type="button" onClick={onClose}>Voltar</button>
          <button className={primary} type="submit">{labels[action.kind]}</button>
        </div>
      </form>
    </dialog>
  );
}
