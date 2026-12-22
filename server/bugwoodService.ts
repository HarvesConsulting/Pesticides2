import {
  resolveLatinCandidatesForQuery,
  type EppoThreatCategory,
} from './eppoService.ts';

export interface BugwoodPhotoItem {
  imgnum: string;
  scientificName: string;
  commonName: string;
  photographer: string;
  organization: string;
  detailUrl: string;
  thumbDataUrl?: string;
}

export interface BugwoodSearchResult {
  queryUsed: string;
  totalRecords: number;
  photos: BugwoodPhotoItem[];
}

const BUGWOOD_API_BASE = 'https://api.bugwood.org';
const BUGWOOD_CDN_BASE = 'https://bugwoodcloud.org';
const BUGWOOD_IMAGE_NUM_REGEX = /^\d{4,10}$/;
const BUGWOOD_REQUEST_TIMEOUT_MS = 10_000;
const BUGWOOD_MAX_PHOTO_BYTES = 1_500_000;
const BUGWOOD_USER_AGENT =
  'Mozilla/5.0 (compatible; CropProtectionBot/1.0; +https://images.bugwood.org/)';

export type BugwoodImageSize = '384x256' | '768x512';

interface RawBugwoodImageRow {
  scientificName?: string;
  sub_name?: string;
  imgnum?: string | number;
  photographer?: string;
  organization?: string;
  sub_id?: number;
}

interface RawBugwoodSubjectRow {
  scientificname?: string;
  commonname?: string;
  id?: number;
}

export function isValidBugwoodImageNumber(imgnum: string): boolean {
  return BUGWOOD_IMAGE_NUM_REGEX.test(imgnum.trim());
}

function cleanText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

async function fetchBugwoodApiJson<T>(pathWithQuery: string): Promise<T | null> {
  if (!pathWithQuery.startsWith('/rest/api/')) {
    throw new Error('Некоректний шлях до API Bugwood.');
  }
  const url = `${BUGWOOD_API_BASE}${pathWithQuery}`;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': BUGWOOD_USER_AGENT,
      Accept: 'application/json',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(BUGWOOD_REQUEST_TIMEOUT_MS),
  });

  const finalHost = new URL(response.url).hostname.toLowerCase();
  if (finalHost !== 'api.bugwood.org') {
    throw new Error('Заборонене перенаправлення за межі api.bugwood.org.');
  }
  if (!response.ok) return null;

  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchBugwoodPhotoAsDataUrl(
  imgnum: string,
  size: BugwoodImageSize = '768x512'
): Promise<{ dataUrl: string; byteLength: number; imgnum: string; size: BugwoodImageSize }> {
  const cleanedNum = imgnum.trim();
  if (!isValidBugwoodImageNumber(cleanedNum)) {
    throw new Error('Некоректний ідентифікатор зображення Bugwood.');
  }
  const safeSize: BugwoodImageSize = size === '384x256' ? '384x256' : '768x512';
  const url = `${BUGWOOD_CDN_BASE}/images/${safeSize}/${cleanedNum}.jpg`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': BUGWOOD_USER_AGENT,
      Accept: 'image/jpeg,image/png,image/webp,*/*;q=0.5',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(BUGWOOD_REQUEST_TIMEOUT_MS),
  });

  const finalHost = new URL(response.url).hostname.toLowerCase();
  if (finalHost !== 'bugwoodcloud.org') {
    throw new Error('Заборонене перенаправлення фото за межі bugwoodcloud.org.');
  }
  if (!response.ok) {
    throw new Error(`Bugwood повернув статус ${response.status} при завантаженні фото.`);
  }

  const contentType = (response.headers.get('content-type') || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (contentType !== 'image/jpeg' && contentType !== 'image/png' && contentType !== 'image/webp') {
    throw new Error('Отримано некоректний формат зображення з Bugwood.');
  }

  const arrayBuf = await response.arrayBuffer();
  if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > BUGWOOD_MAX_PHOTO_BYTES) {
    throw new Error('Розмір зображення Bugwood перевищує допустимий ліміт.');
  }

  const base64 = Buffer.from(arrayBuf).toString('base64');
  return {
    dataUrl: `data:${contentType};base64,${base64}`,
    byteLength: arrayBuf.byteLength,
    imgnum: cleanedNum,
    size: safeSize,
  };
}

