import {
  Plan,
  PlotType,
  Product,
  ProductPriceEntry,
  SystemCostReport,
  TankMixCompatibilityDatabase,
} from '../types';
import {
  analyzePlanResistance,
  PlanResistanceReport,
} from './resistanceService';
import {
  analyzePlanCompatibility,
  analyzePlanRotationLimits,
  PlanCompatibilityAnalysis,
  PlanRotationAnalysis,
} from './compatibilityService';
import {
  calculatePlanCostReport,
  normalizeProductNameKey,
} from './priceCalculationService';

export interface SystemSummaryMetrics {
  treatmentsCount: number;
  foliarTreatmentsCount: number;
  applicationsCount: number;
  uniqueProductsCount: number;
  totalDurationDays: number;
  costReport: SystemCostReport;
  resistanceReport: PlanResistanceReport;
  compatibilityReport: PlanCompatibilityAnalysis;
  rotationReport: PlanRotationAnalysis;
  totalRiskIssuesCount: number;
}

export interface ProductRateDiff {
  productName: string;
  baseRate: string;
  cloneRate: string;
}

export type TreatmentDiffStatus =
  | 'unchanged'
  | 'modified'
  | 'added_in_clone'
  | 'removed_in_clone';

export interface TreatmentDiffRow {
  key: string;
  treatmentNumber: number;
  status: TreatmentDiffStatus;
  baseTreatment: Plan | null;
  cloneTreatment: Plan | null;
  baseIndex: number | null;
  cloneIndex: number | null;
  baseCost: number | null;
  cloneCost: number | null;
  costDelta: number | null;
  intervalBase: number | null;
  intervalClone: number | null;
  intervalChanged: boolean;
  addedProducts: Product[];
  removedProducts: Product[];
  rateChanges: ProductRateDiff[];
  unchangedProducts: Product[];
}

export interface PlanComparisonReport {
  base: SystemSummaryMetrics;
  clone: SystemSummaryMetrics;
  costComparable: boolean;
  totalCostDelta: number | null;
  totalCostDeltaPercent: number | null;
  perUnitCostDelta: number | null;
  categoryCostDeltas: {
    fungicide: number | null;
    insecticide: number | null;
    herbicide: number | null;
  };
  treatmentsDelta: number;
  applicationsDelta: number;
  resistanceIssuesDelta: number;
  compatibilityIssuesDelta: number;
  rotationExceededDelta: number;
  totalRiskIssuesDelta: number;
  treatmentDiffs: TreatmentDiffRow[];
  changedTreatmentsCount: number;
  hasAnyChanges: boolean;
}

const STAGE_SORT_ORDER: Record<string, number> = {
  '-1': 1,
  '-2': 2,
  '-4': 3,
  '-3': 4,
  '0': 5,
};

function getTreatmentSortWeight(treatmentNumber: number): number {
  if (treatmentNumber <= 0) {
    return STAGE_SORT_ORDER[String(treatmentNumber)] ?? 6;
  }
  return 10 + treatmentNumber;
}

function summarizeSystem(
  plan: Plan[],
  plotType: PlotType,
  area: number | undefined,
  productPrices: ProductPriceEntry[],
  compatibilityDb?: TankMixCompatibilityDatabase
): SystemSummaryMetrics {
  const safePlan = plan || [];
  const costReport = calculatePlanCostReport(safePlan, plotType, area, productPrices);
  const resistanceReport = analyzePlanResistance(safePlan);
  const compatibilityReport = analyzePlanCompatibility(safePlan, compatibilityDb);
  const rotationReport = analyzePlanRotationLimits(safePlan, compatibilityDb);

  const uniqueNames = new Set<string>();
  let applicationsCount = 0;
  let foliarTreatmentsCount = 0;
  let totalDurationDays = 0;

  safePlan.forEach((tr) => {
    if (!tr) return;
    const prods = tr.products || [];
    applicationsCount += prods.length;
    prods.forEach((p) => {
      const k = normalizeProductNameKey(p.productName);
      if (k) uniqueNames.add(k);
    });
    if (tr.treatmentNumber > 0) {
      foliarTreatmentsCount += 1;
      totalDurationDays += tr.interval || 0;
    } else if (tr.treatmentNumber === 0) {
      totalDurationDays += tr.interval || 0;
    }
  });

  const totalRiskIssuesCount =
    resistanceReport.issues.length +
    compatibilityReport.allIssues.length +
    rotationReport.exceededProducts.length;

  return {
    treatmentsCount: safePlan.length,
    foliarTreatmentsCount,
    applicationsCount,
    uniqueProductsCount: uniqueNames.size,
    totalDurationDays,
    costReport,
    resistanceReport,
    compatibilityReport,
    rotationReport,
    totalRiskIssuesCount,
  };
}

