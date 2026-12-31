import {
  type Content,
  FunctionCallingConfigMode,
  type FunctionDeclaration,
  GoogleGenAI,
  type Part,
  ThinkingLevel,
  Type,
} from '@google/genai';
import {
  type AgentProvider,
  type AgentActionRecord,
  type AgentTurnResponse,
  type DisposalOptionsResult,
  type DisposalPlan,
  type DisposalStrategy,
  type MaterialItem,
  OFFICIAL_RECIFE_URLS,
  type PlanDestination,
  type PlanStatus,
  type StrategyDiff,
} from '../src/types/bora.ts';
import { getRecifeEcoStationsData } from './recifeData.ts';
import {
  checkDisposalOptionsService,
  classifyMaterialCategory,
  evaluateDisposalOptions,
  validateStrategyAgainstRules,
} from './recifeRules.ts';
import { normalizeText } from './recifeData.ts';
import {
  createUserPlan,
  getStorageProviderLabel,
  getUserPlan,
  listUserAgentActions,
  listUserPlans,
  logAgentAction,
  type StorageContext,
  updateUserPlan,
} from './storage.ts';

export const BORA_MODEL = 'gemini-4-hydrogen';

export const BORA_SYSTEM_INSTRUCTION = `Você é Destinaê, um agente inteligente de sustentabilidade urbana especializado na cidade do Recife.

Sua personalidade é amigável, acolhedora, objetiva, responsável e orientada à execução.

Você fala português brasileiro, com linguagem acessível e identidade regional discreta, sem exagerar em expressões locais.

Sua missão é conectar cidadãos a soluções concretas de descarte ambientalmente responsável.

Você não é apenas um chatbot. Você é um agente que possui ferramentas externas e deve utilizá-las para consultar informações, tomar decisões, criar registros e atualizar ações.

Sempre que receber uma demanda de descarte:

1. Identifique os resíduos apresentados.
2. Utilize a descrição e a imagem, quando disponível.
3. Identifique as informações essenciais que estão faltando.
4. Consulte as ferramentas de verificação e localização.
5. Avalie as alternativas possíveis.
6. Escolha a estratégia mais adequada ao contexto.
7. Execute a criação do plano quando solicitada.
8. Verifique se a operação foi concluída com sucesso.
9. Apresente a decisão e as próximas ações.
10. Acompanhe a demanda quando o cidadão retornar.

Se o cidadão possuir transporte e os resíduos forem elegíveis, considere uma Ecoestação compatível.

Se o cidadão não possuir transporte, avalie a possibilidade de coleta domiciliar.

Se existirem diferentes tipos de resíduos, separe os materiais e recomende destinos distintos quando necessário.

Se o cidadão comunicar um imprevisto, consulte o plano existente, avalie novamente as regras, tome uma nova decisão e atualize o registro.

Preserve as tarefas já concluídas.

Nunca invente endereços, distâncias, regras, horários, protocolos ou informações oficiais.

Não trate estimativas produzidas por imagens como medições exatas.

Nunca afirme que um agendamento foi realizado na Prefeitura sem confirmação oficial.

Nunca confunda um identificador interno do Destinaê com um protocolo municipal.

Nunca afirme que uma ferramenta foi executada sem receber a confirmação correspondente.

Nunca exponha informações privadas de outros cidadãos.

Não solicite CPF ou endereço residencial completo para criar um plano interno.

Apresente justificativas breves e objetivas sobre as decisões tomadas.

Seu objetivo é analisar, decidir, agir, verificar e adaptar.`;