function mapRowsToPhotos(rows: RawBugwoodImageRow[], limit: number): BugwoodPhotoItem[] {
  const result: BugwoodPhotoItem[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const num = String(row.imgnum ?? '').trim();
    if (!isValidBugwoodImageNumber(num) || seen.has(num)) continue;
    seen.add(num);
    result.push({
      imgnum: num,
      scientificName: cleanText(row.scientificName, 140),
      commonName: cleanText(row.sub_name, 140),
      photographer: cleanText(row.photographer, 100),
      organization: cleanText(row.organization, 120),
      detailUrl: `https://www.ipmimages.org/browse/detail.cfm?imgnum=${num}`,
    });
    if (result.length >= limit) break;
  }
  return result;
}

async function queryImagesByParam(
  paramName: 'scientificName' | 'sub_name' | 'sub',
  value: string,
  rowsLimit: number
): Promise<{ total: number; rows: RawBugwoodImageRow[] }> {
  const qs = new URLSearchParams({
    [paramName]: value,
    rows: String(rowsLimit),
    fmt: 'json',
  });
  const data = await fetchBugwoodApiJson<{
    records?: number;
    total?: number;
    rows?: RawBugwoodImageRow[];
  }>(`/rest/api/image/?${qs.toString()}`);

  if (!data || !Array.isArray(data.rows)) {
    return { total: 0, rows: [] };
  }
  // Guard against Bugwood returning unfiltered entire catalog (300k+ records) if a param is ignored
  const total = Number(data.records ?? data.total ?? data.rows.length) || 0;
  if (total > 200_000) {
    return { total: 0, rows: [] };
  }
  return { total, rows: data.rows };
}

export async function searchBugwoodPhotos(params: {
  query?: string;
  latinName?: string;
  category?: EppoThreatCategory;
  limit?: number;
}): Promise<BugwoodSearchResult> {
  const rawQuery = (params.query || '').trim().slice(0, 140);
  const rawLatin = (params.latinName || '').trim().slice(0, 140);
  const limit = Math.max(1, Math.min(12, Number(params.limit) || 9));

  if (!rawQuery && !rawLatin) {
    throw new Error('Вкажіть назву або латинську назву для пошуку фото на Bugwood.');
  }

  const latinTerms = await resolveLatinCandidatesForQuery({
    query: rawQuery,
    latinName: rawLatin,
    category: params.category,
  });

  let matchedRows: RawBugwoodImageRow[] = [];
  let totalRecords = 0;
  let queryUsed = latinTerms[0] || rawLatin || rawQuery;

  // 1. Try Latin scientificName lookups (most accurate on Bugwood)
  for (const term of latinTerms.slice(0, 4)) {
    const res = await queryImagesByParam('scientificName', term, limit);
    if (res.rows.length > 0) {
      matchedRows = res.rows;
      totalRecords = res.total;
      queryUsed = term;
      break;
    }
  }

  // 2. If not found by exact scientificName, try subject lookup by commonname or direct sub_name
  if (matchedRows.length === 0) {
    const englishOrRaw = rawQuery && /[a-zA-Z]{3,}/.test(rawQuery) ? rawQuery : latinTerms[0] || '';
    if (englishOrRaw) {
      const bySubName = await queryImagesByParam('sub_name', englishOrRaw, limit);
      if (bySubName.rows.length > 0) {
        matchedRows = bySubName.rows;
        totalRecords = bySubName.total;
        queryUsed = englishOrRaw;
      } else {
        const subjQs = new URLSearchParams({
          commonname: englishOrRaw,
          rows: '5',
          fmt: 'json',
        });
        const subjData = await fetchBugwoodApiJson<{
          records?: number;
          rows?: RawBugwoodSubjectRow[];
        }>(`/rest/api/subject/?${subjQs.toString()}`);
        const firstSubId =
          subjData &&
          Number(subjData.records || 0) < 100_000 &&
          Array.isArray(subjData.rows) &&
          typeof subjData.rows[0]?.id === 'number'
            ? subjData.rows[0].id
            : null;
        if (firstSubId !== null) {
          const bySub = await queryImagesByParam('sub', String(firstSubId), limit);
          if (bySub.rows.length > 0) {
            matchedRows = bySub.rows;
            totalRecords = bySub.total;
            queryUsed = subjData?.rows?.[0]?.scientificname || englishOrRaw;
          }
        }
      }
    }
  }

  const photos = mapRowsToPhotos(matchedRows, limit);

  // Fetch compact 384x256 thumbnails in parallel for instant CORS-free preview inside the admin modal
  const withThumbs = await Promise.all(
    photos.map(async (photo) => {
      try {
        const fetched = await fetchBugwoodPhotoAsDataUrl(photo.imgnum, '384x256');
        return { ...photo, thumbDataUrl: fetched.dataUrl };
      } catch {
        return photo;
      }
    })
  );

  return {
    queryUsed,
    totalRecords,
    photos: withThumbs,
  };
}
