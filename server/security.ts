import type { RequestHandler, Response } from 'express';
import { createSession, findSession, sessionSeconds, StorageLimitError } from './storage.ts';
import type { AgentRequestPayload } from './agent.ts';

const cookieName = 'destinae_session';
const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/api' } as const;

export function apiGuard(): RequestHandler {
  let reset = Date.now() + 60_000;
  let requests = 0;
  let writes = 0;

  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (Date.now() >= reset) {
      reset = Date.now() + 60_000;
      requests = writes = 0;
    }
    if (++requests > 120 || (req.method === 'POST' && ++writes > 30)) {
      res.setHeader('Retry-After', Math.ceil((reset - Date.now()) / 1000));
      res.status(429).json({ error: 'Limite de requisições atingido. Aguarde um minuto.' });
      return;
    }
    if (req.headers.authorization !== undefined || req.headers['x-bora-session'] !== undefined) {
      res.status(401).json({ error: 'A demonstração aceita apenas sessões locais emitidas pelo servidor.' });
      return;
    }
    const host = req.headers.host ?? '';
    const site = req.headers['sec-fetch-site'];
    if (!/^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(host)
      || (req.headers.origin !== undefined && req.headers.origin !== 'http://' + host)
      || (site && site !== 'same-origin' && site !== 'none')) {
      res.status(403).json({ error: 'Origem não permitida.' });
      return;
    }
    if (req.method === 'POST' && req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
      res.status(415).json({ error: 'Envie a solicitação em JSON.' });
      return;
    }
    next();
  };
}

export const requireSession: RequestHandler = (req, res, next) => {
  const cookies = (req.headers.cookie ?? '').split(';').map(c => c.trim())
    .filter(c => c.startsWith(cookieName + '='));
  if (!cookies.length && req.method === 'GET' && req.path === '/state') {
    const { token, userId } = createSession();
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: sessionSeconds * 1000 });
    res.locals.context = { userId };
  } else {
    const ctx = cookies.length === 1 ? findSession(cookies[0].slice(cookieName.length + 1)) : null;
    if (!ctx) {
      res.clearCookie(cookieName, cookieOptions);
      res.status(401).json({ error: 'Sessão inválida ou expirada. Recarregue a página.' });
      return;
    }
    res.locals.context = ctx;
  }
  next();
};

const fields = new Set(['message', 'neighborhood', 'origin', 'transportAvailable',
  'estimatedVolumeM3', 'monthlyVolumeAlreadyCollectedM3', 'activePlanId']);

export function validInput(body: Partial<AgentRequestPayload>): body is AgentRequestPayload {
  if (!body || typeof body.message !== 'string' || body.message.trim().length < 2
    || body.message.length > 4000 || Object.keys(body).some(k => !fields.has(k))) return false;
  const { neighborhood, origin, activePlanId, transportAvailable } = body;
  return (neighborhood === undefined || (typeof neighborhood === 'string' && neighborhood.length <= 120))
    && (origin === undefined || ['residencial', 'estabelecimento', 'via_publica'].includes(origin))
    && (activePlanId === undefined || (typeof activePlanId === 'string' && /^[a-zA-Z0-9_-]{4,128}$/.test(activePlanId)))
    && (transportAvailable === undefined || typeof transportAvailable === 'boolean')
    && [body.estimatedVolumeM3, body.monthlyVolumeAlreadyCollectedM3]
      .every(v => v === undefined || (Number.isFinite(v) && v >= 0 && v <= 1000));
}

export function apiError(res: Response, err: unknown) {
  if (err instanceof StorageLimitError) {
    res.status(507).json({ error: err.message });
    return;
  }
  const { status } = (err ?? {}) as { status?: number };
  if (status === 413) res.status(413).json({ error: 'A solicitação excede o limite de 16 KiB.' });
  else if (status === 400 || status === 415) res.status(status).json({ error: 'Conteúdo inválido.' });
  else res.status(500).json({ error: 'Não foi possível concluir a operação.' });
}
