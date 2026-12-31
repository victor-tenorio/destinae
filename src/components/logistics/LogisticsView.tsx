import { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Route } from 'lucide-react';
import { Disclosure } from '../Disclosure';
import type { DeliveryRequest, DemoVehicle } from '../../types/circular';
import { readExcludedIds, saveExcludedIds } from '../../lib/circularDemo';
import { planTransport, requestProblem } from '../../lib/logistics/planner';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (cents: number) => brl.format(cents / 100);
const number = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

interface LogisticsProps {
  requests: DeliveryRequest[];
  vehicle: DemoVehicle;
}

export function LogisticsView({ requests, vehicle }: LogisticsProps) {
  const [excluded, setExcluded] = useState(readExcludedIds);
  const [saved, setSaved] = useState(true);
  const plan = useMemo(() => planTransport(
    requests.filter(r => !excluded.includes(r.id)), vehicle
  ), [requests, vehicle, excluded]);
  const { sharedRoutes, individualCostCents, totalSharedCostCents, savingsCents } = plan;
  const shares = new Map(sharedRoutes.flatMap(route => route.shares.map(s => [s.requestId, s.costCents] as const)));
  const percent = individualCostCents ? 100 * savingsCents / individualCostCents : 0;

  function updateSelection(ids: string[]) {
    setExcluded(ids);
    setSaved(saveExcludedIds(ids));
  }

  return (
    <>
      <h1>Logística compartilhada</h1>
      <p className="lead">Simulação no Recife com distâncias em linha reta, sem rotas viárias, contratação ou pagamento.</p>
      {!saved && <p role="alert">Não foi possível salvar a seleção neste navegador.</p>}
      <dl className="surface metrics" aria-live="polite">
        <div><dt>Fretes individuais</dt><dd>{money(individualCostCents)}</dd></div>
        <div><dt>Total planejado</dt><dd>{money(totalSharedCostCents)}</dd></div>
        <div><dt>Economia estimada</dt><dd>{money(savingsCents)} <small>{number(percent)}%</small></dd></div>
      </dl>

      <div className="transport">
        <section className="surface">
          <div className="row spread">
            <h2>Pedidos · {shares.size} de {requests.length}</h2>
            {!!requests.length && (
              <div className="row">
                <button className="link" onClick={() => updateSelection([])}>Selecionar todos</button>
                <button className="quiet" onClick={() => updateSelection(requests.map(r => r.id))}>Limpar seleção</button>
              </div>
            )}
          </div>
          {!requests.length && <p>Não há reservas com solicitação de transporte.</p>}
          {requests.map(request => {
            const { id, title, pickup, destination, volumeM3 } = request;
            const problem = requestProblem(request, vehicle);
            const selected = shares.has(id);
            return (
              <label key={id} className="shipment">
                <input type="checkbox" aria-label={title} checked={selected} disabled={!!problem}
                  onChange={() => updateSelection(selected ? [...excluded, id] : excluded.filter(other => other !== id))} />
                <span>{title} <span className="meta">· {number(volumeM3)} m³</span>
                  <span className="row meta">{pickup.neighborhood}<ArrowRight size={14} aria-label="para" />{destination.neighborhood}</span>
                  {problem && <span className="failure">{problem}. Fora do cálculo.</span>}
                </span>
                {selected && <span className="share">
                  <span className="meta">Individual {money(plan.individual.get(id)!)}</span>
                  Parcela {money(shares.get(id)!)}
                </span>}
              </label>
            );
          })}
        </section>

        <section className="surface">
          <h2>Viagens planejadas ({sharedRoutes.length})</h2>
          <p className="meta">Até quatro pedidos por viagem · Capacidade de {number(vehicle.capacityM3)} m³</p>
          {!sharedRoutes.length && <p>Selecione um pedido compatível para visualizar a sequência.</p>}
          {sharedRoutes.map((route, index) => {
            let load = 0;
            const count = route.requestIds.length;
            return (
              <Disclosure key={route.requestIds.join(',')} icon={Route}
                title={`Viagem ${index + 1} · ${count} ${count === 1 ? 'pedido' : 'pedidos'}`}
                note={`${number(route.distanceKm)} km · ${money(route.costCents)}`}>
                <p><strong>{count === 1 ? 'Frete individual' : 'Frete compartilhado'}</strong> · Saída de {vehicle.depot.neighborhood}</p>
                <p>Carga após cada parada</p>
                <ol className="stack">
                  {route.stops.map(({ requestId, action, location }, i) => {
                    const item = requests.find(r => r.id === requestId)!;
                    const pickup = action === 'pickup';
                    load += pickup ? item.volumeM3 : -item.volumeM3;
                    return (
                      <li key={requestId + action}>
                        <div className="row spread"><strong>{i + 1}. {location.neighborhood}</strong>{number(Math.max(0, load))} m³</div>
                        <span>{pickup ? 'Retirada' : 'Entrega'} · {item.title}</span>
                        <progress value={Math.max(0, load)} max={vehicle.capacityM3} aria-label="Carga do veículo" />
                      </li>
                    );
                  })}
                </ol>
              </Disclosure>
            );
          })}
          <Disclosure icon={Calculator} title="Como os custos são calculados">
            <p>{money(vehicle.fixedCostCents)} por viagem mais {money(vehicle.costPerKmCents)}/km, da base até a última entrega, sem retorno.</p>
            <p>As parcelas são proporcionais ao frete individual. Quando o agrupamento não reduz o custo, o pedido segue sozinho.</p>
          </Disclosure>
        </section>
      </div>
    </>
  );
}
