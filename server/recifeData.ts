import {
  type EcoStationLocation,
  type MaterialCategory,
  OFFICIAL_RECIFE_URLS,
} from '../src/types/bora.ts';

const ECO_ACCEPTED_DEFAULT: MaterialCategory[] = [
  'movel_volumoso',
  'entulho_pequena_obra',
  'poda_verde',
  'reciclavel_comum',
];

const ECO_REJECTED_DEFAULT: MaterialCategory[] = [
  'hospitalar',
  'industrial_perigoso',
  'eletroeletronico',
];

const STANDARD_ECO_HOURS = 'Segunda a sábado, das 8h às 16h (exceto feriados)';

function buildNavigationUrl(name: string, address: string): string {
  const query = encodeURIComponent(`${name}, ${address}, Recife - PE`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export const VERIFIED_CONECTA_ECO_STATIONS: EcoStationLocation[] = [
  {
    id: 'eco-via-mangue',
    name: 'Ecoestação Via Mangue',
    address: 'Rua Manoel de Brito, 871, Pina',
    neighborhood: 'Pina',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Via Mangue', 'Rua Manoel de Brito, 871, Pina'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-nova-descoberta',
    name: 'Ecoestação Nova Descoberta',
    address: 'Rua Nova Descoberta, 1062, Nova Descoberta',
    neighborhood: 'Nova Descoberta',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Nova Descoberta', 'Rua Nova Descoberta, 1062, Nova Descoberta'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-cais-santa-rita',
    name: 'Ecoestação Cais de Santa Rita',
    address: 'Travessa Cais de Santa Rita, s/n, São José',
    neighborhood: 'São José',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Cais de Santa Rita', 'Travessa Cais de Santa Rita, s/n, São José'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-jayme-da-fonte',
    name: 'Ecoestação Jayme da Fonte',
    address: 'Avenida Dr. Jayme da Fonte, 149, Santo Amaro',
    neighborhood: 'Santo Amaro',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Jayme da Fonte', 'Avenida Dr. Jayme da Fonte, 149, Santo Amaro'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-barbalho',
    name: 'Ecoestação Barbalho',
    address: 'Estrada do Barbalho, s/n, Iputinga',
    neighborhood: 'Iputinga',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Barbalho', 'Estrada do Barbalho, s/n, Iputinga'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-imbiribeira',
    name: 'Ecoestação Imbiribeira',
    address: 'Avenida Marechal Mascarenhas de Moraes, s/n, Imbiribeira',
    neighborhood: 'Imbiribeira',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Imbiribeira', 'Avenida Marechal Mascarenhas de Moraes, s/n, Imbiribeira'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-arruda',
    name: 'Ecoestação Arruda',
    address: 'Avenida Professor José dos Anjos, 4100, Campo Grande',
    neighborhood: 'Campo Grande',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Arruda', 'Avenida Professor José dos Anjos, 4100, Campo Grande'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
  {
    id: 'eco-agamenon',
    name: 'Ecoestação Agamenon',
    address: 'Avenida Governador Agamenon Magalhães, 4096, Santo Amaro',
    neighborhood: 'Santo Amaro',
    hours: STANDARD_ECO_HOURS,
    acceptedCategories: ECO_ACCEPTED_DEFAULT,
    rejectedCategories: ECO_REJECTED_DEFAULT,
    navigationUrl: buildNavigationUrl('Ecoestação Agamenon', 'Avenida Governador Agamenon Magalhães, 4096, Santo Amaro'),
    source: 'Portal Conecta Recife (Serviço 1213)',
  },
];

export interface CkanLocationRow {
  name: string;
  address: string;
  neighborhood: string;
  hours: string;
  materialsRaw: string;
  typeRaw: string;
  latitude?: number;
  longitude?: number;
}

export interface RecifeDatasetResult {
  ecoStations: EcoStationLocation[];
  ckanRowsCount: number;
  dataSource: string;
  usedFallback: boolean;
  fetchedAt: string;
  warning?: string;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCoordinate(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(',', '.').trim();
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return undefined;
  // Recife bounding box sanity check: lat around -8.3 to -7.9, lng around -35.1 to -34.8
  if ((num >= -8.35 && num <= -7.85) || (num >= -35.2 && num <= -34.75)) {
    return num;
  }
  return undefined;
}

export function parseOndeDescartarCsv(csvText: string): CkanLocationRow[] {
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  if (!cleanText) return [];

  const lines = cleanText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headerLine = lines[0];
  const semicolonCount = (headerLine.match(/;/g) || []).length;
  const commaCount = (headerLine.match(/,/g) || []).length;
  const delimiter = semicolonCount >= commaCount ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter).map(normalizeText);

  const findIndex = (candidates: string[]): number =>
    headers.findIndex((h) => candidates.some((c) => h.includes(c)));

  const nameIdx = findIndex(['nome', 'local', 'estabelecimento', 'equipamento', 'ecoestacao', 'ponto']);
  const addrIdx = findIndex(['endereco', 'logradouro', 'rua']);
  const bairroIdx = findIndex(['bairro']);
  const hoursIdx = findIndex(['horario', 'funcionamento']);
  const matIdx = findIndex(['residuo', 'material', 'tipo_residuo', 'o_que_recebe']);
  const typeIdx = findIndex(['tipo', 'categoria']);
  const latIdx = findIndex(['latitude', 'lat']);
  const lngIdx = findIndex(['longitude', 'long', 'lng']);

  const rows: CkanLocationRow[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const name = nameIdx >= 0 ? cols[nameIdx] || '' : '';
    const address = addrIdx >= 0 ? cols[addrIdx] || '' : '';
    const neighborhood = bairroIdx >= 0 ? cols[bairroIdx] || '' : '';
    const hours = hoursIdx >= 0 ? cols[hoursIdx] || '' : '';
    const materialsRaw = matIdx >= 0 ? cols[matIdx] || '' : '';
    const typeRaw = typeIdx >= 0 ? cols[typeIdx] || '' : '';
    const lat = latIdx >= 0 ? parseCoordinate(cols[latIdx]) : undefined;
    const lng = lngIdx >= 0 ? parseCoordinate(cols[lngIdx]) : undefined;

    if (!name && !address) continue;
    rows.push({
      name: name || 'Ponto de descarte Recife',
      address: address || (neighborhood ? `${neighborhood}, Recife` : 'Recife - PE'),
      neighborhood: neighborhood || 'Recife',
      hours: hours || STANDARD_ECO_HOURS,
      materialsRaw,
      typeRaw,
      latitude: lat !== undefined && lat < -7 && lat > -9 ? lat : undefined,
      longitude: lng !== undefined && lng < -34 && lng > -36 ? lng : undefined,
    });
  }

  return rows;
}

function isAllowedRecifeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'dados.recife.pe.gov.br' || host.endsWith('.recife.pe.gov.br');
  } catch {
    return false;
  }
}

interface CacheEntry {
  expiresAt: number;
  data: RecifeDatasetResult;
}

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
let datasetCache: CacheEntry | null = null;

export function clearRecifeDataCache(): void {
  datasetCache = null;
}

async function readDataset(response: Response) {
  if (!response.body) throw new Error('Resposta vazia');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > 2 * 1024 * 1024) {
      await reader.cancel();
      throw new Error('Base municipal acima do limite de 2 MiB');
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function getRecifeEcoStationsData(
  customFetch: typeof fetch = fetch,
  bypassCache = false
): Promise<RecifeDatasetResult> {
  if (!bypassCache && datasetCache && Date.now() < datasetCache.expiresAt) {
    return datasetCache.data;
  }

  const fetchedAt = new Date().toISOString();

  try {
    const metaRes = await customFetch(OFFICIAL_RECIFE_URLS.ckanApi, {
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
      headers: { Accept: 'application/json' },
    });

    if (!metaRes.ok) {
      throw new Error(`CKAN HTTP ${metaRes.status}`);
    }

    const metaJson = JSON.parse(await readDataset(metaRes)) as {
      success?: boolean;
      result?: {
        resources?: Array<{
          name?: string;
          format?: string;
          url?: string;
        }>;
      };
    };

    const resources = metaJson.result?.resources ?? [];
    const targetResource =
      resources.find((r) => {
        const name = normalizeText(r.name || '');
        const format = normalizeText(r.format || '');
        return name.includes('onde descartar') && (format.includes('csv') || (r.url || '').toLowerCase().endsWith('.csv'));
      }) ||
      resources.find((r) => normalizeText(r.name || '').includes('onde descartar')) ||
      resources.find((r) => normalizeText(r.format || '') === 'csv');

    if (!targetResource?.url || !isAllowedRecifeUrl(targetResource.url)) {
      throw new Error('Recurso CSV "Onde Descartar" não localizado ou domínio fora de recife.pe.gov.br');
    }

    const csvRes = await customFetch(targetResource.url, { signal: AbortSignal.timeout(5000), redirect: 'error' });

    if (!csvRes.ok) {
      throw new Error(`Download CSV HTTP ${csvRes.status}`);
    }

    const csvText = await readDataset(csvRes);
    const parsedRows = parseOndeDescartarCsv(csvText);

    // Enrich verified Conecta Recife Ecoestações with any reliable CKAN ecoestation entries without inventing coordinates
    const merged: EcoStationLocation[] = VERIFIED_CONECTA_ECO_STATIONS.map((station) => ({
      ...station,
    }));

    for (const row of parsedRows) {
      const combined = normalizeText(`${row.name} ${row.typeRaw}`);
      if (!combined.includes('ecoestacao')) continue;

      const existing = merged.find(
        (m) =>
          normalizeText(m.name) === normalizeText(row.name) ||
          (normalizeText(m.neighborhood) === normalizeText(row.neighborhood) &&
            normalizeText(row.address).includes(normalizeText(m.address.split(',')[0])))
      );

      if (existing) {
        if (row.latitude !== undefined && row.longitude !== undefined) {
          existing.latitude = row.latitude;
          existing.longitude = row.longitude;
        }
        existing.source = 'Dados Abertos do Recife (CKAN EMLURB — Onde Descartar) + Conecta Recife';
      } else {
        const slug = normalizeText(row.name).replace(/[^a-z0-9]+/g, '-').slice(0, 48);
        merged.push({
          id: `eco-ckan-${slug || merged.length + 1}`,
          name: row.name,
          address: row.address,
          neighborhood: row.neighborhood,
          hours: row.hours || STANDARD_ECO_HOURS,
          acceptedCategories: ECO_ACCEPTED_DEFAULT,
          rejectedCategories: ECO_REJECTED_DEFAULT,
          navigationUrl: buildNavigationUrl(row.name, row.address),
          source: 'Dados Abertos do Recife (CKAN EMLURB — Onde Descartar)',
          latitude: row.latitude,
          longitude: row.longitude,
        });
      }
    }

    const result: RecifeDatasetResult = {
      ecoStations: merged,
      ckanRowsCount: parsedRows.length,
      dataSource: `Dados Abertos do Recife (CKAN EMLURB — "${targetResource.name || 'Onde Descartar'}") + Portal Conecta Recife`,
      usedFallback: false,
      fetchedAt,
    };

    datasetCache = { data: result, expiresAt: Date.now() + CACHE_TTL_MS };
    return result;
  } catch (err) {
    const reason = err instanceof Error && err.message === 'ECONNREFUSED' ? 'ECONNREFUSED' : 'fonte indisponível';
    const fallbackResult: RecifeDatasetResult = {
      ecoStations: VERIFIED_CONECTA_ECO_STATIONS.map((s) => ({ ...s })),
      ckanRowsCount: 0,
      dataSource:
        'Base local de contingência verificada (Portal Conecta Recife — Serviço 1213; consulta externa à API CKAN indisponível no momento)',
      usedFallback: true,
      fetchedAt,
      warning: `Não foi possível consultar a API CKAN do Recife em tempo real (${reason}). Utilizando a base local verificada do Portal Conecta Recife sem inventar dados.`,
    };
    datasetCache = { data: fallbackResult, expiresAt: Date.now() + 5 * 60 * 1000 };
    return fallbackResult;
  }
}
