import {
  CustomProductType,
  OperationalPlan,
  PlotType,
  PriceCurrency,
  ProductPriceEntry,
  ProductStockEntry,
  SavedPlan,
} from '../types';
import { formatAmount, getNumericAmountForArea } from './calculationService';
import {
  calculateProductApplicationCost,
  computeNormalizedUnitPrice,
  findProductPriceEntry,
  normalizeProductNameKey,
} from './priceCalculationService';
import { getManufacturer } from '../data/manufacturers';
import { Language } from '../contexts/LanguageContext';

export type ProductCostStatus =
  | 'priced'
  | 'partial'
  | 'no_price'
  | 'unit_mismatch'
  | 'non_area_rate';

export interface ProductPerSystemUsage {
  planId: string;
  fieldName: string;
  cropType: string;
  hybridName?: string;
  plotType: PlotType;
  area: number;
  areaUnit: 'га' | 'соток';
  applicationsCount: number;
  treatmentNumbers: number[];
  rates: string[];
  massG: number;
  volumeMl: number;
  nonAreaCount: number;
  costByCurrency: Record<PriceCurrency, number>;
}

export interface ProductAnalyticsRow {
  productKey: string;
  productName: string;
  productType: CustomProductType;
  activeIngredient: string;
  activeIngredientEN?: string;
  manufacturer: string;
  formulation?: string;
  systemsCount: number;
  applicationsCount: number;
  crops: string[];
  totalMassG: number;
  totalVolumeMl: number;
  nonAreaOccurrences: number;
  priceEntry?: ProductPriceEntry;
  unitPricePerStandard: number | null;
  standardUnit: 'л' | 'кг' | null;
  estimatedPacksExact: number | null;
  estimatedPacksCeil: number | null;
  currencyTotals: Record<PriceCurrency, number>;
  primaryCurrency: PriceCurrency;
  primaryTotalCost: number;
  costStatus: ProductCostStatus;
  // Stock remainder & net procurement fields
  stockEntry?: ProductStockEntry;
  stockMassG: number;
  stockVolumeMl: number;
  stockUnitMismatch: boolean;
  executedMassG: number;
  executedVolumeMl: number;
  remainingMassG: number;
  remainingVolumeMl: number;
  netMassG: number;
  netVolumeMl: number;
  surplusMassG: number;
  surplusVolumeMl: number;
  isCoveredByStock: boolean;
  netEstimatedPacksExact: number | null;
  netEstimatedPacksCeil: number | null;
  netCurrencyTotals: Record<PriceCurrency, number>;
  netPrimaryTotalCost: number;
  stockSavingsCurrencyTotals: Record<PriceCurrency, number>;
  perSystemUsages: ProductPerSystemUsage[];
}

export interface SystemAnalyticsSummary {
  plan: SavedPlan;
  treatmentsCount: number;
  applicationsCount: number;
  uniqueProductsCount: number;
  pricedApplications: number;
  missingPriceProducts: string[];
  unitMismatchProducts: string[];
  nonAreaProducts: string[];
  currencyTotals: Record<PriceCurrency, number>;
  primaryCurrency: PriceCurrency;
  primaryTotalCost: number;
  costPerAreaUnit: number | null;
  costPerAreaByCurrency: Record<PriceCurrency, number>;
  categoryTotals: Record<CustomProductType, Record<PriceCurrency, number>>;
}

export interface CategoryAnalyticsSummary {
  type: CustomProductType;
  uniqueProductsCount: number;
  applicationsCount: number;
  currencyTotals: Record<PriceCurrency, number>;
  netCurrencyTotals: Record<PriceCurrency, number>;
}

export interface SystemsAnalyticsReport {
  systemsCount: number;
  cropsCount: number;
  totalAreaHa: number;
  totalAreaSotka: number;
  totalTreatments: number;
  totalApplications: number;
  uniqueProductsCount: number;
  pricedProductsCount: number;
  missingPriceProducts: string[];
  unitMismatchProducts: string[];
  nonAreaProducts: string[];
  currencyTotals: Record<PriceCurrency, number>;
  netCurrencyTotals: Record<PriceCurrency, number>;
  stockSavedCurrencyTotals: Record<PriceCurrency, number>;
  fullyCoveredProductsCount: number;
  inStockProductsCount: number;
  stockUnitMismatchProducts: string[];
  usedCurrencies: PriceCurrency[];
  primaryCurrency: PriceCurrency;
  productRows: ProductAnalyticsRow[];
  systemSummaries: SystemAnalyticsSummary[];
  categoryBreakdown: CategoryAnalyticsSummary[];
}

