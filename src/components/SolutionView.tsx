import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Database,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DisposalOptionsResult,
  DisposalPlan,
  MaterialCategory,
  OFFICIAL_RECIFE_URLS,
  STRATEGY_LABELS,
  StrategyDiff,
} from '../types/bora';

export const SIMULATE_UNFORESEEN_TEXT =
  'Meu transporte foi cancelado. Não tenho mais como levar esses materiais até a Ecoestação. Encontre outra solução e atualize meu planejamento.';

interface SolutionViewProps {
  plan: DisposalPlan | null;
  agentReply: string;
  lastOptions: DisposalOptionsResult | null;
  strategyDiff: StrategyDiff | null;
  dataSource: string;
  storageProvider: string;
  loading: boolean;
  error: string | null;
  onReplan: (planId: string, message: string) => Promise<void>;
  onToggleTask: (planId: string, taskId: string) => Promise<void>;
  onConfirmComplete: (planId: string) => Promise<void>;
  onGoToIntake: () => void;
}

function getStatusLabel(status: DisposalPlan['status']): string {
  if (status === 'COMPLETED_SELF_DECLARED') {
    return 'Concluído (autodeclaração do cidadão)';
  }
  if (status === 'REPLANNED') {
    return 'Replanejado pelo agente RECAP';
  }
  return 'Ativo';
}

function renderInlineFormatted(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={match.index} className="font-semibold text-[#0B2545]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={match.index} className="italic text-slate-600">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={match.index}
          className="font-mono text-xs bg-slate-200/70 text-[#0B2545] px-1.5 py-0.5 rounded"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/);
      if (linkMatch) {
        parts.push(
          <a
            key={match.index}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#166534] font-medium underline hover:text-[#0B2545]"
          >
            {linkMatch[1]}
          </a>
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function FormattedAgentMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  return (
    <div className="space-y-2 text-sm text-[#0B1F33] leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return null;
        if (/^-{3,}$/.test(line)) {
          return <hr key={idx} className="border-slate-200 my-2" />;
        }
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const heading = line.replace(/^#{2,3}\s+/, '');
          return (
            <h4 key={idx} className="font-display text-sm font-bold text-[#0B2545] pt-1.5">
              {renderInlineFormatted(heading)}
            </h4>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span aria-hidden="true" className="text-[#166534] font-bold mt-0.5">·</span>
              <p className="flex-1">{renderInlineFormatted(line.slice(2))}</p>
            </div>
          );
        }
        return <p key={idx}>{renderInlineFormatted(line)}</p>;
      })}
    </div>
  );
}

