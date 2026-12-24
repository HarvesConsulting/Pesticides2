import { CropThreatCategory } from '../data/cropsReferenceData';
import { MAX_PHOTO_CAPTION_LENGTH } from './cropsReferenceDbService';

export interface EppoSearchCandidate {
  eppoCode: string;
  scientificName: string;
  matchedLabel: string;
  taxonType: string;
  isPreferred: boolean;
  eppoUrl: string;
}

export interface EppoPhotoItem {
  fullPath: string;
  thumbPath: string;
  caption: string;
  courtesy: string;
  dataUrl?: string;
}

export interface EppoTaxonProfile {
  eppoCode: string;
  eppoUrl: string;
  scientificName: string;
  authority?: string;
  commonNameEn?: string;
  taxonomySummary?: string;
  subTypeUk: string;
  subTypeEn: string;
  descriptionUk: string;
  descriptionEn: string;
  identificationUk: string[];
  identificationEn: string[];
  differentialTipUk: string;
  differentialTipEn: string;
  hosts: string[];
  hasDatasheet: boolean;
  photos: EppoPhotoItem[];
}

export interface EppoLookupResponse {
  queryUsed: string;
  candidates: EppoSearchCandidate[];
  profile: EppoTaxonProfile | null;
  fetchedAt?: string;
}

export interface BugwoodPhotoItem {
  imgnum: string;
  scientificName: string;
  commonName: string;
  photographer: string;
  organization: string;
  detailUrl: string;
  thumbDataUrl?: string;
}

export interface BugwoodSearchResponse {
  queryUsed: string;
  totalRecords: number;
  photos: BugwoodPhotoItem[];
  searchedAt?: string;
}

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

export interface GbifSearchResponse {
  queryUsed: string;
  taxonKey?: number;
  scientificName?: string;
  taxonUrl?: string;
  totalOccurrences: number;
  photos: GbifPhotoItem[];
  searchedAt?: string;
}

const SAFE_FIRESTORE_DATA_URL_MAX = 245_000;
const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,/;

async function postJson<T>(
  url: string,
  body: Record<string, unknown>,
  signal?: AbortSignal
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(
      'Не вдалося з’єднатися із сервером API. Перевірте інтернет-з’єднання та повторіть спробу.'
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const data = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    const serverError =
      data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error.trim()
        : '';
    if (serverError) {
      throw new Error(serverError);
    }
    if (response.status === 504 || response.status === 408) {
      throw new Error(
        'Час очікування відповіді від зовнішньої бази даних вичерпано. Повторіть спробу.'
      );
    }
    throw new Error(
      `Помилка з’єднання із зовнішньою базою даних (HTTP ${response.status}). Спробуйте ще раз.`
    );
  }

  if (!data || typeof data !== 'object') {
    throw new Error('Отримано некоректну відповідь від сервера API.');
  }

  return data as T;
}

export async function lookupEppoForThreatClient(
  params: {
    nameUk?: string;
    nameEn?: string;
    latinName?: string;
    category?: CropThreatCategory;
    maxPhotos?: number;
  },
  signal?: AbortSignal
): Promise<EppoLookupResponse> {
  return postJson<EppoLookupResponse>('/api/eppo/lookup', params, signal);
}

export async function fetchEppoTaxonClient(
  params: {
    eppoCode: string;
    preferredNameUk?: string;
    category?: CropThreatCategory;
    maxPhotos?: number;
  },
  signal?: AbortSignal
): Promise<{ profile: EppoTaxonProfile }> {
  return postJson<{ profile: EppoTaxonProfile }>('/api/eppo/taxon', params, signal);
}

export async function fetchEppoPhotoClient(
  photoPath: string,
  signal?: AbortSignal
): Promise<{ dataUrl: string; byteLength: number; usedPath: string }> {
  return postJson<{ dataUrl: string; byteLength: number; usedPath: string }>(
    '/api/eppo/photo',
    { photoPath },
    signal
  );
}

