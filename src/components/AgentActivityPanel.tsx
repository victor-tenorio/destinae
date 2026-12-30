import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  FileSearch,
  RefreshCw,
  SearchCheck,
} from 'lucide-react';
import { AgentActionRecord, AgentToolName } from '../types/bora';

interface AgentActivityPanelProps {
  actions: AgentActionRecord[];
  loading: boolean;
}

const TOOL_LABELS: Record<AgentToolName, string> = {
  local_analysis: 'Agente local · regras determinísticas',
  gemini_analysis: 'Gemini · Análise do contexto',
  check_disposal_options: 'check_disposal_options',
  create_disposal_plan: 'create_disposal_plan',
  get_disposal_plan: 'get_disposal_plan',
  update_disposal_plan: 'update_disposal_plan',
};

function renderToolIcon(tool: AgentToolName) {
  switch (tool) {
    case 'local_analysis':
      return <Cpu className="w-4 h-4 text-[#166534] shrink-0" />;
    case 'gemini_analysis':
      return <Cpu className="w-4 h-4 text-[#0B2545] shrink-0" />;
    case 'check_disposal_options':
      return <SearchCheck className="w-4 h-4 text-[#166534] shrink-0" />;
    case 'create_disposal_plan':
      return <Database className="w-4 h-4 text-[#166534] shrink-0" />;
    case 'get_disposal_plan':
      return <FileSearch className="w-4 h-4 text-[#0B2545] shrink-0" />;
    case 'update_disposal_plan':
      return <RefreshCw className="w-4 h-4 text-[#166534] shrink-0" />;
  }
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export const AgentActivityPanel: React.FC<AgentActivityPanelProps> = ({
  actions,
  loading,
}) => {
  return (
    <aside
      aria-label="Painel de transparência RECAP em ação"
      className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
    >
      <div className="pb-3 border-b border-slate-100">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-[#0B2545]">
            RECAP em ação
          </h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">
            {actions.length} {actions.length === 1 ? 'execução' : 'execuções'}
          </span>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Registro real das ferramentas chamadas pelo Gemini no servidor.
        </p>
      </div>

      {loading && (
        <div className="rounded-xl bg-[#F6F8FA] border border-slate-200 px-3.5 py-3 text-xs text-[#0B2545] font-medium">
          Executando ciclo agêntico com Function Calling no backend...
        </div>
      )}

      {actions.length === 0 ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-xs font-medium text-slate-600">
            Nenhuma ferramenta executada ainda.
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Envie uma demanda para acompanhar em tempo real a consulta às regras do Recife e a persistência do plano.
          </p>
        </div>
      ) : (
        <ol className="divide-y divide-slate-100 max-h-[640px] overflow-y-auto pr-1">
          {actions.map((act) => (
            <li key={act.id} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {renderToolIcon(act.toolName)}
                  <span className="font-mono text-xs font-semibold text-[#0B2545] truncate">
                    {TOOL_LABELS[act.toolName] || act.toolName}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                  {formatTime(act.timestamp)}
                </span>
              </div>

              <p className="text-xs text-slate-700 leading-relaxed">
                {act.resultSummary}
              </p>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    act.status === 'success' ? 'text-[#166534]' : 'text-red-700'
                  }`}
                >
                  {act.status === 'success' ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  {act.status === 'success' ? 'Confirmado' : 'Rejeitado / Erro'}
                </span>
                {act.planId && act.planId !== 'none' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {act.planId}
                      {act.planVersion > 0 ? ` (v${act.planVersion})` : ''}
                    </span>
                  </>
                )}
                {act.dataSource && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[230px]" title={act.dataSource}>
                      {act.dataSource}
                    </span>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
};
