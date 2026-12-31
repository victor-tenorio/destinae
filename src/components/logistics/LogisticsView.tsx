import { useMemo, useState } from 'react';
import { ArrowRight, Boxes, RotateCcw, Route, Truck } from 'lucide-react';
import type { DeliveryRequest, DemoVehicle, SharedRoute } from '../../types/circular';
import { readExcludedIds, saveExcludedIds } from '../../lib/circularDemo';
import { planTransport, requestProblem } from '../../lib/logistics/planner';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (cents: number) => brl.format(cents / 100);
const number = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

interface LogisticsProps {
  requests: DeliveryRequest[];
  vehicle: DemoVehicle;
}

function Itinerary({ route, requests, vehicle }: LogisticsProps & { route: SharedRoute }) {
  const items = new Map(requests.map(r => [r.id, r]));
  let load = 0;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm">
        <span className="font-semibold">{route.requestIds.length === 1 ? 'Frete individual' : 'Frete compartilhado'}</span>
        <span>{number(route.distanceKm)} km · <strong>{money(route.costCents)}</strong></span>
      </div>
      <div className="flex items-center justify-between border-y border-slate-200 py-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-2"><Truck size={16} /> Saída de {vehicle.depot.neighborhood}</span>
        <span>Carga após a parada</span>
      </div>
      <ol className="pt-2">
        {route.stops.map(({ requestId, action, location }, index) => {
          const item = items.get(requestId)!;
          const pickup = action === 'pickup';
          load += pickup ? item.volumeM3 : -item.volumeM3;
          return (
            <li key={requestId + action} className="relative flex items-center gap-3 py-2.5 text-sm">
              {index < route.stops.length - 1 && (
                <span className="absolute left-3.5 top-1/2 h-full border-l border-slate-200" />
              )}
              <span className={`relative grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${pickup ? 'bg-river-900 text-white' : 'bg-green-100 text-mangrove-800'}`}>
                {index + 1}
              </span>
              <div className="flex-1">
                <p className="font-semibold">{location.neighborhood}</p>
                <p className="text-xs text-slate-600">{pickup ? 'Retirada' : 'Entrega'} · {item.title}</p>
              </div>
              <div className="w-16 text-right text-xs tabular-nums">
                {number(Math.max(0, load))} m³
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full bg-mangrove-600" style={{ width: `${100 * load / vehicle.capacityM3}%` }} />
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function LogisticsView({ requests, vehicle }: LogisticsProps) {
  const [excluded, setExcluded] = useState(readExcludedIds);
  const [saved, setSaved] = useState(true);
  const [routeIndex, setRouteIndex] = useState(0);
  const plan = useMemo(() => planTransport(
    requests.filter(r => !excluded.includes(r.id)), vehicle
  ), [requests, vehicle, excluded]);
  const { sharedRoutes, individualCostCents, totalSharedCostCents, savingsCents } = plan;
  const shares = new Map(sharedRoutes.flatMap(route => route.shares.map(s => [s.requestId, s.costCents] as const)));
  const percent = individualCostCents ? 100 * savingsCents / individualCostCents : 0;
  const route = sharedRoutes[routeIndex] ?? sharedRoutes[0];

  function updateSelection(ids: string[]) {
    setExcluded(ids);
    setSaved(saveExcludedIds(ids));
    setRouteIndex(0);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-5 text-river-900 wrap-anywhere">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Logística compartilhada</h1>
          <p className="mt-1 text-sm text-slate-600">Recife · Dados fictícios. Distâncias em linha reta, sem cálculo de rotas viárias.</p>
        </div>
        <button type="button" onClick={() => updateSelection([])}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50">
          <RotateCcw size={15} /> Selecionar todos
        </button>
      </div>
      {!saved && <p role="alert">Não foi possível salvar a seleção neste navegador.</p>}

      <div aria-live="polite" className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200 bg-white tabular-nums sm:grid-cols-3">
        <div className="border-r border-slate-200 p-3 sm:p-6">
          <p className="text-xs text-slate-600 sm:text-sm">Fretes individuais</p>
          <p className="mt-1 text-xl font-bold sm:text-3xl">{money(individualCostCents)}</p>
          <div className="mt-3 h-1.5 rounded-full bg-slate-100">
            {individualCostCents > 0 && <div className="h-full rounded-full bg-slate-400" />}
          </div>
        </div>
        <div className="p-3 sm:p-6">
          <p className="text-xs text-slate-600 sm:text-sm">Total planejado</p>
          <p className="mt-1 text-xl font-bold sm:text-3xl">{money(totalSharedCostCents)}</p>
          <div className="mt-3 h-1.5 rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-mangrove-600" style={{ width: individualCostCents ? `${100 - percent}%` : 0 }} />
          </div>
        </div>
        <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 bg-mangrove-800 p-4 text-white sm:col-span-1 sm:block sm:p-6">
          <p className="text-sm">Economia estimada</p>
          <p className="flex flex-wrap items-center gap-2 text-xl font-bold sm:mt-1 sm:text-3xl">
            {money(savingsCents)} <span className="rounded-md bg-white/15 px-2 py-1 text-sm">{number(percent)}%</span>
          </p>
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold"><Boxes size={20} /> Pedidos ({shares.size} de {requests.length})</h2>
            <button type="button" onClick={() => updateSelection(requests.map(r => r.id))}
              className="cursor-pointer py-2 text-sm font-semibold text-mangrove-700 hover:underline">Limpar seleção</button>
          </div>
          <p className="mb-3 text-sm text-slate-600">Marque ou desmarque pedidos para recalcular as viagens.</p>
          {requests.length === 0 && <p>Não há reservas com solicitação de transporte.</p>}
          {requests.map(request => {
            const { id, title, pickup, destination, volumeM3 } = request;
            const problem = requestProblem(request, vehicle);
            const selected = shares.has(id);
            return (
              <label key={id} className="flex cursor-pointer items-start gap-3 border-t border-slate-100 py-4 text-sm hover:bg-slate-50">
                <input type="checkbox" aria-label={title} checked={selected} disabled={!!problem}
                  onChange={() => updateSelection(selected ? [...excluded, id] : excluded.filter(other => other !== id))}
                  className="mt-0.5 size-4 shrink-0 accent-mangrove-700" />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap justify-between gap-1 font-semibold">
                    {title} <span className="text-xs font-normal text-slate-600">{number(volumeM3)} m³</span>
                  </span>
                  <span className="my-1 flex flex-wrap items-center gap-1 text-xs text-slate-600">
                    {pickup.neighborhood} <ArrowRight size={13} aria-label="para" /> {destination.neighborhood}
                  </span>
                  {problem && <span className="text-amber-800">{problem}. Fora do cálculo.</span>}
                  {selected && (
                    <span className="flex flex-wrap gap-x-4 text-xs tabular-nums">
                      <span>Individual {money(plan.individual.get(id)!)}</span>
                      <strong className="text-mangrove-700">Parcela {money(shares.get(id)!)}</strong>
                    </span>
                  )}
                </span>
              </label>
            );
          })}
          <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
            Cada viagem inclui até quatro pedidos. As parcelas são proporcionais ao frete individual.
            Quando a combinação não reduz o custo, o pedido segue individualmente.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold"><Route size={20} /> Viagens planejadas</h2>
          <div className="flex flex-wrap gap-2">
            {sharedRoutes.map((trip, index) => (
              <button key={trip.requestIds[0]} type="button" aria-pressed={route === trip} onClick={() => setRouteIndex(index)}
                className="cursor-pointer rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold hover:bg-slate-200 aria-pressed:bg-river-900 aria-pressed:text-white">
                Viagem {index + 1} · {trip.requestIds.length === 1 ? '1 pedido' : `${trip.requestIds.length} pedidos`}
              </button>
            ))}
          </div>
          {route ? <Itinerary route={route} requests={requests} vehicle={vehicle} />
            : <p className="text-sm text-slate-600">Selecione um pedido compatível para visualizar a sequência.</p>}
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-600">
        Veículo de {number(vehicle.capacityM3)} m³ · {money(vehicle.fixedCostCents)} por viagem + {money(vehicle.costPerKmCents)}/km,
        da base até a última entrega, sem retorno. Simulação sem contratação ou pagamento.
      </p>
    </section>
  );
}
