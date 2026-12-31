import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AgentActionRecord,
  AgentToolName,
  DisposalPlan,
  DisposalStrategy,
  DisposalTask,
  MaterialItem,
  PlanDestination,
  PlanStatus,
  PlanVersionSnapshot,
} from '../src/types/bora.ts';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return null;
  return {
    projectId,
    firestoreDatabaseId: process.env.FIREBASE_DATABASE_ID?.trim() || '(default)',
  };
}

// O adaptador legado não é exposto pela API da demonstração.
class FirestoreFailure extends Error {
  constructor(readonly status: number) {
    super('Falha na operação do Firestore.');
  }
}

const offlineOwners = new WeakMap<StorageContext, string>();

function handleFirestoreFailure(ctx: StorageContext, error: unknown) {
  if (!(error instanceof FirestoreFailure) || error.status !== 503) throw error;
  offlineOwners.set(ctx, 'offline_' + crypto.randomUUID());
}

function localOwner(ctx: StorageContext) {
  if (ctx.firebaseIdToken === undefined) return ctx.userId;
  const id = offlineOwners.get(ctx);
  if (!id) throw new Error('Contexto externo sem acesso ao armazenamento local.');
  return id;
}

export interface StorageContext {
  userId: string;
  firebaseIdToken?: string;
}

export interface CreatePlanParams {
  neighborhood: string;
  materials: MaterialItem[];
  estimatedVolumeM3: number;
  transportAvailable: boolean;
  origin: string;
  strategy: DisposalStrategy;
  destination: PlanDestination;
  officialServiceUrl: string;
  reason: string;
  tasks: Omit<DisposalTask, 'id'>[];
}

export interface UpdatePlanParams {
  planId: string;
  changeReason: string;
  transportAvailable?: boolean;
  strategy: DisposalStrategy;
  destination: PlanDestination;
  officialServiceUrl: string;
  reason?: string;
  updatedTasks: Omit<DisposalTask, 'id'>[];
  status: PlanStatus;
}

// ---------- Firestore REST Value Converters ----------
type FsValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { nullValue: null }
  | { timestampValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFsValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFsValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(val: FsValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) return (val.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in val) {
    const obj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      obj[k] = fromFsValue(v);
    }
    return obj;
  }
  return undefined;
}

function decodeFsDoc<T>(docObj: { fields?: Record<string, FsValue> }): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docObj.fields || {})) {
    out[k] = fromFsValue(v);
  }
  return out as T;
}

export class StorageLimitError extends Error {}
const maxBytes = 8 * 1024 * 1024;
export const sessionSeconds = 24 * 60 * 60;

interface JsonStoreSchema {
  sessions: { userId: string; expires: number }[];
  disposalPlans: DisposalPlan[];
  agentActions: AgentActionRecord[];
}

function getStorePaths(): { dataDir: string; storeFile: string } {
  const dataDir = path.resolve(process.env.BORARECIFE_DATA_DIR || path.resolve(process.cwd(), '.data'));
  for (const root of ['public', 'dist', 'src/assets']) {
    const relative = path.relative(path.resolve(root), dataDir);
    if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
      throw new Error('Diretório de dados dentro dos arquivos públicos.');
    }
  }
  return { dataDir, storeFile: path.resolve(dataDir, 'bora-recife-store.json') };
}

function readJsonStore(): JsonStoreSchema {
  const { dataDir, storeFile } = getStorePaths();
  if (!storeFile.startsWith(dataDir + path.sep)) {
    throw new Error('Invalid local store path.');
  }
  if (!fs.existsSync(storeFile)) {
    return { sessions: [], disposalPlans: [], agentActions: [] };
  }

  if (fs.statSync(storeFile).size > maxBytes) throw new StorageLimitError('Arquivo local acima de 8 MiB.');
  const parsed = JSON.parse(fs.readFileSync(storeFile, 'utf-8')) as Partial<JsonStoreSchema>;
  return {
    sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    disposalPlans: Array.isArray(parsed.disposalPlans) ? parsed.disposalPlans : [],
    agentActions: Array.isArray(parsed.agentActions) ? parsed.agentActions : [],
  };
}

