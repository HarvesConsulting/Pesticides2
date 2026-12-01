import {
  CropData,
  CropType,
  OperationalPlan,
  OperationalTreatment,
  OperationalTreatmentStatus,
  Plan,
  PlotType,
  Product,
  SavedPlan,
  TankMixCompatibilityDatabase,
} from '../types';
import { getNumericAmountForArea } from './calculationService';
import { getManufacturer } from '../data/manufacturers';
import { CompatibilityIssueDetail } from './compatibilityService';
import { ResistanceIssue } from './resistanceService';
import {
  analyzeOperationalSystemRules,
  DEFAULT_SEEDLING_OFFSET_DAYS,
  formatDateISO,
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
  isSeedlingTreatmentStage,
  OperationalRuleViolation,
  parseLocalDate,
  resolveOperationalTreatmentDate,
} from './operationalRulesService';

export {
  DEFAULT_SEEDLING_OFFSET_DAYS,
  formatDateISO,
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
  isSeedlingTreatmentStage,
  parseLocalDate,
  resolveOperationalTreatmentDate,
};

export interface WeeklySprayProductItem {
  product: Product;
  rate: string;
  amount: { value: number; unit: string } | null;
  manufacturer: string;
}

export interface WeeklySprayEvent {
  id: string;
  planId: string;
  plan: SavedPlan;
  fieldName: string;
  cropType: CropType;
  hybridName?: string;
  plotType: PlotType;
  area: number;
  areaUnit: 'соток' | 'га';
  treatmentIndex: number;
  treatmentNumber: number;
  date: Date;
  dateISO: string;
  products: WeeklySprayProductItem[];
}

export interface WeeklyProductTotal {
  productName: string;
  product: Product;
  manufacturer: string;
  totalValue: number;
  unit: string;
}

export interface WeekScheduleBucket {
  weekKey: string; // e.g. "2026-W22"
  weekYear: number;
  weekNumber: number;
  weekStart: Date;
  weekEnd: Date;
  events: WeeklySprayEvent[];
  fieldsSummary: Array<{
    planId: string;
    fieldName: string;
    cropType: CropType;
    area: number;
    areaUnit: 'соток' | 'га';
  }>;
  productTotals: WeeklyProductTotal[];
}

// Date & seedling stage helpers re-exported from operationalRulesService.ts above.

export function getTodayDateISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getISOWeekInfo(date: Date): {
  weekYear: number;
  weekNumber: number;
  weekKey: string;
  weekStart: Date;
  weekEnd: Date;
} {
  const dayOfWeekMon0 = (date.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
  const weekStart = new Date(date.getFullYear(), date.getMonth(), date.getDate() - dayOfWeekMon0);
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);

  // Thursday in current week determines the ISO week-year and week number
  const thursday = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 3);
  const weekYear = thursday.getFullYear();
  const jan4 = new Date(weekYear, 0, 4);
  const jan4Mon0 = (jan4.getDay() + 6) % 7;
  const firstMonday = new Date(jan4.getFullYear(), jan4.getMonth(), jan4.getDate() - jan4Mon0);

  const diffDays = Math.round((weekStart.getTime() - firstMonday.getTime()) / 86400000);
  const weekNumber = Math.floor(diffDays / 7) + 1;
  const weekKey = `${weekYear}-W${String(weekNumber).padStart(2, '0')}`;

  return {
    weekYear,
    weekNumber,
    weekKey,
    weekStart,
    weekEnd,
  };
}

