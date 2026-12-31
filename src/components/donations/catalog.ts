import type { CircularCategory, DemoPlace, ItemCondition } from '../../types/circular';

export const categories: Record<CircularCategory, string> = {
  furniture: 'Móveis',
  appliances: 'Eletrodomésticos',
  electronics: 'Eletrônicos',
  clothing: 'Vestuário',
  other: 'Outros',
};

export const conditions: Record<ItemCondition, string> = {
  usable: 'Pronto para uso',
  needs_repair: 'Precisa de reparos',
};

// Pontos de referência fictícios para a demonstração, sem endereços individuais.
export const places: DemoPlace[] = [
  { neighborhood: 'Afogados', latitude: -8.08, longitude: -34.91 },
  { neighborhood: 'Boa Viagem', latitude: -8.13, longitude: -34.90 },
  { neighborhood: 'Boa Vista', latitude: -8.06, longitude: -34.89 },
  { neighborhood: 'Casa Amarela', latitude: -8.03, longitude: -34.92 },
  { neighborhood: 'Casa Forte', latitude: -8.034, longitude: -34.919 },
  { neighborhood: 'Cordeiro', latitude: -8.05, longitude: -34.93 },
  { neighborhood: 'Graças', latitude: -8.046, longitude: -34.902 },
  { neighborhood: 'Madalena', latitude: -8.052, longitude: -34.91 },
  { neighborhood: 'Pina', latitude: -8.09, longitude: -34.89 },
  { neighborhood: 'Várzea', latitude: -8.05, longitude: -34.96 },
];

export function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function distanceLabel(km: number) {
  return km.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km';
}

export const field = 'block w-full min-w-0 mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-river-900 focus:outline-mangrove-600';
export const primary = 'inline-flex justify-center items-center gap-2 rounded-xl bg-river-900 px-4 py-3 text-sm font-semibold text-white hover:bg-river-800';
export const secondary = 'inline-flex justify-center items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-river-900 hover:bg-slate-50';