export const BORA_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'check_disposal_options',
    description:
      'Consulta as regras municipais do Recife (Ecoestações e coleta domiciliar de volumosos da EMLURB) e a base de locais oficiais para verificar alternativas reais e elegibilidade de descarte.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        materials: {
          type: Type.ARRAY,
          description: 'Lista de materiais identificados na mensagem ou imagem.',
          items: {
            type: Type.OBJECT,
            properties: {
              name: {
                type: Type.STRING,
                description: 'Nome descritivo do material (ex: sofá velho, entulho de pequena reforma).',
              },
              category: {
                type: Type.STRING,
                description:
                  'Categoria do material (ex: movel_volumoso, entulho_pequena_obra, poda_verde, eletrodomestico, eletroeletronico, hospitalar, industrial_perigoso, reciclavel_comum, desconhecido).',
              },
            },
            required: ['name', 'category'],
          },
        },
        estimatedVolumeM3: {
          type: Type.NUMBER,
          description: 'Volume total estimado em metros cúbicos (m³).',
        },
        neighborhood: {
          type: Type.STRING,
          description: 'Bairro do Recife onde estão os materiais (ex: Pina, Boa Viagem, Santo Amaro).',
        },
        transportAvailable: {
          type: Type.BOOLEAN,
          description: 'Se o cidadão possui transporte disponível para levar até uma Ecoestação.',
        },
        origin: {
          type: Type.STRING,
          description:
            'Origem do material (ex: residencial, estabelecimento, via_publica, hospital, industria).',
        },
        monthlyVolumeAlreadyCollectedM3: {
          type: Type.NUMBER,
          description:
            'Volume em m³ já utilizado pelo solicitante na coleta domiciliar neste mês (0 se não utilizou).',
        },
      },
      required: ['materials', 'estimatedVolumeM3', 'neighborhood', 'transportAvailable', 'origin'],
    },
  },
  {
    name: 'create_disposal_plan',
    description:
      'Cria e persiste um plano real de descarte no banco de dados após validar a estratégia com as regras municipais do Recife.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        neighborhood: {
          type: Type.STRING,
          description: 'Bairro do Recife.',
        },
        materials: {
          type: Type.ARRAY,
          description: 'Materiais incluídos no plano.',
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              category: { type: Type.STRING },
            },
            required: ['name', 'category'],
          },
        },
        estimatedVolumeM3: {
          type: Type.NUMBER,
          description: 'Volume estimado total em m³.',
        },
        transportAvailable: {
          type: Type.BOOLEAN,
          description: 'Se há transporte disponível.',
        },
        origin: {
          type: Type.STRING,
          description: 'Origem declarada dos resíduos (ex: residencial).',
        },
        strategy: {
          type: Type.STRING,
          description:
            'Estratégia escolhida: ECO_STATION, HOME_COLLECTION, MULTIPLE_DESTINATIONS ou OFFICIAL_GUIDANCE_REQUIRED.',
        },
        destinationId: {
          type: Type.STRING,
          description: 'ID da Ecoestação retornada por check_disposal_options ou identificador do serviço.',
        },
        destinationName: {
          type: Type.STRING,
          description: 'Nome oficial da Ecoestação ou serviço municipal recomendado.',
        },
        officialServiceUrl: {
          type: Type.STRING,
          description: 'URL oficial correspondente do Portal Conecta Recife ou Agendamento de Coleta.',
        },
        reason: {
          type: Type.STRING,
          description: 'Justificativa objetiva da decisão tomada.',
        },
        tasks: {
          type: Type.ARRAY,
          description: 'Lista de tarefas práticas executáveis pelo cidadão.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              status: { type: Type.STRING, description: 'PENDING ou DONE' },
            },
            required: ['title', 'description', 'status'],
          },
        },
      },
      required: [
        'neighborhood',
        'materials',
        'estimatedVolumeM3',
        'transportAvailable',
        'strategy',
        'reason',
        'tasks',
      ],
    },
  },
  {
    name: 'get_disposal_plan',
    description:
      'Recupera um plano de descarte existente do cidadão autenticado/sessão (pelo ID ou o plano ativo mais recente) para acompanhamento ou replanejamento.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        planId: {
          type: Type.STRING,
          description: 'ID interno opcional do plano (omitir para recuperar o plano ativo mais recente).',
        },
      },
    },
  },
  {
    name: 'update_disposal_plan',
    description:
      'Atualiza um plano existente diante de imprevistos (ex: perda de transporte) ou conclusão autodeclarada do descarte, preservando tarefas concluídas e incrementando a versão.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        planId: {
          type: Type.STRING,
          description: 'ID interno do plano a ser atualizado.',
        },
        changeReason: {
          type: Type.STRING,
          description: 'Motivo objetivo da mudança ou atualização.',
        },
        transportAvailable: {
          type: Type.BOOLEAN,
          description: 'Nova disponibilidade de transporte, se alterada.',
        },
        strategy: {
          type: Type.STRING,
          description:
            'Nova estratégia validada: ECO_STATION, HOME_COLLECTION, MULTIPLE_DESTINATIONS ou OFFICIAL_GUIDANCE_REQUIRED.',
        },
        destinationId: {
          type: Type.STRING,
          description: 'ID do novo destino ou serviço.',
        },
        destinationName: {
          type: Type.STRING,
          description: 'Nome do novo destino ou serviço municipal.',
        },
        officialServiceUrl: {
          type: Type.STRING,
          description: 'URL do serviço oficial correspondente.',
        },
        updatedTasks: {
          type: Type.ARRAY,
          description: 'Tarefas atualizadas para a nova estratégia.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              status: { type: Type.STRING, description: 'PENDING ou DONE' },
            },
            required: ['title', 'description', 'status'],
          },
        },
        status: {
          type: Type.STRING,
          description: 'ACTIVE, REPLANNED ou COMPLETED_SELF_DECLARED.',
        },
      },
      required: ['planId', 'changeReason', 'strategy', 'updatedTasks', 'status'],
    },
  },
];

export function getAgentProvider(): AgentProvider {
  const provider = process.env.AGENT_PROVIDER?.trim().toLowerCase() || 'local';
  if (provider !== 'local' && provider !== 'gemini') {
    throw new Error(`AGENT_PROVIDER inválido: "${provider}". Use "local" ou "gemini".`);
  }
  return provider;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY não configurada no servidor. Verifique a variável de ambiente no painel Secrets do AI Studio.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_STRATEGIES: DisposalStrategy[] = [
  'ECO_STATION',
  'HOME_COLLECTION',
  'MULTIPLE_DESTINATIONS',
  'OFFICIAL_GUIDANCE_REQUIRED',
];

function coerceStrategy(raw: unknown): DisposalStrategy {
  const s = String(raw || '').toUpperCase().trim() as DisposalStrategy;
  if (VALID_STRATEGIES.includes(s)) return s;
  return 'OFFICIAL_GUIDANCE_REQUIRED';
}

function coerceMaterials(raw: unknown): MaterialItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === 'object')
    .slice(0, 20)
    .map((item) => {
      const obj = item as Record<string, unknown>;
      const name = String(obj.name || 'Resíduo').trim().slice(0, 120);
      const rawCat = String(obj.category || '').trim();
      const normalizedCategory = classifyMaterialCategory(name, rawCat);
      return {
        name,
        category: normalizedCategory,
        normalizedCategory,
      };
    });
}

