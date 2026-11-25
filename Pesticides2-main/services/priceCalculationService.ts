import {
  Plan,
  PlotType,
  PriceCurrency,
  PricePackUnit,
  Product,
  ProductCostItem,
  ProductPriceEntry,
  SystemCostReport,
  TreatmentCostSummary,
} from '../types';
import { getNumericAmountForArea } from './calculationService';
import { Language } from '../contexts/LanguageContext';

export function normalizeProductNameKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[®™©]/g, '')
    .replace(/\s+/g, ' ');
}

export function getCurrencySymbol(currency: PriceCurrency): string {
  switch (currency) {
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'UAH':
    default:
      return '₴';
  }
}

export function formatMoney(
  value: number,
  currency: PriceCurrency = 'UAH',
  lang: Language = 'uk'
): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  const locale = lang === 'uk' ? 'uk-UA' : 'en-US';
  const formatted = safeVal.toLocaleString(locale, {
    minimumFractionDigits: safeVal > 0 && safeVal < 10 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${getCurrencySymbol(currency)}`;
}

export function computeNormalizedUnitPrice(
  price: number,
  packAmount: number,
  packUnit: PricePackUnit
): { pricePerStandard: number; standardUnit: 'л' | 'кг' } {
  const safeAmount = packAmount > 0 ? packAmount : 1;
  if (packUnit === 'мл') {
    return {
      pricePerStandard: Math.round((price / (safeAmount / 1000)) * 100) / 100,
      standardUnit: 'л',
    };
  }
  if (packUnit === 'г') {
    return {
      pricePerStandard: Math.round((price / (safeAmount / 1000)) * 100) / 100,
      standardUnit: 'кг',
    };
  }
  return {
    pricePerStandard: Math.round((price / safeAmount) * 100) / 100,
    standardUnit: packUnit,
  };
}

export function findProductPriceEntry(
  productName: string,
  prices: ProductPriceEntry[]
): ProductPriceEntry | undefined {
  if (!prices || prices.length === 0) return undefined;
  const exact = productName.trim().toLowerCase();
  const direct = prices.find((p) => p.productName.trim().toLowerCase() === exact);
  if (direct) return direct;

  const norm = normalizeProductNameKey(productName);
  return prices.find((p) => normalizeProductNameKey(p.productName) === norm);
}

function toBaseDimensionAmount(
  value: number,
  unit: string
): { dimension: 'volume' | 'mass'; baseAmount: number } | null {
  const u = unit.trim().toLowerCase();
  if (u === 'l' || u === 'л') return { dimension: 'volume', baseAmount: value * 1000 };
  if (u === 'ml' || u === 'мл') return { dimension: 'volume', baseAmount: value };
  if (u === 'kg' || u === 'кг') return { dimension: 'mass', baseAmount: value * 1000 };
  if (u === 'g' || u === 'г') return { dimension: 'mass', baseAmount: value };
  return null;
}

export function calculateProductApplicationCost(
  product: Product,
  plotType: PlotType,
  area: number | undefined,
  priceEntry?: ProductPriceEntry
): ProductCostItem {
  const rate = (plotType === 'home' ? product.rateHome : product.rateField) || '';
  const currency: PriceCurrency = priceEntry?.currency || 'UAH';

  if (!priceEntry || priceEntry.price <= 0 || priceEntry.packAmount <= 0) {
    return {
      productName: product.productName,
      productType: product.type,
      rate,
      cost: null,
      costPerUnitArea: null,
      currency,
      reason: 'no_price',
    };
  }

  const perUnitNumeric = getNumericAmountForArea(rate, 1, plotType);
  if (!perUnitNumeric) {
    return {
      productName: product.productName,
      productType: product.type,
      rate,
      priceEntry,
      cost: null,
      costPerUnitArea: null,
      currency,
      reason: 'non_area_rate',
    };
  }

  const appBase = toBaseDimensionAmount(perUnitNumeric.value, perUnitNumeric.unit);
  const packBase = toBaseDimensionAmount(priceEntry.packAmount, priceEntry.packUnit);

  if (!appBase || !packBase || appBase.dimension !== packBase.dimension || packBase.baseAmount <= 0) {
    return {
      productName: product.productName,
      productType: product.type,
      rate,
      priceEntry,
      cost: null,
      costPerUnitArea: null,
      currency,
      reason: 'unit_mismatch',
    };
  }

  const pricePerBaseUnit = priceEntry.price / packBase.baseAmount;
  const costPerUnitArea = Math.round(appBase.baseAmount * pricePerBaseUnit * 100) / 100;
  const effectiveArea = area && area > 0 ? area : 1;
  const cost = Math.round(costPerUnitArea * effectiveArea * 100) / 100;

  return {
    productName: product.productName,
    productType: product.type,
    rate,
    priceEntry,
    cost,
    costPerUnitArea,
    currency,
  };
}

export function calculatePlanCostReport(
  plan: Plan[],
  plotType: PlotType,
  area: number | undefined,
  prices: ProductPriceEntry[]
): SystemCostReport {
  const hasArea = Boolean(area && area > 0);
  const effectiveArea = hasArea ? area! : 1;
  const areaUnit: 'га' | 'соток' = plotType === 'home' ? 'соток' : 'га';

  const currencyTotals: Record<PriceCurrency, number> = { UAH: 0, USD: 0, EUR: 0 };
  const currencyTotalsPerUnitArea: Record<PriceCurrency, number> = { UAH: 0, USD: 0, EUR: 0 };
  const categoryTotals = { fungicide: 0, insecticide: 0, herbicide: 0 };
  const missingPriceSet = new Set<string>();
  const nonAreaSet = new Set<string>();
  const uniqueProducts = new Set<string>();
  const uniquePriced = new Set<string>();

  let pricedApplications = 0;
  let totalApplications = 0;

  const treatmentCosts: TreatmentCostSummary[] = (plan || []).map((treatment, treatmentIndex) => {
    const products = treatment?.products || [];
    let treatmentTotal = 0;
    let treatmentPerUnit = 0;
    let trPriced = 0;

    const items: ProductCostItem[] = products.map((prod) => {
      totalApplications += 1;
      uniqueProducts.add(prod.productName);

      const priceEntry = findProductPriceEntry(prod.productName, prices);
      const item = calculateProductApplicationCost(prod, plotType, area, priceEntry);

      if (priceEntry) {
        uniquePriced.add(prod.productName);
      } else {
        missingPriceSet.add(prod.productName);
      }

      if (item.reason === 'non_area_rate') {
        nonAreaSet.add(prod.productName);
      }

      if (item.cost !== null && item.costPerUnitArea !== null) {
        pricedApplications += 1;
        trPriced += 1;
        treatmentTotal += item.cost;
        treatmentPerUnit += item.costPerUnitArea;
        currencyTotals[item.currency] += item.cost;
        currencyTotalsPerUnitArea[item.currency] += item.costPerUnitArea;
        categoryTotals[prod.type] += item.cost;
      }

      return item;
    });

    return {
      treatmentIndex,
      treatmentNumber: treatment?.treatmentNumber ?? treatmentIndex + 1,
      totalCost: Math.round(treatmentTotal * 100) / 100,
      totalCostPerUnitArea: Math.round(treatmentPerUnit * 100) / 100,
      pricedCount: trPriced,
      totalCount: products.length,
      items,
    };
  });

  const usedCurrencies = (['UAH', 'USD', 'EUR'] as PriceCurrency[]).filter(
    (c) => currencyTotals[c] > 0
  );
  const primaryCurrency: PriceCurrency = usedCurrencies[0] || 'UAH';
  const mixedCurrencies = usedCurrencies.length > 1;

  return {
    hasArea,
    area: effectiveArea,
    areaUnit,
    primaryCurrency,
    mixedCurrencies,
    currencyTotals,
    currencyTotalsPerUnitArea,
    totalCost: Math.round(currencyTotals[primaryCurrency] * 100) / 100,
    totalCostPerUnitArea: Math.round(currencyTotalsPerUnitArea[primaryCurrency] * 100) / 100,
    categoryTotals: {
      fungicide: Math.round(categoryTotals.fungicide * 100) / 100,
      insecticide: Math.round(categoryTotals.insecticide * 100) / 100,
      herbicide: Math.round(categoryTotals.herbicide * 100) / 100,
    },
    pricedApplications,
    totalApplications,
    uniquePricedProducts: uniquePriced.size,
    uniqueTotalProducts: uniqueProducts.size,
    missingPriceProducts: Array.from(missingPriceSet),
    nonAreaRateProducts: Array.from(nonAreaSet),
    treatmentCosts,
  };
}
