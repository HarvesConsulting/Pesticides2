import {
  AnalogCandidate,
  CropData,
  CropType,
  CustomProductEntry,
  CustomProductType,
  FindAnalogsResponse,
  Fungicide,
  Herbicide,
  Insecticide,
  Product,
} from '../types';
import { getFungicideFracInfos, getInsecticideIracInfos } from './resistanceService';
import { SaveCustomProductInput } from './productDbService';
import { cropData } from '../data/cropData';

export function isSafeHttpUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'lnzweb.com' ||
      host.endsWith('.lnzweb.com') ||
      host === 'lnzweb.ua' ||
      host.endsWith('.lnzweb.ua') ||
      host.endsWith('.ru') ||
      host.endsWith('.by') ||
      host.endsWith('.su')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function splitClientAiTokens(rawAi: string): string[] {
  if (!rawAi) return [];
  const cleaned = rawAi
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /(?:,?\s*)\d+(?:[.,]\d+)?\s*(?:г\/л|г\/кг|мг\/кг|мг\/л|мл\/л|%|g\/l|g\/kg|mg\/kg|г|кг)(?=$|\s|,|;|\+|\))/gi,
      ' '
    );
  return cleaned
    .split(/\+|,|;/)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length >= 3 && !/^\d+(?:[.,]\d+)?$/.test(p));
}

function normalizeTokenCompare(token: string): string {
  return token
    .toLowerCase()
    .replace(/[іїыи]/g, 'и')
    .replace(/[єеэ]/g, 'е')
    .replace(/-[мm]$/i, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-zа-я0-9]/g, '');
}