function writeJsonStore(data: JsonStoreSchema): void {
  const { dataDir, storeFile } = getStorePaths();
  if (!storeFile.startsWith(dataDir + path.sep)) {
    throw new Error('Invalid local store path.');
  }
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  }
  const tmpFile = path.resolve(dataDir, `bora-recife-store.${process.pid}.tmp`);
  const json = JSON.stringify(data);
  if (Buffer.byteLength(json) > maxBytes) throw new StorageLimitError('Limite de 8 MiB de armazenamento local.');
  fs.writeFileSync(tmpFile, json, { mode: 0o600 });
  fs.renameSync(tmpFile, storeFile);
}

function sessionOwner(token: string) {
  return 'demo_' + crypto.createHash('sha256').update(token).digest('hex');
}

export function findSession(token: string): StorageContext | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const userId = sessionOwner(token);
  return readJsonStore().sessions.some(s => s.userId === userId && s.expires > Date.now()) ? { userId } : null;
}

export function createSession() {
  const store = readJsonStore();
  const now = Date.now();
  const expired = new Set(store.sessions.filter(s => s.expires <= now).map(s => s.userId));
  store.sessions = store.sessions.filter(s => s.expires > now);
  if (store.sessions.length >= 64) throw new StorageLimitError('Limite de sessões locais atingido.');
  store.disposalPlans = store.disposalPlans.filter(p => !expired.has(p.userId));
  store.agentActions = store.agentActions.filter(a => !expired.has(a.userId));
  const token = crypto.randomBytes(32).toString('base64url');
  const userId = sessionOwner(token);
  store.sessions.push({ userId, expires: now + sessionSeconds * 1000 });
  writeJsonStore(store);
  return { token, userId };
}

export function sanitizeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

export function mergePreservingCompletedTasks(
  existingTasks: DisposalTask[],
  incomingTasks: Omit<DisposalTask, 'id'>[]
): DisposalTask[] {
  const completedExisting = existingTasks.filter((t) => t.status === 'DONE');
  const normalizedIncoming: DisposalTask[] = incomingTasks.slice(0, 15).map((t, idx) => ({
    id: `task-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
    title: String(t.title || 'Etapa de descarte').slice(0, 140),
    description: String(t.description || '').slice(0, 400),
    status: t.status === 'DONE' ? 'DONE' : 'PENDING',
  }));

  const merged: DisposalTask[] = [...completedExisting];
  for (const task of normalizedIncoming) {
    const alreadyDone = completedExisting.some(
      (c) => c.title.trim().toLowerCase() === task.title.trim().toLowerCase()
    );
    if (!alreadyDone) {
      merged.push(task);
    }
  }
  return merged.slice(0, 20);
}

// ---------- Firestore REST Client ----------
async function firestoreCommitWrite(
  cfg: FirebaseAppletConfig,
  idToken: string,
  collectionPath: string,
  docId: string,
  fields: Record<string, unknown>,
  serverTimestampFields: string[],
  preserveTimestampFields?: Record<string, string>
): Promise<void> {
  const docName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/${collectionPath}/${docId}`;
  const fsFields: Record<string, FsValue> = {};

  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined) continue;
    if (serverTimestampFields.includes(k)) continue;
    if (preserveTimestampFields && preserveTimestampFields[k]) {
      fsFields[k] = { timestampValue: preserveTimestampFields[k] };
    } else {
      fsFields[k] = toFsValue(v);
    }
  }

  const fieldTransforms = serverTimestampFields.map((fieldPath) => ({
    fieldPath,
    setToServerValue: 'REQUEST_TIME',
  }));

  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents:commit`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docName,
            fields: fsFields,
          },
          updateTransforms: fieldTransforms,
        },
      ],
    }),
  });

  if (!res.ok) {
    throw new FirestoreFailure(res.status);
  }
}

async function firestoreRunUserQuery<T>(
  cfg: FirebaseAppletConfig,
  idToken: string,
  collectionId: string,
  userId: string,
  limitCount = 50
): Promise<T[]> {
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents:runQuery`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'userId' },
            op: 'EQUAL',
            value: { stringValue: userId },
          },
        },
        limit: limitCount,
      },
    }),
  });

  if (!res.ok) {
    throw new FirestoreFailure(res.status);
  }

  const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FsValue> } }>;
  return rows.filter((r) => r.document?.fields).map((r) => decodeFsDoc<T>(r.document!));
}

async function firestoreGetDoc<T>(
  cfg: FirebaseAppletConfig,
  idToken: string,
  collectionId: string,
  docId: string
): Promise<T | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/${collectionId}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new FirestoreFailure(res.status);
  }
  const docObj = (await res.json()) as { fields?: Record<string, FsValue> };
  return decodeFsDoc<T>(docObj);
}

