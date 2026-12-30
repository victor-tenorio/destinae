import {
  type DisposalOptionsResult,
  type DisposalStrategy,
  type EcoStationLocation,
  type MaterialCategory,
  type MaterialItem,
  OFFICIAL_RECIFE_URLS,
} from '../src/types/bora.ts';
import { getRecifeEcoStationsData, normalizeText, type RecifeDatasetResult } from './recifeData.ts';

export const ECO_STATION_DAILY_LIMIT_M3 = 1.0;
export const HOME_COLLECTION_MONTHLY_LIMIT_M3 = 2.0;

export interface CheckDisposalInput {
  materials: MaterialItem[];
  estimatedVolumeM3: number;
  neighborhood: string;
  transportAvailable: boolean;
  origin: string;
  monthlyVolumeAlreadyCollectedM3?: number;
}

export function classifyMaterialCategory(name: string, rawCategory?: string): MaterialCategory {
  const text = normalizeText(`${name} ${rawCategory || ''}`);

  if (
    /hospital|seringa|agulha|medicament|farmac|infectant|biolog|curativo|clinica|laborator|saude|rss/.test(
      text
    )
  ) {
    return 'hospitalar';
  }

  if (
    /industrial|quimic|amianto|toxico|inflamavel|solvente|oleo lubrificante|bateria automotiva|radiativo|perigoso|veneno|agrotox|tinta industrial/.test(
      text
    )
  ) {
    return 'industrial_perigoso';
  }

  if (
    /eletronic|eletroeletron|computador|notebook|celular|smartphone|tablet|impressora|monitor|teclado|mouse|placa mae|pilha|bateria|carregador|roteador|tv lcd|televisao|televisor/.test(
      text
    )
  ) {
    return 'eletroeletronico';
  }

  if (
    /geladeira|fogao|maquina de lavar|tanquinho|freezer|micro-ondas|microondas|ar-condicionado|ar condicionado|eletrodomestico/.test(
      text
    )
  ) {
    return 'eletrodomestico';
  }

  if (
    /sofa|colchao|cama|guarda-roupa|guarda roupa|armario|mesa|cadeira|estante|rack|poltrona|movel|moveis|volumoso|berco|escrivaninha|comoda/.test(
      text
    )
  ) {
    return 'movel_volumoso';
  }

  if (
    /entulho|reforma|obra|tijolo|cimento|ceramica|azulejo|gesso|metralha|construcao|concreto|madeira de obra|telha|brita|areia/.test(
      text
    )
  ) {
    return 'entulho_pequena_obra';
  }

  if (/poda|galho|folha|arvore|jardim|grama|tronco|verde/.test(text)) {
    return 'poda_verde';
  }

  if (/papelao|papel|plastico|garrafa pet|vidro|lata|aluminio|metal|reciclavel/.test(text)) {
    return 'reciclavel_comum';
  }

  return 'desconhecido';
}

function isOriginPublicStreet(origin: string): boolean {
  const norm = normalizeText(origin || '');
  return (
    norm.includes('via publica') ||
    norm.includes('calcada') ||
    norm.includes('rua') ||
    norm.includes('terreno baldio') ||
    norm.includes('abandonado')
  );
}

function isOriginIndustrialOrHospital(origin: string): boolean {
  const norm = normalizeText(origin || '');
  return (
    norm.includes('hospital') ||
    norm.includes('clinica') ||
    norm.includes('industria') ||
    norm.includes('fabrica') ||
    norm.includes('grande gerador')
  );
}

function isEcoStationAccepted(category: MaterialCategory): boolean {
  return (
    category === 'movel_volumoso' ||
    category === 'entulho_pequena_obra' ||
    category === 'poda_verde' ||
    category === 'reciclavel_comum'
  );
}

function isHomeCollectionAccepted(category: MaterialCategory): boolean {
  return (
    category === 'movel_volumoso' ||
    category === 'entulho_pequena_obra' ||
    category === 'eletrodomestico'
  );
}

function rankLocationsByNeighborhood(
  stations: EcoStationLocation[],
  neighborhood: string
): EcoStationLocation[] {
  const normTarget = normalizeText(neighborhood || '');
  return stations
    .map((station) => {
      const normStationNeighborhood = normalizeText(station.neighborhood);
      const normStationName = normalizeText(station.name);
      const same =
        normTarget.length >= 3 &&
        (normStationNeighborhood === normTarget ||
          normStationNeighborhood.includes(normTarget) ||
          normTarget.includes(normStationNeighborhood) ||
          normStationName.includes(normTarget));
      return {
        ...station,
        sameNeighborhood: same,
      };
    })
    .sort((a, b) => {
      if (a.sameNeighborhood && !b.sameNeighborhood) return -1;
      if (!a.sameNeighborhood && b.sameNeighborhood) return 1;
      return a.name.localeCompare(b.name, 'pt-BR');
    });
}

