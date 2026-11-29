import { MonitoringSiteInfo, ScrapedProductCandidate } from '../types';

export interface ParseVegetablesResponse {
  candidates: ScrapedProductCandidate[];
  siteStats: Array<{
    sourceId: string;
    sourceName: string;
    count: number;
    newCount: number;
    error?: string;
  }>;
  scrapedAt: string;
}

export interface ParseProductDetailResponse {
  candidate: ScrapedProductCandidate;
  scrapedAt: string;
}

export interface ParseProductUrlResponse {
  candidates: ScrapedProductCandidate[];
  scrapedAt: string;
}

export interface ParseByNameResponse {
  candidates: ScrapedProductCandidate[];
  siteStats: Array<{
    sourceId: string;
    sourceName: string;
    count: number;
    newCount: number;
    error?: string;
  }>;
  searchedNames: string[];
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

export async function parseVegetableProductsFromSites(params: {
  sourceIds?: MonitoringSiteInfo['id'][];
  catalogProductNames: string[];
  query?: string;
  enrichDetails?: boolean;
}): Promise<ParseVegetablesResponse> {
  const res = await fetch('/api/products/parse-vegetables', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return readJsonOrThrow<ParseVegetablesResponse>(res);
}

export async function parseProductsByNameFromSites(params: {
  names: string[];
  sourceIds?: MonitoringSiteInfo['id'][];
  catalogProductNames: string[];
  enrichDetails?: boolean;
  includeAgrox?: boolean;
}): Promise<ParseByNameResponse> {
  const res = await fetch('/api/products/parse-by-name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return readJsonOrThrow<ParseByNameResponse>(res);
}

export async function parseProductDetailFromUrl(
  url: string,
  catalogProductNames: string[]
): Promise<ParseProductDetailResponse> {
  const res = await fetch('/api/products/parse-detail', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, catalogProductNames }),
  });
  return readJsonOrThrow<ParseProductDetailResponse>(res);
}

export async function parseCustomProductsUrl(
  url: string,
  catalogProductNames: string[]
): Promise<ParseProductUrlResponse> {
  const res = await fetch('/api/products/parse-url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, catalogProductNames }),
  });
  return readJsonOrThrow<ParseProductUrlResponse>(res);
}
