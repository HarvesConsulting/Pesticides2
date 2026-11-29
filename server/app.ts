import express from 'express';
import {
  MONITORING_SITES,
  monitorProductsAcrossSites,
  scrapeCustomHttpsUrl,
  scrapeMonitoringSource,
  type MonitoringSiteInfo,
} from './priceScraper.ts';
import {
  enrichProductDetailFromUrl,
  parseCustomVegetableProductsUrl,
  parseVegetableProductsAcrossSites,
} from './productScraper.ts';
import { findAnalogsOnline } from './analogScraper.ts';

const ALLOWED_SOURCE_IDS = new Set<MonitoringSiteInfo['id']>([
  'syngenta',
  'agro-trade',
  'agriks',
  'fermercenter',
]);

function sanitizeStringArray(input: unknown, maxItems = 400): string[] {
  if (!Array.isArray(input)) return [];
  const result: string[] = [];
  for (const item of input) {
    if (typeof item === 'string') {
      const trimmed = item.trim().slice(0, 160);
      if (trimmed) result.push(trimmed);
      if (result.length >= maxItems) break;
    }
  }
  return result;
}

export function createApiApp() {
  const app = express();
  app.disable('x-powered-by');

  const jsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    // Vercel Node.js serverless functions may pre-parse req.body before invoking Express
    if (req.body !== undefined) {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) {
        const raw = typeof req.body === 'string' ? req.body : req.body.toString('utf8');
        if (Buffer.byteLength(raw, 'utf8') > 1024 * 1024) {
          res.status(413).json({ error: 'Розмір запиту перевищує допустимий ліміт.' });
          return;
        }
        if (!raw.trim()) {
          req.body = {};
        } else {
          try {
            req.body = JSON.parse(raw);
          } catch {
            res.status(400).json({ error: 'Некоректний формат JSON у тілі запиту.' });
            return;
          }
        }
      }
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/prices/sources', (_req, res) => {
    res.json({ sources: MONITORING_SITES });
  });

  app.post('/api/prices/scrape-source', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const sourceId = typeof body.sourceId === 'string' ? body.sourceId.trim() : '';
      if (!ALLOWED_SOURCE_IDS.has(sourceId as MonitoringSiteInfo['id'])) {
        res.status(400).json({ error: 'Невідоме джерело для парсингу.' });
        return;
      }

      const query =
        typeof body.query === 'string' && body.query.trim()
          ? body.query.trim().slice(0, 120)
          : undefined;
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 500);

      const offers = await scrapeMonitoringSource(
        sourceId as MonitoringSiteInfo['id'],
        query,
        catalogProductNames
      );

      res.json({
        sourceId,
        offers,
        scrapedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка завантаження прайсу з сайту.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/prices/monitor', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 500);
      const productNames = sanitizeStringArray(body.productNames, 500);
      const rawSources = Array.isArray(body.sourceIds) ? body.sourceIds : [];
      const sourceIds = rawSources.filter(
        (id: unknown): id is MonitoringSiteInfo['id'] =>
          typeof id === 'string' && ALLOWED_SOURCE_IDS.has(id as MonitoringSiteInfo['id'])
      );

      const effectiveSources: MonitoringSiteInfo['id'][] =
        sourceIds.length > 0
          ? sourceIds
          : ['syngenta', 'agro-trade', 'agriks', 'fermercenter'];

      const result = await monitorProductsAcrossSites(
        productNames.length > 0 ? productNames : catalogProductNames,
        effectiveSources,
        catalogProductNames
      );

      res.json({
        offers: result.offers,
        siteStats: result.siteStats,
        scrapedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка моніторингу сайтів.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/prices/parse-url', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        res.status(400).json({ error: 'Вкажіть коректний HTTPS-посилання (до 600 символів).' });
        return;
      }

      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 500);
      const offers = await scrapeCustomHttpsUrl(url, catalogProductNames);

      res.json({
        offers,
        finalUrl: offers[0]?.sourceUrl || url,
        scrapedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не вдалося обробити вказану сторінку.';
      const isValidation =
        message.includes('URL') ||
        message.includes('https://') ||
        message.includes('IP') ||
        message.includes('приватн') ||
        message.includes('Локальні') ||
        message.includes('порт');
      res.status(isValidation ? 400 : 502).json({ error: message });
    }
  });

  app.post('/api/products/parse-vegetables', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const rawSources = Array.isArray(body.sourceIds) ? body.sourceIds : [];
      const sourceIds = rawSources.filter(
        (id: unknown): id is MonitoringSiteInfo['id'] =>
          typeof id === 'string' && ALLOWED_SOURCE_IDS.has(id as MonitoringSiteInfo['id'])
      );
      const query =
        typeof body.query === 'string' && body.query.trim()
          ? body.query.trim().slice(0, 120)
          : undefined;
      const enrichDetails = body.enrichDetails !== false;

      const result = await parseVegetableProductsAcrossSites({
        sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
        catalogProductNames,
        query,
        enrichDetails,
      });

      res.json({
        candidates: result.candidates,
        siteStats: result.siteStats,
        scrapedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Помилка парсингу препаратів для овочів.';
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/products/parse-detail', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        res.status(400).json({ error: 'Вкажіть коректне HTTPS-посилання (до 600 символів).' });
        return;
      }
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const candidate = await enrichProductDetailFromUrl(url, catalogProductNames);
      res.json({ candidate, scrapedAt: new Date().toISOString() });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося завантажити характеристики препарату.';
      const isValidation =
        message.includes('URL') ||
        message.includes('https://') ||
        message.includes('IP') ||
        message.includes('приватн') ||
        message.includes('Локальні') ||
        message.includes('порт');
      res.status(isValidation ? 400 : 502).json({ error: message });
    }
  });

  app.post('/api/products/parse-url', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        res.status(400).json({ error: 'Вкажіть коректне HTTPS-посилання (до 600 символів).' });
        return;
      }
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const candidates = await parseCustomVegetableProductsUrl(url, catalogProductNames);
      res.json({
        candidates,
        scrapedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося розпарсити препарати за вказаним URL.';
      const isValidation =
        message.includes('URL') ||
        message.includes('https://') ||
        message.includes('IP') ||
        message.includes('приватн') ||
        message.includes('Локальні') ||
        message.includes('порт');
      res.status(isValidation ? 400 : 502).json({ error: message });
    }
  });

  app.post('/api/products/find-analogs', async (req, res) => {
    try {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      const productName =
        typeof body.productName === 'string' ? body.productName.trim().slice(0, 160) : '';
      const activeIngredient =
        typeof body.activeIngredient === 'string' ? body.activeIngredient.trim().slice(0, 300) : '';
      const activeIngredientEN =
        typeof body.activeIngredientEN === 'string'
          ? body.activeIngredientEN.trim().slice(0, 300)
          : undefined;
      const rawType = typeof body.productType === 'string' ? body.productType.trim() : '';
      const productType =
        rawType === 'fungicide' || rawType === 'insecticide' || rawType === 'herbicide'
          ? rawType
          : 'fungicide';
      const cropType =
        typeof body.cropType === 'string' && body.cropType.trim()
          ? body.cropType.trim().slice(0, 80)
          : undefined;

      if (!productName && !activeIngredient) {
        res.status(400).json({ error: 'Вкажіть назву препарату або діючу речовину для пошуку аналогів.' });
        return;
      }

      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const result = await findAnalogsOnline({
        productName,
        activeIngredient,
        activeIngredientEN,
        productType,
        cropType,
        catalogProductNames,
      });

      res.json({
        ...result,
        searchedAt: new Date().toISOString(),
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося виконати пошук аналогів в інтернеті.';
      res.status(502).json({ error: message });
    }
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
