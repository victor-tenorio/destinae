import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearRecifeDataCache,
  getRecifeEcoStationsData,
  parseOndeDescartarCsv,
  VERIFIED_CONECTA_ECO_STATIONS,
  RecifeDatasetResult,
} from './recifeData.ts';
import {
  classifyMaterialCategory,
  evaluateDisposalOptions,
  validateStrategyAgainstRules,
} from './recifeRules.ts';
import { computeUrbanImpact } from './impact.ts';
import { mergePreservingCompletedTasks } from './storage.ts';
import { DisposalPlan } from '../src/types/bora.ts';

const MOCK_DATASET: RecifeDatasetResult = {
  ecoStations: VERIFIED_CONECTA_ECO_STATIONS,
  ckanRowsCount: 0,
  dataSource: 'Portal Conecta Recife (Serviço 1213)',
  usedFallback: false,
  fetchedAt: '2026-12-05T12:00:00.000Z',
};

test('Teste 1: Sofá e pequena reforma (0,8 m³) no Pina com transporte prioriza Ecoestação Via Mangue', () => {
  const result = evaluateDisposalOptions(
    {
      materials: [
        { name: 'Sofá velho', category: 'movel_volumoso' },
        { name: 'Resíduos de pequena reforma', category: 'entulho_pequena_obra' },
      ],
      estimatedVolumeM3: 0.8,
      neighborhood: 'Pina',
      transportAvailable: true,
      origin: 'residencial',
      monthlyVolumeAlreadyCollectedM3: 0,
    },
    MOCK_DATASET
  );

  assert.equal(result.eligibleForEcoStation, true);
  assert.equal(result.eligibleForHomeCollection, true);
  assert.equal(result.recommendedStrategies[0], 'ECO_STATION');
  assert.equal(result.compatibleLocations[0].name, 'Ecoestação Via Mangue');
  assert.equal(result.compatibleLocations[0].sameNeighborhood, true);
  assert.equal(result.compatibleLocations[0].address, 'Rua Manoel de Brito, 871, Pina');
});

test('Teste 2: Perda de transporte rejeita ECO_STATION e habilita HOME_COLLECTION preservando tarefas concluídas', () => {
  const input = {
    materials: [
      { name: 'Sofá velho', category: 'movel_volumoso' },
      { name: 'Resíduos de pequena reforma', category: 'entulho_pequena_obra' },
    ],
    estimatedVolumeM3: 0.8,
    neighborhood: 'Pina',
    transportAvailable: false,
    origin: 'residencial',
    monthlyVolumeAlreadyCollectedM3: 0,
  };

  const ecoCheck = validateStrategyAgainstRules('ECO_STATION', input, MOCK_DATASET);
  assert.equal(ecoCheck.valid, false);

  const homeCheck = validateStrategyAgainstRules('HOME_COLLECTION', input, MOCK_DATASET);
  assert.equal(homeCheck.valid, true);
  assert.equal(homeCheck.options.recommendedStrategies[0], 'HOME_COLLECTION');
  assert.equal(homeCheck.options.officialServiceUrl, 'https://agendamentodecoleta.recife.pe.gov.br/');

  const merged = mergePreservingCompletedTasks(
    [
      { id: 't1', title: 'Separar entulho em sacos', description: 'Sacos resistentes', status: 'DONE' },
      { id: 't2', title: 'Levar até Ecoestação', description: 'Com transporte próprio', status: 'PENDING' },
    ],
    [
      { title: 'Separar entulho em sacos', description: 'Já feito', status: 'PENDING' },
      { title: 'Solicitar coleta no portal oficial da EMLURB', description: 'Acessar agendamentodecoleta', status: 'PENDING' },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].status, 'DONE');
  assert.equal(merged[0].title, 'Separar entulho em sacos');
  assert.equal(merged[1].title, 'Solicitar coleta no portal oficial da EMLURB');
});