export function buildWeeklySchedules(savedPlans: SavedPlan[]): {
  weeks: WeekScheduleBucket[];
  plansWithoutDates: SavedPlan[];
  totalEvents: number;
} {
  const weekMap = new Map<
    string,
    {
      weekKey: string;
      weekYear: number;
      weekNumber: number;
      weekStart: Date;
      weekEnd: Date;
      events: WeeklySprayEvent[];
      fieldsMap: Map<
        string,
        {
          planId: string;
          fieldName: string;
          cropType: CropType;
          area: number;
          areaUnit: 'соток' | 'га';
        }
      >;
      productTotalsMap: Map<
        string,
        {
          productName: string;
          product: Product;
          manufacturer: string;
          totalValue: number;
          unit: string;
        }
      >;
    }
  >();

  const plansWithoutDates: SavedPlan[] = [];
  let totalEvents = 0;

  savedPlans.forEach((plan) => {
    const baseDate = parseLocalDate(plan.sowingDate);
    if (!baseDate) {
      plansWithoutDates.push(plan);
      return;
    }

    const fieldLabel = (plan.fieldName || '').trim() || plan.cropType;

    (plan.plan || []).forEach((treatment, treatmentIndex) => {
      if (!treatment || !treatment.products || treatment.products.length === 0) {
        return;
      }

      const eventDate = getCumulativeTreatmentDate(plan.sowingDate, plan.plan, treatmentIndex, plan.cropType);
      if (!eventDate) return;

      const dateISO = formatDateISO(eventDate);
      const { weekKey, weekYear, weekNumber, weekStart, weekEnd } = getISOWeekInfo(eventDate);

      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, {
          weekKey,
          weekYear,
          weekNumber,
          weekStart,
          weekEnd,
          events: [],
          fieldsMap: new Map(),
          productTotalsMap: new Map(),
        });
      }

      const bucket = weekMap.get(weekKey)!;

      const productItems: WeeklySprayProductItem[] = treatment.products.map((product) => {
        const rate = (plan.plotType === 'home' ? product.rateHome : product.rateField) || '';
        const amount = getNumericAmountForArea(rate, plan.area, plan.plotType);
        const manufacturer = getManufacturer(product.productName);

        if (amount) {
          let normalizedVal = amount.value;
          let normalizedUnit = amount.unit;
          if (normalizedUnit === 'kg') {
            normalizedVal *= 1000;
            normalizedUnit = 'g';
          } else if (normalizedUnit === 'l') {
            normalizedVal *= 1000;
            normalizedUnit = 'ml';
          }

          const existingTotal = bucket.productTotalsMap.get(product.productName);
          if (existingTotal && existingTotal.unit === normalizedUnit) {
            existingTotal.totalValue += normalizedVal;
          } else if (!existingTotal) {
            bucket.productTotalsMap.set(product.productName, {
              productName: product.productName,
              product,
              manufacturer,
              totalValue: normalizedVal,
              unit: normalizedUnit,
            });
          } else {
            // Different unit fallback keyed with unit suffix
            const unitKey = `${product.productName}__${normalizedUnit}`;
            const altExisting = bucket.productTotalsMap.get(unitKey);
            if (altExisting) {
              altExisting.totalValue += normalizedVal;
            } else {
              bucket.productTotalsMap.set(unitKey, {
                productName: product.productName,
                product,
                manufacturer,
                totalValue: normalizedVal,
                unit: normalizedUnit,
              });
            }
          }
        }

        return {
          product,
          rate,
          amount,
          manufacturer,
        };
      });

      bucket.events.push({
        id: `${plan.id}_${treatmentIndex}_${treatment.treatmentNumber}`,
        planId: plan.id,
        plan,
        fieldName: fieldLabel,
        cropType: plan.cropType,
        hybridName: plan.hybridName,
        plotType: plan.plotType,
        area: plan.area,
        areaUnit: plan.areaUnit,
        treatmentIndex,
        treatmentNumber: treatment.treatmentNumber,
        date: eventDate,
        dateISO,
        products: productItems,
      });

      if (!bucket.fieldsMap.has(plan.id)) {
        bucket.fieldsMap.set(plan.id, {
          planId: plan.id,
          fieldName: fieldLabel,
          cropType: plan.cropType,
          area: plan.area,
          areaUnit: plan.areaUnit,
        });
      }

      totalEvents += 1;
    });
  });

  const weeks: WeekScheduleBucket[] = Array.from(weekMap.values())
    .sort((a, b) => a.weekStart.getTime() - b.weekStart.getTime())
    .map((bucket) => ({
      weekKey: bucket.weekKey,
      weekYear: bucket.weekYear,
      weekNumber: bucket.weekNumber,
      weekStart: bucket.weekStart,
      weekEnd: bucket.weekEnd,
      events: bucket.events.sort((a, b) => {
        if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        const fieldCmp = a.fieldName.localeCompare(b.fieldName);
        if (fieldCmp !== 0) return fieldCmp;
        return a.treatmentNumber - b.treatmentNumber;
      }),
      fieldsSummary: Array.from(bucket.fieldsMap.values()).sort((a, b) =>
        a.fieldName.localeCompare(b.fieldName)
      ),
      productTotals: Array.from(bucket.productTotalsMap.values()).sort((a, b) =>
        a.productName.localeCompare(b.productName)
      ),
    }));

  return {
    weeks,
    plansWithoutDates,
    totalEvents,
  };
}

