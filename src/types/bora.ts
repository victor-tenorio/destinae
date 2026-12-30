export type DisposalStrategy =
  | 'ECO_STATION'
  | 'HOME_COLLECTION'
  | 'MULTIPLE_DESTINATIONS'
  | 'OFFICIAL_GUIDANCE_REQUIRED';

export type PlanStatus = 'ACTIVE' | 'REPLANNED' | 'COMPLETED_SELF_DECLARED';

export type TaskStatus = 'PENDING' | 'DONE';

export type AgentProvider = 'local' | 'gemini';

export type MaterialCategory =
  | 'movel_volumoso'
  | 'entulho_pequena_obra'
  | 'poda_verde'
  | 'eletrodomestico'
  | 'eletroeletronico'
  | 'hospitalar'
  | 'industrial_perigoso'
  | 'reciclavel_comum'
  | 'desconhecido';

export interface MaterialItem {
  name: string;
  category: string;
  normalizedCategory?: MaterialCategory;
}

export interface DisposalTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
}

export interface PlanDestination {
  id: string;
  name: string;
  address: string;
  hours: string;
  neighborhood?: string;
}

export interface PlanVersionSnapshot {
  version: number;
  strategy: DisposalStrategy;
  destinationName: string;
  transportAvailable: boolean;
  changeReason: string;
  changedAt: string;
}

export interface DisposalPlan {
  id: string;
  userId: string;
  neighborhood: string;
  materials: MaterialItem[];
  estimatedVolumeM3: number;
  transportAvailable: boolean;
  origin: string;
  strategy: DisposalStrategy;
  destination: PlanDestination;
  officialServiceUrl: string;
  reason: string;
  tasks: DisposalTask[];
  status: PlanStatus;
  version: number;
  previousVersions: PlanVersionSnapshot[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  storageProvider?: string;
}

export type AgentToolName =
  | 'local_analysis'
  | 'gemini_analysis'
  | 'check_disposal_options'
  | 'create_disposal_plan'
  | 'get_disposal_plan'
  | 'update_disposal_plan';

export interface AgentActionRecord {
  id: string;
  userId: string;
  planId: string;
  toolName: AgentToolName;
  status: 'success' | 'error';
  resultSummary: string;
  dataSource: string;
  planVersion: number;
  timestamp: string;
}

export interface EcoStationLocation {
  id: string;
  name: string;
  address: string;
  neighborhood: string;
  hours: string;
  acceptedCategories: MaterialCategory[];
  rejectedCategories: MaterialCategory[];
  navigationUrl: string;
  sameNeighborhood?: boolean;
  source: string;
  latitude?: number;
  longitude?: number;
}

export interface DisposalOptionsResult {
  eligibleForEcoStation: boolean;
  eligibleForHomeCollection: boolean;
  recommendedStrategies: DisposalStrategy[];
  eligibilityConditions: string[];
  compatibleLocations: EcoStationLocation[];
  restrictions: string[];
  applicableRules: string[];
  officialServiceUrl: string;
  officialLinks: {
    ecoStationsPortal: string;
    ecoStationsMap: string;
    homeCollectionInfo: string;
    homeCollectionSchedule: string;
    recifeLimpa: string;
    centralPhone: string;
  };
  dataSource: string;
  warnings: string[];
  materialBreakdown: {
    name: string;
    category: MaterialCategory;
    ecoStationAccepted: boolean;
    homeCollectionAccepted: boolean;
    note: string;
  }[];
}

export interface StrategyDiff {
  previousStrategy: DisposalStrategy;
  newStrategy: DisposalStrategy;
  previousVersion: number;
  newVersion: number;
  previousDestinationName: string;
  newDestinationName: string;
  changeReason: string;
}

export interface AgentTurnResponse {
  agentProvider: AgentProvider;
  reply: string;
  activePlan: DisposalPlan | null;
  allPlans: DisposalPlan[];
  actions: AgentActionRecord[];
  lastOptions: DisposalOptionsResult | null;
  strategyDiff: StrategyDiff | null;
  storageProvider: string;
  dataSource: string;
}

export interface UrbanImpactMetrics {
  totalPlansRegistered: number;
  confirmedDisposals: number;
  completedEstimatedVolumeM3: number;
  activePlansCount: number;
  replannedCount: number;
  byCategory: { category: string; label: string; count: number }[];
  byNeighborhood: { neighborhood: string; count: number }[];
  storageProvider: string;
}

export const STRATEGY_LABELS: Record<DisposalStrategy, string> = {
  ECO_STATION: 'Entrega em Ecoestação',
  HOME_COLLECTION: 'Encaminhamento para coleta domiciliar',
  MULTIPLE_DESTINATIONS: 'Separação e múltiplos destinos',
  OFFICIAL_GUIDANCE_REQUIRED: 'Orientação oficial obrigatória (Central 156 / EMLURB)',
};

export const CATEGORY_LABELS: Record<MaterialCategory, string> = {
  movel_volumoso: 'Móveis e volumosos',
  entulho_pequena_obra: 'Resíduos de pequena obra',
  poda_verde: 'Restos de poda',
  eletrodomestico: 'Eletrodoméstico volumoso',
  eletroeletronico: 'Equipamento eletroeletrônico',
  hospitalar: 'Resíduo hospitalar / saúde',
  industrial_perigoso: 'Resíduo industrial ou perigoso',
  reciclavel_comum: 'Reciclável seco',
  desconhecido: 'Material não classificado',
};

export const OFFICIAL_RECIFE_URLS = {
  ckanDataset: 'https://dados.recife.pe.gov.br/dataset/destinacao-de-residuos-solidos',
  ckanApi: 'https://dados.recife.pe.gov.br/api/3/action/package_show?id=destinacao-de-residuos-solidos',
  ecoStationsPortal: 'https://conecta.recife.pe.gov.br/servico/1213',
  ecoStationsMap: 'https://conecta.recife.pe.gov.br/mapa/leaflet?tipolocal=152',
  homeCollectionInfo: 'https://conecta.recife.pe.gov.br/servico/1423',
  homeCollectionSchedule: 'https://agendamentodecoleta.recife.pe.gov.br/',
  recifeLimpa: 'https://recifelimpa.recife.pe.gov.br/',
  centralPhone: '156',
} as const;