export function evaluateDisposalOptions(
  input: CheckDisposalInput,
  dataset: RecifeDatasetResult
): DisposalOptionsResult {
  const volume = Number.isFinite(input.estimatedVolumeM3) && input.estimatedVolumeM3 >= 0
    ? Number(input.estimatedVolumeM3)
    : 0;
  const monthlyUsed =
    typeof input.monthlyVolumeAlreadyCollectedM3 === 'number' &&
    Number.isFinite(input.monthlyVolumeAlreadyCollectedM3) &&
    input.monthlyVolumeAlreadyCollectedM3 >= 0
      ? input.monthlyVolumeAlreadyCollectedM3
      : 0;

  const normalizedMaterials = (input.materials.length > 0
    ? input.materials
    : [{ name: 'Resíduo não especificado', category: 'desconhecido' }]
  ).map((m) => {
    const cat = classifyMaterialCategory(m.name, m.category);
    const ecoOk = isEcoStationAccepted(cat);
    const homeOk = isHomeCollectionAccepted(cat);
    let note = '';

    if (cat === 'hospitalar') {
      note = 'Resíduo de serviço de saúde/hospitalar: proibido em Ecoestações e na coleta comum de volumosos.';
    } else if (cat === 'industrial_perigoso') {
      note = 'Resíduo industrial ou perigoso: exige destinação licenciada e orientação oficial pela Central 156.';
    } else if (cat === 'eletroeletronico') {
      note = 'Equipamento eletroeletrônico: Ecoestações não recebem eletroeletrônicos; requer ponto específico ou orientação oficial.';
    } else if (cat === 'desconhecido') {
      note = 'Material não identificado com segurança: requer confirmação pela Central 156 antes do descarte.';
    } else if (cat === 'eletrodomestico') {
      note = 'Determinados eletrodomésticos volumosos podem ser avaliados na coleta domiciliar da EMLURB; Ecoestações não recebem eletroeletrônicos.';
    } else if (cat === 'poda_verde') {
      note = 'Restos de poda são aceitos em Ecoestações (limite de 1 m³/dia).';
    } else if (cat === 'reciclavel_comum') {
      note = 'Recicláveis secos são aceitos em Ecoestações e pontos de entrega voluntária.';
    } else {
      note = 'Material elegível para Ecoestação (até 1 m³/dia) e coleta domiciliar de volumosos (até 2 m³/mês).';
    }

    return {
      name: m.name,
      category: cat,
      ecoStationAccepted: ecoOk,
      homeCollectionAccepted: homeOk,
      note,
    };
  });

  const restrictions: string[] = [];
  const warnings: string[] = [];
  const eligibilityConditions: string[] = [];
  const applicableRules: string[] = [
    'Ecoestações do Recife: recebem móveis usados, resíduos de pequenas obras residenciais e restos de poda, com limite de até 1 m³ por dia (segunda a sábado, 8h às 16h, exceto feriados). Não recebem resíduos hospitalares, industriais ou eletroeletrônicos.',
    'Coleta domiciliar de volumosos (EMLURB): atende moradores do Recife e demandas elegíveis de estabelecimentos para móveis, colchões, determinados eletrodomésticos e pequenas reformas, com limite de até 2 m³ por mês para materiais gerados pelo próprio solicitante dentro do imóvel.',
  ];

  if (dataset.warning) {
    warnings.push(dataset.warning);
  }

  const hasHazardousOrHospital = normalizedMaterials.some(
    (m) => m.category === 'hospitalar' || m.category === 'industrial_perigoso'
  );
  const hasUnknown = normalizedMaterials.some((m) => m.category === 'desconhecido');
  const hasElectronics = normalizedMaterials.some((m) => m.category === 'eletroeletronico');
  const allEcoAccepted = normalizedMaterials.every((m) => m.ecoStationAccepted);
  const someEcoAccepted = normalizedMaterials.some((m) => m.ecoStationAccepted);
  const allHomeAccepted = normalizedMaterials.every((m) => m.homeCollectionAccepted);
  const someHomeAccepted = normalizedMaterials.some((m) => m.homeCollectionAccepted);

  const originPublicStreet = isOriginPublicStreet(input.origin);
  const originRestricted = isOriginIndustrialOrHospital(input.origin);

  if (hasHazardousOrHospital) {
    restrictions.push(
      'Resíduos hospitalares, de saúde, industriais ou perigosos não são aceitos em Ecoestações nem na coleta domiciliar comum de volumosos.'
    );
  }
  if (hasElectronics) {
    restrictions.push(
      'Ecoestações não recebem equipamentos eletroeletrônicos. Separe esses itens para descarte em ponto específico de logística reversa ou consulte a Central 156.'
    );
  }
  if (hasUnknown) {
    restrictions.push(
      'Há material não identificado com segurança. Não descarte em canal comum sem confirmar antes na Central 156 da EMLURB.'
    );
  }
  if (originPublicStreet) {
    restrictions.push(
      'A coleta domiciliar de volumosos atende apenas materiais gerados pelo próprio solicitante dentro da residência ou estabelecimento, não se confundindo com remoção de resíduos abandonados em via pública (solicite pela Central 156).'
    );
  }
  if (originRestricted) {
    restrictions.push(
      'Resíduos de origem hospitalar, industrial ou de grandes geradores não se enquadram na coleta domiciliar comum nem nas Ecoestações residenciais.'
    );
  }

  // Volume checks
  const withinEcoLimit = volume > 0 && volume <= ECO_STATION_DAILY_LIMIT_M3;
  const totalMonthlyProjected = Number((volume + monthlyUsed).toFixed(2));
  const withinHomeLimit = volume > 0 && totalMonthlyProjected <= HOME_COLLECTION_MONTHLY_LIMIT_M3;

  if (volume <= 0) {
    warnings.push('Volume estimado não informado ou zero. Informe um volume aproximado em m³ para confirmar limites exatos.');
  }
  if (volume > ECO_STATION_DAILY_LIMIT_M3) {
    restrictions.push(
      `O volume informado (${volume} m³) excede o limite diário das Ecoestações (1 m³/dia). Não é permitido entregar o volume integral em uma única visita no mesmo dia.`
    );
  }
  if (totalMonthlyProjected > HOME_COLLECTION_MONTHLY_LIMIT_M3) {
    restrictions.push(
      `O volume total no mês (${totalMonthlyProjected} m³, somando ${volume} m³ atuais + ${monthlyUsed} m³ já utilizados) excede o limite mensal da coleta domiciliar de volumosos (2 m³/mês).`
    );
  }

  const eligibleForEcoStation =
    !hasHazardousOrHospital &&
    !hasUnknown &&
    !originRestricted &&
    allEcoAccepted &&
    withinEcoLimit;

  const eligibleForHomeCollection =
    !hasHazardousOrHospital &&
    !hasUnknown &&
    !originPublicStreet &&
    !originRestricted &&
    allHomeAccepted &&
    withinHomeLimit;

  const hasMixedSplitOpportunity =
    !hasHazardousOrHospital &&
    !originRestricted &&
    (someEcoAccepted || someHomeAccepted) &&
    (!allEcoAccepted || !allHomeAccepted) &&
    volume <= HOME_COLLECTION_MONTHLY_LIMIT_M3;

  if (eligibleForEcoStation) {
    eligibilityConditions.push(
      `Elegível para entrega em Ecoestação: materiais aceitos e volume (${volume} m³) dentro do limite de 1 m³/dia.`
    );
    if (!input.transportAvailable) {
      eligibilityConditions.push(
        'A entrega em Ecoestação requer transporte próprio até a unidade (atualmente marcado como indisponível).'
      );
    }
  }

  if (eligibleForHomeCollection) {
    eligibilityConditions.push(
      `Elegibilidade preliminar para coleta domiciliar de volumosos (EMLURB): materiais compatíveis, origem no imóvel do solicitante e volume mensal projetado (${totalMonthlyProjected} m³) dentro do limite de 2 m³/mês.`
    );
    eligibilityConditions.push(
      'A EMLURB valida as informações e realiza o agendamento oficial exclusivamente pelo portal oficial ou Central 156.'
    );
  }

  const compatibleLocations =
    eligibleForEcoStation || (hasMixedSplitOpportunity && someEcoAccepted && volume <= ECO_STATION_DAILY_LIMIT_M3)
      ? rankLocationsByNeighborhood(dataset.ecoStations, input.neighborhood)
      : [];

  if (compatibleLocations.length > 0 && !compatibleLocations[0].sameNeighborhood) {
    warnings.push(
      `Não há Ecoestação cadastrada exatamente no bairro "${input.neighborhood}". Listando as unidades oficiais do Recife mais próximas por referência de endereço.`
    );
  }

  const recommendedStrategies: DisposalStrategy[] = [];
  if (eligibleForEcoStation && input.transportAvailable) {
    recommendedStrategies.push('ECO_STATION');
    if (eligibleForHomeCollection) {
      recommendedStrategies.push('HOME_COLLECTION');
    }
  } else if (eligibleForHomeCollection) {
    recommendedStrategies.push('HOME_COLLECTION');
    if (eligibleForEcoStation) {
      recommendedStrategies.push('ECO_STATION');
    }
  } else if (eligibleForEcoStation) {
    recommendedStrategies.push('ECO_STATION');
  } else if (hasMixedSplitOpportunity) {
    recommendedStrategies.push('MULTIPLE_DESTINATIONS');
    recommendedStrategies.push('OFFICIAL_GUIDANCE_REQUIRED');
  } else {
    recommendedStrategies.push('OFFICIAL_GUIDANCE_REQUIRED');
  }

  const officialServiceUrl =
    recommendedStrategies[0] === 'HOME_COLLECTION'
      ? OFFICIAL_RECIFE_URLS.homeCollectionSchedule
      : recommendedStrategies[0] === 'ECO_STATION'
        ? OFFICIAL_RECIFE_URLS.ecoStationsPortal
        : OFFICIAL_RECIFE_URLS.recifeLimpa;

  return {
    eligibleForEcoStation,
    eligibleForHomeCollection,
    recommendedStrategies,
    eligibilityConditions,
    compatibleLocations,
    restrictions,
    applicableRules,
    officialServiceUrl,
    officialLinks: {
      ecoStationsPortal: OFFICIAL_RECIFE_URLS.ecoStationsPortal,
      ecoStationsMap: OFFICIAL_RECIFE_URLS.ecoStationsMap,
      homeCollectionInfo: OFFICIAL_RECIFE_URLS.homeCollectionInfo,
      homeCollectionSchedule: OFFICIAL_RECIFE_URLS.homeCollectionSchedule,
      recifeLimpa: OFFICIAL_RECIFE_URLS.recifeLimpa,
      centralPhone: OFFICIAL_RECIFE_URLS.centralPhone,
    },
    dataSource: dataset.dataSource,
    warnings,
    materialBreakdown: normalizedMaterials,
  };
}

