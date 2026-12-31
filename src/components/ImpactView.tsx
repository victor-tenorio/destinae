import type { UrbanImpactMetrics } from '../types/bora';
import { Disclosure } from './Disclosure';

export function ImpactView({ impact }: { impact: UrbanImpactMetrics }) {
  return (
    <>
      <h1>Impacto</h1>
      <p className="lead">Seus registros de descarte nesta sessão.</p>
      <dl className="surface metrics">
        <div><dt>Planos criados</dt><dd>{impact.totalPlansRegistered}</dd></div>
        <div><dt>Descartes confirmados</dt><dd>{impact.confirmedDisposals}</dd></div>
        <div><dt>Volume estimado</dt><dd>{impact.completedEstimatedVolumeM3.toLocaleString('pt-BR')} m³</dd></div>
      </dl>
      <p>{impact.activePlansCount} em andamento · {impact.replannedCount} com replanejamento</p>
      <p className="meta mt-2">O volume considera apenas os descartes confirmados por você, sem verificação municipal.</p>
      <Disclosure title="Por categoria de material">
        {!impact.byCategory.length && <p>Sem registros por categoria.</p>}
        {impact.byCategory.map(item => <p key={item.category} className="row spread">{item.label}<strong>{item.count}</strong></p>)}
      </Disclosure>
      <Disclosure title="Por bairro">
        {!impact.byNeighborhood.length && <p>Sem registros por bairro.</p>}
        {impact.byNeighborhood.map(item => <p key={item.neighborhood} className="row spread">{item.neighborhood}<strong>{item.count}</strong></p>)}
      </Disclosure>
    </>
  );
}
