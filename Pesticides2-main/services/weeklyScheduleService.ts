import { CropType, Plan, PlotType, Product, SavedPlan } from '../types';
import { getNumericAmountForArea } from './calculationService';
import { getManufacturer } from '../data/manufacturers';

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

export function getTodayDateISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDate(dateString?: string): Date | null {
  if (!dateString) return null;
  const isoMatch = dateString.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    const parsed = new Date(y, m - 1, d);
    if (
      parsed.getFullYear() === y &&
      parsed.getMonth() === m - 1 &&
      parsed.getDate() === d
    ) {
      return parsed;
    }
    return null;
  }
  const fallback = new Date(dateString);
  if (isNaN(fallback.getTime())) return null;
  return new Date(fallback.getFullYear(), fallback.getMonth(), fallback.getDate());
}

export function formatDateISO(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_SEEDLING_OFFSET_DAYS = -2;

export function isSeedlingTreatmentStage(
  cropType: CropType | undefined,
  treatmentNumber: number
): boolean {
  if (treatmentNumber !== -1) return false;
  return (
    cropType !== CropType.Beet &&
    cropType !== CropType.Carrot &&
    cropType !== CropType.Potato &&
    cropType !== CropType.Corn
  );
}

export function getSeedlingOffsetDays(
  treatment: Plan | undefined,
  cropType?: CropType
): number {
  if (!treatment || treatment.treatmentNumber !== -1) {
    return treatment?.interval || 0;
  }
  if (cropType && !isSeedlingTreatmentStage(cropType, treatment.treatmentNumber)) {
    return treatment.interval || 0;
  }
  return typeof treatment.interval === 'number' && treatment.interval !== 0
    ? treatment.interval
    : DEFAULT_SEEDLING_OFFSET_DAYS;
}

export function getCumulativeTreatmentDate(
  sowingDateString: string | undefined,
  plan: Plan[],
  treatmentIndex: number,
  cropType?: CropType
): Date | null {
  const baseDate = parseLocalDate(sowingDateString);
  if (!baseDate) return null;

  const target = plan[treatmentIndex];
  if (!target) return null;

  // Seedling treatment (-1 for seedling crops) is scheduled relative to transplanting date
  // (default: -2 days before transplanting) and must not shift post-transplanting dates.
  if (target.treatmentNumber === -1) {
    const isSeedling = cropType
      ? isSeedlingTreatmentStage(cropType, target.treatmentNumber)
      : typeof target.interval === 'number' && target.interval < 0;
    const offsetDays = isSeedling
      ? getSeedlingOffsetDays(target, cropType)
      : target.interval || 0;
    const result = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    result.setDate(result.getDate() + offsetDays);
    return result;
  }

  let totalDays = 0;
  for (let j = 0; j <= treatmentIndex; j++) {
    const item = plan[j];
    if (!item || item.treatmentNumber === -1) continue;
    totalDays += item.interval || 0;
  }
  const result = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  result.setDate(result.getDate() + totalDays);
  return result;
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
