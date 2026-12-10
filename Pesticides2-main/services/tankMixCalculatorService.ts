import { PlotType, Product, TankMixCompatibilityDatabase } from '../types';
import { getNumericAmountForArea, localizeRate } from './calculationService';
import { getProductFormulation } from './compatibilityService';
import { Language } from '../contexts/LanguageContext';

export interface SprayerSettings {
  tankVolumeL: number;
  waterRateLPerUnit: number; // L/ha for field, L/are (сотка) for home
}

export interface MixingOrderStepInfo {
  orderRank: number;
  groupCode: string;
  groupLabelUk: string;
  groupLabelEn: string;
  tipUk: string;
  tipEn: string;
}

export interface TankMixProductCalculation {
  product: Product;
  formulation: string;
  mixingOrder: MixingOrderStepInfo;
  rate: string;
  totalAmountText: string;
  perFullTankText: string;
  perRemainderTankText: string;
  hasNumericAmount: boolean;
}

export interface TankMixCalculationResult {
  area: number;
  areaUnit: 'га' | 'соток';
  plotType: PlotType;
  tankVolumeL: number;
  waterRateLPerUnit: number;
  totalWaterL: number;
  exactTanks: number;
  fullTanksCount: number;
  areaPerFullTank: number;
  remainderTankWaterL: number;
  remainderTankArea: number;
  items: TankMixProductCalculation[];
}

const SPRAYER_SETTINGS_STORAGE_KEY = 'agro_sprayer_settings_v1';

const DEFAULT_SPRAYER_SETTINGS: Record<PlotType, SprayerSettings> = {
  field: {
    tankVolumeL: 2000,
    waterRateLPerUnit: 300,
  },
  home: {
    tankVolumeL: 10,
    waterRateLPerUnit: 5,
  },
};

export function loadSprayerSettings(plotType: PlotType): SprayerSettings {
  try {
    const raw = localStorage.getItem(SPRAYER_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SPRAYER_SETTINGS[plotType] };
    const parsed = JSON.parse(raw) as Partial<Record<PlotType, Partial<SprayerSettings>>>;
    const saved = parsed?.[plotType];
    const fallback = DEFAULT_SPRAYER_SETTINGS[plotType];
    const tankVolumeL =
      typeof saved?.tankVolumeL === 'number' &&
      Number.isFinite(saved.tankVolumeL) &&
      saved.tankVolumeL > 0
        ? saved.tankVolumeL
        : fallback.tankVolumeL;
    const waterRateLPerUnit =
      typeof saved?.waterRateLPerUnit === 'number' &&
      Number.isFinite(saved.waterRateLPerUnit) &&
      saved.waterRateLPerUnit > 0
        ? saved.waterRateLPerUnit
        : fallback.waterRateLPerUnit;
    return { tankVolumeL, waterRateLPerUnit };
  } catch {
    return { ...DEFAULT_SPRAYER_SETTINGS[plotType] };
  }
}

