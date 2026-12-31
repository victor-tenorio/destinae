import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { apiError, apiGuard, requireSession, validInput } from './server/security.ts';
import { runLocalAgentTurn } from './server/agent.ts';
import { computeUrbanImpact } from './server/impact.ts';
import { getRecifeEcoStationsData } from './server/recifeData.ts';
import {
  getStorageProviderLabel,
  getUserPlan,
  listUserAgentActions,
  listUserPlans,
  logAgentAction,
  type StorageContext,
  toggleUserPlanTask,
  updateUserPlan,
} from './server/storage.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.resolve(__dirname, 'dist');
const isProd = process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

export function createApi() {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', apiGuard());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, service: 'destinae', mode: isProd ? 'production' : 'development' });
  });

  app.get('/api/locations', async (_req: Request, res: Response) => {
    try {
      const dataset = await getRecifeEcoStationsData();
      res.json(dataset);
    } catch (err) {
      apiError(res, err);
    }
  });

  app.use('/api', requireSession, express.json({ limit: '16kb', inflate: false }));

  app.get('/api/state', async (req: Request, res: Response) => {
    const ctx: StorageContext = res.locals.context;

    try {
      const [plans, actions, dataset] = await Promise.all([
        listUserPlans(ctx),
        listUserAgentActions(ctx),
        getRecifeEcoStationsData(),
      ]);
      const storageProvider = getStorageProviderLabel(ctx);
      const impact = computeUrbanImpact(plans, storageProvider);

      res.json({
        agentProvider: 'local',
        plans,
        actions,
        impact,
        storageProvider,
        ecoStations: dataset.ecoStations,
        dataSource: dataset.dataSource,
        usedFallback: dataset.usedFallback,
      });
    } catch (err) {
      apiError(res, err);
    }
  });

  app.post('/api/agent', async (req: Request, res: Response) => {
    const ctx: StorageContext = res.locals.context;

    if (!validInput(req.body)) {
      res.status(400).json({ error: 'Informe uma mensagem de 2 a 4000 caracteres e campos válidos.' });
      return;
    }

    try {
      if (req.body.activePlanId && !await getUserPlan(ctx, req.body.activePlanId)) {
        res.status(404).json({ error: 'Plano não encontrado.' });
        return;
      }
      const result = await runLocalAgentTurn(ctx, { ...req.body, message: req.body.message.trim() });
      const impact = computeUrbanImpact(result.allPlans, result.storageProvider);
      res.status(200).json({ ...result, impact });
    } catch (err) {
      apiError(res, err);
    }
  });

  app.post('/api/plans/:planId/tasks/:taskId/toggle', async (req: Request, res: Response) => {
    const ctx: StorageContext = res.locals.context;
    const { planId, taskId } = req.params;
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(planId) || !/^[a-zA-Z0-9_-]{2,128}$/.test(taskId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const plan = await getUserPlan(ctx, planId);
      if (!plan?.tasks.some(task => task.id === taskId)) {
        res.status(404).json({ error: 'Plano ou tarefa não encontrados.' });
        return;
      }
      const updated = await toggleUserPlanTask(ctx, planId, taskId);
      const allPlans = await listUserPlans(ctx);
      const storageProvider = getStorageProviderLabel(ctx);
      res.json({
        plan: updated,
        allPlans,
        impact: computeUrbanImpact(allPlans, storageProvider),
      });
    } catch (err) {
      apiError(res, err);
    }
  });

  app.post('/api/plans/:planId/complete', async (req: Request, res: Response) => {
    const ctx: StorageContext = res.locals.context;
    const { planId } = req.params;
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(planId)) {
      res.status(400).json({ error: 'Identificador de plano inválido.' });
      return;
    }

    try {
      const existing = await getUserPlan(ctx, planId);
      if (!existing) {
        res.status(404).json({ error: 'Plano não encontrado.' });
        return;
      }

      const updated = await updateUserPlan(ctx, {
        planId: existing.id,
        changeReason: 'Descarte confirmado pelo cidadão (autodeclaração)',
        strategy: existing.strategy,
        destination: existing.destination,
        officialServiceUrl: existing.officialServiceUrl,
        reason: existing.reason,
        updatedTasks: existing.tasks.map((t) => ({
          title: t.title,
          description: t.description,
          status: 'DONE',
        })),
        status: 'COMPLETED_SELF_DECLARED',
      });

      const storageProvider = getStorageProviderLabel(ctx);
      await logAgentAction(ctx, {
        planId: updated.plan.id,
        toolName: 'update_disposal_plan',
        status: 'success',
        resultSummary: `Descarte do plano ${updated.plan.id} concluído por autodeclaração do cidadão (v${updated.plan.version}) — sem verificação municipal.`,
        dataSource: storageProvider,
        planVersion: updated.plan.version,
      });

      const [allPlans, actions] = await Promise.all([
        listUserPlans(ctx),
        listUserAgentActions(ctx),
      ]);

      res.json({
        plan: updated.plan,
        allPlans,
        actions,
        impact: computeUrbanImpact(allPlans, storageProvider),
      });
    } catch (err) {
      apiError(res, err);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint não encontrado.' });
  });
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => apiError(res, err));
  return app;
}

async function startServer() {
  const app = createApi();
  const port = Number(process.env.PORT) || 3000;
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR === 'true' ? false : { host: '127.0.0.1' } },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    if (!fs.existsSync(path.join(distDir, 'index.html'))) throw new Error('Execute npm run build.');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: `Endpoint de API não encontrado: ${req.method} ${req.originalUrl}` });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(port, '127.0.0.1', () => {
    console.log('Destinaê em http://127.0.0.1:' + port);
  });
  server.requestTimeout = 15_000;
  server.headersTimeout = 10_000;
  server.maxConnections = 64;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((err) => {
    console.error('Falha ao iniciar o Destinaê.', err);
    process.exit(1);
  });
}