export interface OperationalPlanVerificationReport {
  isVerified: boolean;
  compatibilityErrorCount: number;
  compatibilityWarningCount: number;
  resistanceErrorCount: number;
  resistanceWarningCount: number;
  rotationViolationCount: number;
  ruleErrorCount: number;
  ruleWarningCount: number;
  totalErrorCount: number;
  totalWarningCount: number;
  compatibilityIssuesByTreatment: Record<number, CompatibilityIssueDetail[]>;
  resistanceIssuesByTreatment: Record<number, ResistanceIssue[]>;
  rotationViolationsByTreatment: Record<
    number,
    Array<{ productName: string; count: number; maxAllowed: number }>
  >;
  systemRuleIssues: OperationalRuleViolation[];
  systemRuleIssuesByTreatment: Record<number, OperationalRuleViolation[]>;
}

export function verifyOperationalPlan(
  operationalPlan: OperationalPlan,
  compatibilityDb?: TankMixCompatibilityDatabase,
  effectiveCropData?: Record<CropType, CropData>
): OperationalPlanVerificationReport {
  return analyzeOperationalSystemRules(operationalPlan, compatibilityDb, effectiveCropData);
}

export interface OperationalWeeklySprayEvent {
  id: string;
  operationalPlanId: string;
  operationalPlan: OperationalPlan;
  basePlan?: SavedPlan;
  fieldName: string;
  cropType: CropType;
  hybridName?: string;
  plotType: PlotType;
  area: number;
  effectiveArea: number;
  areaUnit: 'соток' | 'га';
  treatmentIndex: number;
  treatmentNumber: number;
  treatment: OperationalTreatment;
  baseTreatment?: Plan;
  date: Date;
  dateISO: string;
  baseDateISO: string | null;
  status: OperationalTreatmentStatus;
  products: WeeklySprayProductItem[];
  actualProductItems: WeeklySprayProductItem[];
  compatibilityIssues: CompatibilityIssueDetail[];
  resistanceIssues: ResistanceIssue[];
  rotationViolations: Array<{ productName: string; count: number; maxAllowed: number }>;
  systemRuleIssues: OperationalRuleViolation[];
}

export interface OperationalWeekScheduleBucket {
  weekKey: string;
  weekYear: number;
  weekNumber: number;
  weekStart: Date;
  weekEnd: Date;
  events: OperationalWeeklySprayEvent[];
  fieldsSummary: Array<{
    operationalPlanId: string;
    fieldName: string;
    cropType: CropType;
    area: number;
    areaUnit: 'соток' | 'га';
  }>;
  productTotals: WeeklyProductTotal[];
  statusCounts: Record<OperationalTreatmentStatus, number>;
}

