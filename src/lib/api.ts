import {
  AgentProvider,
  AgentActionRecord,
  AgentTurnResponse,
  DisposalPlan,
  EcoStationLocation,
  UrbanImpactMetrics,
} from '../types/bora';
import { auth } from './firebase';

const SESSION_KEY = 'bora_recife_session_id';

export function getOrCreateGuestSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{12,64}$/.test(existing)) {
      return existing;
    }
    const fresh =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(SESSION_KEY, fresh);
    return fresh;
  } catch {
    return `mem_${Date.now().toString(36)}`;
  }
}

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'X-Bora-Session': getOrCreateGuestSessionId(),
  };

  if (auth?.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    } catch {
      // Fallback to session header if token retrieval fails transiently
    }
  }
  return headers;
}

async function parseApiJson<T>(res: Response, fallbackMessage: string): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();

  let parsed: unknown = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const preview = rawText.trim().slice(0, 120);
      console.error('[Destinaê API] Non-JSON response received:', {
        url: res.url,
        status: res.status,
        redirected: res.redirected,
        contentType,
        preview,
      });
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
  const headers = await buildAuthHeaders();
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
  image?: {
    mimeType: string;
    base64Data: string;
  };
  history?: Array<{ role: 'user' | 'model'; text: string }>;
}

export async function sendAgentMessage(
  input: SendAgentMessageInput
): Promise<AgentTurnResponse & { impact: UrbanImpactMetrics }> {
  const headers = await buildAuthHeaders();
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
  const headers = await buildAuthHeaders();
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
  const headers = await buildAuthHeaders();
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
