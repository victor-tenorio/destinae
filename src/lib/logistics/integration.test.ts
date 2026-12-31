import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LogisticsView } from '../../components/logistics/LogisticsView';
import { circularDemo, demoVehicle, readExcludedIds, saveExcludedIds } from '../circularDemo';
import { deliveryRequests } from './planner';

test('reservas, seleção persistida e restauração alimentam a mesma interface', () => {
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  };
  const requests = deliveryRequests(circularDemo.donations);
  const render = () => renderToStaticMarkup(createElement(LogisticsView, { requests, vehicle: demoVehicle }));
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { localStorage } });
  try {
    assert.match(render(), /Viagem 2/);
    assert.equal(saveExcludedIds(requests.slice(1).map(r => r.id)), true);
    const single = render();
    assert.match(single, /Frete individual</);
    assert.match(single, /24,16/);
    assert.doesNotMatch(single, /Viagem 2/);
    saveExcludedIds([]);
    assert.match(render(), /Frete compartilhado/);
    storage.set('destinae:logistics:v1', 'inválido');
    assert.deepEqual(readExcludedIds(), []);
    storage.set('destinae:logistics:v1', '[1]');
    assert.deepEqual(readExcludedIds(), []);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('sem armazenamento, mantém a demonstração disponível', () => {
  assert.equal(saveExcludedIds(['mesa']), false);
  assert.deepEqual(readExcludedIds(), []);
});
