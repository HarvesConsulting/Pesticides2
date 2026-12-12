import { CropType, Plan, Product } from '../types';
import { formatDateISO, getCumulativeTreatmentDate, parseLocalDate } from './weeklyScheduleService';

function addDays(base: Date, days: number): Date {
  const result = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

const CUSTOM_PHI_STORAGE_KEY = 'agro_custom_phi_overrides_v1';

/**
 * Built-in Pre-Harvest Interval (PHI / Строк очікування до збирання врожаю, днів)
 * based on Ukrainian State Registry & manufacturer guidelines for vegetable crops.
 */
const PRODUCT_NAME_PHI_DAYS: Record<string, number> = {
  // Fungicides
  'ридоміл голд': 14,
  'ридоміл голд р': 14,
  'ревус топ': 14,
  'ревус': 14,
  'квадріс': 5,
  'квадріс топ': 14,
  'світч': 7,
  'сігнум': 7,
  'скор': 14,
  'топаз': 14,
  'луна експірієнс': 14,
  'луна сенсейшн': 14,
  'інфініто': 7,
  'превікур енерджі': 1,
  'консенто': 14,
  'курзат': 5,
  'курзат р': 5,
  'курзат м': 14,
  'зорвек інкантія': 10,
  'зорвек енігма': 10,
  'міравіс': 7,
  'міравіс нео': 14,
  'міравіс прайм': 7,
  'антракол': 14,
  'акробат': 20,
  'акробат мц': 20,
  'кабріо топ': 14,
  'кабріо дуо': 7,
  'орвего': 7,
  'чемпіон': 14,
  'косайд': 14,
  'купроксат': 15,
  'медян екстра': 14,
  'гарна': 14,
  'танос': 14,
  'стробі': 10,
  'тіовіт джет': 1,
  'магнікур фіно': 7,
  'магнікур енерджі': 1,
  'магнікур нео': 14,
  'магнікур сенсейшн': 14,
  'ширлан': 14,
  'фрідом': 14,
  'амістар голд': 14,
  'амістар екстра': 14,
  'кустодія': 14,
  'бампер супер': 20,
  'фолікур': 14,
  'флінт стар': 14,
  'зато': 14,
  'хорус': 7,
  'телдор': 7,
  'магнікур гард': 7,
  'фітоспорин': 0,
  'триходермін': 0,
  'серенада': 0,
  'фітоцид': 0,
  'гаупсин': 1,

  // Insecticides
  'кораген': 14,
  'ампліго': 20,
  'проклейм': 7,
  'актара': 14,
  'моспілан': 14,
  'мовенто': 14,
  'вертімек': 7,
  'енжіо': 14,
  'карате зеон': 20,
  'ексірель': 7,
  'верімарк': 14,
  'воліам флексі': 14,
  'конфідор': 20,
  'конфідор максі': 20,
  'каліпсо': 14,
  'децис': 20,
  'децис ф-люкс': 20,
  'децис профі': 20,
  'фастак': 20,
  'беневія': 7,
  'теппекі': 14,
  'люфокс': 20,
  'матч': 14,
  'номульт': 14,
  'спінтор': 3,
  'радіант': 3,
  'сіванто прайм': 7,
  'оберон рапід': 7,
  'енвідор': 14,
  'санмайт': 20,
  'ніссоран': 20,
  'масай': 14,
  'актеллік': 20,
  'бі-58': 30,
  'пірінекс': 30,
  'нурел д': 30,
  'антіхрущ': 30,
  'форс': 30,
  'актофіт': 2,
  'бітоксибацилін': 5,
  'лепідоцид': 5,

  // Herbicides (mostly early season, long PHI)
  'зенкор': 40,
  'зенкор ліквід': 40,
  'тітус': 40,
  'стомп': 40,
  'стомп аква': 40,
  'дуал голд': 45,
  'гезагард': 45,
  'фюзілад форте': 30,
  'тарґа макс': 30,
  'тарга супер': 30,
  'пантера': 30,
  'центуріон': 30,
  'гоал': 45,
  'лентагран': 30,
  'комманд': 45,
  'бутізан': 45,
};

/**
 * Active ingredient fallback PHI (days) when product name is a custom/analog brand.
 */
const ACTIVE_INGREDIENT_PHI_DAYS: Array<{ keyword: string; days: number }> = [
  { keyword: 'азоксистробін', days: 5 },
  { keyword: 'azoxystrobin', days: 5 },
  { keyword: 'пропамокарб', days: 1 },
  { keyword: 'propamocarb', days: 1 },
  { keyword: 'флуопіколід', days: 7 },
  { keyword: 'fluopicolide', days: 7 },
  { keyword: 'мандипропамід', days: 14 },
  { keyword: 'mandipropamid', days: 14 },
  { keyword: 'дифеноконазол', days: 14 },
  { keyword: 'difenoconazole', days: 14 },
  { keyword: 'металаксил', days: 14 },
  { keyword: 'metalaxyl', days: 14 },
  { keyword: 'манкоцеб', days: 14 },
  { keyword: 'mancozeb', days: 14 },
  { keyword: 'ципродиніл', days: 7 },
  { keyword: 'cyprodinil', days: 7 },
  { keyword: 'флудиоксоніл', days: 7 },
  { keyword: 'fludioxonil', days: 7 },
  { keyword: 'боскалід', days: 7 },
  { keyword: 'boscalid', days: 7 },
  { keyword: 'піраклостробін', days: 7 },
  { keyword: 'pyraclostrobin', days: 7 },
  { keyword: 'флуопірам', days: 14 },
  { keyword: 'fluopyram', days: 14 },
  { keyword: 'тебуконазол', days: 14 },
  { keyword: 'tebuconazole', days: 14 },
  { keyword: 'цимоксаніл', days: 5 },
  { keyword: 'cymoxanil', days: 5 },
  { keyword: 'диметоморф', days: 20 },
  { keyword: 'dimethomorph', days: 20 },
  { keyword: 'гідроксид міді', days: 14 },
  { keyword: 'copper hydroxide', days: 14 },
  { keyword: 'хлорокис міді', days: 14 },
  { keyword: 'сульфат міді', days: 15 },
  { keyword: 'сірка', days: 1 },
  { keyword: 'sulfur', days: 1 },
  { keyword: 'хлорантраніліпрол', days: 14 },
  { keyword: 'chlorantraniliprole', days: 14 },
  { keyword: 'ціантраніліпрол', days: 7 },
  { keyword: 'cyantraniliprole', days: 7 },
  { keyword: 'емамектин', days: 7 },
  { keyword: 'emamectin', days: 7 },
  { keyword: 'тіаметоксам', days: 14 },
  { keyword: 'thiamethoxam', days: 14 },
  { keyword: 'ацетаміприд', days: 14 },
  { keyword: 'acetamiprid', days: 14 },
  { keyword: 'імідаклоприд', days: 20 },
  { keyword: 'imidacloprid', days: 20 },
  { keyword: 'тіаклоприд', days: 14 },
  { keyword: 'thiacloprid', days: 14 },
  { keyword: 'спіротетрамат', days: 14 },
  { keyword: 'spirotetramat', days: 14 },
  { keyword: 'абамектин', days: 7 },
  { keyword: 'abamectin', days: 7 },
  { keyword: 'лямбда-цигалотрин', days: 20 },
  { keyword: 'lambda-cyhalothrin', days: 20 },
  { keyword: 'дельтаметрин', days: 20 },
  { keyword: 'deltamethrin', days: 20 },
  { keyword: 'альфа-циперметрин', days: 20 },
  { keyword: 'alpha-cypermethrin', days: 20 },
  { keyword: 'спіносад', days: 3 },
  { keyword: 'spinosad', days: 3 },
  { keyword: 'спінеторам', days: 3 },
  { keyword: 'spinetoram', days: 3 },
  { keyword: 'флонікамід', days: 14 },
  { keyword: 'flonicamid', days: 14 },
  { keyword: 'флупірадифурон', days: 7 },
  { keyword: 'flupyradifurone', days: 7 },
  { keyword: 'піриміфос-метил', days: 20 },
  { keyword: 'диметоат', days: 30 },
  { keyword: 'хлорпірифос', days: 30 },
];

export interface PhiResolution {
  days: number | null;
  source: 'custom' | 'catalog' | 'active_ingredient' | 'unknown';
}

export interface PhiCheckIssue {
  treatmentIndex: number;
  treatmentNumber: number;
  treatmentDay: number | null;
  treatmentDateISO: string | null;
  productName: string;
  phiDays: number;
  phiSource: PhiResolution['source'];
  daysUntilHarvest: number;
  shortfallDays: number; // > 0 means violation; <= 0 means margin
  severity: 'violation' | 'warning';
}

export interface PlanPhiComplianceReport {
  harvestDay: number;
  harvestDateISO: string | null;
  violations: PhiCheckIssue[];
  warnings: PhiCheckIssue[];
  checkedProductsCount: number;
  unknownPhiProducts: string[];
  allProductPhis: Array<{
    productName: string;
    phiDays: number | null;
    source: PhiResolution['source'];
  }>;
}

function normalizePhiKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[®™©"'«»]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadCustomPhiOverrides(): Record<string, number> {
  try {
    const raw = localStorage.getItem(CUSTOM_PHI_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: Record<string, number> = {};
    Object.entries(parsed || {}).forEach(([k, v]) => {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 120) {
        result[k] = Math.round(v);
      }
    });
    return result;
  } catch {
    return {};
  }
}

export function saveCustomPhiOverride(productName: string, days: number | null): Record<string, number> {
  const key = normalizePhiKey(productName);
  const current = loadCustomPhiOverrides();
  if (days === null || !Number.isFinite(days) || days < 0) {
    delete current[key];
  } else {
    current[key] = Math.min(120, Math.max(0, Math.round(days)));
  }
  try {
    localStorage.setItem(CUSTOM_PHI_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
  return current;
}

export function getProductPhiDays(
  product: Product,
  customOverrides?: Record<string, number>
): PhiResolution {
  const key = normalizePhiKey(product.productName);
  const overrides = customOverrides || loadCustomPhiOverrides();

  if (key && typeof overrides[key] === 'number') {
    return { days: overrides[key], source: 'custom' };
  }

  // Bio fungicides default to 0 days unless explicitly overridden
  if (product.type === 'fungicide' && product.category === 3) {
    return { days: 0, source: 'catalog' };
  }

  if (key && typeof PRODUCT_NAME_PHI_DAYS[key] === 'number') {
    return { days: PRODUCT_NAME_PHI_DAYS[key], source: 'catalog' };
  }

  // Partial prefix match for brand variants (e.g., "Ридоміл Голд МЦ 68 WG")
  for (const [catalogKey, days] of Object.entries(PRODUCT_NAME_PHI_DAYS)) {
    if (key.startsWith(catalogKey) || (catalogKey.length >= 6 && key.includes(catalogKey))) {
      return { days, source: 'catalog' };
    }
  }

  // Active ingredient keyword fallback (pick the longest PHI among multi-AI mixtures for safety)
  const aiCombined = `${product.activeIngredient || ''} ${product.activeIngredientEN || ''}`.toLowerCase();
  let maxAiPhi: number | null = null;
  for (const entry of ACTIVE_INGREDIENT_PHI_DAYS) {
    if (aiCombined.includes(entry.keyword)) {
      if (maxAiPhi === null || entry.days > maxAiPhi) {
        maxAiPhi = entry.days;
      }
    }
  }
  if (maxAiPhi !== null) {
    return { days: maxAiPhi, source: 'active_ingredient' };
  }

  return { days: null, source: 'unknown' };
}

export function evaluatePlanPhiCompliance(params: {
  plan: Plan[];
  period?: number;
  sowingDate?: string;
  harvestDateOverride?: string;
  cropType?: CropType;
  customOverrides?: Record<string, number>;
}): PlanPhiComplianceReport {
  const {
    plan,
    period = 90,
    sowingDate,
    harvestDateOverride,
    cropType,
    customOverrides,
  } = params;

  const overrides = customOverrides || loadCustomPhiOverrides();
  const safePeriod = Number.isFinite(period) && period > 0 ? Math.round(period) : 90;
  const parsedSowing = parseLocalDate(sowingDate);
  const parsedHarvestOverride = parseLocalDate(harvestDateOverride);

  let harvestDate: Date | null = null;
  let harvestDay = safePeriod;

  if (parsedHarvestOverride) {
    harvestDate = parsedHarvestOverride;
    if (parsedSowing) {
      harvestDay = Math.max(
        1,
        Math.round((parsedHarvestOverride.getTime() - parsedSowing.getTime()) / (24 * 60 * 60 * 1000))
      );
    }
  } else if (parsedSowing) {
    harvestDate = addDays(parsedSowing, safePeriod);
  }

  const harvestDateISO = harvestDate ? formatDateISO(harvestDate) : null;

  const violations: PhiCheckIssue[] = [];
  const warnings: PhiCheckIssue[] = [];
  const unknownSet = new Set<string>();
  const seenProducts = new Map<string, { productName: string; phiDays: number | null; source: PhiResolution['source'] }>();
  let checkedProductsCount = 0;

  let cumulativeDay = 0;

  (plan || []).forEach((treatment, trIdx) => {
    const trNum = treatment.treatmentNumber;
    const isFoliarScheduled = trNum > 0;

    if (isFoliarScheduled) {
      cumulativeDay += treatment.interval || 0;
    }

    const trDate = parsedSowing
      ? getCumulativeTreatmentDate(sowingDate, plan, trIdx, cropType)
      : null;
    const trDateISO = trDate ? formatDateISO(trDate) : null;

    // Only check foliar treatments (and fertigation 0) against harvest PHI
    const checkAgainstHarvest = trNum >= 0;

    (treatment.products || []).forEach((product) => {
      const phi = getProductPhiDays(product, overrides);
      const pKey = normalizePhiKey(product.productName);
      if (!seenProducts.has(pKey)) {
        seenProducts.set(pKey, {
          productName: product.productName,
          phiDays: phi.days,
          source: phi.source,
        });
      }

      if (!checkAgainstHarvest) return;

      if (phi.days === null) {
        unknownSet.add(product.productName);
        return;
      }

      checkedProductsCount += 1;

      let daysUntilHarvest: number;
      if (harvestDate && trDate) {
        daysUntilHarvest = Math.round(
          (harvestDate.getTime() - trDate.getTime()) / (24 * 60 * 60 * 1000)
        );
      } else {
        daysUntilHarvest = harvestDay - (trNum === 0 ? 0 : cumulativeDay);
      }

      const shortfallDays = phi.days - daysUntilHarvest;
      if (shortfallDays > 0) {
        violations.push({
          treatmentIndex: trIdx,
          treatmentNumber: trNum,
          treatmentDay: isFoliarScheduled ? cumulativeDay : 0,
          treatmentDateISO: trDateISO,
          productName: product.productName,
          phiDays: phi.days,
          phiSource: phi.source,
          daysUntilHarvest,
          shortfallDays,
          severity: 'violation',
        });
      } else if (phi.days > 0 && daysUntilHarvest - phi.days <= 3) {
        warnings.push({
          treatmentIndex: trIdx,
          treatmentNumber: trNum,
          treatmentDay: isFoliarScheduled ? cumulativeDay : 0,
          treatmentDateISO: trDateISO,
          productName: product.productName,
          phiDays: phi.days,
          phiSource: phi.source,
          daysUntilHarvest,
          shortfallDays,
          severity: 'warning',
        });
      }
    });
  });

  return {
    harvestDay,
    harvestDateISO,
    violations,
    warnings,
    checkedProductsCount,
    unknownPhiProducts: Array.from(unknownSet),
    allProductPhis: Array.from(seenProducts.values()),
  };
}

/**
 * Evaluates PHI compliance for a single operational spray event against its plan's estimated harvest date.
 */
export function evaluateSingleEventPhi(params: {
  products: Product[];
  eventDateISO: string;
  sowingDate?: string;
  period?: number;
  harvestDateOverride?: string;
  treatmentNumber: number;
  customOverrides?: Record<string, number>;
}): Array<{ productName: string; phiDays: number; daysUntilHarvest: number; shortfallDays: number }> {
  const {
    products,
    eventDateISO,
    sowingDate,
    period,
    harvestDateOverride,
    treatmentNumber,
    customOverrides,
  } = params;
  if (treatmentNumber < 0) return [];
  const parsedEvent = parseLocalDate(eventDateISO);
  if (!parsedEvent) return [];

  const parsedHarvestOverride = parseLocalDate(harvestDateOverride);
  const parsedSowing = parseLocalDate(sowingDate);
  if (!parsedHarvestOverride && !parsedSowing) return [];

  const safePeriod = Number.isFinite(period) && (period || 0) > 0 ? Math.round(period!) : 90;
  const harvestDate = parsedHarvestOverride || addDays(parsedSowing!, safePeriod);
  const daysUntilHarvest = Math.round(
    (harvestDate.getTime() - parsedEvent.getTime()) / (24 * 60 * 60 * 1000)
  );

  const issues: Array<{
    productName: string;
    phiDays: number;
    daysUntilHarvest: number;
    shortfallDays: number;
  }> = [];

  (products || []).forEach((product) => {
    const phi = getProductPhiDays(product, customOverrides);
    if (phi.days === null || phi.days <= 0) return;
    const shortfallDays = phi.days - daysUntilHarvest;
    if (shortfallDays > 0) {
      issues.push({
        productName: product.productName,
        phiDays: phi.days,
        daysUntilHarvest,
        shortfallDays,
      });
    }
  });

  return issues;
}
