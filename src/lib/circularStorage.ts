import type { CircularState, Demand, DemoPlace, Donation } from '../types/circular';
import { circularDemo, readExcludedIds, saveExcludedIds } from './circularDemo';
import { isCompatible } from './donations/matching';
import { deliveryRequests } from './logistics/planner';

const key = 'destinae:circular:v1';
const categories = new Set(['furniture', 'appliances', 'electronics', 'clothing', 'other']);

function text(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validPlace(place: DemoPlace) {
  return text(place?.neighborhood) && Number.isFinite(place.latitude) && Math.abs(place.latitude) <= 90
    && Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180;
}

function validDonation(item: Donation) {
  if (!text(item?.id) || !text(item.title) || !text(item.description) || !categories.has(item.category)
    || !['usable', 'needs_repair'].includes(item.condition) || !validPlace(item.pickup)
    || !Number.isFinite(item.volumeM3) || item.volumeM3 <= 0) return false;

  const r = item.reservation;
  if (item.status === 'available') return r === undefined;
  return (item.status === 'reserved' || item.status === 'collected') && !!r
    && text(r.recipientLabel) && validPlace(r.destination)
    && (r.pickupMethod === 'self' || r.pickupMethod === 'transport')
    && (r.demandId === undefined || text(r.demandId));
}

function validDemand(item: Demand) {
  return text(item?.id) && text(item.title) && categories.has(item.category)
    && typeof item.acceptsRepair === 'boolean' && validPlace(item.destination)
    && (item.status === 'open' ? item.donationId === undefined
      : (item.status === 'reserved' || item.status === 'fulfilled') && text(item.donationId));
}

export function isCircularState(value: unknown): value is CircularState {
  if (!value || typeof value !== 'object' || !('donations' in value) || !('demands' in value)) return false;
  const { donations, demands } = value;
  if (!Array.isArray(donations) || !Array.isArray(demands) || donations.length > 50 || demands.length > 50
    || !donations.every(validDonation) || !demands.every(validDemand)) return false;

  const offers = new Map<string, Donation>(donations.map(d => [d.id, d]));
  const needs = new Map<string, Demand>(demands.map(d => [d.id, d]));
  if (offers.size !== donations.length || needs.size !== demands.length) return false;
  for (const item of offers.values()) {
    const r = item.reservation;
    if (!r?.demandId) continue;
    const demand = needs.get(r.demandId);
    if (!demand || demand.donationId !== item.id
      || demand.status !== (item.status === 'reserved' ? 'reserved' : 'fulfilled')
      || demand.destination.neighborhood !== r.destination.neighborhood
      || demand.destination.latitude !== r.destination.latitude
      || demand.destination.longitude !== r.destination.longitude
      || !isCompatible({ ...item, status: 'available' }, { ...demand, status: 'open' })) return false;
  }
  return demands.every(d => !d.donationId || offers.get(d.donationId)?.reservation?.demandId === d.id);
}

export function loadCircular() {
  let raw;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    return { state: circularDemo, warning: 'Armazenamento indisponível. As alterações podem ser perdidas ao recarregar.' };
  }
  if (raw === null) return { state: circularDemo, warning: '' };
  try {
    const state: unknown = JSON.parse(raw);
    if (isCircularState(state)) return { state, warning: '' };
  } catch {
    // O mesmo aviso cobre JSON truncado e vínculos inconsistentes.
  }
  return { state: circularDemo, warning: 'Dados locais inválidos. Foram carregados os exemplos iniciais.' };
}

export function saveCircular(state: CircularState, previous?: CircularState) {
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
    // Uma nova reserva do mesmo objeto volta a participar do planejamento.
    const before = new Set(deliveryRequests(previous?.donations ?? []).map(r => r.id));
    const active = new Set(deliveryRequests(state.donations).map(r => r.id));
    return saveExcludedIds(readExcludedIds().filter(id => before.has(id) && active.has(id)));
  } catch {
    return false;
  }
}
