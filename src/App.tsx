import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChartNoAxesColumn, ClipboardList, HandHeart, MapPin, Menu, RotateCcw, Route, Trash2, X } from 'lucide-react';
import { BrandMark } from './components/BrandMark';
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
    setMenuOpen(false);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'instant' });
    requestAnimationFrame(() => document.querySelector('main')?.focus({ preventScroll: true }));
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
  const [menuOpen, setMenuOpen] = useState(false);

  const [initializing, setInitializing] = useState(true);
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
    } finally {
      setInitializing(false);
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
      // Uma consulta incompleta pode devolver o último plano da sessão.
      const previous = plans.some(p => p.id === res.activePlan?.id);
      setActivePlan(previous ? null : res.activePlan);
      setPlans(res.allPlans);
      setActions(res.actions);
      setLastOptions(res.lastOptions);
      setStrategyDiff(res.strategyDiff);
      setStorageProvider(res.storageProvider);
      setAgentProvider(res.agentProvider);
      setDataSource(res.dataSource);
      setImpact(res.impact);
      navigate('solucao');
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
      navigate('solucao');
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
      if (activePlan?.id !== planId) {
        setStrategyDiff(null);
        setLastOptions(null);
        setAgentReply('');
      }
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
    if (activePlan?.id !== plan.id) {
      setStrategyDiff(null);
      setLastOptions(null);
      setAgentReply('');
    }
    navigate('solucao');
  };

  const navItems = [
    { id: 'inicio', label: 'Descarte', icon: Trash2 },
    { id: 'doacoes', label: 'Doações', icon: HandHeart },
    { id: 'logistica', label: 'Logística', icon: Route },
    { id: 'descartes', label: 'Meus descartes', icon: ClipboardList },
    { id: 'impacto', label: 'Impacto', icon: ChartNoAxesColumn },
  ] as const;
  const current = activeTab === 'solucao' ? 'inicio' : activeTab;

  return (
    <div className="site" onKeyDown={event => {
      if (menuOpen && event.key === 'Escape') {
        setMenuOpen(false);
        document.getElementById('menu-toggle')?.focus();
      }
    }}>
      <header className="site-header">
        <div className="shell masthead">
          <button className="brand" onClick={() => navigate('inicio')} aria-label="Destinaê, início">
            <BrandMark size={36} />Destinaê
          </button>
          <span className="demo">Demonstração</span>
          <button id="menu-toggle" className="menu-toggle" onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen} aria-controls="nav" aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}>
            {menuOpen ? <X /> : <Menu />}
          </button>
          <nav id="nav" aria-label="Navegação principal" className={menuOpen ? 'expanded' : ''}>
            {navItems.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => navigate(id)} aria-current={current === id ? 'page' : undefined}>
                <Icon size={18} />{label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main tabIndex={-1} className={circularTab ? 'shell wide' : 'shell reading'}>
        {circular.warning && circularTab && <p role="alert">{circular.warning}</p>}
        {activeTab === 'doacoes' && (
          <DonationsView key={resetCount} state={circular.state} onChange={updateCircular} />
        )}
        {activeTab === 'logistica' && (
          <LogisticsView key={resetCount} requests={requests} vehicle={demoVehicle} />
        )}

        {activeTab === 'inicio' && (
          <IntakeView
            loading={loading || initializing}
            error={error}
            onSolution={activePlan || agentReply ? () => navigate('solucao') : undefined}
            ecoStations={ecoStations}
            dataSource={dataSource}
            agentProvider={agentProvider}
            onSubmit={handleIntakeSubmit}
          />
        )}

        {activeTab === 'solucao' && (
          <SolutionView
            key={activePlan ? `${activePlan.id}-${activePlan.version}` : undefined}
            plan={activePlan}
            actions={actions}
            agentReply={agentReply}
            lastOptions={lastOptions}
            strategyDiff={strategyDiff}
            dataSource={dataSource}
            storageProvider={storageProvider}
            loading={loading || initializing}
            error={error}
            onReplan={handleReplan}
            onToggleTask={handleToggleTask}
            onConfirmComplete={handleConfirmComplete}
            onGoToIntake={() => navigate('inicio')}
          />
        )}

        {activeTab === 'descartes' && (
          <PlansView
            plans={plans}
            error={error}
            loading={loading || initializing}
            onSelectPlan={handleSelectPlan}
            onReplan={handleReplan}
            onConfirmComplete={handleConfirmComplete}
            onGoToIntake={() => navigate('inicio')}
          />
        )}

        {activeTab === 'impacto' && <ImpactView impact={impact} />}

        {circularTab ? (
          <div className="row spread utilities">
            <button className="link" onClick={() => navigate(activeTab === 'doacoes' ? 'logistica' : 'doacoes')}>
              {activeTab === 'doacoes' ? `Ver pedidos de transporte (${requests.length})` : 'Ver doações e reservas'}
              <ArrowRight size={16} />
            </button>
            <button className="quiet" onClick={restoreExamples}><RotateCcw size={15} />Restaurar exemplos</button>
          </div>
        ) : activeTab !== 'solucao' && (
          <AgentActivityPanel key={activeTab} actions={actions} loading={loading} storageProvider={storageProvider} dataSource={dataSource} />
        )}
      </main>

      <footer>
        <div className="shell row spread">
          <span className="row"><MapPin size={15} />Recife, PE</span>
          <span>Projeto independente com dados públicos da EMLURB e do Conecta Recife.</span>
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