function buildKeyedTreatments(plan: Plan[]): Map<
  string,
  { treatment: Plan; index: number; treatmentNumber: number; occurrence: number }
> {
  const counts = new Map<number, number>();
  const map = new Map<
    string,
    { treatment: Plan; index: number; treatmentNumber: number; occurrence: number }
  >();

  (plan || []).forEach((treatment, index) => {
    if (!treatment) return;
    const num = treatment.treatmentNumber;
    const occ = counts.get(num) || 0;
    counts.set(num, occ + 1);
    const key = `${num}#${occ}`;
    map.set(key, { treatment, index, treatmentNumber: num, occurrence: occ });
  });

  return map;
}

function getRateForPlot(product: Product, plotType: PlotType): string {
  return ((plotType === 'home' ? product.rateHome : product.rateField) || '').trim();
}

export function compareProtectionPlans(
  basePlan: Plan[],
  clonePlan: Plan[],
  plotType: PlotType,
  area: number | undefined,
  productPrices: ProductPriceEntry[] = [],
  compatibilityDb?: TankMixCompatibilityDatabase
): PlanComparisonReport {
  const base = summarizeSystem(basePlan, plotType, area, productPrices, compatibilityDb);
  const clone = summarizeSystem(clonePlan, plotType, area, productPrices, compatibilityDb);

  const costComparable =
    base.costReport.uniquePricedProducts > 0 &&
    clone.costReport.uniquePricedProducts > 0 &&
    !base.costReport.mixedCurrencies &&
    !clone.costReport.mixedCurrencies &&
    base.costReport.primaryCurrency === clone.costReport.primaryCurrency;

  const totalCostDelta = costComparable
    ? Math.round((clone.costReport.totalCost - base.costReport.totalCost) * 100) / 100
    : null;

  const totalCostDeltaPercent =
    costComparable && totalCostDelta !== null && base.costReport.totalCost > 0
      ? Math.round((totalCostDelta / base.costReport.totalCost) * 1000) / 10
      : null;

  const perUnitCostDelta = costComparable
    ? Math.round(
        (clone.costReport.totalCostPerUnitArea - base.costReport.totalCostPerUnitArea) * 100
      ) / 100
    : null;

  const categoryCostDeltas = {
    fungicide: costComparable
      ? Math.round(
          (clone.costReport.categoryTotals.fungicide -
            base.costReport.categoryTotals.fungicide) *
            100
        ) / 100
      : null,
    insecticide: costComparable
      ? Math.round(
          (clone.costReport.categoryTotals.insecticide -
            base.costReport.categoryTotals.insecticide) *
            100
        ) / 100
      : null,
    herbicide: costComparable
      ? Math.round(
          (clone.costReport.categoryTotals.herbicide -
            base.costReport.categoryTotals.herbicide) *
            100
        ) / 100
      : null,
  };

  const baseMap = buildKeyedTreatments(basePlan);
  const cloneMap = buildKeyedTreatments(clonePlan);
  const allKeys = Array.from(new Set([...baseMap.keys(), ...cloneMap.keys()]));

  allKeys.sort((a, b) => {
    const [numAStr, occAStr] = a.split('#');
    const [numBStr, occBStr] = b.split('#');
    const weightA = getTreatmentSortWeight(Number(numAStr));
    const weightB = getTreatmentSortWeight(Number(numBStr));
    if (weightA !== weightB) return weightA - weightB;
    return Number(occAStr) - Number(occBStr);
  });

  const treatmentDiffs: TreatmentDiffRow[] = allKeys.map((key) => {
    const baseEntry = baseMap.get(key) || null;
    const cloneEntry = cloneMap.get(key) || null;
    const treatmentNumber = baseEntry?.treatmentNumber ?? cloneEntry?.treatmentNumber ?? 1;

    const baseTr = baseEntry?.treatment || null;
    const cloneTr = cloneEntry?.treatment || null;

    const baseTrCostObj =
      baseEntry !== null ? base.costReport.treatmentCosts[baseEntry.index] : undefined;
    const cloneTrCostObj =
      cloneEntry !== null ? clone.costReport.treatmentCosts[cloneEntry.index] : undefined;

    const baseCost =
      baseTrCostObj && baseTrCostObj.pricedCount > 0 ? baseTrCostObj.totalCost : null;
    const cloneCost =
      cloneTrCostObj && cloneTrCostObj.pricedCount > 0 ? cloneTrCostObj.totalCost : null;

    const costDelta =
      costComparable && (baseCost !== null || cloneCost !== null)
        ? Math.round(((cloneCost ?? 0) - (baseCost ?? 0)) * 100) / 100
        : null;

    if (!baseTr && cloneTr) {
      return {
        key,
        treatmentNumber,
        status: 'added_in_clone',
        baseTreatment: null,
        cloneTreatment: cloneTr,
        baseIndex: null,
        cloneIndex: cloneEntry?.index ?? null,
        baseCost: null,
        cloneCost,
        costDelta,
        intervalBase: null,
        intervalClone: cloneTr.interval ?? 0,
        intervalChanged: false,
        addedProducts: cloneTr.products || [],
        removedProducts: [],
        rateChanges: [],
        unchangedProducts: [],
      };
    }

    if (baseTr && !cloneTr) {
      return {
        key,
        treatmentNumber,
        status: 'removed_in_clone',
        baseTreatment: baseTr,
        cloneTreatment: null,
        baseIndex: baseEntry?.index ?? null,
        cloneIndex: null,
        baseCost,
        cloneCost: null,
        costDelta,
        intervalBase: baseTr.interval ?? 0,
        intervalClone: null,
        intervalChanged: false,
        addedProducts: [],
        removedProducts: baseTr.products || [],
        rateChanges: [],
        unchangedProducts: [],
      };
    }

    // Both exist — diff products, rates, and interval
    const baseProducts = baseTr?.products || [];
    const cloneProducts = cloneTr?.products || [];

    const cloneByKey = new Map<string, Product[]>();
    cloneProducts.forEach((p) => {
      const k = normalizeProductNameKey(p.productName);
      const arr = cloneByKey.get(k) || [];
      arr.push(p);
      cloneByKey.set(k, arr);
    });

    const removedProducts: Product[] = [];
    const rateChanges: ProductRateDiff[] = [];
    const unchangedProducts: Product[] = [];

    baseProducts.forEach((bp) => {
      const k = normalizeProductNameKey(bp.productName);
      const candidates = cloneByKey.get(k);
      if (candidates && candidates.length > 0) {
        const matchedClone = candidates.shift()!;
        const baseRate = getRateForPlot(bp, plotType);
        const cloneRate = getRateForPlot(matchedClone, plotType);
        if (baseRate !== cloneRate) {
          rateChanges.push({
            productName: bp.productName,
            baseRate,
            cloneRate,
          });
        } else {
          unchangedProducts.push(bp);
        }
      } else {
        removedProducts.push(bp);
      }
    });

    const addedProducts: Product[] = [];
    cloneByKey.forEach((remaining) => {
      remaining.forEach((p) => addedProducts.push(p));
    });

    const intervalBase = baseTr?.interval ?? 0;
    const intervalClone = cloneTr?.interval ?? 0;
    const intervalChanged =
      treatmentNumber > -1 && intervalBase !== intervalClone;

    const isModified =
      addedProducts.length > 0 ||
      removedProducts.length > 0 ||
      rateChanges.length > 0 ||
      intervalChanged;

    return {
      key,
      treatmentNumber,
      status: isModified ? 'modified' : 'unchanged',
      baseTreatment: baseTr,
      cloneTreatment: cloneTr,
      baseIndex: baseEntry?.index ?? null,
      cloneIndex: cloneEntry?.index ?? null,
      baseCost,
      cloneCost,
      costDelta,
      intervalBase,
      intervalClone,
      intervalChanged,
      addedProducts,
      removedProducts,
      rateChanges,
      unchangedProducts,
    };
  });

  const changedTreatmentsCount = treatmentDiffs.filter(
    (d) => d.status !== 'unchanged'
  ).length;

  return {
    base,
    clone,
    costComparable,
    totalCostDelta,
    totalCostDeltaPercent,
    perUnitCostDelta,
    categoryCostDeltas,
    treatmentsDelta: clone.treatmentsCount - base.treatmentsCount,
    applicationsDelta: clone.applicationsCount - base.applicationsCount,
    resistanceIssuesDelta:
      clone.resistanceReport.issues.length - base.resistanceReport.issues.length,
    compatibilityIssuesDelta:
      clone.compatibilityReport.allIssues.length -
      base.compatibilityReport.allIssues.length,
    rotationExceededDelta:
      clone.rotationReport.exceededProducts.length -
      base.rotationReport.exceededProducts.length,
    totalRiskIssuesDelta:
      clone.totalRiskIssuesCount - base.totalRiskIssuesCount,
    treatmentDiffs,
    changedTreatmentsCount,
    hasAnyChanges: changedTreatmentsCount > 0,
  };
}
