import assert from 'node:assert/strict';
import test from 'node:test';
import type { CircularState } from '../types/circular';
import { circularDemo, demoVehicle, readExcludedIds, saveExcludedIds } from './circularDemo';
import { isCircularState, loadCircular, saveCircular } from './circularStorage';
import { findMatches } from './donations/matching';
import { cancelReservation, confirmPickup, reserve } from './donations/reservations';
import { deliveryRequests, planTransport } from './logistics/planner';

const initial = structuredClone(circularDemo);
const transport = { demandId: 'estudos', pickupMethod: 'transport' } as const;
const plan = (state: CircularState) => planTransport(deliveryRequests(state.donations), demoVehicle);

test('correspondência e reserva geram um único pedido com destino da demanda', () => {
  const match = findMatches(initial).find(m => m.demand.id === transport.demandId)!;
  assert.equal(match.donation.id, 'escrivaninha');
  const next = reserve(initial, match.donation.id, transport);
  const requests = deliveryRequests(next.donations);
  assert.equal(requests.length, 6);
  assert.equal(requests.filter(r => r.id === match.donation.id).length, 1);
  assert.deepEqual(requests.find(r => r.id === match.donation.id)?.destination, match.demand.destination);
  assert.ok(!findMatches(next).some(m => m.demand.id === transport.demandId));
  const result = plan(next);
  assert.ok(result.savingsCents > 0);
  assert.ok(result.sharedRoutes.some(route => route.requestIds.includes(match.donation.id)));
  assert.equal(result.sharedRoutes.flatMap(r => r.shares).reduce((sum, s) => sum + s.costCents, 0),
    result.totalSharedCostCents);
});

test('cancelamento e confirmação removem paradas, parcelas e custo da reserva', () => {
  const next = reserve(initial, 'escrivaninha', transport);
  const original = plan(initial);
  assert.notEqual(plan(next).totalSharedCostCents, original.totalSharedCostCents);
  const cancelled = cancelReservation(next, 'escrivaninha');
  assert.deepEqual(plan(cancelled), original);
  assert.deepEqual(findMatches(cancelled), findMatches(initial));
  const done = confirmPickup(next, 'escrivaninha');
  assert.deepEqual(plan(done), original);
  assert.equal(done.demands.find(d => d.id === 'estudos')?.status, 'fulfilled');
  assert.ok(isCircularState(done));
});

test('retirada própria vinculada ou avulsa não altera o planejamento', () => {
  const linked = reserve(initial, 'escrivaninha', { ...transport, pickupMethod: 'self' });
  const direct = reserve(linked, 'casacos', {
    pickupMethod: 'self', recipientLabel: 'Grupo de teste', destination: demoVehicle.depot,
  });
  assert.deepEqual(plan(direct), plan(initial));
  assert.deepEqual(plan(confirmPickup(direct, 'escrivaninha')), plan(initial));
  assert.ok(isCircularState(direct));
});

test('estado inválido, coordenadas, IDs repetidos e vínculos quebrados são rejeitados', () => {
  assert.ok(isCircularState(initial));
  const [first] = initial.donations;
  for (const bad of [null, {}, { donations: [], demands: [null] },
    { ...initial, donations: [...initial.donations, first] },
    { ...initial, demands: [...initial.demands, initial.demands[0]] },
    { ...initial, demands: [] },
    { ...initial, donations: [] },
    ...[
      { reservation: undefined }, { reservation: { ...first.reservation, pickupMethod: 'invalid' } },
      { pickup: { ...first.pickup, latitude: 95 } }, { title: 7 }, { category: 'x' }, { volumeM3: 0 },
    ].map(change => ({ ...initial, donations: [{ ...first, ...change }, ...initial.donations.slice(1)] })),
  ]) assert.equal(isCircularState(bad), false);
});

test('persistência, nova reserva, recuperação de JSON inválido e restauração isolada', () => {
  const storage = new Map<string, string>([['outro', 'preservado']]);
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  };
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  try {
    const key = 'destinae:circular:v1';
    for (const raw of ['{', '{"donations":[]}', 'null']) {
      storage.set(key, raw);
      assert.deepEqual(loadCircular().state, initial);
      assert.ok(loadCircular().warning);
    }
    const next = reserve(initial, 'escrivaninha', transport);
    saveExcludedIds(['mesa', 'escrivaninha']);
    assert.equal(saveCircular(next, initial), true);
    assert.deepEqual(loadCircular(), { state: next, warning: '' });
    assert.deepEqual(readExcludedIds(), ['mesa']);
    saveExcludedIds(['mesa', 'escrivaninha']);
    saveCircular(cancelReservation(next, 'escrivaninha'), next);
    assert.deepEqual(readExcludedIds(), ['mesa']);
    saveCircular(confirmPickup(next, 'escrivaninha'), next);
    assert.deepEqual(plan(loadCircular().state), plan(initial));
    saveCircular(circularDemo);
    assert.deepEqual(readExcludedIds(), []);
    assert.deepEqual(loadCircular().state, initial);
    assert.equal(storage.get('outro'), 'preservado');
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('sem acesso ao armazenamento, os exemplos continuam disponíveis em memória', () => {
  assert.equal(saveCircular(initial), false);
  assert.deepEqual(loadCircular().state, initial);
  assert.ok(loadCircular().warning);
});
