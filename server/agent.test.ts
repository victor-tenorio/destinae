import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalAgentDecision, getAgentProvider, type AgentRequestPayload } from './agent.ts';
import {
  VERIFIED_CONECTA_ECO_STATIONS,
  type RecifeDatasetResult,
} from './recifeData.ts';

const DATASET: RecifeDatasetResult = {
  ecoStations: VERIFIED_CONECTA_ECO_STATIONS,
  ckanRowsCount: 0,
  dataSource: 'Base pública verificada de teste',
  usedFallback: true,
  fetchedAt: '2026-12-05T12:00:00.000Z',
};

test('provedor local aplica regras determinísticas e seleciona Ecoestação compatível', () => {
  const input: AgentRequestPayload = {
    message: 'Tenho um sofá velho e entulho de reforma. Tenho transporte disponível.',
    neighborhood: 'Pina',
    estimatedVolumeM3: 0.8,
    transportAvailable: true,
    origin: 'residencial',
  };

  const decision = buildLocalAgentDecision(input, DATASET);

  assert.equal(decision.canCreatePlan, true);
  assert.deepEqual(
    decision.materials.map((material) => material.category),
    ['movel_volumoso', 'entulho_pequena_obra']
  );
  assert.equal(decision.strategy, 'ECO_STATION');
  assert.equal(decision.destination.name, 'Ecoestação Via Mangue');
});

test('provedor local encaminha material hospitalar à orientação oficial', () => {
  const decision = buildLocalAgentDecision(
    {
      message: 'Preciso descartar seringas usadas.',
      neighborhood: 'Santo Amaro',
      estimatedVolumeM3: 0.2,
      transportAvailable: true,
      origin: 'residencial',
    },
    DATASET
  );

  assert.equal(decision.materials[0].category, 'hospitalar');
  assert.equal(decision.strategy, 'OFFICIAL_GUIDANCE_REQUIRED');
  assert.equal(decision.canCreatePlan, true);
});

test('provedor local é o padrão e Gemini só é selecionado explicitamente', () => {
  const originalProvider = process.env.AGENT_PROVIDER;
  try {
    delete process.env.AGENT_PROVIDER;
    assert.equal(getAgentProvider(), 'local');

    process.env.AGENT_PROVIDER = 'gemini';
    assert.equal(getAgentProvider(), 'gemini');
  } finally {
    if (originalProvider === undefined) {
      delete process.env.AGENT_PROVIDER;
    } else {
      process.env.AGENT_PROVIDER = originalProvider;
    }
  }
});
