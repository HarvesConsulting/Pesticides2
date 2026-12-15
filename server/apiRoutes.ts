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
  parseProductsByName,
  parseVegetableProductsAcrossSites,
} from './productScraper.ts';
import { findAnalogsOnline } from './analogScraper.ts';
import { getEuActiveSubstancesDataset } from './euPesticidesService.ts';
import { generateAgronomistChatReply, type AiChatHistoryItem } from './geminiService.ts';

const RATE_WINDOW_MS = 60_000;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(clientIp: string, bucketKey: string, maxRequests: number): boolean {
  const now = Date.now();
  const key = `${bucketKey}:${clientIp || 'unknown'}`;
  const existing = rateBuckets.get(key) || [];
  const recent = existing.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= maxRequests) {
    rateBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  rateBuckets.set(key, recent);

  if (rateBuckets.size > 2000) {
    for (const [k, list] of rateBuckets.entries()) {
      const alive = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (alive.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, alive);
    }
  }
  return true;
}

function isMatchingHost(candidateUrl: string, expectedHosts: string[]): boolean {
  let candidateHost: string;
  try {
    candidateHost = new URL(candidateUrl).host.toLowerCase();
  } catch {
    return false;
  }
  if (expectedHosts.length === 0) return true;
  if (expectedHosts.includes(candidateHost)) return true;
  // Allow localhost / 127.0.0.1 dev pairings
  if (
    (candidateHost.startsWith('localhost:') || candidateHost.startsWith('127.0.0.1:')) &&
    expectedHosts.some(
      (h) =>
        h.startsWith('localhost:') || h.startsWith('127.0.0.1:') || h.startsWith('0.0.0.0:')
    )
  ) {
    return true;
  }
  return false;
}

function isAllowedSameOrigin(headers?: {
  origin?: string;
  referer?: string;
  secFetchSite?: string;
  host?: string;
  forwardedHost?: string;
}): boolean {
  const secFetchSite = headers?.secFetchSite?.trim().toLowerCase();
  if (secFetchSite === 'cross-site') {
    return false;
  }

  const expectedHosts = [headers?.forwardedHost, headers?.host]
    .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
    .flatMap((h) => h.split(',').map((part) => part.trim().toLowerCase()));

  if (headers?.origin) {
    return isMatchingHost(headers.origin, expectedHosts);
  }
  if (headers?.referer) {
    return isMatchingHost(headers.referer, expectedHosts);
  }
  return true;
}