test('Teste 3: 3 m³ de resíduos de construção rejeita Ecoestação (1 m³/dia) e Coleta Domiciliar (2 m³/mês)', () => {
  const input = {
    materials: [{ name: 'Entulho de reforma grande', category: 'entulho_pequena_obra' }],
    estimatedVolumeM3: 3.0,
    neighborhood: 'Boa Viagem',
    transportAvailable: true,
    origin: 'residencial',
  };

  const options = evaluateDisposalOptions(input, MOCK_DATASET);
  assert.equal(options.eligibleForEcoStation, false);
  assert.equal(options.eligibleForHomeCollection, false);
  assert.equal(options.recommendedStrategies[0], 'OFFICIAL_GUIDANCE_REQUIRED');

  assert.equal(validateStrategyAgainstRules('ECO_STATION', input, MOCK_DATASET).valid, false);
  assert.equal(validateStrategyAgainstRules('HOME_COLLECTION', input, MOCK_DATASET).valid, false);
  assert.equal(validateStrategyAgainstRules('OFFICIAL_GUIDANCE_REQUIRED', input, MOCK_DATASET).valid, true);
});

test('Teste 4: Resíduos hospitalares são rejeitados em Ecoestação e Coleta Domiciliar e encaminhados à orientação oficial', () => {
  const input = {
    materials: [{ name: 'Seringas e curativos contaminados', category: 'hospitalar' }],
    estimatedVolumeM3: 0.2,
    neighborhood: 'Santo Amaro',
    transportAvailable: true,
    origin: 'residencial',
  };

  assert.equal(classifyMaterialCategory('Seringas usadas', ''), 'hospitalar');

  const options = evaluateDisposalOptions(input, MOCK_DATASET);
  assert.equal(options.eligibleForEcoStation, false);
  assert.equal(options.eligibleForHomeCollection, false);
  assert.equal(options.compatibleLocations.length, 0);
  assert.equal(options.recommendedStrategies[0], 'OFFICIAL_GUIDANCE_REQUIRED');
  assert.equal(validateStrategyAgainstRules('ECO_STATION', input, MOCK_DATASET).valid, false);
  assert.equal(validateStrategyAgainstRules('HOME_COLLECTION', input, MOCK_DATASET).valid, false);
});

test('Teste 6: Falha na consulta externa CKAN ativa base de contingência verificada sem inventar coordenadas', async () => {
  clearRecifeDataCache();
  const failingFetch = (async () => {
    throw new Error('ECONNREFUSED');
  }) as unknown as typeof fetch;

  const data = await getRecifeEcoStationsData(failingFetch, true);
  assert.equal(data.usedFallback, true);
  assert.equal(data.ecoStations.length, 8);
  assert.ok(data.dataSource.includes('contingência'));
  assert.ok(data.warning && data.warning.includes('ECONNREFUSED'));
  for (const station of data.ecoStations) {
    assert.equal(station.latitude, undefined);
    assert.equal(station.longitude, undefined);
  }
});

test('Parser CSV Onde Descartar interpreta colunas separadas por ponto e vírgula corretamente', () => {
  const sampleCsv = [
    'nome;endereco;bairro;horario;tipo',
    'Ecoestação Teste Real;Rua Exemplo, 100;Pina;Seg a Sab 8h-16h;Ecoestação',
  ].join('\n');

  const rows = parseOndeDescartarCsv(sampleCsv);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Ecoestação Teste Real');
  assert.equal(rows[0].neighborhood, 'Pina');
});

test('Teste 7: Indicadores de Impacto Urbano contabilizam apenas descartes reais e autodeclarados', () => {
  const samplePlans: DisposalPlan[] = [
    {
      id: 'BORA-1',
      userId: 'u1',
      neighborhood: 'Pina',
      materials: [{ name: 'Sofá velho', category: 'movel_volumoso' }],
      estimatedVolumeM3: 0.8,
      transportAvailable: false,
      origin: 'residencial',
      strategy: 'HOME_COLLECTION',
      destination: { id: 'd1', name: 'EMLURB', address: 'Recife', hours: '8h-16h' },
      officialServiceUrl: 'https://agendamentodecoleta.recife.pe.gov.br/',
      reason: 'Elegível',
      tasks: [{ id: 't1', title: 'Agendar', description: 'Portal', status: 'DONE' }],
      status: 'COMPLETED_SELF_DECLARED',
      version: 2,
      previousVersions: [],
      createdAt: '2026-12-05T10:00:00Z',
      updatedAt: '2026-12-05T11:00:00Z',
      completedAt: '2026-12-05T11:00:00Z',
    },
  ];

  const metrics = computeUrbanImpact(samplePlans, 'Firebase Firestore');
  assert.equal(metrics.totalPlansRegistered, 1);
  assert.equal(metrics.confirmedDisposals, 1);
  assert.equal(metrics.completedEstimatedVolumeM3, 0.8);
  assert.equal(metrics.byNeighborhood[0].neighborhood, 'Pina');
});
