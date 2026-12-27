import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchApiRequest } from './apiRoutes.ts';

const MAX_BODY_BYTES = 1024 * 1024;

export const config = {
  maxDuration: 60,
};

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.end(JSON.stringify(payload));
}

function resolveApiPath(
  rawUrl: string | undefined,
  reqQuery?: Record<string, string | string[] | undefined>
): string {
  const parsed = new URL(rawUrl || '/api/health', 'http://localhost');
  let apiPath = parsed.searchParams.get('__apiPath');
  if (apiPath === null && reqQuery && reqQuery.__apiPath !== undefined) {
    const rawParam = reqQuery.__apiPath;
    apiPath = Array.isArray(rawParam) ? rawParam[0] ?? '' : rawParam;
  }
  if (apiPath !== null) {
    const clean = apiPath.replace(/^\/+/, '').replace(/^api\/+/i, '');
    return clean ? `/api/${clean}` : '/api';
  }
  return parsed.pathname || '/';
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<{ ok: true; body: unknown } | { ok: false; status: number; error: string }> {
  if (req.body !== undefined) {
    if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
      const raw = typeof req.body === 'string' ? req.body : req.body.toString('utf8');
      if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
        return { ok: false, status: 413, error: 'Розмір запиту перевищує допустимий ліміт.' };
      }
      if (!raw.trim()) return { ok: true, body: {} };
      try {
        return { ok: true, body: JSON.parse(raw) };
      } catch {
        return { ok: false, status: 400, error: 'Некоректний формат JSON у тілі запиту.' };
      }
    }
    return { ok: true, body: req.body };
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const finish = (
      result: { ok: true; body: unknown } | { ok: false; status: number; error: string }
    ) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer | string) => {
      if (settled) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        finish({ ok: false, status: 413, error: 'Розмір запиту перевищує допустимий ліміт.' });
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      if (settled) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        finish({ ok: true, body: {} });
        return;
      }
      try {
        finish({ ok: true, body: JSON.parse(raw) });
      } catch {
        finish({ ok: false, status: 400, error: 'Некоректний формат JSON у тілі запиту.' });
      }
    });

    req.on('error', () => {
      finish({ ok: false, status: 400, error: 'Помилка читання тіла запиту.' });
    });
  });
}

export default async function handler(
  req: IncomingMessage & {
    body?: unknown;
    query?: Record<string, string | string[] | undefined>;
  },
  res: ServerResponse
): Promise<void> {
  try {
    const method = (req.method || 'GET').toUpperCase();
    const apiPath = resolveApiPath(req.url, req.query);

    let parsedBody: unknown = {};
    if (method !== 'GET' && method !== 'HEAD') {
      const bodyResult = await readJsonBody(req);
      if (bodyResult.ok === false) {
        sendJson(res, bodyResult.status, { error: bodyResult.error });
        return;
      }
      parsedBody = bodyResult.body;
    }

    const parsedUrl = new URL(req.url || '/api/health', 'http://localhost');
    const query: Record<string, string> = {};
    parsedUrl.searchParams.forEach((value, key) => {
      if (key !== '__apiPath') query[key] = value;
    });

    const realIp = req.headers['x-real-ip'];
    const vercelForwarded = req.headers['x-vercel-forwarded-for'];
    const forwardedFor = req.headers['x-forwarded-for'];
    const pickLastIp = (headerVal: string | string[] | undefined): string | undefined => {
      const raw = Array.isArray(headerVal) ? headerVal[headerVal.length - 1] : headerVal;
      if (typeof raw !== 'string') return undefined;
      const parts = raw
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      return parts[parts.length - 1];
    };
    const clientIp =
      (typeof realIp === 'string' && realIp.trim()) ||
      pickLastIp(vercelForwarded) ||
      pickLastIp(forwardedFor) ||
      req.socket?.remoteAddress ||
      'unknown';

    const result = await dispatchApiRequest({
      method,
      path: apiPath,
      query,
      body: parsedBody,
      clientIp: clientIp || 'unknown',
      headers: {
        country: typeof req.headers['x-vercel-ip-country'] === 'string' ? req.headers['x-vercel-ip-country'] : undefined,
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
    sendJson(res, result.status, result.payload);
  } catch (err) {
    console.error(
      '[api/index] Unhandled API error:',
      err instanceof Error ? err.message : 'Unknown error'
    );
    if (!res.headersSent) {
      sendJson(res, 500, { error: 'Внутрішня помилка сервера при обробці API-запиту.' });
    }
  }
}
