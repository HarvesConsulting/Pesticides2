import crypto from 'node:crypto';
import {
  resolveLatinCandidatesForQuery,
  type EppoThreatCategory,
} from './eppoService.ts';

export interface GbifPhotoItem {
  occurrenceKey: string;
  mediaHash: string;
  scientificName: string;
  creator: string;
  publisher: string;
  license: string;
  occurrenceUrl: string;
  thumbDataUrl?: string;
}

export interface GbifSearchResult {
  queryUsed: string;
  taxonKey?: number;
  scientificName?: string;
  taxonUrl?: string;
  totalOccurrences: number;
  photos: GbifPhotoItem[];
}

export type GbifImageSize = '300x' | '600x' | '800x';

const GBIF_API_BASE = 'https://api.gbif.org';
const GBIF_OCCURRENCE_KEY_REGEX = /^\d{4,15}$/;
const GBIF_MEDIA_HASH_REGEX = /^[0-9a-f]{32}$/;
const GBIF_REQUEST_TIMEOUT_MS = 10_000;
const GBIF_MAX_PHOTO_BYTES = 1_500_000;
const GBIF_USER_AGENT =
  'Mozilla/5.0 (compatible; CropProtectionBot/1.0; +https://www.gbif.org/)';

interface RawGbifSpeciesMatch {
  usageKey?: number;
  scientificName?: string;
  canonicalName?: string;
  matchType?: string;
  confidence?: number;
}

interface RawGbifSpeciesSearch {
  results?: Array<{
    key?: number;
    nubKey?: number;
    scientificName?: string;
    canonicalName?: string;
  }>;
}

interface RawGbifOccurrenceMedia {
  type?: string;
  identifier?: string;
  creator?: string;
  publisher?: string;
  license?: string;
}

interface RawGbifOccurrence {
  key?: number;
  scientificName?: string;
  recordedBy?: string;
  datasetName?: string;
  license?: string;
  media?: RawGbifOccurrenceMedia[];
}

interface RawGbifOccurrenceSearch {
  count?: number;
  results?: RawGbifOccurrence[];
}

export function isValidGbifOccurrenceKey(key: string): boolean {
  return GBIF_OCCURRENCE_KEY_REGEX.test(key.trim());
}

export function isValidGbifMediaHash(hash: string): boolean {
  return GBIF_MEDIA_HASH_REGEX.test(hash.trim().toLowerCase());
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

async function fetchGbifApiJson<T>(pathWithQuery: string): Promise<T | null> {
  if (!pathWithQuery.startsWith('/v1/')) {
    throw new Error('Некоректний шлях до API GBIF.');
  }
  const url = `${GBIF_API_BASE}${pathWithQuery}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': GBIF_USER_AGENT,
      Accept: 'application/json',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(GBIF_REQUEST_TIMEOUT_MS),
  });

  const finalHost = new URL(response.url).hostname.toLowerCase();
  if (finalHost !== 'api.gbif.org') {
    throw new Error('Заборонене перенаправлення за межі api.gbif.org.');
  }
  if (!response.ok) return null;

  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchGbifPhotoAsDataUrl(
  occurrenceKey: string,
  mediaHash: string,
  size: GbifImageSize = '800x'
): Promise<{
  dataUrl: string;
  byteLength: number;
  occurrenceKey: string;
  mediaHash: string;
  size: GbifImageSize;
}> {
  const cleanKey = occurrenceKey.trim();
  const cleanHash = mediaHash.trim().toLowerCase();
  if (!isValidGbifOccurrenceKey(cleanKey) || !isValidGbifMediaHash(cleanHash)) {
    throw new Error('Некоректний ідентифікатор медіа GBIF.');
  }

  const safeSize: GbifImageSize =
    size === '300x' ? '300x' : size === '600x' ? '600x' : '800x';
  const url = `${GBIF_API_BASE}/v1/image/cache/fit-in/${safeSize}/occurrence/${cleanKey}/media/${cleanHash}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': GBIF_USER_AGENT,
      Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.5',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(GBIF_REQUEST_TIMEOUT_MS),
  });

  const finalHost = new URL(response.url).hostname.toLowerCase();
  if (finalHost !== 'api.gbif.org') {
    throw new Error('Заборонене перенаправлення фото за межі api.gbif.org.');
  }
  if (!response.ok) {
    throw new Error(`GBIF повернув статус ${response.status} при завантаженні фото.`);
  }

  const contentType = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (contentType !== 'image/jpeg' && contentType !== 'image/png' && contentType !== 'image/webp') {
    throw new Error('Отримано некоректний формат зображення з GBIF.');
  }

  const arrayBuf = await response.arrayBuffer();
  if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > GBIF_MAX_PHOTO_BYTES) {
    throw new Error('Розмір зображення GBIF перевищує допустимий ліміт.');
  }

  const base64 = Buffer.from(arrayBuf).toString('base64');
  return {
    dataUrl: `data:${contentType};base64,${base64}`,
    byteLength: arrayBuf.byteLength,
    occurrenceKey: cleanKey,
    mediaHash: cleanHash,
    size: safeSize,
  };
}

function mapCategoryToGbifKingdom(category?: EppoThreatCategory): string | undefined {
  if (category === 'pests') return 'Animalia';
  if (category === 'weeds') return 'Plantae';
  return undefined;
}

