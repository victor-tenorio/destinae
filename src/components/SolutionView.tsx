import React, { useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, CheckCircle2, ClipboardCheck,
  ExternalLink, Info, MapPin, RefreshCw, Truck, Phone, Split,
} from 'lucide-react';
import {
  AgentActionRecord, CATEGORY_LABELS, DisposalOptionsResult, DisposalPlan,
  MaterialCategory, OFFICIAL_RECIFE_URLS as urls, StrategyDiff,
} from '../types/bora';
import { AgentActivityPanel } from './AgentActivityPanel';
import { Disclosure } from './Disclosure';

export const SIMULATE_UNFORESEEN_TEXT =
  'Fiquei sem transporte para levar os materiais até a Ecoestação.';

interface SolutionViewProps {
  actions: AgentActionRecord[];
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

export const strategyNames = {
  ECO_STATION: 'Entrega em Ecoestação',
  HOME_COLLECTION: 'Coleta domiciliar',
  MULTIPLE_DESTINATIONS: 'Separação por tipo de resíduo',
  OFFICIAL_GUIDANCE_REQUIRED: 'Orientação da EMLURB',
};

function recommendation(plan: DisposalPlan) {
  const { strategy, destination, estimatedVolumeM3, transportAvailable } = plan;
  switch (strategy) {
    case 'ECO_STATION':
      return {
        Icon: MapPin,
        reason: 'Os materiais são aceitos e o volume está dentro do limite diário de 1 m³.',
        action: 'Abrir no mapa',
        url: 'https://www.google.com/maps/search/?api=1&query=' +
          encodeURIComponent(`${destination.name}, ${destination.address}, Recife - PE`),
        notice: 'Separe os materiais e confirme o horário antes de sair.',
      };
    case 'HOME_COLLECTION':
      return {
        Icon: Truck,
        reason: estimatedVolumeM3 > 1
          ? 'O volume ultrapassa o limite diário de 1 m³ da Ecoestação.'
          : !transportAvailable
            ? 'Você está sem transporte próprio e os materiais podem ser avaliados para coleta no imóvel.'
            : 'Os materiais são compatíveis com a coleta no imóvel, sujeita à avaliação da EMLURB.',
        action: 'Solicitar coleta no portal oficial',
        url: urls.homeCollectionSchedule,
        notice: 'Agende no portal da Prefeitura ou pelo 156. O Destinaê não realiza agendamentos.',
      };
    case 'MULTIPLE_DESTINATIONS':
      return {
        Icon: Split,
        reason: 'Os materiais têm regras de recebimento diferentes. Separe os itens antes do descarte.',
        action: 'Consultar Recife Limpa',
        url: urls.recifeLimpa,
        notice: 'Confirme com a Central 156 o destino de cada material antes de descartá-lo.',
      };
    case 'OFFICIAL_GUIDANCE_REQUIRED':
      return {
        Icon: Phone,
        reason: 'Não foi possível indicar um destino comum para este descarte.',
        action: 'Consultar Recife Limpa',
        url: urls.recifeLimpa,
        notice: 'Ligue 156 antes de descartar. Não encaminhe os materiais ao descarte comum sem orientação.',
      };
  }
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
        <strong key={match.index} className="font-semibold text-ink">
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
          className="font-mono text-xs bg-slate-200/70 text-ink px-1.5 py-0.5 rounded"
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
            className="text-accent font-medium underline hover:text-ink"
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
    <div className="space-y-2 text-sm text-ink leading-relaxed">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return null;
        if (/^-{3,}$/.test(line)) {
          return <hr key={idx} className="border-slate-200 my-2" />;
        }
        if (line.startsWith('### ') || line.startsWith('## ')) {
          const heading = line.replace(/^#{2,3}\s+/, '');
          return (
            <h4 key={idx} className="font-display text-sm font-bold text-ink pt-1.5">
              {renderInlineFormatted(heading)}
            </h4>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span aria-hidden="true" className="text-accent font-bold mt-0.5">·</span>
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
  actions,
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

  if (!plan) {
    return (
      <>
        <section className="surface pad stack">
          <h1>{agentReply ? 'Complete sua descrição' : 'Solução de descarte'}</h1>
          {loading ? <p role="status">Consultando opções…</p> :
            agentReply ? <FormattedAgentMessage text={agentReply} /> : <p>Descreva os materiais para receber uma recomendação.</p>}
          {error && <p role="alert">{error}</p>}
          {lastOptions?.restrictions.map(text => <p key={text}>{text}</p>)}
          <button className="primary" onClick={onGoToIntake}>
            {agentReply ? 'Complementar informações' : 'Ir para Descarte'}<ArrowRight size={18} />
          </button>
        </section>
        <AgentActivityPanel actions={actions} loading={loading} storageProvider={storageProvider} dataSource={dataSource} />
      </>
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

  const completed = plan.status === 'COMPLETED_SELF_DECLARED';
  const done = plan.tasks.filter(t => t.status === 'DONE').length;
  const { Icon, reason, action, url, notice } = recommendation(plan);
  const changedStrategy = plan.previousVersions.some(v => v.strategy !== plan.strategy);
  const station = plan.strategy === 'ECO_STATION';
  const home = plan.strategy === 'HOME_COLLECTION';
  const restrictions = lastOptions?.restrictions.filter(text =>
    !(home && plan.estimatedVolumeM3 > 1 && text.includes('limite diário das Ecoestações'))
  );
  const origin = { residencial: 'Residência', estabelecimento: 'Estabelecimento', via_publica: 'Via pública' };
  const alternativeStations = lastOptions?.compatibleLocations.filter(loc => loc.id !== plan.destination.id);

  return (
    <>
      <button className="quiet mb-4" onClick={onGoToIntake}><ArrowLeft size={16} />Descarte</button>
      <section className="surface pad solution">
        <p className="eyebrow">{completed ? 'Descarte concluído' : plan.status === 'REPLANNED' ? 'Plano atualizado' : 'Sua solução'}</p>
        <h1>{strategyNames[plan.strategy]}</h1>
        <p className="lead">{reason}</p>
        <p className="context">
          {plan.neighborhood} · {plan.estimatedVolumeM3.toLocaleString('pt-BR')} m³ · {plan.transportAvailable ? 'Com transporte próprio' : 'Sem transporte próprio'}
        </p>
        {derivedDiff && <p className="change">
          Plano anterior · {strategyNames[derivedDiff.previousStrategy]}. Compare nos detalhes.
        </p>}

        <div className="destination">
          <Icon size={22} />
          <div>
            <h2>{plan.destination.name}</h2>
            {(station || plan.strategy === 'MULTIPLE_DESTINATIONS') &&
              <p>{plan.destination.address}<br />{plan.destination.hours}</p>}
          </div>
        </div>
        {restrictions?.map(text => <p className="notice" key={text}>{text}</p>)}
        {!lastOptions && !station && !home && <p className="notice">
          Ecoestações não recebem eletrônicos, resíduos hospitalares ou industriais. A coleta comum não atende resíduos perigosos.
        </p>}
        <p className="notice"><Info size={17} />{notice}</p>
        {changedStrategy && !completed && <p className="notice">A lista mantém tarefas do plano anterior. Siga apenas as que se aplicam à recomendação atual.</p>}
        {completed && <p className="change">Conclusão informada por você, sem comprovação oficial da Prefeitura.</p>}
        {error && <p role="alert">{error}</p>}
        <div className="row actions">
          <a href={url} target="_blank" rel="noopener noreferrer" className={completed ? 'secondary' : 'primary'}>
            {action}<ExternalLink size={16} />
          </a>
          {!completed && <>
            <button className="quiet" disabled={loading} aria-expanded={showReplanForm}
              onClick={() => setShowReplanForm(v => !v)}><RefreshCw size={16} />Minha situação mudou</button>
            <button className="quiet" disabled={loading || completing} onClick={handleComplete}>
              <CheckCircle2 size={17} />{completing ? 'Confirmando…' : 'Confirmar descarte'}
            </button>
          </>}
        </div>
        {!completed && showReplanForm && (
          <form className="stack replan" onSubmit={handleSubmitReplan}>
            <label>O que mudou?
              <textarea className="field" rows={3} value={replanMessage} disabled={loading} maxLength={4000}
                placeholder="Ex. Fiquei sem transporte para levar os materiais."
                onChange={e => setReplanMessage(e.target.value)} />
            </label>
            <div className="row">
              <button className="primary" type="submit" disabled={loading || !replanMessage.trim()}>
                {loading ? 'Atualizando…' : 'Enviar atualização'}<ArrowRight size={16} />
              </button>
              <button className="quiet" type="button" disabled={loading} onClick={() => setShowReplanForm(false)}>Cancelar</button>
              {station && <button className="link" type="button" disabled={loading} onClick={handleOpenSimulateUnforeseen}>Simular imprevisto</button>}
            </div>
          </form>
        )}
      </section>

      <Disclosure title="Detalhes da recomendação" icon={Info}>
        {derivedDiff && (
          <div>
            <h3>Mudança de estratégia</h3>
            <p>Antes · {strategyNames[derivedDiff.previousStrategy]} · {derivedDiff.previousDestinationName}</p>
            <p>Agora · {strategyNames[derivedDiff.newStrategy]} · {derivedDiff.newDestinationName}</p>
            <p>{derivedDiff.changeReason}</p>
          </div>
        )}
        <p>Origem · {origin[plan.origin as keyof typeof origin] ?? plan.origin}</p>
        {plan.materials.map((item, index) => {
          const category = CATEGORY_LABELS[item.category as MaterialCategory];
          return <p key={index}>{item.name}{category && category !== item.name && ' · ' + category}</p>;
        })}
        {!station && <p>{plan.destination.address} · {plan.destination.hours}</p>}
        {lastOptions?.eligibilityConditions.map(text => <p key={text}>{text}</p>)}
        {!!alternativeStations?.length && <h3>Outras unidades compatíveis</h3>}
        {alternativeStations?.map(loc => (
          <p key={loc.id}><a href={loc.navigationUrl} target="_blank" rel="noopener noreferrer">{loc.name}</a> · {loc.address}</p>
        ))}
      </Disclosure>

      <Disclosure title="Tarefas do plano" icon={ClipboardCheck}
        note={`${done} de ${plan.tasks.length} ${plan.tasks.length === 1 ? 'tarefa concluída' : 'tarefas concluídas'}`}>
        {plan.tasks.map(task => (
          <label className="task" key={task.id}>
            <input type="checkbox" checked={task.status === 'DONE'} disabled={completed || loading}
              onChange={() => onToggleTask(plan.id, task.id)} />
            <span>{task.title}<span className="meta block">{task.description}</span></span>
          </label>
        ))}
      </Disclosure>

      <Disclosure title="Regras e fontes oficiais" icon={BookOpen}>
        {lastOptions ? [...lastOptions.applicableRules, ...lastOptions.restrictions, ...lastOptions.warnings.filter(w => !w.includes('CKAN'))]
          .map(text => <p key={text}>{text}</p>) : <p>{plan.reason}</p>}
        <p>O Destinaê não realiza agendamentos nem emite protocolos. Confirme os dados com a EMLURB pelo 156.</p>
        <div className="row">
          <a href={urls.ecoStationsPortal} target="_blank" rel="noopener noreferrer">Ecoestações</a>
          <a href={urls.ecoStationsMap} target="_blank" rel="noopener noreferrer">Mapa oficial</a>
          <a href={urls.homeCollectionInfo} target="_blank" rel="noopener noreferrer">Coleta domiciliar</a>
          <a href={urls.homeCollectionSchedule} target="_blank" rel="noopener noreferrer">Agendamento</a>
          <a href={urls.recifeLimpa} target="_blank" rel="noopener noreferrer">Recife Limpa</a>
        </div>
      </Disclosure>

      <AgentActivityPanel actions={actions} loading={loading} dataSource={dataSource} storageProvider={plan.storageProvider || storageProvider}>
        <h3>Plano {plan.id} · Versão {plan.version}</h3>
        {plan.previousVersions.map(v => (
          <p key={v.version}>Versão {v.version} · {strategyNames[v.strategy]} · {v.destinationName} · {new Date(v.changedAt).toLocaleString('pt-BR')}<br />{v.changeReason}</p>
        ))}
        {agentReply && <FormattedAgentMessage text={agentReply.replace(/ECO_STATION|HOME_COLLECTION|MULTIPLE_DESTINATIONS|OFFICIAL_GUIDANCE_REQUIRED/g,
          key => strategyNames[key as keyof typeof strategyNames])} />}
        {lastOptions?.warnings.filter(w => w.includes('CKAN')).map(text => <p key={text}>{text}</p>)}
      </AgentActivityPanel>
    </>
  );
};