export function buildOperationalWeeklySchedules(
  operationalPlans: OperationalPlan[],
  basePlans: SavedPlan[],
  compatibilityDb?: TankMixCompatibilityDatabase,
  effectiveCropData?: Record<CropType, CropData>
): {
  weeks: OperationalWeekScheduleBucket[];
  plansWithoutDates: OperationalPlan[];
  totalEvents: number;
  statusCounts: Record<OperationalTreatmentStatus, number>;
  verificationByPlanId: Record<string, OperationalPlanVerificationReport>;
} {
  const basePlanById = new Map<string, SavedPlan>();
  basePlans.forEach((bp) => basePlanById.set(bp.id, bp));

  const verificationByPlanId: Record<string, OperationalPlanVerificationReport> = {};
  const overallStatusCounts: Record<OperationalTreatmentStatus, number> = {
    planned: 0,
    planned_modified: 0,
    executed: 0,
    executed_modified: 0,
  };

  const weekMap = new Map<
    string,
    {
      weekKey: string;
      weekYear: number;
      weekNumber: number;
      weekStart: Date;
      weekEnd: Date;
      events: OperationalWeeklySprayEvent[];
      fieldsMap: Map<
        string,
        {
          operationalPlanId: string;
          fieldName: string;
          cropType: CropType;
          area: number;
          areaUnit: 'соток' | 'га';
        }
      >;
      productTotalsMap: Map<
        string,
        {
          productName: string;
          product: Product;
          manufacturer: string;
          totalValue: number;
          unit: string;
        }
      >;
      statusCounts: Record<OperationalTreatmentStatus, number>;
    }
  >();

  const plansWithoutDates: OperationalPlan[] = [];
  let totalEvents = 0;

  operationalPlans.forEach((opPlan) => {
    const verification = verifyOperationalPlan(opPlan, compatibilityDb, effectiveCropData);
    verificationByPlanId[opPlan.id] = verification;

    const basePlan = basePlanById.get(opPlan.basePlanId);
    const fieldLabel =
      (opPlan.fieldName || '').trim() ||
      (opPlan.operationalName || '').trim() ||
      opPlan.cropType;

    let planHadAnyDatedEvent = false;

    (opPlan.plan || []).forEach((treatment, treatmentIndex) => {
      if (!treatment) return;
      const products = treatment.products || [];
      const actualProducts = treatment.actualProducts || [];
      if (products.length === 0 && actualProducts.length === 0) return;

      const { date, dateISO, baseDateISO } = resolveOperationalTreatmentDate(opPlan, treatmentIndex);
      if (!date || !dateISO) return;

      planHadAnyDatedEvent = true;

      // For weekly calendar placement, if executed on an actual date we still group by scheduled week
      // (or let user see actualDate inside card), keeping schedule week consistent with plan timeline.
      const { weekKey, weekYear, weekNumber, weekStart, weekEnd } = getISOWeekInfo(date);

      if (!weekMap.has(weekKey)) {
        weekMap.set(weekKey, {
          weekKey,
          weekYear,
          weekNumber,
          weekStart,
          weekEnd,
          events: [],
          fieldsMap: new Map(),
          productTotalsMap: new Map(),
          statusCounts: {
            planned: 0,
            planned_modified: 0,
            executed: 0,
            executed_modified: 0,
          },
        });
      }

      const bucket = weekMap.get(weekKey)!;
      const eventFieldName =
        treatment.isInterimTreatment && treatment.interimFieldName?.trim()
          ? treatment.interimFieldName.trim()
          : fieldLabel;
      const eventCropType =
        treatment.isInterimTreatment && treatment.interimCropType
          ? treatment.interimCropType
          : opPlan.cropType;
      const eventPlotType: PlotType =
        treatment.isInterimTreatment && treatment.interimPlotType
          ? treatment.interimPlotType
          : opPlan.plotType;
      const eventArea =
        treatment.isInterimTreatment &&
        typeof treatment.interimArea === 'number' &&
        treatment.interimArea > 0
          ? treatment.interimArea
          : opPlan.area;
      const eventAreaUnit: 'соток' | 'га' =
        treatment.isInterimTreatment && treatment.interimAreaUnit
          ? treatment.interimAreaUnit
          : opPlan.areaUnit;

      const effectiveArea =
        treatment.status === 'executed_modified' &&
        typeof treatment.actualArea === 'number' &&
        treatment.actualArea > 0
          ? treatment.actualArea
          : eventArea;

      const mapProducts = (list: Product[], calcArea: number): WeeklySprayProductItem[] =>
        list.map((product) => {
          const rate = (eventPlotType === 'home' ? product.rateHome : product.rateField) || '';
          const amount = getNumericAmountForArea(rate, calcArea, eventPlotType);
          const manufacturer = getManufacturer(product.productName);
          return { product, rate, amount, manufacturer };
        });

      const plannedItems = mapProducts(products, eventArea);
      const actualItems =
        treatment.status === 'executed_modified' && actualProducts.length > 0
          ? mapProducts(actualProducts, effectiveArea)
          : [];

      const activeItemsForTotals =
        treatment.isCancelled
          ? []
          : actualItems.length > 0
            ? actualItems
            : plannedItems;

      activeItemsForTotals.forEach(({ product, amount, manufacturer }) => {
        if (!amount) return;
        let normalizedVal = amount.value;
        let normalizedUnit = amount.unit;
        if (normalizedUnit === 'kg') {
          normalizedVal *= 1000;
          normalizedUnit = 'g';
        } else if (normalizedUnit === 'l') {
          normalizedVal *= 1000;
          normalizedUnit = 'ml';
        }

        const existingTotal = bucket.productTotalsMap.get(product.productName);
        if (existingTotal && existingTotal.unit === normalizedUnit) {
          existingTotal.totalValue += normalizedVal;
        } else if (!existingTotal) {
          bucket.productTotalsMap.set(product.productName, {
            productName: product.productName,
            product,
            manufacturer,
            totalValue: normalizedVal,
            unit: normalizedUnit,
          });
        } else {
          const unitKey = `${product.productName}__${normalizedUnit}`;
          const altExisting = bucket.productTotalsMap.get(unitKey);
          if (altExisting) {
            altExisting.totalValue += normalizedVal;
          } else {
            bucket.productTotalsMap.set(unitKey, {
              productName: product.productName,
              product,
              manufacturer,
              totalValue: normalizedVal,
              unit: normalizedUnit,
            });
          }
        }
      });

      const status: OperationalTreatmentStatus = treatment.status || 'planned';
      bucket.statusCounts[status] = (bucket.statusCounts[status] || 0) + 1;
      overallStatusCounts[status] = (overallStatusCounts[status] || 0) + 1;

      const baseTreatment =
        typeof treatment.baseTreatmentIndex === 'number' &&
        treatment.baseTreatmentIndex >= 0 &&
        treatment.baseTreatmentIndex < (opPlan.basePlanSnapshot || []).length
          ? opPlan.basePlanSnapshot[treatment.baseTreatmentIndex]
          : undefined;

      bucket.events.push({
        id: `${opPlan.id}_${treatment.operationalId || treatmentIndex}`,
        operationalPlanId: opPlan.id,
        operationalPlan: opPlan,
        basePlan,
        fieldName: eventFieldName,
        cropType: eventCropType,
        hybridName: opPlan.hybridName,
        plotType: eventPlotType,
        area: eventArea,
        effectiveArea,
        areaUnit: eventAreaUnit,
        treatmentIndex,
        treatmentNumber: treatment.treatmentNumber,
        treatment,
        baseTreatment,
        date,
        dateISO,
        baseDateISO,
        status,
        products: plannedItems,
        actualProductItems: actualItems,
        compatibilityIssues: verification.compatibilityIssuesByTreatment[treatmentIndex] || [],
        resistanceIssues: verification.resistanceIssuesByTreatment[treatmentIndex] || [],
        rotationViolations: verification.rotationViolationsByTreatment[treatmentIndex] || [],
        systemRuleIssues: verification.systemRuleIssuesByTreatment[treatmentIndex] || [],
      });

      const fieldSummaryKey = `${opPlan.id}::${eventFieldName}::${eventCropType}::${eventArea}::${eventAreaUnit}`;
      if (!bucket.fieldsMap.has(fieldSummaryKey)) {
        bucket.fieldsMap.set(fieldSummaryKey, {
          operationalPlanId: opPlan.id,
          fieldName: eventFieldName,
          cropType: eventCropType,
          area: eventArea,
          areaUnit: eventAreaUnit,
        });
      }

      totalEvents += 1;
    });

    if (!planHadAnyDatedEvent && !parseLocalDate(opPlan.sowingDate)) {
      plansWithoutDates.push(opPlan);
    }
  });

  const weeks: OperationalWeekScheduleBucket[] = Array.from(weekMap.values())
    .sort((a, b) => a.weekStart.getTime() - b.weekStart.getTime())
    .map((bucket) => ({
      weekKey: bucket.weekKey,
      weekYear: bucket.weekYear,
      weekNumber: bucket.weekNumber,
      weekStart: bucket.weekStart,
      weekEnd: bucket.weekEnd,
      events: bucket.events.sort((a, b) => {
        if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
        const fieldCmp = a.fieldName.localeCompare(b.fieldName);
        if (fieldCmp !== 0) return fieldCmp;
        return a.treatmentNumber - b.treatmentNumber;
      }),
      fieldsSummary: Array.from(bucket.fieldsMap.values()).sort((a, b) =>
        a.fieldName.localeCompare(b.fieldName)
      ),
      productTotals: Array.from(bucket.productTotalsMap.values()).sort((a, b) =>
        a.productName.localeCompare(b.productName)
      ),
      statusCounts: bucket.statusCounts,
    }));

  return {
    weeks,
    plansWithoutDates,
    totalEvents,
    statusCounts: overallStatusCounts,
    verificationByPlanId,
  };
}

