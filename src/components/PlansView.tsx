import React, { useState } from 'react';
import { ArrowRight, Plus } from 'lucide-react';
import type { DisposalPlan } from '../types/bora';
import { Disclosure } from './Disclosure';
import { strategyNames } from './SolutionView';

interface PlansViewProps {
  plans: DisposalPlan[];
  error: string | null;
  loading: boolean;
  onSelectPlan: (plan: DisposalPlan) => void;
  onReplan: (planId: string, message: string) => Promise<void>;
  onConfirmComplete: (planId: string) => Promise<void>;
  onGoToIntake: () => void;
}

function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const PlansView: React.FC<PlansViewProps> = ({
  plans,
  error,
  loading,
  onSelectPlan,
  onReplan,
  onConfirmComplete,
  onGoToIntake,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [replanningId, setReplanningId] = useState<string | null>(null);
  const [replanInput, setReplanInput] = useState('');

  const activePlans = plans.filter((p) => p.status !== 'COMPLETED_SELF_DECLARED');
  const completedPlans = plans.filter((p) => p.status === 'COMPLETED_SELF_DECLARED');

  const filtered =
    filter === 'active' ? activePlans : filter === 'completed' ? completedPlans : plans;

  const handleSubmitReplan = async (e: React.FormEvent, planId: string) => {
    e.preventDefault();
    if (!replanInput.trim()) return;
    await onReplan(planId, replanInput.trim());
    setReplanInput('');
    setReplanningId(null);
  };

  return (
    <>
      <div className="row spread">
        <h1>Meus descartes</h1>
        <button className="primary" onClick={onGoToIntake}><Plus size={17} />Novo descarte</button>
      </div>
      <div className="tabs">
        {([['all', 'Todos', plans], ['active', 'Ativos', activePlans], ['completed', 'Concluídos', completedPlans]] as const)
          .map(([id, name, items]) => (
            <button key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{name} <span>{items.length}</span></button>
          ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Atualizando planos…</p>}
      {!filtered.length && !loading && !error && <p className="surface pad">Nenhum plano nesta lista.</p>}
      {filtered.map(plan => {
        const completed = plan.status === 'COMPLETED_SELF_DECLARED';
        const editing = replanningId === plan.id;
        return (
          <article key={plan.id} className="surface pad plan">
            <div className="row spread">
              <p className="eyebrow">{completed ? 'Concluído' : plan.status === 'REPLANNED' ? 'Replanejado' : 'Ativo'}</p>
              <time className="meta">{formatDateTime(plan.updatedAt)}</time>
            </div>
            <h2>{plan.materials.map(m => m.name).join(', ')}</h2>
            <p>{strategyNames[plan.strategy]} · {plan.destination.name}</p>
            <p className="meta">{plan.neighborhood} · {plan.estimatedVolumeM3.toLocaleString('pt-BR')} m³ · {plan.tasks.filter(t => t.status === 'DONE').length}/{plan.tasks.length} tarefas</p>
            <div className="row actions">
              <button className="link" onClick={() => onSelectPlan(plan)}>Abrir solução<ArrowRight size={16} /></button>
              {!completed && <>
                <button className="quiet" disabled={loading} aria-expanded={editing}
                  onClick={() => { setReplanInput(''); setReplanningId(editing ? null : plan.id); }}>Minha situação mudou</button>
                <button className="quiet" disabled={loading} onClick={() => onConfirmComplete(plan.id)}>Confirmar descarte</button>
              </>}
              {plan.strategy === 'HOME_COLLECTION' && plan.officialServiceUrl &&
                <a href={plan.officialServiceUrl} target="_blank" rel="noopener noreferrer">Portal oficial</a>}
            </div>
            {editing && !completed && (
              <form className="stack replan" onSubmit={e => handleSubmitReplan(e, plan.id)}>
                <label>O que mudou?
                  <textarea rows={2} className="field" maxLength={4000} value={replanInput}
                    onChange={e => setReplanInput(e.target.value)} disabled={loading} />
                </label>
                <div className="row">
                  <button className="primary" disabled={loading || !replanInput.trim()}>Atualizar plano</button>
                  <button className="quiet" type="button" onClick={() => setReplanningId(null)}>Cancelar</button>
                </div>
              </form>
            )}
            {!!plan.previousVersions.length && <Disclosure title="Histórico de versões">
              {plan.previousVersions.map(v => (
                <p key={v.version}>Versão {v.version} · {formatDateTime(v.changedAt)} · {strategyNames[v.strategy]} · {v.destinationName}<br />{v.changeReason}</p>
              ))}
            </Disclosure>}
          </article>
        );
      })}
      <p className="meta">A conclusão é autodeclarada. O Destinaê não agenda serviços municipais.</p>
    </>
  );
};
