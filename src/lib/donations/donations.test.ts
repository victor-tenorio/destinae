import assert from 'node:assert/strict';
import test from 'node:test';
import type { CircularState, Demand, Donation } from '../../types/circular';
import { findMatches, isCompatible } from './matching.ts';
import { cancelReservation, confirmPickup, reserve } from './reservations.ts';

const donation: Donation = {
  id: 'a', title: 'Mesa', description: 'Mesa dobrável', volumeM3: 0.5,
  category: 'furniture', condition: 'usable', status: 'available',
  pickup: { neighborhood: 'Graças', latitude: -8.05, longitude: -34.9 },
};
const demand: Demand = {
  id: 'x', title: 'Mesa para biblioteca', category: 'furniture', status: 'open',
  acceptsRepair: false,
  destination: { neighborhood: 'Casa Forte', latitude: -8.03, longitude: -34.92 },
};
const initial: CircularState = { donations: [donation], demands: [demand] };
const request = { demandId: demand.id, pickupMethod: 'transport' } as const;

test('considera somente ofertas disponíveis e demandas abertas da mesma categoria', () => {
  assert.ok(isCompatible(donation, demand));
  assert.equal(isCompatible(donation, { ...demand, category: 'other' }), false);
  for (const status of ['reserved', 'collected'] as const) {
    assert.equal(isCompatible({ ...donation, status }, demand), false);
  }
  for (const status of ['reserved', 'fulfilled'] as const) {
    assert.equal(isCompatible(donation, { ...demand, status }), false);
  }
});

test('reparo requer aceitação explícita, inclusive na reserva', () => {
  const broken: Donation = { ...donation, condition: 'needs_repair' };
  const state = { ...initial, donations: [broken] };
  assert.deepEqual(findMatches(state), []);
  assert.throws(() => reserve(state, 'a', request), /incompatível/);
  assert.ok(isCompatible(broken, { ...demand, acceptsRepair: true }));
});

test('ordena por distância sem arredondar e desempata por condição e IDs', () => {
  const donations: Donation[] = [
    { ...donation, id: 'b' },
    { ...donation, id: '0', condition: 'needs_repair' },
    donation,
  ];
  const demands = [
    { ...demand, acceptsRepair: true },
    { ...demand, id: 'z', destination: donation.pickup },
    { ...demand, id: 'y', destination: donation.pickup },
  ];
  const matches = findMatches({ donations, demands });
  assert.deepEqual(matches.map(m => m.donation.id + m.demand.id),
    ['ay', 'az', 'by', 'bz', 'ax', 'bx', '0x']);
  assert.equal(matches[0].distanceKm, 0);
  assert.ok(Math.abs(matches[4].distanceKm - 3.13) < 0.02);
  assert.deepEqual(findMatches({ donations: donations.reverse(), demands: demands.reverse() }), matches);
});

test('reserva com transporte vincula os registros e preserva o estado anterior', () => {
  const before = structuredClone(initial);
  const state = reserve(initial, 'a', request);
  assert.deepEqual(initial, before);
  assert.deepEqual(state.donations[0], {
    ...donation, status: 'reserved',
    reservation: { ...request, recipientLabel: demand.title, destination: demand.destination },
  });
  assert.deepEqual(state.demands[0], { ...demand, status: 'reserved', donationId: 'a' });
  assert.deepEqual(findMatches(state), []);
});

test('uma doação ou demanda reservada não pode participar de outra reserva', () => {
  const state = reserve({
    donations: [donation, { ...donation, id: 'b' }],
    demands: [demand, { ...demand, id: 'y' }],
  }, 'a', request);
  assert.throws(() => reserve(state, 'a', { ...request, demandId: 'y' }), /disponível/);
  assert.throws(() => reserve(state, 'b', request), /aberta/);
  assert.throws(() => reserve(initial, 'a', { ...request, demandId: 'inexistente' }), /aberta/);
});

test('cancelamento remove os dois vínculos e permite nova reserva', () => {
  const state = cancelReservation(reserve(initial, 'a', request), 'a');
  assert.deepEqual(state, initial);
  assert.throws(() => confirmPickup(state, 'a'), /ativa/);
  assert.equal(reserve(state, 'a', request).donations[0].status, 'reserved');
});

test('retirada própria conclui a demanda, preserva o histórico e impede novas ações', () => {
  const state = reserve(initial, 'a', { ...request, pickupMethod: 'self' });
  const done = confirmPickup(state, 'a');
  assert.equal(done.donations[0].status, 'collected');
  assert.equal(done.donations[0].reservation?.pickupMethod, 'self');
  assert.deepEqual(done.demands[0], { ...demand, status: 'fulfilled', donationId: 'a' });
  assert.throws(() => cancelReservation(done, 'a'), /ativa/);
  assert.throws(() => confirmPickup(done, 'a'), /ativa/);
  assert.throws(() => reserve(done, 'a', request), /disponível/);
});

test('reserva avulsa usa o destino informado e não altera demandas', () => {
  const direct = { recipientLabel: 'Grupo A', destination: demand.destination, pickupMethod: 'transport' } as const;
  const state = reserve(initial, 'a', direct);
  assert.deepEqual(state.donations[0].reservation, direct);
  assert.deepEqual(cancelReservation(state, 'a'), initial);
  assert.deepEqual(confirmPickup(state, 'a').demands, initial.demands);
});

test('não conclui nem cancela uma reserva com vínculo inconsistente', () => {
  const state = reserve(initial, 'a', request);
  const invalid = { ...state, demands: [{ ...state.demands[0], donationId: 'b' }] };
  assert.throws(() => confirmPickup(invalid, 'a'), /corresponde/);
  assert.throws(() => cancelReservation(invalid, 'a'), /corresponde/);
});
