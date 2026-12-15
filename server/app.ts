import express from 'express';
import { dispatchApiRequest } from './apiRoutes.ts';

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  const jsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.body !== undefined) {
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.all('/api/{*splat}', async (req, res) => {
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query || {})) {
      if (typeof v === 'string') query[k] = v;
      else if (Array.isArray(v) && typeof v[0] === 'string') query[k] = v[0];
    }
    const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
    const result = await dispatchApiRequest({
      method: req.method,
      path: req.path,
      query,
      body: req.body,
      clientIp: rawIp || 'unknown',
      headers: {
        origin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        referer: typeof req.headers.referer === 'string' ? req.headers.referer : undefined,
        secFetchSite:
          typeof req.headers['sec-fetch-site'] === 'string'
            ? req.headers['sec-fetch-site']
            : undefined,
        host: typeof req.headers.host === 'string' ? req.headers.host : undefined,
        forwardedHost:
          typeof req.headers['x-forwarded-host'] === 'string'
            ? req.headers['x-forwarded-host']
            : undefined,
      },
    });
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.status).json(result.payload);
  });

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (res.headersSent) return;
      const status =
        typeof err === 'object' &&
        err !== null &&
        'status' in err &&
        typeof (err as { status?: unknown }).status === 'number'
          ? (err as { status: number }).status
          : 500;
      const safeStatus = status >= 400 && status < 600 ? status : 500;
      res.status(safeStatus).json({
        error:
          safeStatus === 400
            ? 'Некоректний запит.'
            : 'Внутрішня помилка сервера при обробці запиту.',
      });
    }
  );

  return app;
}