export async function searchBugwoodPhotosClient(
  params: {
    query?: string;
    latinName?: string;
    category?: CropThreatCategory;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<BugwoodSearchResponse> {
  return postJson<BugwoodSearchResponse>('/api/bugwood/search', params, signal);
}

export async function fetchBugwoodPhotoClient(
  imgnum: string,
  size: '384x256' | '768x512' = '768x512',
  signal?: AbortSignal
): Promise<{ dataUrl: string; byteLength: number; imgnum: string; size: string }> {
  return postJson<{ dataUrl: string; byteLength: number; imgnum: string; size: string }>(
    '/api/bugwood/photo',
    { imgnum, size },
    signal
  );
}

export async function searchGbifPhotosClient(
  params: {
    query?: string;
    latinName?: string;
    category?: CropThreatCategory;
    limit?: number;
  },
  signal?: AbortSignal
): Promise<GbifSearchResponse> {
  return postJson<GbifSearchResponse>('/api/gbif/search', params, signal);
}

export async function fetchGbifPhotoClient(
  occurrenceKey: string,
  mediaHash: string,
  size: '300x' | '600x' | '800x' = '800x',
  signal?: AbortSignal
): Promise<{ dataUrl: string; byteLength: number; occurrenceKey: string; mediaHash: string; size: string }> {
  return postJson<{
    dataUrl: string;
    byteLength: number;
    occurrenceKey: string;
    mediaHash: string;
    size: string;
  }>('/api/gbif/photo', { occurrenceKey, mediaHash, size }, signal);
}

export async function compressDataUrlForFirestore(dataUrl: string): Promise<string | null> {
  if (!VALID_IMAGE_DATA_URL_REGEX.test(dataUrl)) {
    return null;
  }
  if (dataUrl.length <= SAFE_FIRESTORE_DATA_URL_MAX) {
    return dataUrl;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDimensions = [900, 720, 560, 420];
        const qualities = [0.78, 0.65, 0.52, 0.42];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }

        for (let i = 0; i < maxDimensions.length; i++) {
          const maxDim = maxDimensions[i];
          const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          canvas.width = Math.max(1, Math.round((img.width || 1) * ratio));
          canvas.height = Math.max(1, Math.round((img.height || 1) * ratio));
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const encoded = canvas.toDataURL('image/jpeg', qualities[i]);
          if (encoded.length <= SAFE_FIRESTORE_DATA_URL_MAX) {
            resolve(encoded);
            return;
          }
        }
        resolve(null);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function formatEppoPhotoCaption(
  photo: EppoPhotoItem,
  fallbackScientificName: string
): string {
  const parts: string[] = [];
  if (photo.caption?.trim()) {
    parts.push(photo.caption.trim());
  } else if (fallbackScientificName) {
    parts.push(fallbackScientificName);
  }
  if (photo.courtesy?.trim()) {
    parts.push(`EPPO (${photo.courtesy.trim()})`);
  } else {
    parts.push('EPPO Global Database');
  }
  return parts.join(' — ').slice(0, MAX_PHOTO_CAPTION_LENGTH);
}

export function formatGbifPhotoCaption(photo: GbifPhotoItem): string {
  const parts: string[] = [];
  if (photo.scientificName) {
    parts.push(photo.scientificName);
  }
  const credit = [photo.creator, photo.publisher].filter(Boolean).join(', ');
  if (credit) {
    parts.push(`${credit} (GBIF)`);
  } else {
    parts.push('GBIF.org');
  }
  return parts.join(' — ').slice(0, MAX_PHOTO_CAPTION_LENGTH);
}

export function formatBugwoodPhotoCaption(photo: BugwoodPhotoItem): string {
  const subject = [photo.commonName, photo.scientificName].filter(Boolean).join(' / ');
  const credit = [photo.photographer, photo.organization].filter(Boolean).join(', ');
  const parts = [subject || `Bugwood #${photo.imgnum}`];
  if (credit) {
    parts.push(`${credit} (Bugwood.org)`);
  } else {
    parts.push('Bugwood.org');
  }
  return parts.join(' — ').slice(0, MAX_PHOTO_CAPTION_LENGTH);
}