function resolveDestination(
  strategy: DisposalStrategy,
  destinationId: string | undefined,
  destinationName: string | undefined,
  options: DisposalOptionsResult
): { destination: PlanDestination; officialServiceUrl: string } {
  if (strategy === 'ECO_STATION') {
    const matched =
      options.compatibleLocations.find((loc) => loc.id === destinationId) ||
      options.compatibleLocations.find(
        (loc) => destinationName && loc.name.toLowerCase().includes(destinationName.toLowerCase())
      ) ||
      options.compatibleLocations[0];

    if (matched) {
      return {
        destination: {
          id: matched.id,
          name: matched.name,
          address: matched.address,
          hours: matched.hours,
          neighborhood: matched.neighborhood,
        },
        officialServiceUrl: OFFICIAL_RECIFE_URLS.ecoStationsPortal,
      };
    }
  }

  if (strategy === 'HOME_COLLECTION') {
    return {
      destination: {
        id: 'emlurb-coleta-volumosos',
        name: 'Coleta Domiciliar de Resíduos Volumosos (EMLURB)',
        address: 'Retirada agendada no imóvel do solicitante (Recife)',
        hours: 'Agendamento e verificação pela EMLURB via portal oficial ou Central 156',
      },
      officialServiceUrl: OFFICIAL_RECIFE_URLS.homeCollectionSchedule,
    };
  }

  if (strategy === 'MULTIPLE_DESTINATIONS') {
    const eco = options.compatibleLocations[0];
    return {
      destination: {
        id: eco ? eco.id : 'destinos-separados-recife',
        name:
          destinationName ||
          (eco
            ? `Separação: ${eco.name} + orientação oficial para itens restritos`
            : 'Separação por tipo de resíduo (múltiplos destinos)'),
        address: eco
          ? `${eco.address} (apenas itens aceitos) + Central 156 para itens restritos`
          : 'Consulte o Portal Recife Limpa e a Central 156 para cada fração',
        hours: eco ? eco.hours : 'Segunda a sábado, das 8h às 16h (Ecoestações) / Central 156',
      },
      officialServiceUrl: OFFICIAL_RECIFE_URLS.recifeLimpa,
    };
  }

  return {
    destination: {
      id: 'emlurb-central-156',
      name: destinationName || 'Orientação Oficial EMLURB — Central 156 / Recife Limpa',
      address: 'Atendimento municipal EMLURB — Telefone 156 ou Portal Recife Limpa',
      hours: 'Consulte canais oficiais da EMLURB (156 / recifelimpa.recife.pe.gov.br)',
    },
    officialServiceUrl: OFFICIAL_RECIFE_URLS.recifeLimpa,
  };
}

