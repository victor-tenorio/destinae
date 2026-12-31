import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RotateCcw, Truck, Waves } from 'lucide-react';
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
  AgentProvider,
  AgentActionRecord,
  DisposalOptionsResult,
  DisposalPlan,
  EcoStationLocation,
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

function DestinaeApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('inicio');
  const [circular, setCircular] = useState(loadCircular);
  const [resetCount, setResetCount] = useState(0);
  const requests = useMemo(() => deliveryRequests(circular.state.donations), [circular.state.donations]);
  const circularTab = activeTab === 'doacoes' || activeTab === 'logistica';

  function updateCircular(state: CircularState, restore = false) {
    if (state.donations.length > 50 || state.demands.length > 50) {
      throw new Error('A demonstração aceita até 50 doações e 50 demandas.');
    }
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mobileActivityOpen, setMobileActivityOpen] = useState(false);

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
      setError(err instanceof Error ? err.message : 'Não foi possível carregar os planos.');
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const handleIntakeSubmit = async (data: IntakeSubmitData) => {
    setLoading(true);
    setError(null);
    setStrategyDiff(null);

    try {
      const res = await sendAgentMessage({
        ...data,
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
