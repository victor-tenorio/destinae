import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { AgentActivityPanel } from './AgentActivityPanel';
import { SolutionView } from './SolutionView';
import { LogisticsView } from './logistics/LogisticsView';
import { circularDemo, demoVehicle } from '../lib/circularDemo';
import { deliveryRequests } from '../lib/logistics/planner';
import type { DisposalPlan } from '../types/bora';

const plan: DisposalPlan = {
  id: 'plano-interno', userId: 'demo', neighborhood: 'Casa Forte', origin: 'residencial',
  estimatedVolumeM3: 1.5, transportAvailable: false, strategy: 'HOME_COLLECTION',
  materials: [{ name: 'Sofá', category: 'movel_volumoso' }],
  destination: { id: 'coleta', name: 'Serviço de coleta', address: 'Recife', hours: 'Sob consulta' },
  tasks: [{ id: 't1', title: 'Solicitar avaliação', description: '', status: 'PENDING' }],
  status: 'ACTIVE', officialServiceUrl: '', reason: 'Regras completas',
  createdAt: '', updatedAt: '', version: 1, previousVersions: [],
};

const activity = { loading: false, storageProvider: 'arquivo-local', dataSource: 'fonte-técnica', actions: [] };
const noop = async () => {};

function solution(current: DisposalPlan | null, reply = '') {
  return renderToStaticMarkup(
    <SolutionView {...activity} plan={current} agentReply={reply} lastOptions={null} strategyDiff={null}
      error={null} onReplan={noop} onToggleTask={noop} onConfirmComplete={noop} onGoToIntake={noop} />
  );
}

test('a atividade usa expansão nativa fechada e mantém os dados técnicos', () => {
  const html = renderToStaticMarkup(<AgentActivityPanel {...activity} />);
  assert.match(html, /^<details[^>]*><summary>/);
  assert.doesNotMatch(html, /<details[^>]*\bopen/);
  assert.match(html, /arquivo-local/);
});

test('a solução prioriza a decisão e mantém as quatro seções fechadas', () => {
  const html = solution(plan);
  const first = html.split('<details')[0];
  assert.match(first, /limite diário/);
  assert.match(first, /Solicitar coleta no portal oficial/);
  assert.match(first, /não realiza agendamentos/);
  assert.doesNotMatch(first, /plano-interno|arquivo-local|Regras completas|HOME_COLLECTION/);
  assert.equal(html.match(/<details/g)?.length, 4);
  assert.doesNotMatch(html, /<details[^>]*\bopen/);
  assert.match(html, /0 de 1 tarefa concluída/);
  assert.match(html, /plano-interno/);
});

test('a justificativa de coleta acompanha os dados do plano', () => {
  const html = solution({ ...plan, estimatedVolumeM3: 0.5 });
  assert.match(html, /sem transporte próprio/);
  assert.doesNotMatch(html, /ultrapassa o limite/);
});

test('uma orientação sem plano permite complementar a descrição', () => {
  const html = solution(null, 'Informe o volume.');
  assert.match(html, /Informe o volume/);
  assert.match(html, /Complementar informações/);
  assert.doesNotMatch(html, /Confirmar descarte/);
});

test('a conclusão mantém o checklist consultável e bloqueia novas confirmações', () => {
  const html = solution({ ...plan, status: 'COMPLETED_SELF_DECLARED' });
  assert.match(html, /Descarte concluído/);
  assert.match(html, /<input[^>]*disabled/);
  assert.doesNotMatch(html, /Confirmar descarte/);
});

test('a logística mantém custos e incompatibilidades visíveis com itinerários fechados', () => {
  const requests = deliveryRequests(circularDemo.donations);
  const html = renderToStaticMarkup(
    <LogisticsView requests={[...requests, { ...requests[0], id: 'grande', volumeM3: 4 }]} vehicle={demoVehicle} />
  );
  const first = html.split('<details')[0];
  assert.match(first, /73,68/);
  assert.match(first, /Fora do cálculo/);
  assert.doesNotMatch(first, /Carga após cada parada/);
  assert.match(html, /Carga após cada parada/);
  assert.doesNotMatch(html, /<details[^>]*\bopen/);
});
