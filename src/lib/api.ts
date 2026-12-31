import {
  AgentProvider,
  AgentActionRecord,
  AgentTurnResponse,
  DisposalPlan,
  EcoStationLocation,
  UrbanImpactMetrics,
} from '../types/bora';

const headers = {
  Accept: 'application/json',
  'Content-Type': 'application/json',
};

async function parseApiJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();

  let parsed: unknown = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(
        `A API retornou uma resposta inesperada (${contentType || 'sem Content-Type'}, HTTP ${res.status}) em vez de JSON. Recarregue a página e tente novamente.`
      );
    }
  }

  if (!res.ok) {
    const errObj = parsed as { error?: string } | null;
    throw new Error(errObj?.error || `${fallbackMessage} (HTTP ${res.status})`);
  }

  if (parsed === null || typeof parsed !== 'object') {
    throw new Error(`${fallbackMessage} (resposta JSON vazia)`);
  }

  return parsed as T;
}

export interface InitialStatePayload {
  agentProvider: AgentProvider;
  plans: DisposalPlan[];
  actions: AgentActionRecord[];
  impact: UrbanImpactMetrics;
  storageProvider: string;
  ecoStations: EcoStationLocation[];
  dataSource: string;
  usedFallback: boolean;
}

export async function fetchInitialState(): Promise<InitialStatePayload> {
  const res = await fetch('/api/state', {
    headers,
    credentials: 'same-origin',
  });
  return parseApiJson<InitialStatePayload>(res, 'Falha ao carregar estado do Destinaê.');
}

export interface SendAgentMessageInput {
  message: string;
  neighborhood?: string;
  estimatedVolumeM3?: number;
  transportAvailable?: boolean;
  origin?: string;
  monthlyVolumeAlreadyCollectedM3?: number;
  activePlanId?: string;
}

export async function sendAgentMessage(
  input: SendAgentMessageInput
): Promise<AgentTurnResponse & { impact: UrbanImpactMetrics }> {
  const res = await fetch('/api/agent', {
    method: 'POST',
    headers,
    credentials: 'same-origin',
    body: JSON.stringify(input),
  });
  return parseApiJson<AgentTurnResponse & { impact: UrbanImpactMetrics }>(
    res,
    'O agente Destinaê encontrou um erro ao processar sua solicitação.'
  );
}

export async function togglePlanTaskApi(
  planId: string,
  taskId: string
): Promise<{ plan: DisposalPlan; allPlans: DisposalPlan[]; impact: UrbanImpactMetrics }> {
  const res = await fetch(
    `/api/plans/${encodeURIComponent(planId)}/tasks/${encodeURIComponent(taskId)}/toggle`,
    {
      method: 'POST',
      headers,
      credentials: 'same-origin',
    }
  );
  return parseApiJson<{ plan: DisposalPlan; allPlans: DisposalPlan[]; impact: UrbanImpactMetrics }>(
    res,
    'Erro ao atualizar tarefa.'
  );
}

export async function completePlanApi(
  planId: string
): Promise<{
  plan: DisposalPlan;
  allPlans: DisposalPlan[];
  actions: AgentActionRecord[];
  impact: UrbanImpactMetrics;
}> {
  const res = await fetch(`/api/plans/${encodeURIComponent(planId)}/complete`, {
    method: 'POST',
    headers,
    credentials: 'same-origin',
  });
  return parseApiJson<{
    plan: DisposalPlan;
    allPlans: DisposalPlan[];
    actions: AgentActionRecord[];
    impact: UrbanImpactMetrics;
  }>(res, 'Erro ao confirmar descarte.');
}
