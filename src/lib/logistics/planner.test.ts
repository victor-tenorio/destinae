import assert from 'node:assert/strict';
import test from 'node:test';
import { circularDemo, demoVehicle } from '../circularDemo';
import type { DeliveryRequest, DemoPlace } from '../../types/circular';
import { deliveryRequests, haversineKm, planTransport } from './planner';

const requests = deliveryRequests(circularDemo.donations);
const origin: DemoPlace = { neighborhood: 'Base', latitude: 0, longitude: 0 };

test('somente reservas com transporte geram pedidos únicos com o ID da doação', () => {
  const [item] = circularDemo.donations;
  const result = deliveryRequests([
    item, { ...item },
    { ...item, id: 'retirada', reservation: { ...item.reservation!, pickupMethod: 'self' } },
    { ...item, id: 'sem-reserva', reservation: undefined },
    { ...item, id: 'coletado', status: 'collected' },
    { ...item, id: 'livre', status: 'available' },
  ]);
  assert.deepEqual(result, [{
    id: item.id, title: item.title, volumeM3: item.volumeM3,
    pickup: item.pickup, destination: item.reservation!.destination,
  }]);
});

test('Haversine retorna zero, distância conhecida e simetria', () => {
  const east = { ...origin, longitude: 1 };
  assert.equal(haversineKm(origin, origin), 0);
  assert.ok(Math.abs(haversineKm(origin, east) - 111.195) < 0.001);
  assert.equal(haversineKm(origin, east), haversineKm(east, origin));
});

test('frete individual inclui base, retirada e entrega, sem retorno', () => {
  const plan = planTransport([requests[0]], demoVehicle);
  const [trip] = plan.sharedRoutes;
  assert.deepEqual(trip.stops.map(s => s.action), ['pickup', 'delivery']);
  assert.ok(Math.abs(trip.distanceKm - 4.342) < 0.001);
  assert.equal(plan.individualCostCents, 2416);
  assert.equal(plan.totalSharedCostCents, 2416);
  assert.equal(plan.savingsCents, 0);
});

test('mesa e cadeiras compartilham uma viagem e a remoção refaz o plano', () => {
  const pair = requests.slice(0, 2);
  const plan = planTransport(pair, demoVehicle);
  assert.equal(plan.individualCostCents, 4615);
  assert.equal(plan.totalSharedCostCents, 2695);
  assert.equal(plan.savingsCents, 1920);
  assert.deepEqual(plan.sharedRoutes[0].shares, [
    { requestId: 'mesa', costCents: 1411 }, { requestId: 'cadeiras', costCents: 1284 },
  ]);
  const replanned = planTransport(pair.slice(1), demoVehicle);
  assert.equal(replanned.totalSharedCostCents, 2199);
  assert.deepEqual(replanned.sharedRoutes[0].shares, [{ requestId: 'cadeiras', costCents: 2199 }]);
  assert.ok(replanned.sharedRoutes[0].stops.every(s => s.requestId === 'cadeiras'));
  assert.deepEqual(planTransport([], demoVehicle).sharedRoutes, []);
});

test('sem economia, mantém fretes individuais inclusive em empate', () => {
  const pair = [-1, 1].map(longitude => ({
    ...requests[0], id: String(longitude), pickup: origin, destination: { ...origin, longitude },
  }));
  for (const costPerKmCents of [0, 100]) {
    const plan = planTransport(pair, { ...demoVehicle, depot: origin, fixedCostCents: 0, costPerKmCents });
    assert.equal(plan.savingsCents, 0);
    assert.equal(plan.sharedRoutes.length, 2);
    assert.ok(plan.sharedRoutes.every(trip => trip.requestIds.length === 1));
  }
});

test('carga excessiva e dados inválidos ficam fora de ambos os totais', () => {
  const invalid = [
    { ...requests[1], volumeM3: 3.1 },
    { ...requests[2], volumeM3: NaN },
    { ...requests[3], pickup: { ...origin, latitude: 91 } },
  ];
  const plan = planTransport([requests[0], ...invalid], demoVehicle);
  assert.deepEqual(plan.unavailable, invalid);
  assert.equal(plan.individualCostCents, 2416);
  assert.equal(plan.totalSharedCostCents, 2416);
  assert.throws(() => planTransport(requests, { ...demoVehicle, fixedCostCents: -1 }), RangeError);
});

test('descarrega para liberar espaço antes da próxima retirada', () => {
  const pair = requests.slice(0, 2).map(r => ({ ...r, volumeM3: 3 }));
  const plan = planTransport(pair, { ...demoVehicle, fixedCostCents: 5000 });
  assert.equal(plan.sharedRoutes.length, 1);
  assert.deepEqual(plan.sharedRoutes[0].stops.map(s => s.action), ['pickup', 'delivery', 'pickup', 'delivery']);
});

test('rateio distribui os centavos restantes em ordem estável', () => {
  const group = requests.slice(0, 3).map(r => ({ ...r, volumeM3: 0.1 }));
  const plan = planTransport(group, { ...demoVehicle, fixedCostCents: 101, costPerKmCents: 0 });
  assert.deepEqual(plan.sharedRoutes[0].shares.map(s => s.costCents), [34, 34, 33]);
});

function checkTrips(selection: DeliveryRequest[]) {
  const plan = planTransport(selection, demoVehicle);
  const ids = plan.sharedRoutes.flatMap(trip => trip.requestIds);
  assert.deepEqual(ids.sort(), selection.map(r => r.id).sort());
  assert.ok(plan.savingsCents >= 0);
  for (const trip of plan.sharedRoutes) {
    assert.ok(trip.requestIds.length <= 4);
    assert.equal(trip.stops.length, trip.requestIds.length * 2);
    assert.equal(trip.shares.reduce((sum, s) => sum + s.costCents, 0), trip.costCents);
    assert.equal(trip.costCents, 1200 + Math.round(280 * trip.distanceKm));
    for (const { requestId, costCents } of trip.shares) {
      assert.ok(Number.isInteger(costCents) && costCents >= 0 && costCents <= plan.individual.get(requestId)!);
      assert.deepEqual(trip.stops.filter(s => s.requestId === requestId).map(s => s.action), ['pickup', 'delivery']);
    }
    let load = 0;
    for (const stop of trip.stops) {
      const item = selection.find(r => r.id === stop.requestId)!;
      load += stop.action === 'pickup' ? item.volumeM3 : -item.volumeM3;
      assert.ok(load >= -1e-9 && load <= demoVehicle.capacityM3 + 1e-9);
    }
    assert.ok(Math.abs(load) < 1e-9);
  }
}

test('todas as seleções da demonstração respeitam precedência, capacidade, cobertura e centavos', () => {
  for (let mask = 0; mask < 2 ** requests.length; mask++) {
    checkTrips(requests.filter((_, i) => mask & (1 << i)));
  }
  const plan = planTransport(requests, demoVehicle);
  assert.deepEqual(plan.sharedRoutes.map(r => r.requestIds.length), [4, 1]);
  assert.equal(plan.individualCostCents, 12930);
  assert.equal(plan.totalSharedCostCents, 7368);
});
