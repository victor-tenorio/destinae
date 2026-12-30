import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { type AgentRequestPayload, runBoraAgentTurn } from './server/agent.ts';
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

function loadProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as { projectId?: string };
    return parsed.projectId && parsed.projectId !== 'remixed-project-id' ? parsed.projectId : null;
  } catch {
    return null;
  }
}

function decodeFirebaseJwtUserId(token: string, expectedProjectId: string | null): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf-8');
    const payload = JSON.parse(payloadJson) as {
      sub?: string;
      user_id?: string;
      aud?: string;
      exp?: number;
      email_verified?: boolean;
    };
    const uid = payload.user_id || payload.sub;
    if (!uid || !/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) return null;
    if (expectedProjectId && payload.aud && payload.aud !== expectedProjectId) return null;
    if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now() - 60_000) return null;
    return uid;
  } catch {
    return null;
  }
}

function resolveStorageContext(req: Request): StorageContext | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const uid = decodeFirebaseJwtUserId(token, loadProjectId());
    if (uid) {
      return { userId: uid, firebaseIdToken: token };
    }
  }

  const sessionHeader = req.headers['x-bora-session'];
  if (typeof sessionHeader === 'string' && /^[a-zA-Z0-9_-]{12,64}$/.test(sessionHeader.trim())) {
    return { userId: `sess_${sessionHeader.trim()}` };
  }

  return null;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const distDir = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(path.join(distDir, 'index.html')));

  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, service: 'recap', mode: isProd ? 'production' : 'development' });
  });

  app.get('/api/locations', async (_req: Request, res: Response) => {
    try {
      const dataset = await getRecifeEcoStationsData();
      res.json(dataset);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao consultar Ecoestações';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/state', async (req: Request, res: Response) => {
    const ctx = resolveStorageContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sessão ou autenticação obrigatória.' });
      return;
    }

    try {
      const [plans, actions, dataset] = await Promise.all([
        listUserPlans(ctx),
        listUserAgentActions(ctx),
        getRecifeEcoStationsData(),
      ]);
      const storageProvider = getStorageProviderLabel(ctx);
      const impact = computeUrbanImpact(plans, storageProvider);

      res.json({
        plans,
        actions,
        impact,
        storageProvider,
        ecoStations: dataset.ecoStations,
        dataSource: dataset.dataSource,
        usedFallback: dataset.usedFallback,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao carregar planos salvos';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/agent', async (req: Request, res: Response) => {
    const ctx = resolveStorageContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sessão ou autenticação obrigatória.' });
      return;
    }

    const body = req.body as Partial<AgentRequestPayload>;
    if (!body || typeof body.message !== 'string' || body.message.trim().length < 2) {
      res.status(400).json({ error: 'Descreva os materiais ou o imprevisto para o agente RECAP.' });
      return;
    }

    if (body.message.length > 4000) {
      res.status(400).json({ error: 'A mensagem excede o limite máximo permitido.' });
      return;
    }

    try {
      const result = await runBoraAgentTurn(ctx, {
        message: body.message.trim(),
        neighborhood: typeof body.neighborhood === 'string' ? body.neighborhood.slice(0, 120) : undefined,
        estimatedVolumeM3:
          typeof body.estimatedVolumeM3 === 'number' && Number.isFinite(body.estimatedVolumeM3)
            ? body.estimatedVolumeM3
            : undefined,
        transportAvailable:
          typeof body.transportAvailable === 'boolean' ? body.transportAvailable : undefined,
        origin: typeof body.origin === 'string' ? body.origin.slice(0, 80) : undefined,
        monthlyVolumeAlreadyCollectedM3:
          typeof body.monthlyVolumeAlreadyCollectedM3 === 'number' &&
          Number.isFinite(body.monthlyVolumeAlreadyCollectedM3)
            ? body.monthlyVolumeAlreadyCollectedM3
            : undefined,
        activePlanId: typeof body.activePlanId === 'string' ? body.activePlanId.slice(0, 128) : undefined,
        image:
          body.image &&
          typeof body.image.mimeType === 'string' &&
          typeof body.image.base64Data === 'string' &&
          body.image.base64Data.length < 15_000_000
            ? { mimeType: body.image.mimeType, base64Data: body.image.base64Data }
            : undefined,
        history: Array.isArray(body.history) ? body.history : undefined,
      });

      const impact = computeUrbanImpact(result.allPlans, result.storageProvider);
      res.status(200).json({ ...result, impact });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao executar o agente RECAP';
      console.error('[POST /api/agent] Error:', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/plans/:planId/tasks/:taskId/toggle', async (req: Request, res: Response) => {
    const ctx = resolveStorageContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sessão ou autenticação obrigatória.' });
      return;
    }
    const { planId, taskId } = req.params;
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(planId) || !/^[a-zA-Z0-9_-]{2,128}$/.test(taskId)) {
      res.status(400).json({ error: 'Identificador inválido.' });
      return;
    }

    try {
      const updated = await toggleUserPlanTask(ctx, planId, taskId);
      const allPlans = await listUserPlans(ctx);
      const storageProvider = getStorageProviderLabel(ctx);
      res.json({
        plan: updated,
        allPlans,
        impact: computeUrbanImpact(allPlans, storageProvider),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar tarefa';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/plans/:planId/complete', async (req: Request, res: Response) => {
    const ctx = resolveStorageContext(req);
    if (!ctx) {
      res.status(401).json({ error: 'Sessão ou autenticação obrigatória.' });
      return;
    }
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
      const message = err instanceof Error ? err.message : 'Erro ao concluir descarte';
      res.status(400).json({ error: message });
    }
  });

  // Guarantee NO /api/* request ever falls through to Vite or SPA HTML fallback
  app.use('/api', (req: Request, res: Response) => {
    res.status(404).json({
      error: `Endpoint de API não encontrado: ${req.method} ${req.originalUrl}`,
    });
  });

  // Express JSON error middleware (catches invalid JSON 400, payload too large 413, and unexpected API errors)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (!req.originalUrl.startsWith('/api')) {
      next(err);
      return;
    }
    const statusErr = err as { status?: number; statusCode?: number; type?: string; message?: string };
    if (statusErr?.type === 'entity.too.large' || statusErr?.status === 413) {
      res.status(413).json({
        error: 'A imagem ou o conteúdo enviado excede o tamanho máximo suportado pelo servidor.',
      });
      return;
    }
    if (statusErr?.type === 'entity.parse.failed' || statusErr?.status === 400) {
      res.status(400).json({
        error: 'Requisição JSON inválida enviada para a API.',
      });
      return;
    }
    const status =
      typeof statusErr?.status === 'number' && statusErr.status >= 400 && statusErr.status < 600
        ? statusErr.status
        : 500;
    console.error(`[API Error] ${req.method} ${req.originalUrl}:`, statusErr?.message || err);
    res.status(status).json({
      error: statusErr?.message || 'Erro interno ao processar requisição na API.',
    });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: `Endpoint de API não encontrado: ${req.method} ${req.originalUrl}` });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`RECAP server running at http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RECAP server:', err);
  process.exit(1);
});