const ALLOWED_SOURCE_IDS = new Set<MonitoringSiteInfo['id']>([
  'syngenta',
  'agro-trade',
  'agriks',
  'fermercenter',
  'hectare',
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

function isUrlValidationMessage(message: string): boolean {
  return (
    message.includes('URL') ||
    message.includes('https://') ||
    message.includes('IP') ||
    message.includes('приватн') ||
    message.includes('Локальні') ||
    message.includes('порт')
  );
}

export interface ApiDispatchResult {
  status: number;
  payload: unknown;
}

export async function dispatchApiRequest(params: {
  method: string;
  path: string;
  query?: Record<string, string>;
  body?: unknown;
  clientIp?: string;
  headers?: {
    origin?: string;
    referer?: string;
    secFetchSite?: string;
    host?: string;
    forwardedHost?: string;
  };
}): Promise<ApiDispatchResult> {
  const method = params.method.toUpperCase();
  const path = params.path.replace(/\/+$/, '') || '/';
  const queryParams = params.query || {};
  const body: Record<string, unknown> =
    params.body && typeof params.body === 'object' && !Array.isArray(params.body)
      ? (params.body as Record<string, unknown>)
      : {};
  const clientIp = params.clientIp || 'unknown';

  if (method === 'GET' && path === '/api/health') {
    return { status: 200, payload: { ok: true } };
  }

  if (method !== 'GET' && method !== 'HEAD' && !isAllowedSameOrigin(params.headers)) {
    return {
      status: 403,
      payload: { error: 'Заборонений крос-доменний запит.' },
    };
  }

  const isAiRoute = path === '/api/ai/chat';
  const isHeavyRoute =
    method === 'POST' &&
    (path.startsWith('/api/prices/') ||
      path.startsWith('/api/products/') ||
      path === '/api/eu-pesticides/sync');
  const bucketKey = isAiRoute ? 'ai' : isHeavyRoute ? 'heavy' : 'read';
  const limitPerMin = isAiRoute ? 15 : isHeavyRoute ? 25 : 90;
  if (!checkRateLimit(clientIp, bucketKey, limitPerMin)) {
    return {
      status: 429,
      payload: {
        error: 'Забагато запитів. Зачекайте хвилину та повторіть спробу.',
      },
    };
  }

  if (method === 'POST' && path === '/api/ai/chat') {
    try {
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 2000) {
        return {
          status: 400,
          payload: { error: 'Введіть запитання (до 2000 символів).' },
        };
      }
      const rawHistory = Array.isArray(body.history) ? body.history : [];
      const history: AiChatHistoryItem[] = rawHistory
        .filter(
          (item): item is AiChatHistoryItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            ((item as { role?: unknown }).role === 'user' ||
              (item as { role?: unknown }).role === 'model') &&
            typeof (item as { text?: unknown }).text === 'string'
        )
        .slice(-24)
        .map((item) => ({
          role: item.role,
          text: item.text.trim().slice(0, 2500),
        }));
      const language: 'uk' | 'en' = body.language === 'en' ? 'en' : 'uk';

      const text = await generateAgronomistChatReply({
        question,
        history,
        language,
      });
      return { status: 200, payload: { text, reply: text } };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Помилка отримання відповіді від ШІ-консультанта.';
      const status = message.includes('API-ключ') ? 503 : 502;
      return { status, payload: { error: message } };
    }
  }

  if (method === 'GET' && path === '/api/eu-pesticides/active-substances') {
    try {
      const forceRefresh = queryParams.refresh === '1' || queryParams.refresh === 'true';
      const data = await getEuActiveSubstancesDataset(forceRefresh);
      return { status: 200, payload: data };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Не вдалося завантажити дані активних речовин ЄС (data.europa.eu).';
      return { status: 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/eu-pesticides/sync') {
    try {
      const data = await getEuActiveSubstancesDataset(true);
      return { status: 200, payload: data };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Не вдалося синхронізувати реєстр ЄС із data.europa.eu.';
      return { status: 502, payload: { error: message } };
    }
  }

  if (method === 'GET' && path === '/api/prices/sources') {
    return { status: 200, payload: { sources: MONITORING_SITES } };
  }

  if (method === 'POST' && path === '/api/prices/scrape-source') {
    try {
      const sourceId = typeof body.sourceId === 'string' ? body.sourceId.trim() : '';
      if (!ALLOWED_SOURCE_IDS.has(sourceId as MonitoringSiteInfo['id'])) {
        return { status: 400, payload: { error: 'Невідоме джерело для парсингу.' } };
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

      return {
        status: 200,
        payload: {
          sourceId,
          offers,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка завантаження прайсу з сайту.';
      return {
        status: 200,
        payload: {
          sourceId: typeof body.sourceId === 'string' ? body.sourceId.trim() : '',
          offers: [],
          error: message,
          scrapedAt: new Date().toISOString(),
        },
      };
    }
  }

  if (method === 'POST' && path === '/api/prices/monitor') {
    try {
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
          : ['syngenta', 'agro-trade', 'agriks', 'fermercenter', 'hectare'];

      const result = await monitorProductsAcrossSites(
        productNames.length > 0 ? productNames : catalogProductNames,
        effectiveSources,
        catalogProductNames
      );

      return {
        status: 200,
        payload: {
          offers: result.offers,
          siteStats: result.siteStats,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Помилка моніторингу сайтів.';
      return { status: 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/prices/parse-url') {
    try {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        return {
          status: 400,
          payload: { error: 'Вкажіть коректний HTTPS-посилання (до 600 символів).' },
        };
      }

      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 500);
      const offers = await scrapeCustomHttpsUrl(url, catalogProductNames);

      return {
        status: 200,
        payload: {
          offers,
          finalUrl: offers[0]?.sourceUrl || url,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Не вдалося обробити вказану сторінку.';
      return { status: isUrlValidationMessage(message) ? 400 : 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/products/parse-vegetables') {
    try {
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

      return {
        status: 200,
        payload: {
          candidates: result.candidates,
          siteStats: result.siteStats,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Помилка парсингу препаратів для овочів.';
      return { status: 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/products/parse-detail') {
    try {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        return {
          status: 400,
          payload: { error: 'Вкажіть коректне HTTPS-посилання (до 600 символів).' },
        };
      }
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const candidate = await enrichProductDetailFromUrl(url, catalogProductNames);
      return {
        status: 200,
        payload: { candidate, scrapedAt: new Date().toISOString() },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося завантажити характеристики препарату.';
      return { status: isUrlValidationMessage(message) ? 400 : 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/products/parse-url') {
    try {
      const url = typeof body.url === 'string' ? body.url.trim() : '';
      if (!url || url.length > 600) {
        return {
          status: 400,
          payload: { error: 'Вкажіть коректне HTTPS-посилання (до 600 символів).' },
        };
      }
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const candidates = await parseCustomVegetableProductsUrl(url, catalogProductNames);
      return {
        status: 200,
        payload: {
          candidates,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося розпарсити препарати за вказаним URL.';
      return { status: isUrlValidationMessage(message) ? 400 : 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/products/parse-by-name') {
    try {
      const catalogProductNames = sanitizeStringArray(body.catalogProductNames, 600);
      const rawSources = Array.isArray(body.sourceIds) ? body.sourceIds : [];
      const sourceIds = rawSources.filter(
        (id: unknown): id is MonitoringSiteInfo['id'] =>
          typeof id === 'string' && ALLOWED_SOURCE_IDS.has(id as MonitoringSiteInfo['id'])
      );
      const rawQuery = typeof body.query === 'string' ? body.query : '';
      const rawNamesArray = sanitizeStringArray(body.names, 10).filter((s) => s.length >= 2);
      const splitFromQuery = rawQuery
        ? rawQuery
            .split(/[,;\n]+/)
            .map((s) => s.trim().slice(0, 120))
            .filter((s) => s.length >= 2)
        : [];
      const names = Array.from(new Set([...rawNamesArray, ...splitFromQuery])).slice(0, 10);
      if (names.length === 0) {
        return {
          status: 400,
          payload: { error: 'Вкажіть назву препарату (мінімум 2 символи) для парсингу.' },
        };
      }

      const enrichDetails = body.enrichDetails !== false;
      const includeAgrox = body.includeAgrox !== false;

      const result = await parseProductsByName({
        names,
        sourceIds: sourceIds.length > 0 ? sourceIds : undefined,
        catalogProductNames,
        enrichDetails,
        includeAgrox,
      });

      return {
        status: 200,
        payload: {
          candidates: result.candidates,
          siteStats: result.siteStats,
          searchedNames: result.searchedNames,
          scrapedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Помилка парсингу препарату за назвою.';
      return { status: 502, payload: { error: message } };
    }
  }

  if (method === 'POST' && path === '/api/products/find-analogs') {
    try {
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
        return {
          status: 400,
          payload: { error: 'Вкажіть назву препарату або діючу речовину для пошуку аналогів.' },
        };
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

      return {
        status: 200,
        payload: {
          ...result,
          searchedAt: new Date().toISOString(),
        },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося виконати пошук аналогів в інтернеті.';
      return { status: 502, payload: { error: message } };
    }
  }

  return { status: 404, payload: { error: 'API маршрут не знайдено.' } };
}