function normalizeNameForDedupe(name: string): string {
  return name
    .toLowerCase()
    .replace(/[®™©«»"'`]/g, '')
    .replace(/,?\s*(?:КС|КЕ|ВГ|ВДГ|ЗП|ВП|РК|ВРК|МКС|МД|СЕ|ЕВ|ДК|ТК|РП|Г|SC|EC|WG|WDG|WP|SP|SL|CS|OD|SE|FS)\b/gi, '')
    .replace(/[^a-zа-яіїєґ0-9]/gi, '')
    .trim();
}

export function isProductInCropCatalog(
  productName: string,
  productType: CustomProductType,
  cropType: CropType,
  effectiveCropData?: Record<CropType, CropData>
): boolean {
  const sourceMap = effectiveCropData || cropData;
  const cData = sourceMap[cropType];
  if (!cData) return false;

  const targetNorm = normalizeNameForDedupe(productName);
  const targetLower = productName.trim().toLowerCase();
  if (!targetNorm && !targetLower) return false;

  const list =
    productType === 'fungicide'
      ? cData.fungicides
      : productType === 'insecticide'
        ? cData.insecticides
        : cData.herbicides;

  return (list || []).some((item) => {
    const itemLower = item.productName.trim().toLowerCase();
    const itemNorm = normalizeNameForDedupe(item.productName);
    return itemLower === targetLower || (Boolean(targetNorm) && itemNorm === targetNorm);
  });
}

export async function findProductAnalogsOnline(params: {
  productName: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  productType: 'fungicide' | 'insecticide' | 'herbicide';
  cropType?: CropType;
  catalogProductNames?: string[];
}): Promise<FindAnalogsResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const response = await fetch('/api/products/find-analogs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') || '';
    const data = contentType.includes('application/json')
      ? await response.json().catch(() => ({}))
      : {};
    if (!response.ok || !contentType.includes('application/json')) {
      const serverMsg =
        data && typeof data.error === 'string' && data.error.trim()
          ? data.error.trim()
          : '';
      throw new Error(
        serverMsg ||
          (response.status
            ? `Не вдалося виконати пошук аналогів в інтернеті (HTTP ${response.status}).`
            : 'Не вдалося виконати пошук аналогів в інтернеті.')
      );
    }
    return data as FindAnalogsResponse;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Перевищено час очікування відповіді від реєстрів та інтернет-магазинів.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function findLocalCatalogAnalogs(
  targetProduct: Product,
  queryActiveIngredient: string,
  cropType: CropType,
  effectiveCropData?: Record<CropType, CropData>
): AnalogCandidate[] {
  const sourceMap = effectiveCropData || cropData;
  const queryTokens = splitClientAiTokens(queryActiveIngredient || targetProduct.activeIngredient);
  const normQueryTokens = queryTokens.map(normalizeTokenCompare).filter(Boolean);
  if (normQueryTokens.length === 0) return [];

  const targetNormName = normalizeNameForDedupe(targetProduct.productName);
  const byName = new Map<string, AnalogCandidate>();

  const scanCrop = (crop: CropType, isCurrentCrop: boolean) => {
    const cData = sourceMap[crop];
    if (!cData) return;

    const entries: Array<{
      item: Fungicide | Insecticide | Herbicide;
      type: 'fungicide' | 'insecticide' | 'herbicide';
      rate?: string;
    }> = [
      ...(cData.fungicides || []).map((item) => ({
        item,
        type: 'fungicide' as const,
        rate: item.rateField || item.rateHome,
      })),
      ...(cData.insecticides || []).map((item) => ({
        item,
        type: 'insecticide' as const,
        rate: item.rateField || item.rateHome,
      })),
      ...(cData.herbicides || []).map((item) => ({
        item,
        type: 'herbicide' as const,
        rate: item.applicationInfo,
      })),
    ];

    for (const { item, type, rate } of entries) {
      if (type !== targetProduct.type) continue;
      const key = normalizeNameForDedupe(item.productName);
      if (!key || key === targetNormName) continue;

      const itemTokens = splitClientAiTokens(item.activeIngredient).map(normalizeTokenCompare);
      const matchedTokens = queryTokens.filter((_, idx) => {
        const qt = normQueryTokens[idx];
        return qt && itemTokens.some((it) => it.includes(qt) || qt.includes(it));
      });
      if (matchedTokens.length === 0) continue;

      const matchLevel: 'exact' | 'partial' =
        matchedTokens.length >= normQueryTokens.length && itemTokens.length <= normQueryTokens.length
          ? 'exact'
          : 'partial';

      const existing = byName.get(key);
      if (!existing) {
        byName.set(key, {
          productName: item.productName,
          activeIngredient: item.activeIngredient,
          manufacturer: item.manufacturer || '',
          formulation: item.formulation || '',
          productType: type,
          matchLevel,
          matchedTokens,
          rateForCrop: isCurrentCrop ? rate : undefined,
          registeredCrops: [crop],
          sourceId: 'local_catalog',
          sourceName: 'Каталог додатку',
          sourceUrl: '',
          inLocalCatalog: true,
        });
      } else {
        if (!existing.registeredCrops.includes(crop)) {
          existing.registeredCrops.push(crop);
        }
        if (isCurrentCrop && rate) {
          existing.rateForCrop = rate;
        }
      }
    }
  };

  // Prioritize current crop first, then scan other crops
  scanCrop(cropType, true);
  (Object.keys(sourceMap) as CropType[]).forEach((c) => {
    if (c !== cropType) scanCrop(c, false);
  });

  return Array.from(byName.values());
}

export function mergeLocalAndOnlineAnalogs(
  onlineAnalogs: AnalogCandidate[],
  localAnalogs: AnalogCandidate[],
  cropType: CropType
): AnalogCandidate[] {
  const merged = new Map<string, AnalogCandidate>();

  for (const a of onlineAnalogs) {
    const key = normalizeNameForDedupe(a.productName);
    if (!key) continue;
    merged.set(key, a);
  }

  for (const local of localAnalogs) {
    const key = normalizeNameForDedupe(local.productName);
    if (!key) continue;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, local);
    } else {
      merged.set(key, {
        ...existing,
        inLocalCatalog: true,
        manufacturer: existing.manufacturer || local.manufacturer,
        formulation: existing.formulation || local.formulation,
        rateForCrop: existing.rateForCrop || local.rateForCrop,
        registeredCrops: Array.from(
          new Set([...existing.registeredCrops, ...local.registeredCrops])
        ),
      });
    }
  }

  return Array.from(merged.values()).sort((a, b) => {
    if (a.matchLevel !== b.matchLevel) return a.matchLevel === 'exact' ? -1 : 1;
    const aHasCrop = a.registeredCrops.includes(cropType) ? 1 : 0;
    const bHasCrop = b.registeredCrops.includes(cropType) ? 1 : 0;
    if (aHasCrop !== bHasCrop) return bHasCrop - aHasCrop;
    if (a.inLocalCatalog !== b.inLocalCatalog) return a.inLocalCatalog ? -1 : 1;
    const aScore = (a.priceHint ? 2 : 0) + (a.rateForCrop ? 2 : 0) + (a.manufacturer ? 1 : 0);
    const bScore = (b.priceHint ? 2 : 0) + (b.rateForCrop ? 2 : 0) + (b.manufacturer ? 1 : 0);
    if (aScore !== bScore) return bScore - aScore;
    return a.productName.localeCompare(b.productName, 'uk');
  });
}

