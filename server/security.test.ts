import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';
import { createApi } from '../server.ts';
import { clearRecifeDataCache, getRecifeEcoStationsData } from './recifeData.ts';
import {
  createSession, findSession, listUserPlans, logAgentAction, sessionSeconds, StorageLimitError,
} from './storage.ts';

function isolatedStore(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'destinae-test-'));
  const original = process.env.BORARECIFE_DATA_DIR;
  process.env.BORARECIFE_DATA_DIR = dir;
  t.after(() => {
    if (original === undefined) delete process.env.BORARECIFE_DATA_DIR;
    else process.env.BORARECIFE_DATA_DIR = original;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return path.join(dir, 'bora-recife-store.json');
}

async function localApi(t: TestContext) {
  const file = isolatedStore(t);
  clearRecifeDataCache();
  const request = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }));
  const server = createApi().listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    clearRecifeDataCache();
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const base = 'http://127.0.0.1:' + address.port + '/api';
  const get = (route: string, headers: Record<string, string> = {}) => request(base + route, { headers });
  const post = (cookie: string, data: unknown, route = '/agent') => request(base + route, {
    method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  async function open() {
    const response = await get('/state');
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.ok(cookie);
    assert.ok(cookie.includes('HttpOnly') && cookie.includes('SameSite=Strict'));
    return cookie.split(';')[0];
  }
  return { get, post, open, file };
}

const example = {
  message: 'Tenho um sofá velho e transporte disponível.',
  neighborhood: 'Pina', estimatedVolumeM3: 0.8, transportAvailable: true, origin: 'residencial',
};

test('autorização externa e identificadores legados nunca dão acesso à sessão local', async t => {
  const { get, open, file } = await localApi(t);
  const cookie = await open();
  const before = fs.readFileSync(file, 'utf8');
  assert.ok(!before.includes(cookie.split('=')[1]));
  const attempts: Record<string, string>[] = [
    { authorization: 'Bearer unverified' }, { authorization: 'Basic invalid' },
    { 'x-bora-session': 'session-legacy' },
  ];
  for (const headers of attempts) {
    const response = await get('/state', { cookie, ...headers });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('set-cookie'), null);
  }
  assert.ok(fs.readFileSync(file, 'utf8') === before);
  assert.equal((await get('/state', { cookie })).status, 200);
});

test('sessões distintas isolam leitura, histórico, replanejamento, tarefas e conclusão', async t => {
  const { get, post, open } = await localApi(t);
  const first = await open();
  const second = await open();
  assert.ok(first !== second);
  const result = await post(first, example);
  assert.equal(result.status, 200);
  const { activePlan } = await result.json();
  const plan = '/plans/' + activePlan.id;
  const state = await (await get('/state', { cookie: second })).json();
  assert.deepEqual(state.plans, []);
  assert.deepEqual(state.actions, []);
  assert.equal((await post(second, { ...example, activePlanId: activePlan.id })).status, 404);
  assert.equal((await post(second, {}, plan + '/tasks/' + activePlan.tasks[0].id + '/toggle')).status, 404);
  assert.equal((await post(second, {}, plan + '/complete')).status, 404);
  assert.equal((await post(first, {}, plan + '/complete')).status, 200);
});

test('sem sessão válida ou origem local o servidor não aceita alterações', async t => {
  const { get, post } = await localApi(t);
  assert.equal((await post('', example)).status, 401);
  assert.equal((await get('/state', { cookie: 'destinae_session=invalid' })).status, 401);
  assert.equal((await get('/state', { origin: 'https://example.org' })).status, 403);
  assert.equal((await get('/state', { 'sec-fetch-site': 'cross-site' })).status, 403);
});

test('o servidor da demonstração usa regras locais mesmo com configuração externa', async t => {
  const { open, post } = await localApi(t);
  const old = process.env.AGENT_PROVIDER;
  process.env.AGENT_PROVIDER = 'gemini';
  t.after(() => {
    if (old === undefined) delete process.env.AGENT_PROVIDER;
    else process.env.AGENT_PROVIDER = old;
  });
  const response = await post(await open(), example);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).agentProvider, 'local');
});

test('rejeita imagens, histórico, identificadores, volumes e tamanhos fora dos limites', async t => {
  const { post, open } = await localApi(t);
  const cookie = await open();
  for (const field of [
    { image: {} }, { history: [] }, { activePlanId: ' ' }, { neighborhood: 'a'.repeat(121) },
    { estimatedVolumeM3: -1 }, { monthlyVolumeAlreadyCollectedM3: 1001 }, { message: 'a'.repeat(4001) },
  ]) assert.equal((await post(cookie, { ...example, ...field })).status, 400);
  assert.equal((await post(cookie, { message: 'a'.repeat(16384) })).status, 413);
});

test('limite de gravações por minuto inclui solicitações inválidas', async t => {
  const { open, post } = await localApi(t);
  const cookie = await open();
  for (let i = 0; i < 30; i++) assert.equal((await post(cookie, {})).status, 400);
  const result = await post(cookie, {});
  assert.equal(result.status, 429);
  assert.ok(Number(result.headers.get('retry-after')) > 0);
});

test('sessões expiram, têm limite global e os dados vencidos são removidos', async t => {
  const file = isolatedStore(t);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const session = createSession();
  assert.ok(findSession(session.token));
  await logAgentAction(session, {
    planId: 'none', toolName: 'local_analysis', status: 'success', resultSummary: 'teste',
    dataSource: 'local', planVersion: 0,
  });
  for (let i = 1; i < 64; i++) createSession();
  assert.throws(() => createSession(), StorageLimitError);
  t.mock.method(Date, 'now', () => now + sessionSeconds * 1000 + 1);
  assert.equal(findSession(session.token), null);
  createSession();
  assert.ok(!fs.readFileSync(file, 'utf8').includes(session.userId));
});

test('arquivo acima da cota é recusado sem sobrescrever os dados', t => {
  const file = isolatedStore(t);
  const size = 8 * 1024 * 1024 + 1;
  fs.writeFileSync(file, Buffer.alloc(size));
  assert.throws(() => createSession(), StorageLimitError);
  assert.equal(fs.statSync(file).size, size);
});

test('o armazenamento recusa diretórios publicados pelo frontend', t => {
  isolatedStore(t);
  for (const root of ['dist', 'public', 'src/assets']) {
    process.env.BORARECIFE_DATA_DIR = path.resolve(root, 'dados');
    assert.throws(() => createSession(), /arquivos públicos/);
  }
});

test('401 e 403 do Firestore são propagados e 503 permanece isolado por contexto', async t => {
  const file = isolatedStore(t);
  const project = process.env.FIREBASE_PROJECT_ID;
  process.env.FIREBASE_PROJECT_ID = 'demo-project';
  t.after(() => {
    if (project === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = project;
  });
  let status = 503;
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status }));
  const ctx = { userId: 'test-user', firebaseIdToken: 'test' };
  assert.deepEqual(await listUserPlans(ctx), []);
  for (status of [401, 403]) {
    await assert.rejects(listUserPlans({ ...ctx }), { status });
  }
  assert.equal(fs.existsSync(file), false);
});

test('a consulta municipal limita o download e não segue redirecionamentos', async () => {
  let redirect: RequestRedirect | undefined;
  const data = await getRecifeEcoStationsData(async (_, init) => {
    redirect = init?.redirect;
    return new Response('x'.repeat(2 * 1024 * 1024 + 1));
  }, true);
  assert.equal(redirect, 'error');
  assert.equal(data.usedFallback, true);
  clearRecifeDataCache();
});