export const SolutionView: React.FC<SolutionViewProps> = ({
  plan,
  agentReply,
  lastOptions,
  strategyDiff,
  dataSource,
  storageProvider,
  loading,
  error,
  onReplan,
  onToggleTask,
  onConfirmComplete,
  onGoToIntake,
}) => {
  const [showReplanForm, setShowReplanForm] = useState(false);
  const [replanMessage, setReplanMessage] = useState('');
  const [completing, setCompleting] = useState(false);

  if (!plan && !agentReply) {
    return (
      <section className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#0B2545]">
          Nenhuma solução gerada ainda
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          Descreva os resíduos ou experimente o cenário de demonstração na tela inicial para que o RECAP consulte as regras oficiais do Recife e crie seu plano.
        </p>
        <button
          type="button"
          onClick={onGoToIntake}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors cursor-pointer"
        >
          Ir para Início
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>
    );
  }

  const derivedDiff: StrategyDiff | null =
    strategyDiff ||
    (plan && plan.previousVersions.length > 0
      ? (() => {
          const prev = plan.previousVersions[plan.previousVersions.length - 1];
          if (prev.strategy === plan.strategy) return null;
          return {
            previousStrategy: prev.strategy,
            newStrategy: plan.strategy,
            previousVersion: prev.version,
            newVersion: plan.version,
            previousDestinationName: prev.destinationName,
            newDestinationName: plan.destination.name,
            changeReason: prev.changeReason,
          };
        })()
      : null);

  const handleOpenSimulateUnforeseen = () => {
    setReplanMessage(SIMULATE_UNFORESEEN_TEXT);
    setShowReplanForm(true);
  };

  const handleSubmitReplan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan || !replanMessage.trim()) return;
    await onReplan(plan.id, replanMessage.trim());
    setReplanMessage('');
    setShowReplanForm(false);
  };

  const handleComplete = async () => {
    if (!plan) return;
    setCompleting(true);
    try {
      await onConfirmComplete(plan.id);
    } finally {
      setCompleting(false);
    }
  };

  const isCompleted = plan?.status === 'COMPLETED_SELF_DECLARED';
  const doneCount = plan ? plan.tasks.filter((t) => t.status === 'DONE').length : 0;
  const totalTasks = plan ? plan.tasks.length : 0;

  return (
    <div className="space-y-6">
      {/* Visual ANTES -> DEPOIS Replanning Banner (Hackathon Keynote Moment) */}
      {derivedDiff && (
        <section
          aria-label="Mudança de estratégia executada pelo agente"
          className="rounded-2xl bg-[#0B2545] text-white p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#A3E635]">
              <RefreshCw className="w-4 h-4 shrink-0" />
              <span className="text-xs font-semibold tracking-wide">
                Replanejamento autônomo concluído · Versão v{derivedDiff.previousVersion} → v{derivedDiff.newVersion}
              </span>
            </div>
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              Plano {plan?.id}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
            <div className="rounded-xl bg-white/10 px-4 py-3.5 space-y-1">
              <p className="text-xs font-semibold text-slate-300">ANTES (v{derivedDiff.previousVersion})</p>
              <p className="font-display text-base font-semibold text-white">
                {STRATEGY_LABELS[derivedDiff.previousStrategy]}
              </p>
              <p className="text-xs text-slate-300">{derivedDiff.previousDestinationName}</p>
            </div>

            <div className="hidden md:flex items-center justify-center text-[#A3E635]">
              <ArrowRight className="w-5 h-5" />
            </div>

            <div className="rounded-xl bg-[#166534] border border-[#A3E635]/40 px-4 py-3.5 space-y-1">
              <p className="text-xs font-semibold text-[#A3E635]">DEPOIS (v{derivedDiff.newVersion})</p>
              <p className="font-display text-base font-semibold text-white">
                {STRATEGY_LABELS[derivedDiff.newStrategy]}
              </p>
              <p className="text-xs text-emerald-100">{derivedDiff.newDestinationName}</p>
            </div>
          </div>

          <p className="text-xs text-slate-200">
            Motivo registrado: {derivedDiff.changeReason}
          </p>
        </section>
      )}

      {/* Primary Solution Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        {plan ? (
          <>
            {/* Top metadata strip — zero pills, clean separators */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-slate-100">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#166534]">
                  Estratégia recomendada pelo agente RECAP
                </p>
                <h2 className="font-display text-2xl font-bold text-[#0B2545]">
                  {STRATEGY_LABELS[plan.strategy]}
                </h2>
              </div>

              <div className="text-xs text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums">
                <span className="font-semibold text-[#0B2545]">ID interno: {plan.id}</span>
                <span aria-hidden="true">·</span>
                <span>v{plan.version}</span>
                <span aria-hidden="true">·</span>
                <span className="font-sans font-medium text-[#166534]">
                  {getStatusLabel(plan.status)}
                </span>
              </div>
            </div>

            {/* Rationale & Destination Card First for Instant Visual Clarity */}
            <div className="text-sm text-slate-700 leading-relaxed">
              <span className="font-semibold text-[#0B2545]">Justificativa da decisão: </span>
              {plan.reason}
            </div>

            {/* Destination & Official Action Section */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-500">
                    {plan.strategy === 'ECO_STATION'
                      ? 'Ecoestação recomendada'
                      : plan.strategy === 'HOME_COLLECTION'
                        ? 'Serviço municipal indicado'
                        : 'Encaminhamento oficial'}
                  </p>
                  <h3 className="font-display text-lg font-semibold text-[#0B2545]">
                    {plan.destination.name}
                  </h3>
                  <p className="text-sm text-slate-700">{plan.destination.address}</p>
                  <p className="text-xs text-slate-500">
                    Horário / atendimento informado pela fonte: {plan.destination.hours}
                  </p>
                </div>

                {plan.strategy === 'ECO_STATION' && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${plan.destination.name}, ${plan.destination.address}, Recife - PE`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#0B2545] text-[#0B2545] hover:bg-[#0B2545] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <MapPin className="w-4 h-4" />
                    Abrir rota pelo endereço
                  </a>
                )}
              </div>

              {plan.strategy === 'HOME_COLLECTION' && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={OFFICIAL_RECIFE_URLS.homeCollectionSchedule}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-bold rounded-xl bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Truck className="w-4 h-4" />
                      Solicitar coleta no portal oficial
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <a
                      href={OFFICIAL_RECIFE_URLS.homeCollectionInfo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#0B2545] hover:underline"
                    >
                      Ver regras no Conecta Recife (Serviço 1423)
                    </a>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Importante: o RECAP não realiza agendamento automático na Prefeitura. Conclua a solicitação diretamente no portal oficial da EMLURB ou pela Central 156 para receber seu protocolo municipal.
                  </p>
                </div>
              )}

              {(plan.strategy === 'OFFICIAL_GUIDANCE_REQUIRED' ||
                plan.strategy === 'MULTIPLE_DESTINATIONS') && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs">
                  <a
                    href={OFFICIAL_RECIFE_URLS.recifeLimpa}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-[#0B2545] hover:underline"
                  >
                    Acessar Portal Recife Limpa
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <span className="text-slate-600 font-medium">
                    Central EMLURB: ligue 156
                  </span>
                </div>
              )}
            </div>

            {/* Agent Response (Formatted safely without raw markdown) */}
            {agentReply && (
              <div className="rounded-xl bg-[#F6F8FA] border border-slate-200/80 p-4">
                <p className="text-xs font-semibold text-[#166534] mb-2">Orientação detalhada do RECAP</p>
                <FormattedAgentMessage text={agentReply} />
              </div>
            )}

            {/* Materials & Context Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#0B2545]">
                  Materiais identificados
                </h3>
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {plan.materials.map((m, idx) => {
                    const catLabel =
                      CATEGORY_LABELS[m.category as MaterialCategory] || m.category;
                    return (
                      <li key={`${m.name}-${idx}`} className="py-2.5 flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium text-[#0B1F33]">{m.name}</span>
                        <span className="text-xs text-slate-500 text-right">{catLabel}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#0B2545]">
                  Contexto e confirmação de registro
                </h3>
                <dl className="divide-y divide-slate-100 border-t border-slate-100 text-sm">
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500">Bairro / Origem</dt>
                    <dd className="font-medium text-[#0B1F33] text-right">
                      {plan.neighborhood} · {plan.origin}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500">Volume estimado</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#0B1F33]">
                      {plan.estimatedVolumeM3} m³
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500">Transporte próprio</dt>
                    <dd className="font-medium text-[#0B1F33]">
                      {plan.transportAvailable ? 'Disponível' : 'Indisponível'}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-slate-500 flex items-center gap-1.5">
                      <Database className="w-3.5 h-3.5 text-[#166534]" />
                      Armazenamento
                    </dt>
                    <dd className="text-xs font-medium text-[#166534] text-right">
                      {plan.storageProvider || storageProvider}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            {/* Executable Tasks Checklist */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#0B2545]">
                  Tarefas executáveis do plano
                </h3>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {doneCount}/{totalTasks} concluídas
                </span>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {plan.tasks.map((task) => {
                  const done = task.status === 'DONE';
                  return (
                    <button
                      key={task.id}
                      type="button"
                      disabled={isCompleted || loading}
                      onClick={() => onToggleTask(plan.id, task.id)}
                      className="w-full text-left px-4 py-3.5 flex items-start gap-3 bg-white hover:bg-slate-50 transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-white"
                    >
                      {done ? (
                        <CheckCircle2 className="w-5 h-5 text-[#166534] shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5">
                        <p
                          className={`text-sm font-medium ${
                            done ? 'line-through text-slate-400' : 'text-[#0B1F33]'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="text-xs text-slate-500 leading-relaxed">
                            {task.description}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Municipal Rules & Alternatives */}
            {lastOptions && (
              <div className="pt-4 border-t border-slate-100 space-y-4">
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#0B2545]">
                    Regras municipais aplicáveis ({dataSource})
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-5">
                    {lastOptions.applicableRules.map((rule, i) => (
                      <li key={i}>{rule}</li>
                    ))}
                    {lastOptions.restrictions.map((r, i) => (
                      <li key={`rest-${i}`} className="text-amber-900 font-medium">
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>

                {lastOptions.compatibleLocations.length > 1 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700">
                      Outras Ecoestações compatíveis no Recife
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {lastOptions.compatibleLocations.slice(1, 5).map((loc) => (
                        <div
                          key={loc.id}
                          className="rounded-lg border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#0B2545] truncate">{loc.name}</p>
                            <p className="text-slate-500 truncate">{loc.address}</p>
                          </div>
                          <a
                            href={loc.navigationUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Abrir endereço de ${loc.name}`}
                            className="text-[#166534] hover:underline shrink-0"
                          >
                            Mapa
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Error Banner */}
            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Plan Adaptation & Completion Controls */}
            {!isCompleted ? (
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {plan.strategy === 'ECO_STATION' && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleOpenSimulateUnforeseen}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-[#0B2545] text-white hover:bg-[#133B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Simular imprevisto
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => setShowReplanForm((v) => !v)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-white text-[#0B2545] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Minha situação mudou
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={loading || completing}
                    onClick={handleComplete}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#166534] text-[#166534] hover:bg-[#166534] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {completing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Confirmar descarte
                  </button>
                </div>

                {showReplanForm && (
                  <form
                    onSubmit={handleSubmitReplan}
                    className="rounded-xl border border-slate-200 bg-[#F6F8FA] p-4 space-y-3"
                  >
                    <label
                      htmlFor="bora-replan-input"
                      className="block text-xs font-semibold text-[#0B2545]"
                    >
                      Conte ao RECAP o que mudou para que ele reavalie e atualize seu plano:
                    </label>
                    <textarea
                      id="bora-replan-input"
                      rows={3}
                      value={replanMessage}
                      onChange={(e) => setReplanMessage(e.target.value)}
                      disabled={loading}
                      placeholder="Ex.: Perdi o transporte e não consigo levar até a Ecoestação..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1F33] focus:border-[#0B2545] focus:outline-none focus:ring-2 focus:ring-[#0B2545]/15"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="submit"
                        disabled={loading || !replanMessage.trim()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold rounded-xl bg-[#A3E635] text-[#0B2545] hover:bg-[#8FD41E] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Replanejando com Gemini...
                          </>
                        ) : (
                          <>
                            Enviar atualização ao RECAP
                            <ArrowRight className="w-4 h-4" />
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => setShowReplanForm(false)}
                        className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 text-xs text-[#14532D] flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#166534]" />
                <div>
                  <p className="font-semibold">
                    Descarte concluído por autodeclaração do cidadão.
                  </p>
                  <p className="mt-0.5 text-emerald-900/80">
                    Registro interno do RECAP (não representa comprovação ou verificação oficial da Prefeitura do Recife).
                  </p>
                </div>
              </div>
            )}
          </>
        ) : (
          /* Agent replied without creating a plan (e.g., asking for missing details or rejecting invalid waste) */
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-[#0B2545]">
              <ShieldAlert className="w-5 h-5 text-amber-600" />
              <h2 className="font-display text-xl font-semibold">Orientação do agente RECAP</h2>
            </div>
            <div className="rounded-xl bg-[#F6F8FA] border border-slate-200 p-4">
              <FormattedAgentMessage text={agentReply} />
            </div>
            <button
              type="button"
              onClick={onGoToIntake}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#0B2545] text-white hover:bg-[#133B66] transition-colors cursor-pointer"
            >
              Complementar informações
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
