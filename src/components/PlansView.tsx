import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { DisposalPlan, STRATEGY_LABELS } from '../types/bora';

interface PlansViewProps {
  plans: DisposalPlan[];
  storageProvider: string;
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
  storageProvider,
  loading,
  onSelectPlan,
  onReplan,
  onConfirmComplete,
  onGoToIntake,
}) => {
  const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
  const [replanningId, setReplanningId] = useState<string | null>(null);
  const [replanInput, setReplanInput] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0B2545]">Meus descartes</h2>
          <p className="text-sm text-slate-600 mt-1">
            Registros reais recuperados de <span className="font-medium text-[#0B2545]">{storageProvider}</span>.
          </p>
        </div>

        {/* Interactive segmented filter control */}
        <div
          role="tablist"
          aria-label="Filtrar planos de descarte"
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'all' ? 'bg-white text-[#0B2545] shadow-xs' : 'text-slate-600 hover:text-[#0B2545]'
            }`}
          >
            Todos ({plans.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'active'}
            onClick={() => setFilter('active')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'active' ? 'bg-white text-[#0B2545] shadow-xs' : 'text-slate-600 hover:text-[#0B2545]'
            }`}
          >
            Ativos ({activePlans.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'completed'}
            onClick={() => setFilter('completed')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
              filter === 'completed'
                ? 'bg-white text-[#0B2545] shadow-xs'
                : 'text-slate-600 hover:text-[#0B2545]'
            }`}
          >
            Concluídos ({completedPlans.length})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-sm text-slate-600">
            {plans.length === 0
              ? 'Você ainda não registrou nenhum plano de descarte.'
              : 'Nenhum plano encontrado neste filtro.'}
          </p>
          <button
            type="button"
            onClick={onGoToIntake}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors cursor-pointer"
          >
            Criar primeiro plano
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {filtered.map((plan) => {
            const doneTasks = plan.tasks.filter((t) => t.status === 'DONE').length;
            const totalTasks = plan.tasks.length;
            const progressPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
            const isCompleted = plan.status === 'COMPLETED_SELF_DECLARED';
            const showHistory = expandedHistoryId === plan.id;

            return (
              <article
                key={plan.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 font-mono tabular-nums">
                      <span className="font-semibold text-[#0B2545]">{plan.id}</span>
                      <span aria-hidden="true">·</span>
                      <span>v{plan.version}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-sans">{plan.neighborhood}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plan.estimatedVolumeM3} m³</span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#0B2545]">
                      {STRATEGY_LABELS[plan.strategy]}
                    </h3>
                    <p className="text-sm text-slate-600">{plan.destination.name}</p>
                  </div>

                  <div className="text-xs font-semibold shrink-0">
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1.5 text-[#166534]">
                        <CheckCircle2 className="w-4 h-4" />
                        Concluído (autodeclaração)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[#0B2545]">
                        <Clock className="w-4 h-4 text-amber-600" />
                        {plan.status === 'REPLANNED' ? 'Replanejado' : 'Ativo'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Materials summary */}
                <p className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-700">Materiais: </span>
                  {plan.materials.map((m) => m.name).join(', ')}
                </p>

                {/* Progress bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span>Progresso das tarefas</span>
                    <span className="font-mono tabular-nums">
                      {doneTasks}/{totalTasks} ({progressPct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#166534] transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>

                {/* Version history disclosure */}
                {plan.previousVersions.length > 0 && (
                  <div className="pt-1">
                    <button
                      type="button"
                      aria-expanded={showHistory}
                      onClick={() => setExpandedHistoryId(showHistory ? null : plan.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B2545] hover:text-[#166534] cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      Histórico de versões ({plan.previousVersions.length} anterior
                      {plan.previousVersions.length > 1 ? 'es' : ''})
                    </button>

                    {showHistory && (
                      <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                        {plan.previousVersions.map((ver, idx) => (
                          <div
                            key={`${plan.id}-v-${ver.version}-${idx}`}
                            className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-1"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#0B2545]">
                                v{ver.version}
                              </span>{' '}
                              · {STRATEGY_LABELS[ver.strategy]} ({ver.destinationName}) — Motivo:{' '}
                              {ver.changeReason}
                            </div>
                            <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                              {formatDateTime(ver.changedAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Actions */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectPlan(plan)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B2545] text-white hover:bg-[#133B66] transition-colors cursor-pointer"
                    >
                      Abrir solução
                    </button>

                    {!isCompleted && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() =>
                          setReplanningId(replanningId === plan.id ? null : plan.id)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-[#0B2545] hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Minha situação mudou
                      </button>
                    )}

                    {plan.strategy === 'HOME_COLLECTION' && plan.officialServiceUrl && (
                      <a
                        href={plan.officialServiceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534] hover:underline"
                      >
                        Portal oficial
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {!isCompleted && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => onConfirmComplete(plan.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#166534] text-[#166534] hover:bg-[#166534] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirmar descarte
                    </button>
                  )}
                </div>

                {/* Inline Replan Box */}
                {replanningId === plan.id && !isCompleted && (
                  <form
                    onSubmit={(e) => handleSubmitReplan(e, plan.id)}
                    className="rounded-xl border border-slate-200 bg-[#F6F8FA] p-4 space-y-3"
                  >
                    <label
                      htmlFor={`replan-${plan.id}`}
                      className="block text-xs font-semibold text-[#0B2545]"
                    >
                      Informe o imprevisto para replanejamento real com o agente RECAP:
                    </label>
                    <textarea
                      id={`replan-${plan.id}`}
                      rows={2}
                      value={replanInput}
                      onChange={(e) => setReplanInput(e.target.value)}
                      disabled={loading}
                      placeholder="Ex.: Meu transporte foi cancelado e não consigo mais levar até a Ecoestação."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0B1F33] focus:border-[#0B2545] focus:outline-none"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={loading || !replanInput.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-lg bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Replanejando...
                          </>
                        ) : (
                          'Atualizar plano'
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplanningId(null)}
                        className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
