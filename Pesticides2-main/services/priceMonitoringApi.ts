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
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `HTTP ${response.status}`;
    throw new Error(errMsg);
  }
  return payload as T;
}

export async function fetchMonitoringSources(): Promise<MonitoringSiteInfo[]> {
  const res = await fetch('/api/prices/sources');
  const data = await readJsonOrThrow<{ sources: MonitoringSiteInfo[] }>(res);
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
  return readJsonOrThrow<ScrapeSourceResponse>(res);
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
  return readJsonOrThrow<MonitorResponse>(res);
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
  return readJsonOrThrow<ParseUrlResponse>(res);
}