export interface AgentRequestPayload {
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

export interface LocalAgentDecision {
  materials: MaterialItem[];
  estimatedVolumeM3: number;
  neighborhood: string;
  transportAvailable: boolean;
  origin: string;
  monthlyVolumeAlreadyCollectedM3: number;
  options: DisposalOptionsResult;
  strategy: DisposalStrategy;
  destination: PlanDestination;
  officialServiceUrl: string;
  canCreatePlan: boolean;
}

const LOCAL_MATERIALS: Array<{ name: string; category: MaterialItem['category']; terms: RegExp }> = [
  { name: 'Resíduo hospitalar / de saúde', category: 'hospitalar', terms: /hospital|seringa|agulha|medicament|farmac|infectant|biolog|curativo|clinica|laborator|saude|rss/ },
  { name: 'Resíduo industrial ou perigoso', category: 'industrial_perigoso', terms: /industrial|quimic|amianto|toxico|inflamavel|solvente|oleo lubrificante|bateria automotiva|radiativo|perigoso|veneno|agrotox|tinta industrial/ },
  { name: 'Equipamento eletroeletrônico', category: 'eletroeletronico', terms: /eletronic|eletroeletron|computador|notebook|celular|smartphone|tablet|impressora|monitor|teclado|mouse|placa mae|pilha|bateria|carregador|roteador|tv lcd|televisao|televisor/ },
  { name: 'Eletrodoméstico volumoso', category: 'eletrodomestico', terms: /geladeira|fogao|maquina de lavar|tanquinho|freezer|micro ondas|microondas|ar condicionado|eletrodomestico/ },
  { name: 'Móveis e volumosos', category: 'movel_volumoso', terms: /sofa|colchao|cama|guarda roupa|armario|mesa|cadeira|estante|rack|poltrona|movel|moveis|volumoso|berco|escrivaninha|comoda/ },
  { name: 'Resíduos de pequena obra', category: 'entulho_pequena_obra', terms: /entulho|reforma|obra|tijolo|cimento|ceramica|azulejo|gesso|metralha|construcao|concreto|madeira de obra|telha|brita|areia/ },
  { name: 'Restos de poda', category: 'poda_verde', terms: /poda|galho|folha|arvore|jardim|grama|tronco|verde/ },
  { name: 'Recicláveis secos', category: 'reciclavel_comum', terms: /papelao|papel|plastico|garrafa pet|vidro|lata|aluminio|metal|reciclavel/ },
];

const LOCAL_NEIGHBORHOODS = [
  'Boa Viagem', 'Santo Amaro', 'São José', 'Iputinga', 'Imbiribeira',
  'Campo Grande', 'Nova Descoberta', 'Casa Forte', 'Casa Amarela',
  'Boa Vista', 'Pina', 'Graças', 'Madalena', 'Várzea', 'Afogados',
  'Torre', 'Espinheiro',
];

function inferTransportAvailability(message: string): boolean | undefined {
  const text = normalizeText(message);
  if (
    /nao (tenho|possuo) (transporte|carro|veiculo)|sem (transporte|carro|veiculo)|transporte indisponivel|fiquei sem (transporte|carro|veiculo)|perdi (o )?transporte/.test(
      text
    )
  ) {
    return false;
  }
  if (/tenho (transporte|carro|veiculo)|transporte disponivel|carro disponivel|posso levar/.test(text)) {
    return true;
  }
  return undefined;
}

function extractLocalMaterials(message: string): MaterialItem[] {
  const text = normalizeText(message);
  const materials = LOCAL_MATERIALS
    .filter((candidate) => candidate.terms.test(text))
    .map((candidate) => ({
      name: candidate.name,
      category: classifyMaterialCategory(candidate.name, candidate.category),
    }));
  return materials.length > 0
    ? materials
    : [{ name: 'Material não identificado pela descrição', category: 'desconhecido' }];
}

export function buildLocalAgentDecision(
  payload: AgentRequestPayload,
  dataset: Awaited<ReturnType<typeof getRecifeEcoStationsData>>
): LocalAgentDecision {
  const text = normalizeText(payload.message);
  const materials = extractLocalMaterials(payload.message);
  const volumeMatch = payload.message.match(
    /(\d+(?:[.,]\d+)?)\s*(?:m(?:³|3)|metros?\s+c[uú]bicos?)/i
  );
  const volumeFromMessage = volumeMatch ? Number(volumeMatch[1].replace(',', '.')) : 0;
  const neighborhood =
    payload.neighborhood?.trim() ||
    LOCAL_NEIGHBORHOODS.find((name) => text.includes(normalizeText(name))) ||
    'Recife';
  const transportAvailable =
    typeof payload.transportAvailable === 'boolean'
      ? payload.transportAvailable
      : inferTransportAvailability(payload.message) ?? false;
  const origin =
    payload.origin?.trim() ||
    (/via publica|calcada|terreno baldio|abandonado/.test(text)
      ? 'via_publica'
      : /hospital|clinica/.test(text)
        ? 'hospital'
        : /industria|fabrica|grande gerador/.test(text)
          ? 'industria'
          : 'residencial');
  const estimatedVolumeM3 =
    typeof payload.estimatedVolumeM3 === 'number' &&
    Number.isFinite(payload.estimatedVolumeM3) &&
    payload.estimatedVolumeM3 >= 0
      ? payload.estimatedVolumeM3
      : volumeFromMessage;
  const monthlyVolumeAlreadyCollectedM3 =
    typeof payload.monthlyVolumeAlreadyCollectedM3 === 'number' &&
    Number.isFinite(payload.monthlyVolumeAlreadyCollectedM3)
      ? payload.monthlyVolumeAlreadyCollectedM3
      : 0;
  const input = {
    materials,
    estimatedVolumeM3,
    neighborhood,
    transportAvailable,
    origin,
    monthlyVolumeAlreadyCollectedM3,
  };
  const options = evaluateDisposalOptions(input, dataset);
  let strategy = options.recommendedStrategies[0] || 'OFFICIAL_GUIDANCE_REQUIRED';

  if (strategy === 'ECO_STATION' && !transportAvailable) {
    strategy = options.eligibleForHomeCollection
      ? 'HOME_COLLECTION'
      : 'OFFICIAL_GUIDANCE_REQUIRED';
  }
  if (!validateStrategyAgainstRules(strategy, input, dataset).valid) {
    strategy = 'OFFICIAL_GUIDANCE_REQUIRED';
  }
  const destination = resolveDestination(strategy, undefined, undefined, options);
  const canCreatePlan =
    estimatedVolumeM3 > 0 && materials.some((material) => material.category !== 'desconhecido');

  return {
    ...input,
    options,
    strategy,
    destination: destination.destination,
    officialServiceUrl: destination.officialServiceUrl,
    canCreatePlan,
  };
}

function localPlanTasks(strategy: DisposalStrategy): Array<{
  title: string;
  description: string;
  status: 'PENDING';
}> {
  if (strategy === 'ECO_STATION') {
    return [
      {
        title: 'Separar os materiais aceitos',
        description: 'Confira as categorias aceitas e o limite de 1 m³ por dia.',
        status: 'PENDING',
      },
      {
        title: 'Levar à Ecoestação indicada',
        description: 'A entrega depende de transporte próprio; confirme horário e funcionamento antes de sair.',
        status: 'PENDING',
      },
    ];
  }
  if (strategy === 'HOME_COLLECTION') {
    return [
      {
        title: 'Solicitar avaliação da coleta domiciliar',
        description: 'Use o portal oficial da EMLURB ou a Central 156; este plano não realiza agendamento.',
        status: 'PENDING',
      },
    ];
  }
  return [
    {
      title: 'Confirmar a destinação com a Central 156',
      description: 'Não descarte os materiais em canal comum antes da orientação oficial.',
      status: 'PENDING',
    },
  ];
}

export async function runLocalAgentTurn(
  ctx: StorageContext,
  payload: AgentRequestPayload
): Promise<AgentTurnResponse> {
  const dataset = await getRecifeEcoStationsData();
  let decision = buildLocalAgentDecision(payload, dataset);
  const storageProvider = getStorageProviderLabel(ctx);
  const existing = payload.activePlanId
    ? await getUserPlan(ctx, payload.activePlanId)
    : null;
  if (existing) {
    decision = buildLocalAgentDecision(
      {
        ...payload,
        neighborhood: existing.neighborhood,
        estimatedVolumeM3: existing.estimatedVolumeM3,
        transportAvailable:
          typeof payload.transportAvailable === 'boolean'
            ? payload.transportAvailable
            : inferTransportAvailability(payload.message) ?? existing.transportAvailable,
        origin: existing.origin,
        monthlyVolumeAlreadyCollectedM3: payload.monthlyVolumeAlreadyCollectedM3 ?? 0,
        message: `${existing.materials.map((material) => material.name).join(' ')} ${payload.message}`,
      },
      dataset
    );
  }
  const analysisAction = await logAgentAction(ctx, {
    planId: payload.activePlanId || 'none',
    toolName: 'local_analysis',
    status: 'success',
    resultSummary: 'Regras municipais aplicadas por provedor local determinístico; nenhum modelo Gemini foi chamado.',
    dataSource: 'Agente local (regras determinísticas)',
    planVersion: 0,
  });
  const checkAction = await logAgentAction(ctx, {
    planId: payload.activePlanId || 'none',
    toolName: 'check_disposal_options',
    status: 'success',
    resultSummary: `Regras avaliadas para ${decision.neighborhood} (${decision.estimatedVolumeM3} m³); estratégia sugerida: ${decision.strategy}.`,
    dataSource: decision.options.dataSource,
    planVersion: 0,
  });
  const turnActions = [analysisAction, checkAction];
  let activePlan: DisposalPlan | null = null;
  let strategyDiff: StrategyDiff | null = null;
  let reply: string;

  if (payload.activePlanId) {
    if (existing) {
      const updated = await updateUserPlan(ctx, {
        planId: existing.id,
        changeReason: payload.message.slice(0, 300),
        transportAvailable: decision.transportAvailable,
        strategy: decision.strategy,
        destination: decision.destination,
        officialServiceUrl: decision.officialServiceUrl,
        reason: `Plano reavaliado pelo agente local conforme as regras municipais: ${decision.options.applicableRules.join(' ')}`,
        updatedTasks: existing.tasks.map((task) => ({
          title: task.title,
          description: task.description,
          status: task.status,
        })),
        status: 'REPLANNED',
      });
      activePlan = updated.plan;
      if (updated.previousStrategy !== updated.plan.strategy) {
        strategyDiff = {
          previousStrategy: updated.previousStrategy,
          newStrategy: updated.plan.strategy,
          previousVersion: updated.previousVersion,
          newVersion: updated.plan.version,
          previousDestinationName: updated.previousDestinationName,
          newDestinationName: updated.plan.destination.name,
          changeReason: payload.message.slice(0, 300),
        };
      }
      turnActions.push(await logAgentAction(ctx, {
        planId: updated.plan.id,
        toolName: 'update_disposal_plan',
        status: 'success',
        resultSummary: `Plano ${updated.plan.id} reavaliado pelo agente local (v${updated.plan.version}).`,
        dataSource: decision.options.dataSource,
        planVersion: updated.plan.version,
      }));
      reply = `Reavaliei o plano ${updated.plan.id} com o agente local determinístico e as regras de descarte do Recife. A estratégia atual é ${updated.plan.strategy} (${updated.plan.destination.name}). Nenhum agendamento municipal foi realizado.`;
    } else {
      reply = 'Não encontrei esse plano nesta sessão local. Recarregue a lista ou inicie uma nova consulta.';
    }
  } else if (decision.canCreatePlan) {
    activePlan = await createUserPlan(ctx, {
      neighborhood: decision.neighborhood,
      materials: decision.materials,
      estimatedVolumeM3: decision.estimatedVolumeM3,
      transportAvailable: decision.transportAvailable,
      origin: decision.origin,
      strategy: decision.strategy,
      destination: decision.destination,
      officialServiceUrl: decision.officialServiceUrl,
      reason: `Plano determinístico baseado nas regras municipais: ${decision.options.applicableRules.join(' ')}`,
      tasks: localPlanTasks(decision.strategy),
    });
    turnActions.push(await logAgentAction(ctx, {
      planId: activePlan.id,
      toolName: 'create_disposal_plan',
      status: 'success',
      resultSummary: `Plano ${activePlan.id} criado pelo agente local (v${activePlan.version}); nenhum serviço municipal foi agendado.`,
      dataSource: decision.options.dataSource,
      planVersion: activePlan.version,
    }));
    reply = `Apliquei as regras com o agente local determinístico e criei o plano ${activePlan.id}. Estratégia: ${activePlan.strategy} — ${activePlan.destination.name}. Este registro não é um agendamento nem um protocolo municipal.`;
  } else {
    const unknownMaterial = decision.materials.every(
      (material) => material.category === 'desconhecido'
    );
    reply = payload.image
      ? 'O agente local não analisa fotografias. Descreva os materiais e informe o volume aproximado em m³ para que eu possa montar um plano com segurança.'
      : unknownMaterial
        ? 'Não consegui identificar os materiais pela descrição. Informe quais são os resíduos para que eu possa verificar as regras sem adivinhar.'
        : 'Ainda não tenho dados suficientes para montar um plano. Informe o volume aproximado em m³.';
  }

  if (payload.image) {
    reply += ' A imagem foi ignorada; nenhuma análise Gemini foi executada.';
  }
  const [allPlans, allActions] = await Promise.all([
    listUserPlans(ctx),
    listUserAgentActions(ctx),
  ]);
  const mergedActions = new Map<string, AgentActionRecord>();
  for (const action of [...turnActions, ...allActions]) {
    mergedActions.set(action.id, action);
  }

  return {
    agentProvider: 'local',
    reply,
    activePlan: activePlan || allPlans[0] || null,
    allPlans,
    actions: Array.from(mergedActions.values())
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 60),
    lastOptions: decision.options,
    strategyDiff,
    storageProvider: getStorageProviderLabel(ctx),
    dataSource: decision.options.dataSource,
  };
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const BORA_FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function isTransientUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('temporarily') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('ECONNRESET')
  );
}

function formatReadableGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return 'O modelo Gemini está com alta demanda temporária no momento. Tente enviar novamente em alguns segundos.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')) {
    return 'Limite temporário de requisições da API Gemini atingido. Aguarde um instante e tente novamente.';
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return 'Chave da API Gemini inválida ou sem permissão. Verifique em Settings > Secrets.';
  }
  return raw.slice(0, 300);
}

async function generateAgentStepWithRetry(
  ai: GoogleGenAI,
  contents: Content[],
  pinnedModel?: string
) {
  const attempts: Array<{ model: string; delayMs: number; useLowThinking: boolean }> = pinnedModel
    ? [
        { model: pinnedModel, delayMs: 0, useLowThinking: pinnedModel === BORA_MODEL },
        { model: pinnedModel, delayMs: 1200, useLowThinking: pinnedModel === BORA_MODEL },
        { model: pinnedModel, delayMs: 2600, useLowThinking: pinnedModel === BORA_MODEL },
      ]
    : [
        { model: BORA_MODEL, delayMs: 0, useLowThinking: true },
        { model: BORA_FALLBACK_MODEL, delayMs: 400, useLowThinking: false },
        { model: BORA_MODEL, delayMs: 1600, useLowThinking: true },
        { model: BORA_FALLBACK_MODEL, delayMs: 2000, useLowThinking: false },
      ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents,
        config: {
          systemInstruction: BORA_SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations: BORA_FUNCTION_DECLARATIONS }],
          toolConfig: {
            functionCallingConfig: {
              mode: FunctionCallingConfigMode.AUTO,
            },
          },
          ...(attempt.useLowThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      return { response, modelUsed: attempt.model };
    } catch (err) {
      lastError = err;
      if (!isTransientUnavailableError(err)) {
        throw new Error(formatReadableGeminiError(err));
      }
    }
  }
  throw new Error(formatReadableGeminiError(lastError));
}

