import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Activity, LogIn, LogOut, RotateCcw, Truck, Waves } from 'lucide-react';
import { AgentActivityPanel } from './components/AgentActivityPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ImpactView } from './components/ImpactView';
import { IntakeSubmitData, IntakeView } from './components/IntakeView';
import { PlansView } from './components/PlansView';
import { SolutionView } from './components/SolutionView';
import { LogisticsView } from './components/logistics/LogisticsView';
import { DonationsView } from './components/donations/DonationsView';
import type { CircularState } from './types/circular';
import { circularDemo, demoVehicle } from './lib/circularDemo';
import { loadCircular, saveCircular } from './lib/circularStorage';
import { deliveryRequests } from './lib/logistics/planner';
import {
  completePlanApi,
  fetchInitialState,
  sendAgentMessage,
  togglePlanTaskApi,
} from './lib/api';
import {
  auth,
  db,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  AgentProvider,
  AgentActionRecord,
  CATEGORY_LABELS,
  DisposalOptionsResult,
  DisposalPlan,
  EcoStationLocation,
  MaterialCategory,
  StrategyDiff,
  UrbanImpactMetrics,
} from './types/bora';

type ActiveTab = 'inicio' | 'solucao' | 'descartes' | 'impacto' | 'doacoes' | 'logistica';

const EMPTY_IMPACT: UrbanImpactMetrics = {
  totalPlansRegistered: 0,
  confirmedDisposals: 0,
  completedEstimatedVolumeM3: 0,
  activePlansCount: 0,
  replannedCount: 0,
  byCategory: [],
  byNeighborhood: [],
  storageProvider: 'Carregando...',
};

function computeClientImpact(
  plans: DisposalPlan[],
  storageProvider: string
): UrbanImpactMetrics {
  const confirmed = plans.filter((p) => p.status === 'COMPLETED_SELF_DECLARED');
  const active = plans.filter((p) => p.status !== 'COMPLETED_SELF_DECLARED');
  const replanned = plans.filter((p) => p.version > 1 || p.status === 'REPLANNED');
  const completedEstimatedVolumeM3 = Number(
    confirmed.reduce((acc, p) => acc + (Number(p.estimatedVolumeM3) || 0), 0).toFixed(2)
  );

  const catMap = new Map<string, number>();
  const nbMap = new Map<string, number>();
  for (const plan of plans) {
    const nb = (plan.neighborhood || 'Recife').trim();
    nbMap.set(nb, (nbMap.get(nb) || 0) + 1);
    for (const mat of plan.materials || []) {
      const cat = mat.category || 'desconhecido';
      catMap.set(cat, (catMap.get(cat) || 0) + 1);
    }
  }

  return {
    totalPlansRegistered: plans.length,
    confirmedDisposals: confirmed.length,
    completedEstimatedVolumeM3,
    activePlansCount: active.length,
    replannedCount: replanned.length,
    byCategory: Array.from(catMap.entries())
      .map(([category, count]) => ({
        category,
        label: CATEGORY_LABELS[category as MaterialCategory] || category,
        count,
      }))
      .sort((a, b) => b.count - a.count),
    byNeighborhood: Array.from(nbMap.entries())
      .map(([neighborhood, count]) => ({ neighborhood, count }))
      .sort((a, b) => b.count - a.count),
    storageProvider,
  };
}

function normalizeFirestoreTimestamp(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return String(val);
}

function DestinaeApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [circular, setCircular] = useState(loadCircular);
  const [resetCount, setResetCount] = useState(0);
  const requests = useMemo(() => deliveryRequests(circular.state.donations), [circular.state.donations]);
  const circularTab = activeTab === 'doacoes' || activeTab === 'logistica';

  function updateCircular(state: CircularState, restore = false) {
    const saved = saveCircular(state, restore ? undefined : circular.state);
    setCircular({ state, warning: saved ? '' : 'Não foi possível salvar todas as alterações neste navegador.' });
    if (restore) setResetCount(count => count + 1);
  }

  function restoreExamples() {
    if (window.confirm('Substituir doações, demandas, reservas e seleção de transporte pelos exemplos iniciais? Os planos de descarte serão mantidos.')) {
      updateCircular(circularDemo, true);
    }
  }

  function navigate(tab: ActiveTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [agentProvider, setAgentProvider] = useState<AgentProvider>('local');

  const [plans, setPlans] = useState<DisposalPlan[]>([]);
  const [activePlan, setActivePlan] = useState<DisposalPlan | null>(null);
  const [actions, setActions] = useState<AgentActionRecord[]>([]);
  const [impact, setImpact] = useState<UrbanImpactMetrics>(EMPTY_IMPACT);
  const [ecoStations, setEcoStations] = useState<EcoStationLocation[]>([]);
  const [dataSource, setDataSource] = useState('Portal Conecta Recife / Dados Abertos EMLURB');
  const [storageProvider, setStorageProvider] = useState('Conectando...');

  const [agentReply, setAgentReply] = useState('');
  const [lastOptions, setLastOptions] = useState<DisposalOptionsResult | null>(null);
  const [strategyDiff, setStrategyDiff] = useState<StrategyDiff | null>(null);
  const [history, setHistory] = useState<Array<{ role: 'user' | 'model'; text: string }>>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileActivityOpen, setMobileActivityOpen] = useState(false);

  // Firebase Auth listener
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, (current) => {
      setUser(current);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load initial state from backend (loads Ecoestações + user/session plans)
  const loadState = useCallback(async () => {
    try {
      const state = await fetchInitialState();
      setPlans(state.plans);
      setActions(state.actions);
      setImpact(state.impact);
      setEcoStations(state.ecoStations);
      setDataSource(state.dataSource);
      setStorageProvider(state.storageProvider);
      setAgentProvider(state.agentProvider);
      setActivePlan((prev) => {
        if (prev) {
          const updated = state.plans.find((p) => p.id === prev.id);
          return updated || state.plans[0] || null;
        }
        return state.plans[0] || null;
      });
    } catch (err) {
      console.error('Erro ao carregar estado inicial:', err);
    }
  }, []);

  useEffect(() => {
    if (!authReady) return;
    void loadState();
  }, [authReady, user?.uid, loadState]);

  // Real-time Firestore listener when user is authenticated with Firebase Auth
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid || !isFirebaseConfigured || !db) return;

    const plansQuery = query(
      collection(db, 'disposalPlans'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubPlans = onSnapshot(
      plansQuery,
      (snapshot) => {
        const synced: DisposalPlan[] = snapshot.docs
          .map((d) => {
            const raw = d.data();
            return {
              ...(raw as DisposalPlan),
              id: d.id,
              createdAt: normalizeFirestoreTimestamp(raw.createdAt),
              updatedAt: normalizeFirestoreTimestamp(raw.updatedAt),
              completedAt: raw.completedAt ? normalizeFirestoreTimestamp(raw.completedAt) : null,
              storageProvider: 'Firebase Firestore',
            };
          })
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));

        setPlans(synced);
        setStorageProvider('Firebase Firestore');
        setImpact(computeClientImpact(synced, 'Firebase Firestore'));
        setActivePlan((prev) => {
          if (prev) {
            return synced.find((p) => p.id === prev.id) || synced[0] || null;
          }
          return synced[0] || null;
        });
      },
      (err) => {
        console.warn('Firestore de planos indisponível; mantendo armazenamento local.', err);
        setStorageProvider('Arquivo local (JSON)');
        void loadState();
      }
    );

    const actionsQuery = query(
      collection(db, 'agentActions'),
      where('userId', '==', uid),
      limit(60)
    );
    const unsubActions = onSnapshot(
      actionsQuery,
      (snapshot) => {
        const syncedActions: AgentActionRecord[] = snapshot.docs
          .map((d) => {
            const raw = d.data();
            return {
              ...(raw as AgentActionRecord),
              id: d.id,
              timestamp: normalizeFirestoreTimestamp(raw.timestamp),
            };
          })
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
        setActions(syncedActions);
      },
      (err) => {
        console.warn('Firestore de ações indisponível; mantendo armazenamento local.', err);
        setStorageProvider('Arquivo local (JSON)');
        void loadState();
      }
    );

    return () => {
      unsubPlans();
      unsubActions();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível concluir o login Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutUser();
      setActivePlan(null);
      setAgentReply('');
      setStrategyDiff(null);
      setHistory([]);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleIntakeSubmit = async (data: IntakeSubmitData) => {
    setLoading(true);
    setError(null);
    setStrategyDiff(null);

    try {
      const res = await sendAgentMessage({
        ...data,
        history,
      });
      setAgentReply(res.reply);
      setActivePlan(res.activePlan);
      setPlans(res.allPlans);
      setActions(res.actions);
      setLastOptions(res.lastOptions);
      setStrategyDiff(res.strategyDiff);
      setStorageProvider(res.storageProvider);
      setAgentProvider(res.agentProvider);
      setDataSource(res.dataSource);
      setImpact(res.impact);
      setHistory((prev) => [
        ...prev.slice(-4),
        { role: 'user', text: data.message },
        { role: 'model', text: res.reply },
      ]);
      setActiveTab('solucao');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar o agente Destinaê.');
    } finally {
      setLoading(false);
    }
  };

  const handleReplan = async (planId: string, message: string) => {
    setLoading(true);
    setError(null);

    try {
      const res = await sendAgentMessage({
        message,
        activePlanId: planId,
        history,
      });
      setAgentReply(res.reply);
      setActivePlan(res.activePlan);
      setPlans(res.allPlans);
      setActions(res.actions);
      setLastOptions(res.lastOptions);
      setStrategyDiff(res.strategyDiff);
      setStorageProvider(res.storageProvider);
      setAgentProvider(res.agentProvider);
      setDataSource(res.dataSource);
      setImpact(res.impact);
      setHistory((prev) => [
        ...prev.slice(-4),
        { role: 'user', text: message },
        { role: 'model', text: res.reply },
      ]);
      setActiveTab('solucao');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao replanejar com o agente Destinaê.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleTask = async (planId: string, taskId: string) => {
    setError(null);
    try {
      const res = await togglePlanTaskApi(planId, taskId);
      setActivePlan(res.plan);
      setPlans(res.allPlans);
      setImpact(res.impact);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar tarefa.');
    }
  };

  const handleConfirmComplete = async (planId: string) => {
    setError(null);
    try {
      const res = await completePlanApi(planId);
      setActivePlan(res.plan);
      setPlans(res.allPlans);
      setActions(res.actions);
      setImpact(res.impact);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao confirmar descarte.');
    }
  };

  const handleSelectPlan = (plan: DisposalPlan) => {
    setActivePlan(plan);
    setStrategyDiff(null);
    setActiveTab('solucao');
  };

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'inicio', label: 'Descarte' },
    { id: 'doacoes', label: 'Doações' },
    { id: 'logistica', label: 'Logística' },
    { id: 'solucao', label: 'Solução' },
    { id: 'descartes', label: 'Meus descartes' },
    { id: 'impacto', label: 'Impacto' },
  ];

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0B1F33] flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => navigate('inicio')}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Waves className="w-5 h-5 text-[#166534] shrink-0" />
            <span>Destinaê</span>
          </button>
          <span className="inline-flex items-center whitespace-nowrap rounded-full bg-amber-100 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-amber-900 sm:px-2.5 sm:text-[10px]">
            Demo · {agentProvider === 'local' ? 'Local' : 'Gemini'}
          </span>

          <nav
            aria-label="Navegação principal"
            className="hidden lg:flex items-center gap-4 xl:gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigate(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#0B2545] text-[#0B2545] font-semibold'
                      : 'border-transparent text-slate-600 hover:text-[#0B2545]'
                  }`}
                >
                  {item.label}
                  {item.id === 'descartes' && plans.length > 0 ? ` (${plans.length})` : ''}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                title={`Conectado como ${user.email || user.displayName} (Firebase Firestore)`}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-300 text-[#0B2545] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[120px] truncate">
                  {user.displayName?.split(' ')[0] || 'Conta Google'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500" />
              </button>
            ) : isFirebaseConfigured ? (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-xl bg-[#0B2545] text-white hover:bg-[#133B66] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                <LogIn className="w-3.5 h-3.5" />
                Entrar com Google
              </button>
            ) : null}
          </div>
        </div>

        <nav
          aria-label="Navegação mobile"
          className="lg:hidden border-t border-slate-100 px-2 grid grid-cols-3 sm:grid-cols-6"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate(item.id)}
                className={`py-2.5 text-xs border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#0B2545] text-[#0B2545] font-semibold'
                    : 'border-transparent text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {!circularTab && (
          <button type="button" aria-expanded={mobileActivityOpen} onClick={() => setMobileActivityOpen(v => !v)}
            className="xl:hidden mb-4 inline-flex items-center gap-2 text-sm font-medium text-mangrove-700 cursor-pointer">
            <Activity size={16} /> Atividade do descarte ({actions.length})
          </button>
        )}
        {!circularTab && mobileActivityOpen && (
          <div className="xl:hidden mb-6">
            <AgentActivityPanel actions={actions} loading={loading} />
          </div>
        )}

        <div className={circularTab ? 'mx-auto max-w-6xl' : 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start'}>
          <div className="min-w-0">
            {circularTab && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-sm">
                <button type="button" onClick={() => navigate(activeTab === 'doacoes' ? 'logistica' : 'doacoes')}
                  className="inline-flex items-center gap-2 py-1 font-semibold text-mangrove-700 cursor-pointer hover:underline">
                  <Truck size={17} />
                  {activeTab === 'doacoes' ? `Ver pedidos de transporte (${requests.length})` : 'Ver doações e reservas'}
                </button>
                <button type="button" onClick={restoreExamples}
                  className="inline-flex items-center gap-2 py-1 text-slate-600 cursor-pointer hover:underline">
                  <RotateCcw size={15} /> Restaurar exemplos
                </button>
                {circular.warning && <p role="alert" className="w-full text-amber-800">{circular.warning}</p>}
              </div>
            )}
            {activeTab === 'doacoes' && (
              <DonationsView key={resetCount} state={circular.state} onChange={updateCircular} />
            )}
            {activeTab === 'logistica' && (
              <LogisticsView key={resetCount} requests={requests} vehicle={demoVehicle} />
            )}

            {activeTab === 'inicio' && (
              <IntakeView
                loading={loading}
                error={error}
                ecoStations={ecoStations}
                dataSource={dataSource}
                storageProvider={storageProvider}
                agentProvider={agentProvider}
                onSubmit={handleIntakeSubmit}
              />
            )}

            {activeTab === 'solucao' && (
              <SolutionView
                plan={activePlan}
                agentReply={agentReply}
                lastOptions={lastOptions}
                strategyDiff={strategyDiff}
                dataSource={dataSource}
                storageProvider={storageProvider}
                loading={loading}
                error={error}
                onReplan={handleReplan}
                onToggleTask={handleToggleTask}
                onConfirmComplete={handleConfirmComplete}
                onGoToIntake={() => setActiveTab('inicio')}
              />
            )}

            {activeTab === 'descartes' && (
              <PlansView
                plans={plans}
                storageProvider={storageProvider}
                loading={loading}
                onSelectPlan={handleSelectPlan}
                onReplan={handleReplan}
                onConfirmComplete={handleConfirmComplete}
                onGoToIntake={() => setActiveTab('inicio')}
              />
            )}

            {activeTab === 'impacto' && <ImpactView impact={impact} />}
          </div>

          {!circularTab && (
            <div className="hidden xl:block sticky top-24">
              <AgentActivityPanel actions={actions} loading={loading} />
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Destinaê · Demonstração local de economia circular no Recife</span>
          <span>Dados de descarte da EMLURB e do Portal Conecta Recife</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DestinaeApp />
    </ErrorBoundary>
  );
}
