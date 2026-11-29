import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from '../server/app.ts';

export const config = {
  maxDuration: 60,
};

const app = createApiApp();

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');
  const apiPath = parsed.searchParams.get('__apiPath');
  if (apiPath) {
    parsed.searchParams.delete('__apiPath');
    const cleanPath = apiPath.replace(/^\/+/, '');
    const qs = parsed.searchParams.toString();
    req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    res.once('finish', done);
    res.once('close', done);
    app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
  });
}