export async function checkDisposalOptionsService(
  input: CheckDisposalInput
): Promise<DisposalOptionsResult> {
  const dataset = await getRecifeEcoStationsData();
  return evaluateDisposalOptions(input, dataset);
}

export interface StrategyValidationResult {
  valid: boolean;
  error?: string;
  options: DisposalOptionsResult;
}

export function validateStrategyAgainstRules(
  strategy: DisposalStrategy,
  input: CheckDisposalInput,
  dataset: RecifeDatasetResult
): StrategyValidationResult {
  const options = evaluateDisposalOptions(input, dataset);

  if (strategy === 'ECO_STATION') {
    if (!options.eligibleForEcoStation) {
      return {
        valid: false,
        error: `Estratégia ECO_STATION rejeitada pelas regras municipais: ${options.restrictions.join(' ') || 'materiais ou volume fora do limite de 1 m³/dia.'}`,
        options,
      };
    }
    if (!input.transportAvailable) {
      return {
        valid: false,
        error:
          'Estratégia ECO_STATION rejeitada: o cidadão informou não possuir transporte disponível para levar os materiais até a Ecoestação.',
        options,
      };
    }
    return { valid: true, options };
  }

  if (strategy === 'HOME_COLLECTION') {
    if (!options.eligibleForHomeCollection) {
      return {
        valid: false,
        error: `Estratégia HOME_COLLECTION rejeitada pelas regras municipais: ${options.restrictions.join(' ') || 'materiais, origem ou volume fora do limite de 2 m³/mês.'}`,
        options,
      };
    }
    return { valid: true, options };
  }

  if (strategy === 'MULTIPLE_DESTINATIONS') {
    const hasHazardous = options.materialBreakdown.some(
      (m) => m.category === 'hospitalar' || m.category === 'industrial_perigoso'
    );
    const hasAnyCommonEligible = options.materialBreakdown.some(
      (m) => m.ecoStationAccepted || m.homeCollectionAccepted
    );
    if (!hasAnyCommonEligible && hasHazardous) {
      return {
        valid: false,
        error:
          'Todos os materiais são hospitalares/perigosos; utilize OFFICIAL_GUIDANCE_REQUIRED com encaminhamento à Central 156.',
        options,
      };
    }
    return { valid: true, options };
  }

  if (strategy === 'OFFICIAL_GUIDANCE_REQUIRED') {
    return { valid: true, options };
  }

  return {
    valid: false,
    error: `Estratégia desconhecida: ${String(strategy)}`,
    options,
  };
}