function emptyCurrencyRecord(): Record<PriceCurrency, number> {
  return { UAH: 0, USD: 0, EUR: 0 };
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function toBaseDimensionAmount(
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

export interface FreeStockRemainder {
  productKey: string;
  productName: string;
  warehouseMassG: number;
  warehouseVolumeMl: number;
  allocatedMassG: number;
  allocatedVolumeMl: number;
  freeMassG: number;
  freeVolumeMl: number;
  unitMismatch: boolean;
}

function buildCompletedTreatmentIndicesMap(
  operationalPlans: OperationalPlan[] = []
): Map<string, Set<number>> {
  const completedByBasePlanId = new Map<string, Set<number>>();
  for (const op of operationalPlans || []) {
    if (!op || !op.basePlanId) continue;
    let set = completedByBasePlanId.get(op.basePlanId);
    if (!set) {
      set = new Set<number>();
      completedByBasePlanId.set(op.basePlanId, set);
    }
    (op.plan || []).forEach((tr) => {
      if (!tr) return;
      const isDoneOrCancelled =
        tr.status === 'executed' || tr.status === 'executed_modified' || Boolean(tr.isCancelled);
      if (isDoneOrCancelled && typeof tr.baseTreatmentIndex === 'number' && tr.baseTreatmentIndex >= 0) {
        set!.add(tr.baseTreatmentIndex);
      }
    });
  }
  return completedByBasePlanId;
}

export function computeFreeStockRemainders(
  stockEntries: ProductStockEntry[],
  savedPlans: SavedPlan[],
  excludePlanId?: string | null,
  operationalPlans: OperationalPlan[] = []
): Map<string, FreeStockRemainder> {
  const result = new Map<string, FreeStockRemainder>();
  if (!stockEntries || stockEntries.length === 0) return result;

  const completedByBasePlanId = buildCompletedTreatmentIndicesMap(operationalPlans);

  for (const entry of stockEntries) {
    if (!entry || entry.quantity <= 0 || !entry.productName) continue;
    const base = toBaseDimensionAmount(entry.quantity, entry.unit);
    if (!base) continue;

    const key = normalizeProductNameKey(entry.productName);
    let rec = result.get(key);
    if (!rec) {
      rec = {
        productKey: key,
        productName: entry.productName,
        warehouseMassG: 0,
        warehouseVolumeMl: 0,
        allocatedMassG: 0,
        allocatedVolumeMl: 0,
        freeMassG: 0,
        freeVolumeMl: 0,
        unitMismatch: false,
      };
      result.set(key, rec);
    }

    if (base.dimension === 'mass') {
      rec.warehouseMassG += base.baseAmount;
    } else {
      rec.warehouseVolumeMl += base.baseAmount;
    }
  }

  for (const savedPlan of savedPlans || []) {
    if (!savedPlan || (excludePlanId && savedPlan.id === excludePlanId)) continue;
    if (!savedPlan.area || savedPlan.area <= 0) continue;

    const completedIndices = completedByBasePlanId.get(savedPlan.id);

    for (let tIdx = 0; tIdx < (savedPlan.plan || []).length; tIdx += 1) {
      if (completedIndices && completedIndices.has(tIdx)) {
        // Already executed (deducted from warehouse) or cancelled operationally — do not reserve again
        continue;
      }
      const treatment = savedPlan.plan[tIdx];
      if (!treatment) continue;
      for (const prod of treatment.products || []) {
        if (!prod || !prod.productName) continue;
        const key = normalizeProductNameKey(prod.productName);
        const rec = result.get(key);
        if (!rec) continue;

        const rate = (savedPlan.plotType === 'home' ? prod.rateHome : prod.rateField) || '';
        const numericAmount = getNumericAmountForArea(rate, savedPlan.area, savedPlan.plotType);
        if (!numericAmount) continue;

        const base = toBaseDimensionAmount(numericAmount.value, numericAmount.unit);
        if (!base) continue;

        if (base.dimension === 'mass') {
          rec.allocatedMassG += base.baseAmount;
          if (rec.warehouseVolumeMl > 0.0001 && rec.warehouseMassG <= 0.0001) {
            rec.unitMismatch = true;
          }
        } else {
          rec.allocatedVolumeMl += base.baseAmount;
          if (rec.warehouseMassG > 0.0001 && rec.warehouseVolumeMl <= 0.0001) {
            rec.unitMismatch = true;
          }
        }
      }
    }
  }

  result.forEach((rec) => {
    if (rec.unitMismatch) {
      rec.freeMassG = 0;
      rec.freeVolumeMl = 0;
    } else {
      rec.freeMassG = Math.max(0, rec.warehouseMassG - rec.allocatedMassG);
      rec.freeVolumeMl = Math.max(0, rec.warehouseVolumeMl - rec.allocatedVolumeMl);
    }
  });

  return result;
}

export function findProductStockEntry(
  productName: string,
  stockEntries: ProductStockEntry[]
): ProductStockEntry | undefined {
  if (!stockEntries || stockEntries.length === 0) return undefined;
  const exact = productName.trim().toLowerCase();
  const direct = stockEntries.find((s) => s.productName.trim().toLowerCase() === exact);
  if (direct) return direct;

  const norm = normalizeProductNameKey(productName);
  return stockEntries.find((s) => normalizeProductNameKey(s.productName) === norm);
}

export function formatAggregatedProductQuantity(
  massG: number,
  volumeMl: number,
  lang: Language
): string {
  const parts: string[] = [];
  if (volumeMl > 0.0001) {
    parts.push(formatAmount(volumeMl, 'ml', lang));
  }
  if (massG > 0.0001) {
    parts.push(formatAmount(massG, 'g', lang));
  }
  return parts.join(' + ');
}

export function getActiveCurrencies(totals: Record<PriceCurrency, number>): PriceCurrency[] {
  return (['UAH', 'USD', 'EUR'] as PriceCurrency[]).filter((c) => totals[c] > 0.0001);
}

export function buildSystemsAnalytics(
  plans: SavedPlan[],
  prices: ProductPriceEntry[],
  stockEntries: ProductStockEntry[] = [],
  operationalPlans: OperationalPlan[] = []
): SystemsAnalyticsReport {
  const completedByBasePlanId = buildCompletedTreatmentIndicesMap(operationalPlans);
  const globalCurrencyTotals = emptyCurrencyRecord();
  const globalNetCurrencyTotals = emptyCurrencyRecord();
  const globalStockSavedCurrencyTotals = emptyCurrencyRecord();
  const missingPriceSet = new Set<string>();
  const unitMismatchSet = new Set<string>();
  const nonAreaSet = new Set<string>();
  const stockUnitMismatchSet = new Set<string>();
  const allCropsSet = new Set<string>();

  let totalAreaHa = 0;
  let totalAreaSotka = 0;
  let totalTreatments = 0;
  let totalApplications = 0;

  interface MutableProductAcc {
    productKey: string;
    productName: string;
    productType: CustomProductType;
    activeIngredient: string;
    activeIngredientEN?: string;
    manufacturer: string;
    formulation?: string;
    crops: Set<string>;
    applicationsCount: number;
    totalMassG: number;
    totalVolumeMl: number;
    executedMassG: number;
    executedVolumeMl: number;
    nonAreaOccurrences: number;
    pricedCount: number;
    mismatchCount: number;
    noPriceCount: number;
    priceEntry?: ProductPriceEntry;
    currencyTotals: Record<PriceCurrency, number>;
    perSystemMap: Map<
      string,
      {
        planId: string;
        fieldName: string;
        cropType: string;
        hybridName?: string;
        plotType: PlotType;
        area: number;
        areaUnit: 'га' | 'соток';
        applicationsCount: number;
        treatmentNumbers: Set<number>;
        rates: Set<string>;
        massG: number;
        volumeMl: number;
        nonAreaCount: number;
        costByCurrency: Record<PriceCurrency, number>;
      }
    >;
  }

  const productMap = new Map<string, MutableProductAcc>();
  const categoryAcc: Record<
    CustomProductType,
    {
      products: Set<string>;
      applicationsCount: number;
      currencyTotals: Record<PriceCurrency, number>;
      netCurrencyTotals: Record<PriceCurrency, number>;
    }
  > = {
    fungicide: {
      products: new Set(),
      applicationsCount: 0,
      currencyTotals: emptyCurrencyRecord(),
      netCurrencyTotals: emptyCurrencyRecord(),
    },
    insecticide: {
      products: new Set(),
      applicationsCount: 0,
      currencyTotals: emptyCurrencyRecord(),
      netCurrencyTotals: emptyCurrencyRecord(),
    },
    herbicide: {
      products: new Set(),
      applicationsCount: 0,
      currencyTotals: emptyCurrencyRecord(),
      netCurrencyTotals: emptyCurrencyRecord(),
    },
  };

  const systemSummaries: SystemAnalyticsSummary[] = [];

  for (const savedPlan of plans || []) {
    const treatments = savedPlan.plan || [];
    totalTreatments += treatments.length;
    allCropsSet.add(savedPlan.cropType);

    if (savedPlan.area > 0) {
      if (savedPlan.areaUnit === 'соток' || savedPlan.plotType === 'home') {
        totalAreaSotka += savedPlan.area;
      } else {
        totalAreaHa += savedPlan.area;
      }
    }

    const sysCurrencyTotals = emptyCurrencyRecord();
    const sysCategoryTotals: Record<CustomProductType, Record<PriceCurrency, number>> = {
      fungicide: emptyCurrencyRecord(),
      insecticide: emptyCurrencyRecord(),
      herbicide: emptyCurrencyRecord(),
    };
    const sysUniqueProducts = new Set<string>();
    const sysMissingSet = new Set<string>();
    const sysMismatchSet = new Set<string>();
    const sysNonAreaSet = new Set<string>();
    let sysApplications = 0;
    let sysPricedApplications = 0;

    const completedIndices = completedByBasePlanId.get(savedPlan.id);

    for (let tIdx = 0; tIdx < treatments.length; tIdx += 1) {
      const treatment = treatments[tIdx];
      if (!treatment) continue;
      const isTreatmentCompleted = Boolean(completedIndices && completedIndices.has(tIdx));
      const products = treatment.products || [];
      const tNum = treatment.treatmentNumber ?? tIdx + 1;

      for (const prod of products) {
        if (!prod || !prod.productName) continue;
        totalApplications += 1;
        sysApplications += 1;

        const key = normalizeProductNameKey(prod.productName);
        sysUniqueProducts.add(key);

        const priceEntry = findProductPriceEntry(prod.productName, prices);
        const costItem = calculateProductApplicationCost(
          prod,
          savedPlan.plotType,
          savedPlan.area,
          priceEntry
        );

        let acc = productMap.get(key);
        if (!acc) {
          acc = {
            productKey: key,
            productName: prod.productName,
            productType: prod.type,
            activeIngredient: prod.activeIngredient || '',
            activeIngredientEN: prod.activeIngredientEN,
            manufacturer: prod.manufacturer || getManufacturer(prod.productName),
            formulation: prod.formulation,
            crops: new Set<string>(),
            applicationsCount: 0,
            totalMassG: 0,
            totalVolumeMl: 0,
            executedMassG: 0,
            executedVolumeMl: 0,
            nonAreaOccurrences: 0,
            pricedCount: 0,
            mismatchCount: 0,
            noPriceCount: 0,
            priceEntry,
            currencyTotals: emptyCurrencyRecord(),
            perSystemMap: new Map(),
          };
          productMap.set(key, acc);
        }

        acc.applicationsCount += 1;
        acc.crops.add(savedPlan.cropType);
        if (!acc.priceEntry && priceEntry) acc.priceEntry = priceEntry;
        if (!acc.activeIngredient && prod.activeIngredient) {
          acc.activeIngredient = prod.activeIngredient;
        }
        if (!acc.activeIngredientEN && prod.activeIngredientEN) {
          acc.activeIngredientEN = prod.activeIngredientEN;
        }
        if (!acc.formulation && prod.formulation) {
          acc.formulation = prod.formulation;
        }

        const rate = (savedPlan.plotType === 'home' ? prod.rateHome : prod.rateField) || '';
        const numericAmount = getNumericAmountForArea(rate, savedPlan.area, savedPlan.plotType);
        let massG = 0;
        let volumeMl = 0;
        let isNonArea = false;

        if (numericAmount) {
          const base = toBaseDimensionAmount(numericAmount.value, numericAmount.unit);
          if (base?.dimension === 'mass') {
            massG = base.baseAmount;
            acc.totalMassG += massG;
            if (isTreatmentCompleted) acc.executedMassG += massG;
          } else if (base?.dimension === 'volume') {
            volumeMl = base.baseAmount;
            acc.totalVolumeMl += volumeMl;
            if (isTreatmentCompleted) acc.executedVolumeMl += volumeMl;
          } else {
            isNonArea = true;
            acc.nonAreaOccurrences += 1;
          }
        } else {
          isNonArea = true;
          acc.nonAreaOccurrences += 1;
        }

        // Category accumulation
        categoryAcc[prod.type].products.add(key);
        categoryAcc[prod.type].applicationsCount += 1;

        // Per-system usage entry
        let sysUsage = acc.perSystemMap.get(savedPlan.id);
        if (!sysUsage) {
          sysUsage = {
            planId: savedPlan.id,
            fieldName: savedPlan.fieldName || '',
            cropType: savedPlan.cropType,
            hybridName: savedPlan.hybridName,
            plotType: savedPlan.plotType,
            area: savedPlan.area,
            areaUnit: savedPlan.areaUnit,
            applicationsCount: 0,
            treatmentNumbers: new Set<number>(),
            rates: new Set<string>(),
            massG: 0,
            volumeMl: 0,
            nonAreaCount: 0,
            costByCurrency: emptyCurrencyRecord(),
          };
          acc.perSystemMap.set(savedPlan.id, sysUsage);
        }
        sysUsage.applicationsCount += 1;
        sysUsage.treatmentNumbers.add(tNum);
        if (rate.trim()) sysUsage.rates.add(rate.trim());
        sysUsage.massG += massG;
        sysUsage.volumeMl += volumeMl;
        if (isNonArea) sysUsage.nonAreaCount += 1;

        if (costItem.cost !== null) {
          acc.pricedCount += 1;
          sysPricedApplications += 1;

          acc.currencyTotals[costItem.currency] += costItem.cost;
          sysUsage.costByCurrency[costItem.currency] += costItem.cost;

          sysCurrencyTotals[costItem.currency] += costItem.cost;
          sysCategoryTotals[prod.type][costItem.currency] += costItem.cost;

          globalCurrencyTotals[costItem.currency] += costItem.cost;
          categoryAcc[prod.type].currencyTotals[costItem.currency] += costItem.cost;
        } else if (costItem.reason === 'no_price') {
          acc.noPriceCount += 1;
          missingPriceSet.add(prod.productName);
          sysMissingSet.add(prod.productName);
        } else if (costItem.reason === 'unit_mismatch') {
          acc.mismatchCount += 1;
          unitMismatchSet.add(prod.productName);
          sysMismatchSet.add(prod.productName);
        } else if (costItem.reason === 'non_area_rate') {
          nonAreaSet.add(prod.productName);
          sysNonAreaSet.add(prod.productName);
        }
      }
    }

    const roundedSysCurrency: Record<PriceCurrency, number> = {
      UAH: roundMoney(sysCurrencyTotals.UAH),
      USD: roundMoney(sysCurrencyTotals.USD),
      EUR: roundMoney(sysCurrencyTotals.EUR),
    };
    const sysUsedCurrencies = getActiveCurrencies(roundedSysCurrency);
    const sysPrimaryCurrency: PriceCurrency = sysUsedCurrencies[0] || 'UAH';
    const sysPrimaryTotalCost = roundedSysCurrency[sysPrimaryCurrency];

    systemSummaries.push({
      plan: savedPlan,
      treatmentsCount: treatments.length,
      applicationsCount: sysApplications,
      uniqueProductsCount: sysUniqueProducts.size,
      pricedApplications: sysPricedApplications,
      missingPriceProducts: Array.from(sysMissingSet),
      unitMismatchProducts: Array.from(sysMismatchSet),
      nonAreaProducts: Array.from(sysNonAreaSet),
      currencyTotals: roundedSysCurrency,
      primaryCurrency: sysPrimaryCurrency,
      primaryTotalCost: sysPrimaryTotalCost,
      costPerAreaUnit:
        savedPlan.area > 0 && sysPrimaryTotalCost > 0
          ? roundMoney(sysPrimaryTotalCost / savedPlan.area)
          : null,
      costPerAreaByCurrency:
        savedPlan.area > 0
          ? {
              UAH: roundMoney(roundedSysCurrency.UAH / savedPlan.area),
              USD: roundMoney(roundedSysCurrency.USD / savedPlan.area),
              EUR: roundMoney(roundedSysCurrency.EUR / savedPlan.area),
            }
          : emptyCurrencyRecord(),
      categoryTotals: {
        fungicide: {
          UAH: roundMoney(sysCategoryTotals.fungicide.UAH),
          USD: roundMoney(sysCategoryTotals.fungicide.USD),
          EUR: roundMoney(sysCategoryTotals.fungicide.EUR),
        },
        insecticide: {
          UAH: roundMoney(sysCategoryTotals.insecticide.UAH),
          USD: roundMoney(sysCategoryTotals.insecticide.USD),
          EUR: roundMoney(sysCategoryTotals.insecticide.EUR),
        },
        herbicide: {
          UAH: roundMoney(sysCategoryTotals.herbicide.UAH),
          USD: roundMoney(sysCategoryTotals.herbicide.USD),
          EUR: roundMoney(sysCategoryTotals.herbicide.EUR),
        },
      },
    });
  }

  let fullyCoveredProductsCount = 0;
  let inStockProductsCount = 0;

  const productRows: ProductAnalyticsRow[] = Array.from(productMap.values()).map((acc) => {
    const roundedCurrencyTotals: Record<PriceCurrency, number> = {
      UAH: roundMoney(acc.currencyTotals.UAH),
      USD: roundMoney(acc.currencyTotals.USD),
      EUR: roundMoney(acc.currencyTotals.EUR),
    };
    const usedCurrencies = getActiveCurrencies(roundedCurrencyTotals);
    const primaryCurrency: PriceCurrency = usedCurrencies[0] || acc.priceEntry?.currency || 'UAH';
    const primaryTotalCost = roundedCurrencyTotals[primaryCurrency];

    // Stock remainder matching and net requirement math
    const stockEntry = findProductStockEntry(acc.productName, stockEntries);
    let stockMassG = 0;
    let stockVolumeMl = 0;
    let stockUnitMismatch = false;

    if (stockEntry && stockEntry.quantity > 0) {
      inStockProductsCount += 1;
      const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
      if (stockBase?.dimension === 'mass') {
        stockMassG = stockBase.baseAmount;
        if (acc.totalVolumeMl > 0.0001 && acc.totalMassG <= 0.0001) {
          stockUnitMismatch = true;
        }
      } else if (stockBase?.dimension === 'volume') {
        stockVolumeMl = stockBase.baseAmount;
        if (acc.totalMassG > 0.0001 && acc.totalVolumeMl <= 0.0001) {
          stockUnitMismatch = true;
        }
      }
    }

    if (stockUnitMismatch) {
      stockUnitMismatchSet.add(acc.productName);
    }

    // Remaining seasonal need excludes treatments already executed/cancelled operationally,
    // avoiding double-counting when warehouse stock was already deducted upon execution.
    const remainingMassG = Math.max(0, acc.totalMassG - acc.executedMassG);
    const remainingVolumeMl = Math.max(0, acc.totalVolumeMl - acc.executedVolumeMl);

    const netMassG = stockUnitMismatch ? remainingMassG : Math.max(0, remainingMassG - stockMassG);
    const netVolumeMl = stockUnitMismatch
      ? remainingVolumeMl
      : Math.max(0, remainingVolumeMl - stockVolumeMl);
    const surplusMassG = stockUnitMismatch ? 0 : Math.max(0, stockMassG - remainingMassG);
    const surplusVolumeMl = stockUnitMismatch ? 0 : Math.max(0, stockVolumeMl - remainingVolumeMl);

    const hasGrossNeed = acc.totalMassG > 0.0001 || acc.totalVolumeMl > 0.0001;
    const isCoveredByStock =
      hasGrossNeed &&
      !stockUnitMismatch &&
      netMassG <= 0.0001 &&
      netVolumeMl <= 0.0001;

    if (isCoveredByStock) {
      fullyCoveredProductsCount += 1;
    }

    let unitPricePerStandard: number | null = null;
    let standardUnit: 'л' | 'кг' | null = null;
    let estimatedPacksExact: number | null = null;
    let estimatedPacksCeil: number | null = null;
    let netEstimatedPacksExact: number | null = null;
    let netEstimatedPacksCeil: number | null = null;

    const netCurrencyTotals = emptyCurrencyRecord();
    const stockSavingsCurrencyTotals = emptyCurrencyRecord();

    if (acc.priceEntry && acc.priceEntry.price > 0 && acc.priceEntry.packAmount > 0) {
      const normalized = computeNormalizedUnitPrice(
        acc.priceEntry.price,
        acc.priceEntry.packAmount,
        acc.priceEntry.packUnit
      );
      unitPricePerStandard = normalized.pricePerStandard;
      standardUnit = normalized.standardUnit;

      const packBase = toBaseDimensionAmount(acc.priceEntry.packAmount, acc.priceEntry.packUnit);
      if (packBase && packBase.baseAmount > 0) {
        if (packBase.dimension === 'mass' && acc.totalMassG > 0) {
          estimatedPacksExact = Math.round((acc.totalMassG / packBase.baseAmount) * 100) / 100;
          estimatedPacksCeil = Math.ceil(acc.totalMassG / packBase.baseAmount);
          netEstimatedPacksExact = Math.round((netMassG / packBase.baseAmount) * 100) / 100;
          netEstimatedPacksCeil = netMassG > 0.0001 ? Math.ceil(netMassG / packBase.baseAmount) : 0;
        } else if (packBase.dimension === 'volume' && acc.totalVolumeMl > 0) {
          estimatedPacksExact = Math.round((acc.totalVolumeMl / packBase.baseAmount) * 100) / 100;
          estimatedPacksCeil = Math.ceil(acc.totalVolumeMl / packBase.baseAmount);
          netEstimatedPacksExact = Math.round((netVolumeMl / packBase.baseAmount) * 100) / 100;
          netEstimatedPacksCeil = netVolumeMl > 0.0001 ? Math.ceil(netVolumeMl / packBase.baseAmount) : 0;
        }
      }
    }

    // Proportional net cost vs gross cost per currency
    const grossTotalBase = acc.totalMassG + acc.totalVolumeMl;
    const netTotalBase = netMassG + netVolumeMl;
    const netRatio =
      grossTotalBase > 0.0001 ? Math.min(1, Math.max(0, netTotalBase / grossTotalBase)) : 1;

    (['UAH', 'USD', 'EUR'] as PriceCurrency[]).forEach((curr) => {
      const grossCurr = roundedCurrencyTotals[curr];
      if (grossCurr <= 0) return;
      const netCurr = isCoveredByStock
        ? 0
        : stockUnitMismatch
        ? grossCurr
        : roundMoney(grossCurr * netRatio);
      const savedCurr = roundMoney(Math.max(0, grossCurr - netCurr));

      netCurrencyTotals[curr] = netCurr;
      stockSavingsCurrencyTotals[curr] = savedCurr;

      globalNetCurrencyTotals[curr] += netCurr;
      globalStockSavedCurrencyTotals[curr] += savedCurr;
      categoryAcc[acc.productType].netCurrencyTotals[curr] += netCurr;
    });

    const netPrimaryTotalCost = netCurrencyTotals[primaryCurrency];

    let costStatus: ProductCostStatus = 'priced';
    if (!acc.priceEntry || acc.noPriceCount === acc.applicationsCount) {
      costStatus = 'no_price';
    } else if (acc.mismatchCount === acc.applicationsCount) {
      costStatus = 'unit_mismatch';
    } else if (acc.pricedCount === 0 && acc.nonAreaOccurrences > 0) {
      costStatus = 'non_area_rate';
    } else if (acc.pricedCount < acc.applicationsCount) {
      costStatus = 'partial';
    }

    const perSystemUsages: ProductPerSystemUsage[] = Array.from(acc.perSystemMap.values()).map(
      (u) => ({
        planId: u.planId,
        fieldName: u.fieldName,
        cropType: u.cropType,
        hybridName: u.hybridName,
        plotType: u.plotType,
        area: u.area,
        areaUnit: u.areaUnit,
        applicationsCount: u.applicationsCount,
        treatmentNumbers: Array.from(u.treatmentNumbers).sort((a, b) => a - b),
        rates: Array.from(u.rates),
        massG: u.massG,
        volumeMl: u.volumeMl,
        nonAreaCount: u.nonAreaCount,
        costByCurrency: {
          UAH: roundMoney(u.costByCurrency.UAH),
          USD: roundMoney(u.costByCurrency.USD),
          EUR: roundMoney(u.costByCurrency.EUR),
        },
      })
    );

    return {
      productKey: acc.productKey,
      productName: acc.productName,
      productType: acc.productType,
      activeIngredient: acc.activeIngredient,
      activeIngredientEN: acc.activeIngredientEN,
      manufacturer: acc.manufacturer,
      formulation: acc.formulation,
      systemsCount: perSystemUsages.length,
      applicationsCount: acc.applicationsCount,
      crops: Array.from(acc.crops),
      totalMassG: acc.totalMassG,
      totalVolumeMl: acc.totalVolumeMl,
      nonAreaOccurrences: acc.nonAreaOccurrences,
      priceEntry: acc.priceEntry,
      unitPricePerStandard,
      standardUnit,
      estimatedPacksExact,
      estimatedPacksCeil,
      currencyTotals: roundedCurrencyTotals,
      primaryCurrency,
      primaryTotalCost,
      costStatus,
      stockEntry,
      stockMassG,
      stockVolumeMl,
      stockUnitMismatch,
      executedMassG: acc.executedMassG,
      executedVolumeMl: acc.executedVolumeMl,
      remainingMassG,
      remainingVolumeMl,
      netMassG,
      netVolumeMl,
      surplusMassG,
      surplusVolumeMl,
      isCoveredByStock,
      netEstimatedPacksExact,
      netEstimatedPacksCeil,
      netCurrencyTotals,
      netPrimaryTotalCost,
      stockSavingsCurrencyTotals,
      perSystemUsages,
    };
  });

  const roundedGlobalCurrency: Record<PriceCurrency, number> = {
    UAH: roundMoney(globalCurrencyTotals.UAH),
    USD: roundMoney(globalCurrencyTotals.USD),
    EUR: roundMoney(globalCurrencyTotals.EUR),
  };
  const roundedGlobalNetCurrency: Record<PriceCurrency, number> = {
    UAH: roundMoney(globalNetCurrencyTotals.UAH),
    USD: roundMoney(globalNetCurrencyTotals.USD),
    EUR: roundMoney(globalNetCurrencyTotals.EUR),
  };
  const roundedGlobalStockSaved: Record<PriceCurrency, number> = {
    UAH: roundMoney(globalStockSavedCurrencyTotals.UAH),
    USD: roundMoney(globalStockSavedCurrencyTotals.USD),
    EUR: roundMoney(globalStockSavedCurrencyTotals.EUR),
  };

  const usedCurrencies = getActiveCurrencies(roundedGlobalCurrency);
  const primaryCurrency: PriceCurrency = usedCurrencies[0] || 'UAH';

  const pricedProductsCount = productRows.filter(
    (r) => r.costStatus === 'priced' || r.costStatus === 'partial'
  ).length;

  const categoryBreakdown: CategoryAnalyticsSummary[] = (
    ['fungicide', 'insecticide', 'herbicide'] as CustomProductType[]
  ).map((type) => ({
    type,
    uniqueProductsCount: categoryAcc[type].products.size,
    applicationsCount: categoryAcc[type].applicationsCount,
    currencyTotals: {
      UAH: roundMoney(categoryAcc[type].currencyTotals.UAH),
      USD: roundMoney(categoryAcc[type].currencyTotals.USD),
      EUR: roundMoney(categoryAcc[type].currencyTotals.EUR),
    },
    netCurrencyTotals: {
      UAH: roundMoney(categoryAcc[type].netCurrencyTotals.UAH),
      USD: roundMoney(categoryAcc[type].netCurrencyTotals.USD),
      EUR: roundMoney(categoryAcc[type].netCurrencyTotals.EUR),
    },
  }));

  return {
    systemsCount: (plans || []).length,
    cropsCount: allCropsSet.size,
    totalAreaHa: roundMoney(totalAreaHa),
    totalAreaSotka: roundMoney(totalAreaSotka),
    totalTreatments,
    totalApplications,
    uniqueProductsCount: productRows.length,
    pricedProductsCount,
    missingPriceProducts: Array.from(missingPriceSet),
    unitMismatchProducts: Array.from(unitMismatchSet),
    nonAreaProducts: Array.from(nonAreaSet),
    currencyTotals: roundedGlobalCurrency,
    netCurrencyTotals: roundedGlobalNetCurrency,
    stockSavedCurrencyTotals: roundedGlobalStockSaved,
    fullyCoveredProductsCount,
    inStockProductsCount,
    stockUnitMismatchProducts: Array.from(stockUnitMismatchSet),
    usedCurrencies,
    primaryCurrency,
    productRows,
    systemSummaries,
    categoryBreakdown,
  };
}