export function buildProductFromAnalog(
  analog: AnalogCandidate,
  originalProduct: Product,
  availableCatalogProducts: Product[]
): Product {
  const analogKey = normalizeNameForDedupe(analog.productName);
  const catalogMatch = availableCatalogProducts.find(
    (p) => normalizeNameForDedupe(p.productName) === analogKey && p.type === originalProduct.type
  );
  if (catalogMatch) {
    return { ...catalogMatch };
  }

  const sameAi = analog.matchLevel === 'exact';
  const fallbackRateField =
    analog.rateForCrop ||
    (sameAi ? originalProduct.rateField : undefined) ||
    originalProduct.rateField ||
    '';
  const fallbackRateHome =
    (sameAi ? originalProduct.rateHome : undefined) ||
    analog.rateForCrop ||
    originalProduct.rateHome ||
    '';

  if (originalProduct.type === 'fungicide') {
    const inferredFrac = getFungicideFracInfos(analog.activeIngredient)
      .map((f) => f.code)
      .join('+');
    return {
      type: 'fungicide',
      productName: analog.productName,
      manufacturer: analog.manufacturer || undefined,
      formulation: analog.formulation || undefined,
      activeIngredient: analog.activeIngredient || originalProduct.activeIngredient,
      activeIngredientEN: sameAi ? originalProduct.activeIngredientEN : undefined,
      fracCode: inferredFrac || (sameAi ? originalProduct.fracCode : undefined),
      category: originalProduct.category || 2,
      applicationType: originalProduct.applicationType || 'foliar',
      rateField: fallbackRateField,
      rateHome: fallbackRateHome,
      controls: { ...originalProduct.controls },
    };
  }

  if (originalProduct.type === 'insecticide') {
    const inferredIrac = getInsecticideIracInfos(analog.activeIngredient)
      .map((i) => i.code)
      .join('+');
    return {
      type: 'insecticide',
      productName: analog.productName,
      manufacturer: analog.manufacturer || undefined,
      formulation: analog.formulation || undefined,
      activeIngredient: analog.activeIngredient || originalProduct.activeIngredient,
      activeIngredientEN: sameAi ? originalProduct.activeIngredientEN : undefined,
      iracCode: inferredIrac || (sameAi ? originalProduct.iracCode : undefined),
      applicationType: originalProduct.applicationType || 'foliar',
      systemicType: originalProduct.systemicType || 'системно-контактний',
      preCare: Boolean(originalProduct.preCare && sameAi),
      rateField: fallbackRateField,
      rateHome: fallbackRateHome,
      controls: { ...originalProduct.controls },
    };
  }

  return {
    type: 'herbicide',
    productName: analog.productName,
    manufacturer: analog.manufacturer || undefined,
    formulation: analog.formulation || undefined,
    activeIngredient: analog.activeIngredient || originalProduct.activeIngredient,
    activeIngredientEN: sameAi ? originalProduct.activeIngredientEN : undefined,
    applicationTime: originalProduct.applicationTime || 'після',
    registrationUA: '+',
    description: analog.activeIngredient || originalProduct.description,
    applicationInfo: fallbackRateField || originalProduct.applicationInfo,
    spectrum: originalProduct.spectrum || {
      sensitive: [],
      moderatelySensitive: [],
      resistant: [],
    },
    rateField: fallbackRateField,
    rateHome: fallbackRateHome,
    controls: originalProduct.controls
      ? { ...originalProduct.controls }
      : { bacteriosis: false, phytophthora: false, rots: false, rootRots: false },
  };
}