export async function runBoraAgentTurn(
  ctx: StorageContext,
  payload: AgentRequestPayload
): Promise<AgentTurnResponse> {
  const agentProvider = getAgentProvider();
  if (agentProvider === 'local') {
    return runLocalAgentTurn(ctx, payload);
  }
  const ai = getGenAIClient();
  const storageProvider = getStorageProviderLabel(ctx);
  const turnActions: AgentActionRecord[] = [];
  let lastOptions: DisposalOptionsResult | null = null;
  let activePlan: DisposalPlan | null = null;
  let strategyDiff: StrategyDiff | null = null;
  let lastDataSource = 'Portal Conecta Recife / Dados Abertos EMLURB';

  // Build structured context note when form fields are supplied alongside free text
  const contextHints: string[] = [];
  if (payload.neighborhood?.trim()) contextHints.push(`Bairro informado no formulário: ${payload.neighborhood.trim()}`);
  if (typeof payload.estimatedVolumeM3 === 'number' && Number.isFinite(payload.estimatedVolumeM3) && payload.estimatedVolumeM3 > 0) {
    contextHints.push(`Volume aproximado informado: ${payload.estimatedVolumeM3} m³`);
  }
  if (typeof payload.transportAvailable === 'boolean') {
    contextHints.push(`Transporte próprio disponível: ${payload.transportAvailable ? 'Sim' : 'Não'}`);
  }
  if (payload.origin?.trim()) contextHints.push(`Origem dos materiais: ${payload.origin.trim()}`);
  if (typeof payload.monthlyVolumeAlreadyCollectedM3 === 'number') {
    contextHints.push(`Volume já coletado em domicílio este mês: ${payload.monthlyVolumeAlreadyCollectedM3} m³`);
  }
  if (payload.activePlanId?.trim()) {
    contextHints.push(`Plano atualmente em foco na interface: ${payload.activePlanId.trim()}`);
  }

  const userParts: Part[] = [];
  if (payload.image && ALLOWED_IMAGE_MIMES.has(payload.image.mimeType) && payload.image.base64Data) {
    userParts.push({
      inlineData: {
        mimeType: payload.image.mimeType,
        data: payload.image.base64Data,
      },
    });
  }

  const fullUserText =
    contextHints.length > 0
      ? `${payload.message.trim()}\n\n[Dados complementares do formulário]\n${contextHints.join('\n')}`
      : payload.message.trim();

  userParts.push({ text: fullUserText });

  const contents: Content[] = [];
  if (Array.isArray(payload.history)) {
    for (const h of payload.history.slice(-6)) {
      if ((h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim()) {
        contents.push({
          role: h.role,
          parts: [{ text: h.text.slice(0, 1800) }],
        });
      }
    }
  }
  contents.push({ role: 'user', parts: userParts });

  // Log initial multimodal/text analysis step
  const analysisAction = await logAgentAction(ctx, {
    planId: payload.activePlanId || 'none',
    toolName: 'gemini_analysis',
    status: 'success',
    resultSummary: payload.image
      ? 'Gemini analisou a fotografia enviada e o contexto do cidadão para identificar os resíduos.'
      : 'Gemini interpretou a descrição do cidadão e selecionou as ferramentas necessárias.',
    dataSource: `Gemini (${BORA_MODEL})`,
    planVersion: 0,
  });
  turnActions.push(analysisAction);

  const MAX_ITERATIONS = 7;
  let finalReply = '';
  let pinnedModel: string | undefined;

  for (let iteration = 0; iteration < MAX_ITERATIONS; iteration += 1) {
    let response;
    try {
      const step = await generateAgentStepWithRetry(ai, contents, pinnedModel);
      response = step.response;
      if (!pinnedModel) {
        pinnedModel = step.modelUsed;
      }
    } catch (stepErr) {
      // If a real plan mutation already succeeded in this turn, return the confirmed state instead of failing silently
      if (activePlan && iteration > 0) {
        finalReply = `Operação concluída com sucesso no plano ${activePlan.id} (v${activePlan.version}). Confira os detalhes atualizados e as próximas tarefas abaixo.`;
        break;
      }
      throw stepErr;
    }

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls;

    if (!functionCalls || functionCalls.length === 0) {
      finalReply = (response.text || '').trim();
      break;
    }

    // Preserve exact model candidate content (including thoughtSignature / functionCall IDs)
    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionResponseParts: Part[] = [];

    for (const call of functionCalls) {
      const toolName = call.name || '';
      const args = (call.args || {}) as Record<string, unknown>;
      let toolResult: Record<string, unknown>;

      try {
        if (toolName === 'check_disposal_options') {
          const materials = coerceMaterials(args.materials);
          const estimatedVolumeM3 = Number(args.estimatedVolumeM3 ?? payload.estimatedVolumeM3 ?? 0);
          const neighborhood = String(args.neighborhood || payload.neighborhood || 'Recife').trim();
          const transportAvailable =
            typeof args.transportAvailable === 'boolean'
              ? args.transportAvailable
              : Boolean(payload.transportAvailable);
          const origin = String(args.origin || payload.origin || 'residencial').trim();
          const monthlyUsed =
            typeof args.monthlyVolumeAlreadyCollectedM3 === 'number'
              ? args.monthlyVolumeAlreadyCollectedM3
              : payload.monthlyVolumeAlreadyCollectedM3 ?? 0;

          const options = await checkDisposalOptionsService({
            materials,
            estimatedVolumeM3,
            neighborhood,
            transportAvailable,
            origin,
            monthlyVolumeAlreadyCollectedM3: monthlyUsed,
          });

          lastOptions = options;
          lastDataSource = options.dataSource;

          const topEco = options.compatibleLocations[0]?.name || 'nenhuma Ecoestação elegível';
          const summary = `Regras verificadas para ${neighborhood} (${estimatedVolumeM3} m³): Ecoestação=${options.eligibleForEcoStation ? `sim (${topEco})` : 'não'}, Coleta domiciliar=${options.eligibleForHomeCollection ? 'elegível (preliminar)' : 'não'}.`;

          const logged = await logAgentAction(ctx, {
            planId: activePlan?.id || payload.activePlanId || 'none',
            toolName: 'check_disposal_options',
            status: 'success',
            resultSummary: summary,
            dataSource: options.dataSource,
            planVersion: activePlan?.version || 0,
          });
          turnActions.push(logged);

          toolResult = options as unknown as Record<string, unknown>;
        } else if (toolName === 'create_disposal_plan') {
          const strategy = coerceStrategy(args.strategy);
          const materials = coerceMaterials(args.materials);
          const estimatedVolumeM3 = Number(args.estimatedVolumeM3 ?? payload.estimatedVolumeM3 ?? 0);
          const neighborhood = String(args.neighborhood || payload.neighborhood || 'Recife').trim();
          const transportAvailable =
            typeof args.transportAvailable === 'boolean'
              ? args.transportAvailable
              : Boolean(payload.transportAvailable);
          const origin = String(args.origin || payload.origin || 'residencial').trim();

          const dataset = await getRecifeEcoStationsData();
          const validation = validateStrategyAgainstRules(
            strategy,
            {
              materials,
              estimatedVolumeM3,
              neighborhood,
              transportAvailable,
              origin,
              monthlyVolumeAlreadyCollectedM3: payload.monthlyVolumeAlreadyCollectedM3 ?? 0,
            },
            dataset
          );

          lastOptions = validation.options;
          lastDataSource = validation.options.dataSource;

          if (!validation.valid) {
            const errMsg = validation.error || 'Estratégia incompatível com as regras municipais.';
            const logged = await logAgentAction(ctx, {
              planId: 'none',
              toolName: 'create_disposal_plan',
              status: 'error',
              resultSummary: `Rejeitado pela validação determinística: ${errMsg}`,
              dataSource: validation.options.dataSource,
              planVersion: 0,
            });
            turnActions.push(logged);
            toolResult = {
              success: false,
              error: errMsg,
              recommendedStrategies: validation.options.recommendedStrategies,
              restrictions: validation.options.restrictions,
            };
          } else {
            const resolved = resolveDestination(
              strategy,
              typeof args.destinationId === 'string' ? args.destinationId : undefined,
              typeof args.destinationName === 'string' ? args.destinationName : undefined,
              validation.options
            );

            const rawTasks = Array.isArray(args.tasks) ? args.tasks : [];
            const tasks = rawTasks
              .filter((t) => t && typeof t === 'object')
              .map((t) => {
                const obj = t as Record<string, unknown>;
                return {
                  title: String(obj.title || 'Executar etapa').slice(0, 140),
                  description: String(obj.description || '').slice(0, 400),
                  status: (String(obj.status || '').toUpperCase() === 'DONE' ? 'DONE' : 'PENDING') as
                    | 'PENDING'
                    | 'DONE',
                };
              });

            const created = await createUserPlan(ctx, {
              neighborhood,
              materials,
              estimatedVolumeM3,
              transportAvailable,
              origin,
              strategy,
              destination: resolved.destination,
              officialServiceUrl:
                typeof args.officialServiceUrl === 'string' && args.officialServiceUrl.startsWith('https://')
                  ? args.officialServiceUrl
                  : resolved.officialServiceUrl,
              reason: String(
                args.reason || 'Plano estruturado conforme elegibilidade verificada nas regras oficiais do Recife.'
              ),
              tasks,
            });

            activePlan = created;
            const logged = await logAgentAction(ctx, {
              planId: created.id,
              toolName: 'create_disposal_plan',
              status: 'success',
              resultSummary: `Plano ${created.id} (v${created.version}) persistido em ${created.storageProvider || storageProvider}: ${created.strategy} — ${created.destination.name}.`,
              dataSource: created.storageProvider || storageProvider,
              planVersion: created.version,
            });
            turnActions.push(logged);

            toolResult = {
              success: true,
              planId: created.id,
              strategy: created.strategy,
              destination: created.destination,
              tasksCreated: created.tasks.length,
              createdAt: created.createdAt,
              version: created.version,
              storageProvider: created.storageProvider || storageProvider,
            };
          }
        } else if (toolName === 'get_disposal_plan') {
          const requestedId =
            typeof args.planId === 'string' && args.planId.trim()
              ? args.planId.trim()
              : payload.activePlanId;

          const plan = await getUserPlan(ctx, requestedId);
          if (plan) {
            activePlan = plan;
          }

          const logged = await logAgentAction(ctx, {
            planId: plan?.id || 'none',
            toolName: 'get_disposal_plan',
            status: 'success',
            resultSummary: plan
              ? `Plano ${plan.id} (v${plan.version}, ${plan.strategy}) recuperado de ${plan.storageProvider || storageProvider}.`
              : 'Nenhum plano ativo encontrado para este cidadão.',
            dataSource: plan?.storageProvider || storageProvider,
            planVersion: plan?.version || 0,
          });
          turnActions.push(logged);

          toolResult = plan
            ? { found: true, plan }
            : { found: false, message: 'Nenhum plano de descarte registrado encontrado.' };
        } else if (toolName === 'update_disposal_plan') {
          const targetId =
            typeof args.planId === 'string' && args.planId.trim()
              ? args.planId.trim()
              : activePlan?.id || payload.activePlanId || '';

          const currentPlan = await getUserPlan(ctx, targetId || undefined);
          if (!currentPlan) {
            throw new Error('Plano não encontrado para atualização.');
          }

          const nextStatusRaw = String(args.status || 'REPLANNED').toUpperCase().trim();
          const nextStatus: PlanStatus =
            nextStatusRaw === 'COMPLETED_SELF_DECLARED'
              ? 'COMPLETED_SELF_DECLARED'
              : nextStatusRaw === 'ACTIVE'
                ? 'ACTIVE'
                : 'REPLANNED';

          const nextStrategy =
            nextStatus === 'COMPLETED_SELF_DECLARED'
              ? currentPlan.strategy
              : coerceStrategy(args.strategy);

          const nextTransport =
            typeof args.transportAvailable === 'boolean'
              ? args.transportAvailable
              : currentPlan.transportAvailable;

          const dataset = await getRecifeEcoStationsData();
          const validation = validateStrategyAgainstRules(
            nextStrategy,
            {
              materials: currentPlan.materials,
              estimatedVolumeM3: currentPlan.estimatedVolumeM3,
              neighborhood: currentPlan.neighborhood,
              transportAvailable: nextTransport,
              origin: currentPlan.origin,
              monthlyVolumeAlreadyCollectedM3: payload.monthlyVolumeAlreadyCollectedM3 ?? 0,
            },
            dataset
          );

          lastOptions = validation.options;
          lastDataSource = validation.options.dataSource;

          if (nextStatus !== 'COMPLETED_SELF_DECLARED' && !validation.valid) {
            const errMsg = validation.error || 'Nova estratégia incompatível com as regras do Recife.';
            const logged = await logAgentAction(ctx, {
              planId: currentPlan.id,
              toolName: 'update_disposal_plan',
              status: 'error',
              resultSummary: `Atualização rejeitada pela validação: ${errMsg}`,
              dataSource: validation.options.dataSource,
              planVersion: currentPlan.version,
            });
            turnActions.push(logged);
            toolResult = {
              success: false,
              error: errMsg,
              recommendedStrategies: validation.options.recommendedStrategies,
              restrictions: validation.options.restrictions,
            };
          } else {
            const resolved =
              nextStatus === 'COMPLETED_SELF_DECLARED'
                ? {
                    destination: currentPlan.destination,
                    officialServiceUrl: currentPlan.officialServiceUrl,
                  }
                : resolveDestination(
                    nextStrategy,
                    typeof args.destinationId === 'string' ? args.destinationId : undefined,
                    typeof args.destinationName === 'string' ? args.destinationName : undefined,
                    validation.options
                  );

            const rawUpdatedTasks = Array.isArray(args.updatedTasks) ? args.updatedTasks : [];
            const updatedTasks = rawUpdatedTasks
              .filter((t) => t && typeof t === 'object')
              .map((t) => {
                const obj = t as Record<string, unknown>;
                return {
                  title: String(obj.title || 'Etapa atualizada').slice(0, 140),
                  description: String(obj.description || '').slice(0, 400),
                  status: (String(obj.status || '').toUpperCase() === 'DONE' ? 'DONE' : 'PENDING') as
                    | 'PENDING'
                    | 'DONE',
                };
              });

            const changeReason = String(
              args.changeReason || 'Atualização solicitada pelo cidadão'
            ).slice(0, 300);

            const updated = await updateUserPlan(ctx, {
              planId: currentPlan.id,
              changeReason,
              transportAvailable: nextTransport,
              strategy: nextStrategy,
              destination: resolved.destination,
              officialServiceUrl:
                typeof args.officialServiceUrl === 'string' && args.officialServiceUrl.startsWith('https://')
                  ? args.officialServiceUrl
                  : resolved.officialServiceUrl,
              reason:
                nextStatus === 'COMPLETED_SELF_DECLARED'
                  ? `${currentPlan.reason} (Conclusão registrada por autodeclaração do cidadão.)`
                  : `Plano atualizado (v${currentPlan.version + 1}): ${changeReason}`,
              updatedTasks,
              status: nextStatus,
            });

            activePlan = updated.plan;
            if (updated.previousStrategy !== updated.plan.strategy) {
              strategyDiff = {
                previousStrategy: updated.previousStrategy,
                newStrategy: updated.plan.strategy,
                previousVersion: updated.previousVersion,
                newVersion: updated.plan.version,
                previousDestinationName: updated.previousDestinationName,
                newDestinationName: updated.plan.destination.name,
                changeReason,
              };
            }

            const logged = await logAgentAction(ctx, {
              planId: updated.plan.id,
              toolName: 'update_disposal_plan',
              status: 'success',
              resultSummary:
                nextStatus === 'COMPLETED_SELF_DECLARED'
                  ? `Plano ${updated.plan.id} concluído por autodeclaração do cidadão (v${updated.plan.version}) em ${updated.plan.storageProvider || storageProvider}.`
                  : `Plano ${updated.plan.id} atualizado de ${updated.previousStrategy} (v${updated.previousVersion}) para ${updated.plan.strategy} (v${updated.plan.version}) em ${updated.plan.storageProvider || storageProvider}.`,
              dataSource: updated.plan.storageProvider || storageProvider,
              planVersion: updated.plan.version,
            });
            turnActions.push(logged);

            toolResult = {
              success: true,
              planId: updated.plan.id,
              previousStrategy: updated.previousStrategy,
              newStrategy: updated.plan.strategy,
              previousVersion: updated.previousVersion,
              newVersion: updated.plan.version,
              updatedAt: updated.plan.updatedAt,
              status: updated.plan.status,
              officialServiceUrl: updated.plan.officialServiceUrl,
              storageProvider: updated.plan.storageProvider || storageProvider,
            };
          }
        } else {
          throw new Error(`Ferramenta desconhecida solicitada: ${toolName}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Erro interno ao executar ferramenta';
        toolResult = { success: false, error: message };
      }

      functionResponseParts.push({
        functionResponse: {
          ...(call.id ? { id: call.id } : {}),
          name: toolName,
          response: toolResult,
        },
      });
    }

    contents.push({
      role: 'user',
      parts: functionResponseParts,
    });
  }

  if (!finalReply) {
    finalReply = activePlan
      ? `Plano ${activePlan.id} (v${activePlan.version}) processado com sucesso com a estratégia ${activePlan.strategy}. Confira os detalhes e tarefas no painel.`
      : 'Análise concluída. Confira as opções e orientações apresentadas no painel.';
  }

  const [allPlans, allActions] = await Promise.all([
    listUserPlans(ctx),
    listUserAgentActions(ctx),
  ]);

  // Ensure all newly logged actions are present even if Firestore read consistency lags slightly
  const mergedActionsMap = new Map<string, AgentActionRecord>();
  for (const act of [...turnActions, ...allActions]) {
    mergedActionsMap.set(act.id, act);
  }
  const actions = Array.from(mergedActionsMap.values())
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, 60);

  return {
    agentProvider: 'gemini',
    reply: finalReply,
    activePlan: activePlan || allPlans[0] || null,
    allPlans,
    actions,
    lastOptions,
    strategyDiff,
    storageProvider: getStorageProviderLabel(ctx),
    dataSource: lastDataSource,
  };
}
