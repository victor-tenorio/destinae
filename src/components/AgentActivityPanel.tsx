import type { ReactNode } from 'react';
import { History } from 'lucide-react';
import type { AgentActionRecord, AgentToolName } from '../types/bora';
import { Disclosure } from './Disclosure';

interface AgentActivityPanelProps {
  actions: AgentActionRecord[];
  loading: boolean;
  storageProvider: string;
  dataSource: string;
  children?: ReactNode;
}

const labels: Record<AgentToolName, string> = {
  local_analysis: 'Análise dos materiais',
  gemini_analysis: 'Análise da solicitação',
  check_disposal_options: 'Consulta às regras de descarte',
  create_disposal_plan: 'Criação do plano',
  get_disposal_plan: 'Consulta ao plano',
  update_disposal_plan: 'Atualização do plano',
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AgentActivityPanel({ actions, loading, storageProvider, dataSource, children }: AgentActivityPanelProps) {
  return (
    <Disclosure icon={History} title={children ? 'Histórico e informações técnicas' : 'Atividade do descarte'}>
      {children}
      <h3>Atividade desta sessão</h3>
      {loading && <p role="status">Consultando opções…</p>}
      {!loading && !actions.length && <p>Ainda não há atividades.</p>}
      <ol>
        {actions.map(action => (
          <li key={action.id}>
            <Disclosure title={labels[action.toolName]} note={
              <span className={action.status === 'error' ? 'failure' : ''}>
                {formatTime(action.timestamp)} · {action.status === 'error' ? 'Erro' : 'Sucesso'}
              </span>
            }>
              <p>{action.resultSummary}</p>
              <p className="meta">{action.toolName} · {action.id} · {action.dataSource}</p>
              {action.planId && <p>Plano {action.planId} · Versão {action.planVersion}</p>}
            </Disclosure>
          </li>
        ))}
      </ol>
      <p className="meta">Armazenamento · {storageProvider}</p>
      <p className="meta">Fonte · {dataSource}</p>
    </Disclosure>
  );
}