export function analogToSaveCustomProductInput(
  analog: AnalogCandidate,
  originalProduct: Product,
  cropType: CropType,
  options?: {
    onlyCurrentCrop?: boolean;
    existingCustomEntry?: CustomProductEntry;
  }
): SaveCustomProductInput {
  const sameAi = analog.matchLevel === 'exact';
  const existing = options?.existingCustomEntry;
  const extraCrops = options?.onlyCurrentCrop
    ? []
    : analog.registeredCrops.filter((c): c is CropType =>
        (Object.values(CropType) as string[]).includes(c)
      );

  const crops = Array.from(
    new Set([...(existing?.crops || []), cropType, ...extraCrops])
  );

  const resistanceCode =
    existing?.resistanceCode ||
    (originalProduct.type === 'fungicide'
      ? getFungicideFracInfos(analog.activeIngredient)
          .map((f) => f.code)
          .join('+') || (sameAi ? originalProduct.fracCode : undefined)
      : originalProduct.type === 'insecticide'
        ? getInsecticideIracInfos(analog.activeIngredient)
            .map((i) => i.code)
            .join('+') || (sameAi ? originalProduct.iracCode : undefined)
        : undefined);

  return {
    id: existing?.id,
    productName: existing?.productName || analog.productName,
    productType: existing?.productType || analog.productType || originalProduct.type,
    manufacturer: existing?.manufacturer || analog.manufacturer || undefined,
    formulation: existing?.formulation || analog.formulation || undefined,
    activeIngredient:
      existing?.activeIngredient || analog.activeIngredient || originalProduct.activeIngredient,
    activeIngredientEN:
      existing?.activeIngredientEN || (sameAi ? originalProduct.activeIngredientEN : undefined),
    resistanceCode,
    category:
      existing?.category ??
      (originalProduct.type === 'fungicide' ? originalProduct.category : undefined),
    applicationType:
      existing?.applicationType ||
      (originalProduct.type !== 'herbicide' ? originalProduct.applicationType : undefined),
    systemicType:
      existing?.systemicType ||
      (originalProduct.type === 'insecticide' ? originalProduct.systemicType : undefined),
    preCare:
      existing?.preCare !== undefined
        ? existing.preCare
        : originalProduct.type === 'insecticide'
          ? Boolean(originalProduct.preCare && sameAi)
          : false,
    rateField: existing?.rateField || analog.rateForCrop || originalProduct.rateField || '',
    rateHome: existing?.rateHome || originalProduct.rateHome || '',
    controls: existing?.controls || (originalProduct.controls ? { ...originalProduct.controls } : undefined),
    applicationTime:
      existing?.applicationTime ||
      (originalProduct.type === 'herbicide' ? originalProduct.applicationTime : undefined),
    applicationInfo:
      existing?.applicationInfo ||
      (originalProduct.type === 'herbicide'
        ? analog.rateForCrop || originalProduct.applicationInfo
        : undefined),
    crops,
    sourceType: existing?.sourceType || 'parsed',
    sourceName: existing?.sourceName || analog.sourceName,
    sourceUrl:
      existing?.sourceUrl || (isSafeHttpUrl(analog.sourceUrl) ? analog.sourceUrl : undefined),
  };
}