export function saveSprayerSettings(plotType: PlotType, settings: SprayerSettings): void {
  try {
    const raw = localStorage.getItem(SPRAYER_SETTINGS_STORAGE_KEY);
    const parsed = raw
      ? (JSON.parse(raw) as Partial<Record<PlotType, SprayerSettings>>)
      : {};
    parsed[plotType] = {
      tankVolumeL: settings.tankVolumeL,
      waterRateLPerUnit: settings.waterRateLPerUnit,
    };
    localStorage.setItem(SPRAYER_SETTINGS_STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }
}

/**
 * Standard WALES tank-mixing sequence for agricultural sprayers:
 * 1. Dry water-dispersible / wettable powders & granules (ВГ, ВРГ, ЗП, СП, WDG, WP, SG)
 * 2. Aqueous suspension concentrates & suspo-emulsions (КС, СК, ФЛО, СЕ, МКС, SC, SE, CS)
 * 3. Emulsions & oil dispersions (ЗЕ, ЕВ, МЕ, КЕ, ОД, EW, ME, EC, OD)
 * 4. Soluble liquids / aqueous solutions (РК, ВР, ВРК, ВС, SL)
 * 5. Biologicals / Adjuvants / Surfactants / Foliar fertilizers (ПАР, БІО)
 */
export function getFormulationMixingOrder(
  formulation: string,
  product?: Product
): MixingOrderStepInfo {
  const norm = (formulation || '').trim().toUpperCase();
  const nameLower = (product?.productName || '').toLowerCase();
  const isBio =
    product?.type === 'fungicide' && product.category === 3;
  const isAdjuvant =
    norm.includes('ПАР') ||
    nameLower.includes('віволт') ||
    nameLower.includes('тренд') ||
    nameLower.includes('прилипач') ||
    nameLower.includes('ад’ювант') ||
    nameLower.includes("ад'ювант") ||
    nameLower.includes('сільвет');

  if (isAdjuvant) {
    return {
      orderRank: 5,
      groupCode: 'ПАР',
      groupLabelUk: 'ПАР / прилипач (останнім)',
      groupLabelEn: 'Surfactant / Adjuvant (last)',
      tipUk: 'Додавати останнім при зменшеній мішалці, щоб уникнути піноутворення.',
      tipEn: 'Add last with reduced agitation to prevent excessive foaming.',
    };
  }

  if (isBio) {
    return {
      orderRank: 5,
      groupCode: 'БІО',
      groupLabelUk: 'Біопрепарат (останнім)',
      groupLabelEn: 'Biological (last)',
      tipUk: 'Вносити в кінці при температурі води 15–22°C після повного розчинення інших компонентів.',
      tipEn: 'Add last once other components are fully dispersed.',
    };
  }

  // 1. Granules & Wettable Powders
  if (
    /^(ВГ|ВРГ|ЗП|СП|ВГР|WDG|WG|WP|SG|SP|DF)\b/.test(norm) ||
    norm.includes('ВГ') ||
    norm.includes('ЗП') ||
    norm.includes('ВРГ') ||
    norm.includes('WDG') ||
    norm.includes('WP')
  ) {
    return {
      orderRank: 1,
      groupCode: norm || 'ВГ/ЗП',
      groupLabelUk: 'Гранули / порошки (1-ми)',
      groupLabelEn: 'Granules / Wettable powders (1st)',
      tipUk: 'Засипати першими у бак, заповнений водою на 1/2, при увімкненій мішалці.',
      tipEn: 'Add first into a half-filled tank with agitator running until fully dispersed.',
    };
  }

  // 2. Suspension Concentrates & Suspo-emulsions & Microcapsules
  if (
    /^(КС|СК|ФЛО|СЕ|МКС|ЗК|SC|SE|CS|FS|FLO)\b/.test(norm) ||
    norm.includes('КС') ||
    norm.includes('СЕ') ||
    norm.includes('МКС') ||
    norm.includes('СК') ||
    norm.includes('SC')
  ) {
    return {
      orderRank: 2,
      groupCode: norm || 'КС',
      groupLabelUk: 'Суспензії (2-ми)',
      groupLabelEn: 'Suspension concentrates (2nd)',
      tipUk: 'Добре збовтати каністру й вливати після повного розчинення сухих препаратів.',
      tipEn: 'Shake container well and pour in after dry formulations are fully dissolved.',
    };
  }

  // 3. Emulsions & Oil Dispersions
  if (
    /^(КЕ|ЕВ|ЗЕ|МЕ|ОД|МД|EC|EW|ME|OD)\b/.test(norm) ||
    norm.includes('КЕ') ||
    norm.includes('МЕ') ||
    norm.includes('ОД') ||
    norm.includes('ЕВ') ||
    norm.includes('ЗЕ') ||
    norm.includes('EC')
  ) {
    return {
      orderRank: 3,
      groupCode: norm || 'КЕ',
      groupLabelUk: 'Емульсії / олійні (3-ми)',
      groupLabelEn: 'Emulsions / Oil dispersions (3rd)',
      tipUk: 'Вливати повільно тонким струменем при постійному перемішуванні.',
      tipEn: 'Pour slowly with continuous agitation after suspensions.',
    };
  }

  // 4. Soluble Liquids / Solutions
  if (
    /^(РК|ВР|ВРК|ВС|SL|AS)\b/.test(norm) ||
    norm.includes('РК') ||
    norm.includes('ВР') ||
    norm.includes('SL')
  ) {
    return {
      orderRank: 4,
      groupCode: norm || 'РК',
      groupLabelUk: 'Водні розчини (4-ми)',
      groupLabelEn: 'Soluble liquids (4th)',
      tipUk: 'Додавати після емульсій перед доливанням води до повного об’єму бака.',
      tipEn: 'Add after emulsions before topping off the tank with water.',
    };
  }

  return {
    orderRank: 4,
    groupCode: norm || '—',
    groupLabelUk: 'Стандартне внесення',
    groupLabelEn: 'Standard addition',
    tipUk: 'Додавати у 2/3 бака при увімкненій мішалці, потім долити воду до 100%.',
    tipEn: 'Add to 2/3 full tank with agitation, then top up to full volume.',
  };
}

function formatReadableQuantity(value: number, unit: string, language: Language): string {
  const u = unit.trim().toLowerCase();
  const isUk = language === 'uk';

  let displayVal = value;
  let displayUnit = u;

  if ((u === 'l' || u === 'л') && value > 0 && value < 1) {
    displayVal = value * 1000;
    displayUnit = isUk ? 'мл' : 'ml';
  } else if ((u === 'kg' || u === 'кг') && value > 0 && value < 1) {
    displayVal = value * 1000;
    displayUnit = isUk ? 'г' : 'g';
  } else if ((u === 'ml' || u === 'мл') && value >= 1000) {
    displayVal = value / 1000;
    displayUnit = isUk ? 'л' : 'L';
  } else if ((u === 'g' || u === 'г') && value >= 1000) {
    displayVal = value / 1000;
    displayUnit = isUk ? 'кг' : 'kg';
  } else if (u === 'l' || u === 'л') {
    displayUnit = isUk ? 'л' : 'L';
  } else if (u === 'kg' || u === 'кг') {
    displayUnit = isUk ? 'кг' : 'kg';
  } else if (u === 'ml' || u === 'мл') {
    displayUnit = isUk ? 'мл' : 'ml';
  } else if (u === 'g' || u === 'г') {
    displayUnit = isUk ? 'г' : 'g';
  }

  const rounded =
    displayVal >= 100
      ? Math.round(displayVal)
      : displayVal >= 10
        ? Math.round(displayVal * 10) / 10
        : Math.round(displayVal * 100) / 100;

  return `${rounded} ${displayUnit}`;
}

export function calculateTankMixLoad(params: {
  products: Product[];
  area: number;
  plotType: PlotType;
  tankVolumeL: number;
  waterRateLPerUnit: number;
  compatibilityDb: TankMixCompatibilityDatabase;
  language: Language;
}): TankMixCalculationResult {
  const {
    products,
    area,
    plotType,
    tankVolumeL,
    waterRateLPerUnit,
    compatibilityDb,
    language,
  } = params;

  const safeArea = Number.isFinite(area) && area > 0 ? area : 1;
  const safeTankL = Number.isFinite(tankVolumeL) && tankVolumeL > 0 ? tankVolumeL : 1000;
  const safeWaterRate =
    Number.isFinite(waterRateLPerUnit) && waterRateLPerUnit > 0 ? waterRateLPerUnit : 300;

  const totalWaterL = Math.round(safeArea * safeWaterRate * 10) / 10;
  const exactTanks = totalWaterL / safeTankL;
  let fullTanksCount = Math.floor(exactTanks);
  let remainderFraction = exactTanks - fullTanksCount;

  // Snap near-integer tank counts cleanly (e.g. 1.998 -> 2 full tanks, 2.002 -> 2 full tanks)
  if (remainderFraction > 0.992) {
    fullTanksCount += 1;
    remainderFraction = 0;
  } else if (remainderFraction < 0.008 && fullTanksCount > 0) {
    remainderFraction = 0;
  }

  const remainderTankWaterL =
    remainderFraction > 0 ? Math.round(remainderFraction * safeTankL * 10) / 10 : 0;
  const areaPerFullTank = safeTankL / safeWaterRate;
  const remainderTankArea = remainderTankWaterL > 0 ? remainderTankWaterL / safeWaterRate : 0;

  const rawItems: TankMixProductCalculation[] = (products || []).map((product) => {
    const formulation = getProductFormulation(
      product.productName,
      compatibilityDb,
      product.formulation
    );
    const mixingOrder = getFormulationMixingOrder(formulation, product);
    const rawRate = (plotType === 'home' ? product.rateHome : product.rateField) || '';
    const rate = localizeRate(rawRate, language) || '—';

    const totalNum = getNumericAmountForArea(rawRate, safeArea, plotType);
    const fullTankNum =
      fullTanksCount > 0
        ? getNumericAmountForArea(rawRate, areaPerFullTank, plotType)
        : null;
    const remTankNum =
      remainderTankArea > 0
        ? getNumericAmountForArea(rawRate, remainderTankArea, plotType)
        : null;

    return {
      product,
      formulation: formulation || '—',
      mixingOrder,
      rate,
      totalAmountText: totalNum
        ? formatReadableQuantity(totalNum.value, totalNum.unit, language)
        : '—',
      perFullTankText: fullTankNum
        ? formatReadableQuantity(fullTankNum.value, fullTankNum.unit, language)
        : '—',
      perRemainderTankText: remTankNum
        ? formatReadableQuantity(remTankNum.value, remTankNum.unit, language)
        : '—',
      hasNumericAmount: Boolean(totalNum),
    };
  });

  // Sort by WALES mixing order (stable tie-breaker by original position)
  const items = rawItems
    .map((item, idx) => ({ item, idx }))
    .sort((a, b) =>
      a.item.mixingOrder.orderRank !== b.item.mixingOrder.orderRank
        ? a.item.mixingOrder.orderRank - b.item.mixingOrder.orderRank
        : a.idx - b.idx
    )
    .map((entry) => entry.item);

  return {
    area: safeArea,
    areaUnit: plotType === 'home' ? 'соток' : 'га',
    plotType,
    tankVolumeL: safeTankL,
    waterRateLPerUnit: safeWaterRate,
    totalWaterL,
    exactTanks: Math.round(exactTanks * 100) / 100,
    fullTanksCount,
    areaPerFullTank: Math.round(areaPerFullTank * 1000) / 1000,
    remainderTankWaterL,
    remainderTankArea: Math.round(remainderTankArea * 1000) / 1000,
    items,
  };
}

/**
 * Compact 1-line mixing sequence for PDF task sheets (only meaningful for 2+ products).
 */
export function formatCompactMixingOrderLine(
  products: Product[],
  compatibilityDb: TankMixCompatibilityDatabase,
  language: Language
): string | null {
  if (!products || products.length < 2) return null;
  const ordered = products
    .map((product, idx) => {
      const form = getProductFormulation(product.productName, compatibilityDb, product.formulation);
      const order = getFormulationMixingOrder(form, product);
      const label =
        language === 'uk'
          ? product.productName
          : product.activeIngredientEN || product.activeIngredient || product.productName;
      const formTag = form ? ` (${form})` : '';
      return { rank: order.orderRank, idx, text: `${label}${formTag}` };
    })
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx));

  const prefix = language === 'uk' ? 'Порядок змішування: ' : 'Mixing order: ';
  return prefix + ordered.map((item, i) => `${i + 1}) ${item.text}`).join(' -> ');
}
