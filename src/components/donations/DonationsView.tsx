import { useState } from 'react';
import { ArrowRight, MapPin, Plus, Search, Truck, UserRound } from 'lucide-react';
import type { CircularState, Donation } from '../../types/circular';
import { findMatches } from '../../lib/donations/matching';
import { DonationDialog, type DialogAction } from './DonationDialog';
import { categories, conditions, distanceLabel, field, normalize, primary, secondary } from './catalog';

interface DonationsViewProps {
  state: CircularState;
  onChange: (state: CircularState) => void;
}

const sections = ['Catálogo', 'Demandas', 'Correspondências', 'Reservas'] as const;
type Section = typeof sections[number];
const card = 'surface catalog-item';
const grid = 'grid gap-4 md:grid-cols-2 lg:grid-cols-3';
const badge = 'text-accent font-semibold text-sm';
const heading = 'text-lg font-bold leading-snug';
const empty = 'surface pad text-center';

function Catalog({ items, onDetails }: { items: Donation[], onDetails: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [condition, setCondition] = useState('');
  const term = normalize(query);
  const results = items.filter(item =>
    (!category || item.category === category) && (!condition || item.condition === condition)
    && normalize([item.title, item.description, item.pickup.neighborhood].join(' ')).includes(term));

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
        <label className="relative sm:col-span-2 lg:col-span-1">
          <span className="sr-only">Pesquisar doações</span>
          <Search aria-hidden className="absolute left-3 top-5 text-slate-500" size={18} />
          <input type="search" value={query} placeholder="Objeto, descrição ou bairro"
            className={field + ' search'} onChange={event => setQuery(event.target.value)} />
        </label>
        <select aria-label="Filtrar por categoria" className={field} value={category}
          onChange={event => setCategory(event.target.value)}>
          <option value="">Todas as categorias</option>
          {Object.entries(categories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <select aria-label="Filtrar por conservação" className={field} value={condition}
          onChange={event => setCondition(event.target.value)}>
          <option value="">Todos os estados</option>
          {Object.entries(conditions).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </div>
      {!results.length && <p className={empty}>{items.length ? 'Nenhum objeto atende aos filtros.' : 'Nenhuma doação disponível.'}</p>}
      <div className={grid}>
        {results.map(item => (
          <article key={item.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={badge}>{categories[item.category]}</span>
              <span className={item.condition === 'usable' ? 'text-muted' : 'text-amber-800'}>
                {conditions[item.condition]}
              </span>
            </div>
            <h3 className={heading}>{item.title}</h3>
            <p className="line-clamp-2 text-muted">{item.description}</p>
            <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
              <span className="flex items-center gap-1"><MapPin size={16} />{item.pickup.neighborhood}</span>
              <span className="flex items-center gap-1">· {item.volumeM3.toLocaleString('pt-BR')} m³</span>
            </div>
            <button className="link" onClick={() => onDetails(item.id)}>Ver detalhes <ArrowRight size={16} /></button>
          </article>
        ))}
      </div>
    </>
  );
}

export function DonationsView({ state, onChange }: DonationsViewProps) {
  const [section, setSection] = useState<Section>('Catálogo');
  const [action, setAction] = useState<DialogAction | null>(null);
  const [notice, setNotice] = useState('');
  const available = state.donations.filter(item => item.status === 'available');
  const open = state.demands.filter(item => item.status === 'open');
  const reserved = state.donations.filter(item => item.status === 'reserved');
  const collected = state.donations.filter(item => item.status === 'collected');
  const matches = findMatches(state);
  const counts = [available.length, open.length, matches.length, reserved.length];

  function save(next: CircularState) {
    if (!action) return;
    onChange(next);
    setAction(null);
    const messages = {
      donation: 'Doação cadastrada.', demand: 'Demanda cadastrada.', reserve: 'Doação reservada.',
      cancel: 'Reserva cancelada.', collect: 'Retirada confirmada.',
    };
    setNotice(messages[action.kind]);
    if (action.kind === 'donation' || action.kind === 'cancel') setSection('Catálogo');
    else if (action.kind === 'demand') setSection('Demandas');
    else setSection('Reservas');
  }

  return (
    <section aria-label="Doações e demandas" className="space-y-5 text-sm text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Doações e demandas</h1>
          <p className="mt-1 text-muted">Dados fictícios em bairros do Recife.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={secondary} onClick={() => setAction({ kind: 'demand' })}>Nova demanda</button>
          <button className={primary} onClick={() => setAction({ kind: 'donation' })}><Plus size={16} />Nova doação</button>
        </div>
      </div>

      <nav aria-label="Seções de doações" className="tabs donations">
        {sections.map((name, index) => (
          <button key={name} aria-pressed={section === name} onClick={() => { setSection(name); setNotice(''); }}>
            {name}<span>{counts[index]}</span>
          </button>
        ))}
      </nav>
      {notice && <p role="status" className="font-semibold text-accent">{notice}</p>}
      {section === 'Catálogo' && (
        <Catalog key={state.donations.length} items={available} onDetails={donationId => setAction({ kind: 'reserve', donationId })} />
      )}

      {section === 'Demandas' && (
        <>
          {!open.length && <p className={empty}>Nenhuma demanda aberta.</p>}
          <div className={grid}>
            {open.map(demand => (
              <article key={demand.id} className={card}>
                <span className={badge}>{categories[demand.category]}</span>
                <h3 className={heading}>{demand.title}</h3>
                <p>{demand.acceptsRepair ? 'Aceita objetos para reparo' : 'Somente objetos prontos para uso'}</p>
                <p className="flex items-center gap-1 text-muted"><MapPin size={16} />{demand.destination.neighborhood}</p>
              </article>
            ))}
          </div>
        </>
      )}

      {section === 'Correspondências' && (
        <>
          <p className="max-w-3xl leading-relaxed text-muted">
            Confira a descrição antes de reservar. Os pares são da mesma categoria e respeitam a aceitação de reparos.
            A lista prioriza a menor distância em linha reta e, em caso de empate, itens prontos para uso.
          </p>
          {!matches.length && <p className={empty}>Nenhuma doação compatível com as demandas abertas.</p>}
          {matches.map(({ donation, demand, distanceKm }) => (
            <article key={JSON.stringify([donation.id, demand.id])}
              className="surface grid items-center gap-4 p-5 wrap-anywhere md:grid-cols-[1fr_auto_1fr_auto]">
              <div>
                <span className="text-xs font-semibold text-accent">{categories[donation.category]} · {conditions[donation.condition]}</span>
                <h3 className={heading}>{donation.title}</h3>
                <p>{donation.pickup.neighborhood}</p>
              </div>
              <span className="flex items-center gap-2 font-semibold text-muted">
                {distanceLabel(distanceKm)} <ArrowRight className="rotate-90 md:rotate-0" size={18} />
              </span>
              <div>
                <span className="text-xs text-muted">Demanda</span>
                <h3 className={heading}>{demand.title}</h3>
                <p>{demand.destination.neighborhood}</p>
              </div>
              <button className={secondary} onClick={() => setAction({
                kind: 'reserve', donationId: donation.id, demandId: demand.id,
              })}>Revisar e reservar</button>
            </article>
          ))}
        </>
      )}

      {section === 'Reservas' && (
        <>
          {!reserved.length && <p className={empty}>Nenhuma reserva ativa.</p>}
          <div className={grid}>
            {reserved.map(({ id, title, pickup, reservation }) => (
              <article key={id} className={card}>
                <h3 className={heading}>{title}</h3>
                <p>{reservation?.recipientLabel}</p>
                <p>{pickup.neighborhood} → {reservation?.destination.neighborhood}</p>
                <p className="flex items-center gap-2 text-muted">
                  {reservation?.pickupMethod === 'transport'
                    ? <><Truck size={17} /> Transporte</> : <><UserRound size={17} /> Retirada por conta própria</>}
                </p>
                <button className={secondary + ' mt-auto'} onClick={() => setAction({ kind: 'collect', donationId: id })}>
                  Confirmar retirada
                </button>
                <button className="quiet" onClick={() => setAction({ kind: 'cancel', donationId: id })}>
                  Cancelar reserva
                </button>
              </article>
            ))}
          </div>
          {collected.length > 0 && (
            <details className="surface p-4">
              <summary className="cursor-pointer font-semibold">Retiradas concluídas ({collected.length})</summary>
              {collected.map(item => <p className="mt-2 wrap-anywhere" key={item.id}>{item.title} · {item.pickup.neighborhood}</p>)}
            </details>
          )}
        </>
      )}
      {action && <DonationDialog action={action} state={state} onClose={() => setAction(null)} onSave={save} />}
    </section>
  );
}