// ---------- Public Repository API ----------
export function getStorageProviderLabel(ctx: StorageContext): string {
  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    return 'Firebase Firestore';
  }
  return 'Arquivo local (JSON)';
}

export async function listUserPlans(ctx: StorageContext): Promise<DisposalPlan[]> {
  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    try {
      const plans = await firestoreRunUserQuery<DisposalPlan>(
        cfg,
        ctx.firebaseIdToken,
        'disposalPlans',
        ctx.userId,
        50
      );
      return plans
        .map((p) => ({ ...p, storageProvider: 'Firebase Firestore' }))
        .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const owner = localOwner(ctx);
  const store = readJsonStore();
  return store.disposalPlans
    .filter((p) => p.userId === owner)
    .map((p) => ({ ...p, storageProvider: getStorageProviderLabel(ctx) }))
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getUserPlan(
  ctx: StorageContext,
  planId?: string
): Promise<DisposalPlan | null> {
  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    try {
      if (planId && /^[a-zA-Z0-9_-]{4,128}$/.test(planId)) {
        const doc = await firestoreGetDoc<DisposalPlan>(cfg, ctx.firebaseIdToken, 'disposalPlans', planId);
        if (doc && doc.userId === ctx.userId) {
          return { ...doc, storageProvider: 'Firebase Firestore' };
        }
        return null;
      }
      const all = await listUserPlans(ctx);
      return all.find((p) => p.status !== 'COMPLETED_SELF_DECLARED') || all[0] || null;
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const plans = await listUserPlans(ctx);
  if (planId) {
    return plans.find((p) => p.id === planId) || null;
  }
  return plans.find((p) => p.status !== 'COMPLETED_SELF_DECLARED') || plans[0] || null;
}

export async function createUserPlan(
  ctx: StorageContext,
  params: CreatePlanParams
): Promise<DisposalPlan> {
  const existingPlans = await listUserPlans(ctx);
  // Deduplication guard: prevent duplicate identical active plan created within 30 seconds
  const duplicate = existingPlans.find((p) => {
    if (p.status === 'COMPLETED_SELF_DECLARED') return false;
    const ageMs = Date.now() - Date.parse(p.createdAt || '');
    return (
      Number.isFinite(ageMs) &&
      ageMs >= 0 &&
      ageMs < 30_000 &&
      p.neighborhood.toLowerCase() === params.neighborhood.toLowerCase() &&
      p.strategy === params.strategy &&
      Math.abs(p.estimatedVolumeM3 - params.estimatedVolumeM3) < 0.01
    );
  });
  if (duplicate) {
    return duplicate;
  }

  const now = new Date().toISOString();
  const planId = sanitizeId('DEST');
  const tasks: DisposalTask[] = (
    params.tasks.length > 0
      ? params.tasks
      : [
          {
            title: 'Organizar e separar os materiais',
            description: 'Separe os resíduos conforme a orientação do plano antes do descarte.',
            status: 'PENDING' as const,
          },
        ]
  )
    .slice(0, 20)
    .map((t, idx) => ({
      id: `task-${idx + 1}-${crypto.randomBytes(3).toString('hex')}`,
      title: String(t.title || 'Etapa do plano').slice(0, 140),
      description: String(t.description || '').slice(0, 400),
      status: t.status === 'DONE' ? 'DONE' : 'PENDING',
    }));

  const cleanPlan: DisposalPlan = {
    id: planId,
    userId: ctx.userId,
    neighborhood: params.neighborhood.trim().slice(0, 120) || 'Recife',
    materials: params.materials.slice(0, 20).map((m) => ({
      name: String(m.name).slice(0, 120),
      category: String(m.category).slice(0, 60),
    })),
    estimatedVolumeM3: Math.max(0, Math.min(100, Number(params.estimatedVolumeM3) || 0)),
    transportAvailable: Boolean(params.transportAvailable),
    origin: String(params.origin || 'residencial').slice(0, 80),
    strategy: params.strategy,
    destination: {
      id: String(params.destination.id || 'destino-recife').slice(0, 128),
      name: String(params.destination.name || 'Serviço Municipal do Recife').slice(0, 200),
      address: String(params.destination.address || 'Consulte o portal oficial').slice(0, 300),
      hours: String(params.destination.hours || 'Consulte horário oficial').slice(0, 160),
      ...(params.destination.neighborhood
        ? { neighborhood: String(params.destination.neighborhood).slice(0, 120) }
        : {}),
    },
    officialServiceUrl: String(params.officialServiceUrl || '').slice(0, 300),
    reason: String(params.reason || 'Decisão baseada nas regras oficiais de descarte do Recife.').slice(0, 1200),
    tasks,
    status: 'ACTIVE',
    version: 1,
    previousVersions: [],
    createdAt: now,
    updatedAt: now,
  };

  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    const payload: Record<string, unknown> = { ...cleanPlan };
    delete payload.storageProvider;
    try {
      await firestoreCommitWrite(
        cfg,
        ctx.firebaseIdToken,
        'disposalPlans',
        planId,
        payload,
        ['createdAt', 'updatedAt']
      );
      return { ...cleanPlan, storageProvider: 'Firebase Firestore' };
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const store = readJsonStore();
  cleanPlan.userId = localOwner(ctx);
  if (store.disposalPlans.filter(p => p.userId === cleanPlan.userId).length >= 25) {
    throw new StorageLimitError('Limite de 25 planos nesta sessão.');
  }
  store.disposalPlans.unshift(cleanPlan);
  writeJsonStore(store);
  return { ...cleanPlan, storageProvider: getStorageProviderLabel(ctx) };
}

export async function updateUserPlan(
  ctx: StorageContext,
  params: UpdatePlanParams
): Promise<{ plan: DisposalPlan; previousStrategy: DisposalStrategy; previousVersion: number; previousDestinationName: string }> {
  const existing = await getUserPlan(ctx, params.planId);
  if (!existing) {
    throw new Error(`Plano "${params.planId}" não encontrado para este cidadão.`);
  }
  if (existing.userId !== (offlineOwners.get(ctx) ?? ctx.userId)) {
    throw new Error('Acesso negado ao plano informado.');
  }
  if (existing.status === 'COMPLETED_SELF_DECLARED') {
    throw new Error('Este plano já foi concluído por autodeclaração e não pode mais ser alterado.');
  }

  const now = new Date().toISOString();
  const snapshot: PlanVersionSnapshot = {
    version: existing.version,
    strategy: existing.strategy,
    destinationName: existing.destination.name,
    transportAvailable: existing.transportAvailable,
    changeReason: String(params.changeReason || 'Atualização de contexto').slice(0, 300),
    changedAt: now,
  };

  const mergedTasks =
    params.status === 'COMPLETED_SELF_DECLARED'
      ? existing.tasks.map((t) => ({ ...t, status: 'DONE' as const }))
      : mergePreservingCompletedTasks(existing.tasks, params.updatedTasks);

  const nextVersion = existing.version + 1;
  const previousVersions = [...(existing.previousVersions || []), snapshot].slice(-20);

  const updatedPlan: DisposalPlan = {
    ...existing,
    transportAvailable:
      typeof params.transportAvailable === 'boolean'
        ? params.transportAvailable
        : existing.transportAvailable,
    strategy: params.strategy,
    destination: {
      id: String(params.destination.id || existing.destination.id).slice(0, 128),
      name: String(params.destination.name || existing.destination.name).slice(0, 200),
      address: String(params.destination.address || existing.destination.address).slice(0, 300),
      hours: String(params.destination.hours || existing.destination.hours).slice(0, 160),
      ...(params.destination.neighborhood
        ? { neighborhood: String(params.destination.neighborhood).slice(0, 120) }
        : {}),
    },
    officialServiceUrl: String(params.officialServiceUrl ?? existing.officialServiceUrl).slice(0, 300),
    reason: String(params.reason || existing.reason).slice(0, 1200),
    tasks: mergedTasks,
    status: params.status === 'COMPLETED_SELF_DECLARED' ? 'COMPLETED_SELF_DECLARED' : 'REPLANNED',
    version: nextVersion,
    previousVersions,
    updatedAt: now,
    ...(params.status === 'COMPLETED_SELF_DECLARED' ? { completedAt: now } : {}),
  };

  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    const payload: Record<string, unknown> = { ...updatedPlan };
    delete payload.storageProvider;
    const serverTimestamps =
      updatedPlan.status === 'COMPLETED_SELF_DECLARED'
        ? ['updatedAt', 'completedAt']
        : ['updatedAt'];

    try {
      await firestoreCommitWrite(
        cfg,
        ctx.firebaseIdToken,
        'disposalPlans',
        existing.id,
        payload,
        serverTimestamps,
        { createdAt: existing.createdAt }
      );
      return {
        plan: { ...updatedPlan, storageProvider: 'Firebase Firestore' },
        previousStrategy: existing.strategy,
        previousVersion: existing.version,
        previousDestinationName: existing.destination.name,
      };
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const store = readJsonStore();
  const idx = store.disposalPlans.findIndex((p) => p.id === existing.id && p.userId === localOwner(ctx));
  if (idx < 0) throw new Error('Plano não encontrado.');
  store.disposalPlans[idx] = updatedPlan;
  writeJsonStore(store);

  return {
    plan: { ...updatedPlan, storageProvider: getStorageProviderLabel(ctx) },
    previousStrategy: existing.strategy,
    previousVersion: existing.version,
    previousDestinationName: existing.destination.name,
  };
}

export async function toggleUserPlanTask(
  ctx: StorageContext,
  planId: string,
  taskId: string
): Promise<DisposalPlan> {
  const existing = await getUserPlan(ctx, planId);
  if (!existing || existing.userId !== (offlineOwners.get(ctx) ?? ctx.userId)) {
    throw new Error('Plano não encontrado.');
  }
  if (existing.status === 'COMPLETED_SELF_DECLARED') {
    return existing;
  }

  const now = new Date().toISOString();
  const nextTasks = existing.tasks.map((t) =>
    t.id === taskId ? { ...t, status: t.status === 'DONE' ? ('PENDING' as const) : ('DONE' as const) } : t
  );
  const updated: DisposalPlan = { ...existing, tasks: nextTasks, updatedAt: now };

  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    const payload: Record<string, unknown> = { ...updated };
    delete payload.storageProvider;
    try {
      await firestoreCommitWrite(
        cfg,
        ctx.firebaseIdToken,
        'disposalPlans',
        existing.id,
        payload,
        ['updatedAt'],
        { createdAt: existing.createdAt }
      );
      return { ...updated, storageProvider: 'Firebase Firestore' };
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const store = readJsonStore();
  const idx = store.disposalPlans.findIndex((p) => p.id === existing.id && p.userId === localOwner(ctx));
  if (idx < 0) throw new Error('Plano não encontrado.');
  store.disposalPlans[idx] = updated;
  writeJsonStore(store);
  return { ...updated, storageProvider: getStorageProviderLabel(ctx) };
}

export async function logAgentAction(
  ctx: StorageContext,
  input: {
    planId: string;
    toolName: AgentToolName;
    status: 'success' | 'error';
    resultSummary: string;
    dataSource: string;
    planVersion: number;
  }
): Promise<AgentActionRecord> {
  const record: AgentActionRecord = {
    id: sanitizeId('ACT'),
    userId: ctx.userId,
    planId: String(input.planId || 'none').slice(0, 128),
    toolName: input.toolName,
    status: input.status,
    resultSummary: String(input.resultSummary).slice(0, 600),
    dataSource: String(input.dataSource).slice(0, 200),
    planVersion: Math.max(0, Math.min(100, Number(input.planVersion) || 0)),
    timestamp: new Date().toISOString(),
  };

  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    try {
      await firestoreCommitWrite(
        cfg,
        ctx.firebaseIdToken,
        'agentActions',
        record.id,
        record as unknown as Record<string, unknown>,
        ['timestamp']
      );
      return record;
    } catch (err) {
      handleFirestoreFailure(ctx, err);
    }
  }

  const store = readJsonStore();
  record.userId = localOwner(ctx);
  store.agentActions.unshift(record);
  let count = 0;
  store.agentActions = store.agentActions.filter(a => a.userId !== record.userId || ++count <= 60);
  writeJsonStore(store);
  return record;
}

export async function listUserAgentActions(ctx: StorageContext): Promise<AgentActionRecord[]> {
  const cfg = loadFirebaseConfig();
  if (cfg && ctx.firebaseIdToken && !offlineOwners.has(ctx)) {
    try {
      const actions = await firestoreRunUserQuery<AgentActionRecord>(
        cfg,
        ctx.firebaseIdToken,
        'agentActions',
        ctx.userId,
        60
      );
      return actions.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    } catch (error) {
      handleFirestoreFailure(ctx, error);
    }
  }

  const owner = localOwner(ctx);
  const store = readJsonStore();
  return store.agentActions
    .filter((a) => a.userId === owner)
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
    .slice(0, 60);
}
