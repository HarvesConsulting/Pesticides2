import { MonitoringSiteInfo, ScrapedPriceOffer } from '../types';

export interface MonitorResponse {
  offers: ScrapedPriceOffer[];
  siteStats: Array<{ sourceId: string; sourceName: string; count: number; error?: string }>;
  scrapedAt: string;
}

export interface ScrapeSourceResponse {
  sourceId: string;
  offers: ScrapedPriceOffer[];
  scrapedAt: string;
}

export interface ParseUrlResponse {
  offers: ScrapedPriceOffer[];
  finalUrl: string;
  scrapedAt: string;
}

async function readJsonOrThrow<T>(response: Response): Promise<T> {
  const rawText = await response.text().catch(() => '');
  let payload: unknown = null;
  let parsedJson = false;
  if (rawText.trim()) {
    try {
      payload = JSON.parse(rawText);
      parsedJson = true;
    } catch {
      parsedJson = false;
    }
  }

  const errFromPayload =
    payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string'
      ? (payload as { error: string }).error
      : null;

  if (!response.ok) {
    throw new Error(errFromPayload || `HTTP ${response.status}`);
  }

  if (!parsedJson || !payload || typeof payload !== 'object') {
    throw new Error('Сервер повернув некоректну відповідь. Оновіть сторінку та спробуйте ще раз.');
  }

  if (errFromPayload) {
    throw new Error(errFromPayload);
  }

  return payload as T;
}

export async function fetchMonitoringSources(): Promise<MonitoringSiteInfo[]> {
  const res = await fetch('/api/prices/sources');
  const data = await readJsonOrThrow<{ sources?: MonitoringSiteInfo[] }>(res);
  return Array.isArray(data.sources) ? data.sources : [];
}

export async function scrapeSourcePrices(
  sourceId: MonitoringSiteInfo['id'],
  catalogProductNames: string[],
  query?: string
): Promise<ScrapeSourceResponse> {
  const res = await fetch('/api/prices/scrape-source', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sourceId,
      query,
      catalogProductNames,
    }),
  });
  const data = await readJsonOrThrow<Partial<ScrapeSourceResponse>>(res);
  return {
    sourceId: typeof data.sourceId === 'string' ? data.sourceId : sourceId,
    offers: Array.isArray(data.offers) ? data.offers : [],
    scrapedAt: typeof data.scrapedAt === 'string' ? data.scrapedAt : new Date().toISOString(),
  };
}

export async function monitorAllSites(
  productNames: string[],
  catalogProductNames: string[],
  sourceIds?: MonitoringSiteInfo['id'][]
): Promise<MonitorResponse> {
  const res = await fetch('/api/prices/monitor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productNames,
      catalogProductNames,
      sourceIds,
    }),
  });
  const data = await readJsonOrThrow<Partial<MonitorResponse>>(res);
  return {
    offers: Array.isArray(data.offers) ? data.offers : [],
    siteStats: Array.isArray(data.siteStats) ? data.siteStats : [],
    scrapedAt: typeof data.scrapedAt === 'string' ? data.scrapedAt : new Date().toISOString(),
  };
}

export async function parseCustomPriceUrl(
  url: string,
  catalogProductNames: string[]
): Promise<ParseUrlResponse> {
  const res = await fetch('/api/prices/parse-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      url,
      catalogProductNames,
    }),
  });
  const data = await readJsonOrThrow<Partial<ParseUrlResponse>>(res);
  return {
    offers: Array.isArray(data.offers) ? data.offers : [],
    finalUrl: typeof data.finalUrl === 'string' ? data.finalUrl : url,
    scrapedAt: typeof data.scrapedAt === 'string' ? data.scrapedAt : new Date().toISOString(),
  };
}