async function matchGbifTaxon(
  terms: string[],
  category?: EppoThreatCategory
): Promise<{ taxonKey: number; scientificName: string; queryUsed: string } | null> {
  const kingdom = mapCategoryToGbifKingdom(category);

  for (const term of terms.slice(0, 4)) {
    const qs = new URLSearchParams({ name: term });
    if (kingdom) qs.set('kingdom', kingdom);
    const matched = await fetchGbifApiJson<RawGbifSpeciesMatch>(
      `/v1/species/match?${qs.toString()}`
    );
    if (
      matched &&
      typeof matched.usageKey === 'number' &&
      matched.matchType &&
      matched.matchType !== 'NONE'
    ) {
      return {
        taxonKey: matched.usageKey,
        scientificName: cleanText(matched.canonicalName || matched.scientificName || term, 140),
        queryUsed: term,
      };
    }
  }

  // Fallback to /v1/species/search for English vernacular or partial names
  for (const term of terms.slice(0, 3)) {
    const qs = new URLSearchParams({ q: term, status: 'ACCEPTED', limit: '5' });
    const search = await fetchGbifApiJson<RawGbifSpeciesSearch>(
      `/v1/species/search?${qs.toString()}`
    );
    const first = search?.results?.find((r) => typeof (r.nubKey || r.key) === 'number');
    const key = first?.nubKey || first?.key;
    if (first && typeof key === 'number') {
      return {
        taxonKey: key,
        scientificName: cleanText(first.canonicalName || first.scientificName || term, 140),
        queryUsed: term,
      };
    }
  }

  return null;
}

export async function searchGbifPhotos(params: {
  query?: string;
  latinName?: string;
  category?: EppoThreatCategory;
  limit?: number;
}): Promise<GbifSearchResult> {
  const rawQuery = (params.query || '').trim().slice(0, 140);
  const rawLatin = (params.latinName || '').trim().slice(0, 140);
  const limit = Math.max(1, Math.min(12, Number(params.limit) || 9));

  if (!rawQuery && !rawLatin) {
    throw new Error('Вкажіть назву або латинську назву для пошуку фото на GBIF.');
  }

  const latinTerms = await resolveLatinCandidatesForQuery({
    query: rawQuery,
    latinName: rawLatin,
    category: params.category,
  });

  const searchTerms = [...latinTerms];
  if (rawQuery && !searchTerms.some((t) => t.toLowerCase() === rawQuery.toLowerCase())) {
    searchTerms.push(rawQuery);
  }

  const taxon = await matchGbifTaxon(searchTerms, params.category);
  if (!taxon) {
    return {
      queryUsed: searchTerms[0] || rawLatin || rawQuery,
      totalOccurrences: 0,
      photos: [],
    };
  }

  const occQs = new URLSearchParams({
    taxonKey: String(taxon.taxonKey),
    mediaType: 'StillImage',
    limit: String(Math.min(30, limit * 3)),
  });
  const occData = await fetchGbifApiJson<RawGbifOccurrenceSearch>(
    `/v1/occurrence/search?${occQs.toString()}`
  );

  const candidates: GbifPhotoItem[] = [];
  const seen = new Set<string>();

  for (const occ of occData?.results || []) {
    const occKey = String(occ.key ?? '').trim();
    if (!isValidGbifOccurrenceKey(occKey)) continue;
    const mediaList = Array.isArray(occ.media) ? occ.media : [];
    for (const media of mediaList) {
      if (media.type && media.type !== 'StillImage') continue;
      const identifier = typeof media.identifier === 'string' ? media.identifier.trim() : '';
      if (!identifier || !/^https?:\/\//i.test(identifier)) continue;

      const mediaHash = crypto.createHash('md5').update(identifier).digest('hex');
      const dedupeKey = `${occKey}:${mediaHash}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      candidates.push({
        occurrenceKey: occKey,
        mediaHash,
        scientificName: cleanText(occ.scientificName || taxon.scientificName, 140),
        creator: cleanText(media.creator || occ.recordedBy, 100),
        publisher: cleanText(media.publisher || occ.datasetName, 120),
        license: cleanText(media.license || occ.license, 100),
        occurrenceUrl: `https://www.gbif.org/occurrence/${occKey}`,
      });
      // Only take 1 photo per occurrence for visual diversity
      break;
    }
    if (candidates.length >= limit + 4) break;
  }

  // Fetch compact 300x thumbnails from api.gbif.org in parallel, keeping those that return valid images
  const withThumbs = await Promise.all(
    candidates.map(async (item) => {
      try {
        const fetched = await fetchGbifPhotoAsDataUrl(item.occurrenceKey, item.mediaHash, '300x');
        return { ...item, thumbDataUrl: fetched.dataUrl };
      } catch {
        return null;
      }
    })
  );

  const validPhotos = withThumbs
    .filter((item): item is GbifPhotoItem & { thumbDataUrl: string } => item !== null)
    .slice(0, limit);

  return {
    queryUsed: taxon.queryUsed,
    taxonKey: taxon.taxonKey,
    scientificName: taxon.scientificName,
    taxonUrl: `https://www.gbif.org/species/${taxon.taxonKey}`,
    totalOccurrences: Number(occData?.count || validPhotos.length) || 0,
    photos: validPhotos,
  };
}
