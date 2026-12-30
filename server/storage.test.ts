import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createUserPlan, getStorageProviderLabel, listUserPlans } from './storage.ts';

test('Firestore indisponível persiste e recupera plano no JSON local', async () => {
  const originalEnvironment = {
    dataDir: process.env.BORARECIFE_DATA_DIR,
    projectId: process.env.FIREBASE_PROJECT_ID,
    databaseId: process.env.FIREBASE_DATABASE_ID,
  };
  const originalFetch = globalThis.fetch;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'recap-storage-test-'));
  const context = { userId: 'demo-user-123', firebaseIdToken: 'fake-test-token' };
  process.env.BORARECIFE_DATA_DIR = dataDir;
  process.env.FIREBASE_PROJECT_ID = 'demo-project';
  process.env.FIREBASE_DATABASE_ID = '(default)';
  globalThis.fetch = async () => new Response('temporarily unavailable', { status: 503 });

  try {
    const plan = await createUserPlan(context, {
      neighborhood: 'Pina',
      materials: [{ name: 'Sofá', category: 'movel_volumoso' }],
      estimatedVolumeM3: 0.8,
      transportAvailable: true,
      origin: 'residencial',
      strategy: 'ECO_STATION',
      destination: {
        id: 'eco-pina',
        name: 'Ecoestação Via Mangue',
        address: 'Rua Manoel de Brito, 871, Pina',
        hours: 'Segunda a sábado, 8h às 16h',
      },
      officialServiceUrl: 'https://conecta.recife.pe.gov.br/servico/1213',
      reason: 'Teste local de fallback.',
      tasks: [],
    });

    assert.equal(plan.storageProvider, 'Arquivo local (JSON)');
    assert.equal(getStorageProviderLabel(context), 'Arquivo local (JSON)');
    assert.equal((await listUserPlans(context))[0].id, plan.id);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalEnvironment.dataDir === undefined) {
      delete process.env.BORARECIFE_DATA_DIR;
    } else {
      process.env.BORARECIFE_DATA_DIR = originalEnvironment.dataDir;
    }
    if (originalEnvironment.projectId === undefined) {
      delete process.env.FIREBASE_PROJECT_ID;
    } else {
      process.env.FIREBASE_PROJECT_ID = originalEnvironment.projectId;
    }
    if (originalEnvironment.databaseId === undefined) {
      delete process.env.FIREBASE_DATABASE_ID;
    } else {
      process.env.FIREBASE_DATABASE_ID = originalEnvironment.databaseId;
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
