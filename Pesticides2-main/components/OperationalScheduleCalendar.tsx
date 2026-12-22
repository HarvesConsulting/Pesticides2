import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CropType,
  OperationalPlan,
  OperationalTreatmentStatus,
  Product,
  ProductStockEntry,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  formatDateISO,
  getISOWeekInfo,
  getTodayDateISO,
  OperationalWeekScheduleBucket,
  OperationalWeeklySprayEvent,
  parseLocalDate,
} from '../services/weeklyScheduleService';
import { formatAmount, localizeRate } from '../services/calculationService';
import { getProductResistanceSummary } from '../services/resistanceService';
import { evaluateSingleEventPhi } from '../services/phiService';
import {
  findProductStockEntry,
  toBaseDimensionAmount,
} from '../services/systemsAnalyticsService';
import {
  fromBaseDimensionAmount,
  rawUnitToPackUnit,
} from '../services/interimProcurementService';
import ResistanceClassBadge from './ResistanceClassBadge';

interface OperationalScheduleCalendarProps {
  weeks: OperationalWeekScheduleBucket[];
  operationalPlans: OperationalPlan[];
  productStock: ProductStockEntry[];
  actionBusyId: string | null;
  exportingPdfKey: string | null;
  selectedWeekFilter: string;
  onEditEvent: (ev: OperationalWeeklySprayEvent) => void;
  onQuickMarkExecuted: (ev: OperationalWeeklySprayEvent) => void;
  onOpenExecutionModal: (ev: OperationalWeeklySprayEvent) => void;
  onResetExecution: (opPlan: OperationalPlan, treatmentIndex: number) => void;
  onToggleCancel: (opPlan: OperationalPlan, treatmentIndex: number) => void;
  onOpenTankMix: (ev: OperationalWeeklySprayEvent) => void;
  onAddTreatmentOnDate: (dateISO: string, targetOpId?: string) => void;
  onOpenInterimModal: () => void;
  onExportWeekPdf: (week: OperationalWeekScheduleBucket, triggerKey: string) => void;
  getStageLabel: (cropType: CropType, treatmentNumber: number) => string;
  getStatusLabel: (status: OperationalTreatmentStatus) => string;
}

type CalendarSelection =
  | { type: 'day'; dateISO: string }
  | {
      type: 'week';
      weekKey: string;
      weekNumber: number;
      weekStartISO: string;
      weekEndISO: string;
    };

type InspectorTab = 'treatments' | 'products';

interface CalendarDayCell {
  date: Date;
  dateISO: string;
  inCurrentMonth: boolean;
  isToday: boolean;
  events: OperationalWeeklySprayEvent[];
}

interface CalendarWeekRow {
  weekKey: string;
  weekNumber: number;
  weekStart: Date;
  weekEnd: Date;
  weekStartISO: string;
  weekEndISO: string;
  days: CalendarDayCell[];
  eventCount: number;
}

interface AggregatedDemandRow {
  productName: string;
  product: Product;
  manufacturer: string;
  totalValue: number;
  unit: string;
  stockLabel: string | null;
  shortageLabel: string | null;
  stockState: 'sufficient' | 'shortage' | 'missing' | 'unknown';
  treatmentCount: number;
}

const WEEKDAYS_UK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const STATUS_CHIP_STYLE: Record<OperationalTreatmentStatus, string> = {
  planned:
    'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/90 dark:text-slate-200 dark:border-slate-700',
  planned_modified:
    'bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-800/70',
  executed:
    'bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/70',
  executed_modified:
    'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/70',
};

const STATUS_TEXT_STYLE: Record<OperationalTreatmentStatus, string> = {
  planned: 'text-slate-600 dark:text-slate-300',
  planned_modified: 'text-blue-700 dark:text-blue-300',
  executed: 'text-emerald-700 dark:text-emerald-300',
  executed_modified: 'text-amber-700 dark:text-amber-300',
};

const OperationalScheduleCalendar: React.FC<OperationalScheduleCalendarProps> = ({
  weeks,
  operationalPlans,
  productStock,
  actionBusyId,
  exportingPdfKey,
  selectedWeekFilter,
  onEditEvent,
  onQuickMarkExecuted,
  onOpenExecutionModal,
  onResetExecution,
  onToggleCancel,
  onOpenTankMix,
  onAddTreatmentOnDate,
  onOpenInterimModal,
  onExportWeekPdf,
  getStageLabel,
  getStatusLabel,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';
  const locale = isUk ? 'uk-UA' : 'en-US';
  const todayISO = useMemo(() => getTodayDateISO(), []);

  const allEvents = useMemo(() => {
    const list: OperationalWeeklySprayEvent[] = [];
    weeks.forEach((w) => {
      w.events.forEach((ev) => list.push(ev));
    });
    return list.sort((a, b) => {
      if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
      const fieldCmp = a.fieldName.localeCompare(b.fieldName);
      if (fieldCmp !== 0) return fieldCmp;
      return a.treatmentNumber - b.treatmentNumber;
    });
  }, [weeks]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, OperationalWeeklySprayEvent[]>();
    allEvents.forEach((ev) => {
      const existing = map.get(ev.dateISO);
      if (existing) {
        existing.push(ev);
      } else {
        map.set(ev.dateISO, [ev]);
      }
    });
    return map;
  }, [allEvents]);

  const weekBucketByKey = useMemo(() => {
    const map = new Map<string, OperationalWeekScheduleBucket>();
    weeks.forEach((w) => map.set(w.weekKey, w));
    return map;
  }, [weeks]);

  const activeMonths = useMemo(() => {
    const map = new Map<string, { year: number; month: number; count: number }>();
    allEvents.forEach((ev) => {
      const y = ev.date.getFullYear();
      const m = ev.date.getMonth();
      const key = `${y}-${String(m + 1).padStart(2, '0')}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { year: y, month: m, count: 1 });
      }
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => ({ key, ...val }));
  }, [allEvents]);

  const initialAnchor = useMemo(() => {
    const now = parseLocalDate(todayISO) || new Date();
    if (selectedWeekFilter !== 'ALL') {
      const targetWeek = weekBucketByKey.get(selectedWeekFilter);
      if (targetWeek) {
        return {
          year: targetWeek.weekStart.getFullYear(),
          month: targetWeek.weekStart.getMonth(),
          selection: {
            type: 'week' as const,
            weekKey: targetWeek.weekKey,
            weekNumber: targetWeek.weekNumber,
            weekStartISO: formatDateISO(targetWeek.weekStart),
            weekEndISO: formatDateISO(targetWeek.weekEnd),
          },
        };
      }
    }

    const todayMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const hasTodayMonth = activeMonths.some((m) => m.key === todayMonthKey);
    if (hasTodayMonth) {
      const todayEvents = eventsByDate.get(todayISO);
      if (todayEvents && todayEvents.length > 0) {
        return {
          year: now.getFullYear(),
          month: now.getMonth(),
          selection: { type: 'day' as const, dateISO: todayISO },
        };
      }
      const nextInMonth = allEvents.find(
        (ev) => ev.dateISO.startsWith(todayMonthKey) && ev.dateISO >= todayISO
      );
      const firstInMonth = allEvents.find((ev) => ev.dateISO.startsWith(todayMonthKey));
      const pick = nextInMonth || firstInMonth;
      return {
        year: now.getFullYear(),
        month: now.getMonth(),
        selection: { type: 'day' as const, dateISO: pick ? pick.dateISO : todayISO },
      };
    }

    const upcoming = allEvents.find((ev) => ev.dateISO >= todayISO);
    const fallbackEv = upcoming || allEvents[0];
    if (fallbackEv) {
      return {
        year: fallbackEv.date.getFullYear(),
        month: fallbackEv.date.getMonth(),
        selection: { type: 'day' as const, dateISO: fallbackEv.dateISO },
      };
    }

    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      selection: { type: 'day' as const, dateISO: todayISO },
    };
  }, [todayISO, selectedWeekFilter, weekBucketByKey, activeMonths, eventsByDate, allEvents]);

  const [viewYear, setViewYear] = useState<number>(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState<number>(initialAnchor.month);
  const [selection, setSelection] = useState<CalendarSelection>(initialAnchor.selection);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('treatments');
  const [addPlanId, setAddPlanId] = useState<string>(operationalPlans[0]?.id || '');
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);

  const hasAutoAlignedRef = useRef<boolean>(allEvents.length > 0);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  // Sync default addPlanId if plans change
  useEffect(() => {
    if (operationalPlans.length === 0) return;
    if (!operationalPlans.some((p) => p.id === addPlanId)) {
      setAddPlanId(operationalPlans[0].id);
    }
  }, [operationalPlans, addPlanId]);

  // If events arrive asynchronously after mount, snap once to the active season month
  useEffect(() => {
    if (!hasAutoAlignedRef.current && allEvents.length > 0) {
      hasAutoAlignedRef.current = true;
      setViewYear(initialAnchor.year);
      setViewMonth(initialAnchor.month);
      setSelection(initialAnchor.selection);
    }
  }, [allEvents.length, initialAnchor]);

  // Respond when the top toolbar's Week filter dropdown changes
  useEffect(() => {
    if (selectedWeekFilter === 'ALL') return;
    const targetWeek = weekBucketByKey.get(selectedWeekFilter);
    if (!targetWeek) return;
    setViewYear(targetWeek.weekStart.getFullYear());
    setViewMonth(targetWeek.weekStart.getMonth());
    setSelection({
      type: 'week',
      weekKey: targetWeek.weekKey,
      weekNumber: targetWeek.weekNumber,
      weekStartISO: formatDateISO(targetWeek.weekStart),
      weekEndISO: formatDateISO(targetWeek.weekEnd),
    });
  }, [selectedWeekFilter, weekBucketByKey]);

  const calendarWeeks = useMemo((): CalendarWeekRow[] => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);

    const firstDayMon0 = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(viewYear, viewMonth, 1 - firstDayMon0);

    const lastDayMon0 = (lastOfMonth.getDay() + 6) % 7;
    const gridEnd = new Date(viewYear, viewMonth + 1, 0 + (6 - lastDayMon0));

    const rows: CalendarWeekRow[] = [];
    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());

    while (cursor.getTime() <= gridEnd.getTime()) {
      const weekStart = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      const info = getISOWeekInfo(weekStart);
      const days: CalendarDayCell[] = [];
      let eventCount = 0;

      for (let i = 0; i < 7; i++) {
        const dayDate = new Date(
          weekStart.getFullYear(),
          weekStart.getMonth(),
          weekStart.getDate() + i
        );
        const dateISO = formatDateISO(dayDate);
        const dayEvents = eventsByDate.get(dateISO) || [];
        eventCount += dayEvents.length;
        days.push({
          date: dayDate,
          dateISO,
          inCurrentMonth: dayDate.getMonth() === viewMonth,
          isToday: dateISO === todayISO,
          events: dayEvents,
        });
      }

      rows.push({
        weekKey: info.weekKey,
        weekNumber: info.weekNumber,
        weekStart: info.weekStart,
        weekEnd: info.weekEnd,
        weekStartISO: formatDateISO(info.weekStart),
        weekEndISO: formatDateISO(info.weekEnd),
        days,
        eventCount,
      });

      cursor.setDate(cursor.getDate() + 7);
    }

    return rows;
  }, [viewYear, viewMonth, eventsByDate, todayISO]);

  const monthEventCount = useMemo(() => {
    const prefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    return allEvents.filter((ev) => ev.dateISO.startsWith(prefix)).length;
  }, [allEvents, viewYear, viewMonth]);

  const selectedEvents = useMemo((): OperationalWeeklySprayEvent[] => {
    if (selection.type === 'day') {
      return eventsByDate.get(selection.dateISO) || [];
    }
    return allEvents.filter(
      (ev) => ev.dateISO >= selection.weekStartISO && ev.dateISO <= selection.weekEndISO
    );
  }, [selection, eventsByDate, allEvents]);

  const selectedWeekBucket = useMemo((): OperationalWeekScheduleBucket | null => {
    if (selection.type === 'week') {
      return weekBucketByKey.get(selection.weekKey) || null;
    }
    const d = parseLocalDate(selection.dateISO);
    if (!d) return null;
    const info = getISOWeekInfo(d);
    return weekBucketByKey.get(info.weekKey) || null;
  }, [selection, weekBucketByKey]);

  // Days inside the selected week that have treatments (for quick drill-down pills)
  const selectedWeekDayBreakdown = useMemo(() => {
    if (selection.type !== 'week') return [];
    const start = parseLocalDate(selection.weekStartISO);
    if (!start) return [];
    const items: Array<{ date: Date; dateISO: string; count: number }> = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const iso = formatDateISO(d);
      const evs = eventsByDate.get(iso) || [];
      items.push({ date: d, dateISO: iso, count: evs.length });
    }
    return items;
  }, [selection, eventsByDate]);

  // Aggregate product demand + warehouse stock check for the exact selected Day or Week
  const demandSummary = useMemo(() => {
    const map = new Map<
      string,
      {
        productName: string;
        product: Product;
        manufacturer: string;
        totalValue: number;
        unit: string;
        treatmentIds: Set<string>;
      }
    >();

    const uniqueFieldKeys = new Set<string>();
    let totalHa = 0;
    let totalSotok = 0;
    let activeCount = 0;
    let executedCount = 0;

    selectedEvents.forEach((ev) => {
      if (ev.treatment.isCancelled) return;
      activeCount += 1;
      if (ev.status === 'executed' || ev.status === 'executed_modified') {
        executedCount += 1;
      }

      uniqueFieldKeys.add(`${ev.operationalPlanId}::${ev.fieldName}`);
      if (ev.areaUnit === 'га') {
        totalHa += ev.effectiveArea;
      } else {
        totalSotok += ev.effectiveArea;
      }

      const activeItems =
        ev.status === 'executed_modified' && ev.actualProductItems.length > 0
          ? ev.actualProductItems
          : ev.products;

      activeItems.forEach(({ product, amount, manufacturer }) => {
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

        const key = `${product.productName}__${normalizedUnit}`;
        const existing = map.get(key);
        if (existing) {
          existing.totalValue += normalizedVal;
          existing.treatmentIds.add(ev.id);
        } else {
          map.set(key, {
            productName: product.productName,
            product,
            manufacturer,
            totalValue: normalizedVal,
            unit: normalizedUnit,
            treatmentIds: new Set([ev.id]),
          });
        }
      });
    });

    const rows: AggregatedDemandRow[] = Array.from(map.values())
      .sort((a, b) => a.productName.localeCompare(b.productName))
      .map((item) => {
        const stockEntry = findProductStockEntry(item.productName, productStock);
        if (!stockEntry) {
          return {
            productName: item.productName,
            product: item.product,
            manufacturer: item.manufacturer,
            totalValue: item.totalValue,
            unit: item.unit,
            stockLabel: null,
            shortageLabel: null,
            stockState: productStock.length > 0 ? 'missing' : 'unknown',
            treatmentCount: item.treatmentIds.size,
          };
        }

        const reqPackUnit = rawUnitToPackUnit(item.unit);
        const reqBase = toBaseDimensionAmount(item.totalValue, reqPackUnit);
        const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);

        if (!reqBase || !stockBase || reqBase.dimension !== stockBase.dimension) {
          return {
            productName: item.productName,
            product: item.product,
            manufacturer: item.manufacturer,
            totalValue: item.totalValue,
            unit: item.unit,
            stockLabel: `${stockEntry.quantity} ${stockEntry.unit}`,
            shortageLabel: null,
            stockState: 'unknown',
            treatmentCount: item.treatmentIds.size,
          };
        }

        const stockDisplay = formatAmount(
          stockBase.baseAmount,
          stockBase.dimension === 'mass' ? 'g' : 'ml',
          language
        );

        if (stockBase.baseAmount + 0.01 >= reqBase.baseAmount) {
          return {
            productName: item.productName,
            product: item.product,
            manufacturer: item.manufacturer,
            totalValue: item.totalValue,
            unit: item.unit,
            stockLabel: stockDisplay,
            shortageLabel: null,
            stockState: 'sufficient',
            treatmentCount: item.treatmentIds.size,
          };
        }

        const deficitBase = Math.max(0, reqBase.baseAmount - stockBase.baseAmount);
        const deficitDisplay = formatAmount(
          deficitBase,
          reqBase.dimension === 'mass' ? 'g' : 'ml',
          language
        );
        const inPack = fromBaseDimensionAmount(deficitBase, reqBase.dimension, stockEntry.unit);

        return {
          productName: item.productName,
          product: item.product,
          manufacturer: item.manufacturer,
          totalValue: item.totalValue,
          unit: item.unit,
          stockLabel: stockDisplay,
          shortageLabel: inPack.value > 0 ? deficitDisplay : deficitDisplay,
          stockState: 'shortage',
          treatmentCount: item.treatmentIds.size,
        };
      });

    return {
      rows,
      uniqueFieldsCount: uniqueFieldKeys.size,
      totalHa: Math.round(totalHa * 100) / 100,
      totalSotok: Math.round(totalSotok * 100) / 100,
      activeCount,
      executedCount,
    };
  }, [selectedEvents, productStock, language]);

  const formatMonthTitle = (year: number, month: number): string => {
    const label = new Date(year, month, 1).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const formatShortMonthPill = (year: number, month: number): string => {
    const label = new Date(year, month, 1).toLocaleDateString(locale, {
      month: 'short',
      year: year !== viewYear ? '2-digit' : undefined,
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const formatShortDate = (date: Date): string =>
    date.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const formatFullDayTitle = (dateISO: string): string => {
    const d = parseLocalDate(dateISO);
    if (!d) return dateISO;
    const label = d.toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const formatDayHeader = (date: Date): string =>
    date.toLocaleDateString(locale, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });

  const formatISOShort = (iso?: string): string => {
    const d = parseLocalDate(iso);
    return d ? formatShortDate(d) : iso || '—';
  };

  const navigateMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const jumpToToday = () => {
    const now = parseLocalDate(todayISO) || new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelection({ type: 'day', dateISO: todayISO });
  };

  const handleSelectDay = (dateISO: string, eventId?: string) => {
    const d = parseLocalDate(dateISO);
    if (d && (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth)) {
      setViewYear(d.getFullYear());
      setViewMonth(d.getMonth());
    }
    setSelection({ type: 'day', dateISO });
    setHighlightedEventId(eventId || null);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleSelectWeek = (row: {
    weekKey: string;
    weekNumber: number;
    weekStartISO: string;
    weekEndISO: string;
  }) => {
    setSelection({
      type: 'week',
      weekKey: row.weekKey,
      weekNumber: row.weekNumber,
      weekStartISO: row.weekStartISO,
      weekEndISO: row.weekEndISO,
    });
    setHighlightedEventId(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleExpandDayToWeek = () => {
    if (selection.type !== 'day') return;
    const d = parseLocalDate(selection.dateISO);
    if (!d) return;
    const info = getISOWeekInfo(d);
    handleSelectWeek({
      weekKey: info.weekKey,
      weekNumber: info.weekNumber,
      weekStartISO: formatDateISO(info.weekStart),
      weekEndISO: formatDateISO(info.weekEnd),
    });
  };

  const targetDateForQuickAdd =
    selection.type === 'day' ? selection.dateISO : selection.weekStartISO;

  const weekdays = isUk ? WEEKDAYS_UK : WEEKDAYS_EN;

  const selectedDayWeekNumber = useMemo(() => {
    if (selection.type !== 'day') return null;
    const d = parseLocalDate(selection.dateISO);
    return d ? getISOWeekInfo(d).weekNumber : null;
  }, [selection]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.42fr)_minmax(390px,1fr)] gap-5 items-start">
      {/* LEFT: Interactive Month Calendar Grid */}
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden">
        {/* Calendar Top Toolbar */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                aria-label={isUk ? 'Попередній місяць' : 'Previous month'}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>

              <div className="min-w-[165px] text-center">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight">
                  {formatMonthTitle(viewYear, viewMonth)}
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {isUk
                    ? `Заплановано за місяць: ${monthEventCount}`
                    : `Treatments this month: ${monthEventCount}`}
                </div>
              </div>

              <button
                type="button"
                onClick={() => navigateMonth(1)}
                aria-label={isUk ? 'Наступний місяць' : 'Next month'}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={jumpToToday}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap transition-colors"
              >
                {isUk ? 'Сьогодні' : 'Today'}
              </button>
            </div>
          </div>

          {/* Season Months Quick-Jump Strip */}
          {activeMonths.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 mr-1">
                {isUk ? 'Сезон:' : 'Season:'}
              </span>
              {activeMonths.map((m) => {
                const isActive = m.year === viewYear && m.month === viewMonth;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setViewYear(m.year);
                      setViewMonth(m.month);
                      const firstInMonth = allEvents.find((ev) => ev.dateISO.startsWith(m.key));
                      if (firstInMonth) {
                        setSelection({ type: 'day', dateISO: firstInMonth.dateISO });
                      }
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                      isActive
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                    }`}
                  >
                    {formatShortMonthPill(m.year, m.month)} ({m.count})
                  </button>
                );
              })}
            </div>
          )}

          {/* Clean unboxed interaction hint & status legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              {isUk
                ? 'Натисніть на день або номер тижня зліва, щоб відкрити обробки та потребу в препаратах.'
                : 'Click any day or week number on the left to inspect treatments and product demand.'}
            </span>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium">
              <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-200 border border-slate-400 dark:bg-slate-700 dark:border-slate-500" />
                {t('opStatusPlanned')}
              </span>
              <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-100 border border-blue-400 dark:bg-blue-900 dark:border-blue-500" />
                {t('opStatusPlannedModified')}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-100 border border-emerald-500 dark:bg-emerald-900 dark:border-emerald-500" />
                {t('opStatusExecuted')}
              </span>
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-100 border border-amber-500 dark:bg-amber-900 dark:border-amber-500" />
                {t('opStatusExecutedModified')}
              </span>
            </div>
          </div>
        </div>

        {/* Calendar Grid Header */}
        <div className="overflow-x-auto">
          <div className="min-w-[600px]">
            <div className="grid grid-cols-[54px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1424]">
              <div className="py-2 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-800">
                {isUk ? 'Тиж.' : 'Wk'}
              </div>
              {weekdays.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`py-2 text-center text-xs font-semibold ${
                    idx >= 5
                      ? 'text-slate-500 dark:text-slate-400'
                      : 'text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            {/* Calendar Weeks */}
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {calendarWeeks.map((weekRow) => {
                const isWeekSelected =
                  selection.type === 'week' && selection.weekKey === weekRow.weekKey;
                return (
                  <div
                    key={weekRow.weekKey}
                    className={`grid grid-cols-[54px_repeat(7,minmax(0,1fr))] transition-colors ${
                      isWeekSelected
                        ? 'bg-teal-50/45 dark:bg-teal-950/25'
                        : ''
                    }`}
                  >
                    {/* Clickable Week Selector Cell */}
                    <button
                      type="button"
                      onClick={() => handleSelectWeek(weekRow)}
                      title={
                        isUk
                          ? `Обрати весь тиждень ${weekRow.weekNumber} (${formatShortDate(
                              weekRow.weekStart
                            )} – ${formatShortDate(weekRow.weekEnd)})`
                          : `Select full week ${weekRow.weekNumber}`
                      }
                      className={`flex flex-col items-center justify-center gap-1 p-1.5 border-r border-slate-200 dark:border-slate-800 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 ${
                        isWeekSelected
                          ? 'bg-teal-600 text-white'
                          : weekRow.eventCount > 0
                            ? 'bg-slate-50/90 dark:bg-[#0e1526] text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                            : 'bg-slate-50/40 dark:bg-[#0c1220] text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <span className="text-xs font-bold tabular-nums">
                        {isUk ? `Т${weekRow.weekNumber}` : `W${weekRow.weekNumber}`}
                      </span>
                      {weekRow.eventCount > 0 && (
                        <span
                          className={`text-[10px] font-semibold tabular-nums ${
                            isWeekSelected
                              ? 'text-teal-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {weekRow.eventCount}
                        </span>
                      )}
                    </button>

                    {/* 7 Day Cells */}
                    {weekRow.days.map((dayCell, dayIdx) => {
                      const isDaySelected =
                        selection.type === 'day' && selection.dateISO === dayCell.dateISO;
                      const visibleEvents = dayCell.events.slice(0, 3);
                      const hiddenCount = Math.max(0, dayCell.events.length - visibleEvents.length);

                      return (
                        <div
                          key={dayCell.dateISO}
                          role="button"
                          tabIndex={0}
                          onClick={() => handleSelectDay(dayCell.dateISO)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleSelectDay(dayCell.dateISO);
                            }
                          }}
                          className={`group relative min-h-[92px] sm:min-h-[104px] p-1.5 flex flex-col gap-1 border-r last:border-r-0 border-slate-100 dark:border-slate-800/80 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 ${
                            isDaySelected
                              ? 'bg-teal-50/75 dark:bg-teal-950/40 ring-2 ring-inset ring-teal-600 dark:ring-teal-500'
                              : !dayCell.inCurrentMonth
                                ? 'bg-slate-50/60 dark:bg-[#0b1120] hover:bg-slate-100/70 dark:hover:bg-slate-800/35'
                                : dayIdx >= 5
                                  ? 'bg-slate-50/30 dark:bg-[#0e1628] hover:bg-teal-50/35 dark:hover:bg-slate-800/40'
                                  : 'bg-white dark:bg-[#11192b] hover:bg-teal-50/35 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          {/* Day number & quick count */}
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`inline-flex items-center justify-center min-w-[24px] h-6 px-1 rounded-md text-xs font-bold tabular-nums ${
                                dayCell.isToday
                                  ? 'bg-teal-600 text-white'
                                  : dayCell.inCurrentMonth
                                    ? 'text-slate-800 dark:text-slate-100'
                                    : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {dayCell.date.getDate()}
                            </span>

                            <div className="flex items-center gap-1">
                              {dayCell.events.length > 0 && (
                                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                  {dayCell.events.length}
                                </span>
                              )}
                              {operationalPlans.length > 0 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectDay(dayCell.dateISO);
                                    onAddTreatmentOnDate(dayCell.dateISO, addPlanId || undefined);
                                  }}
                                  title={
                                    isUk
                                      ? `Додати обробку на ${formatShortDate(dayCell.date)}`
                                      : `Add treatment on ${formatShortDate(dayCell.date)}`
                                  }
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-5 h-5 rounded bg-teal-600/90 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center justify-center transition-opacity"
                                >
                                  +
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Compact Event Items */}
                          <div className="flex flex-col gap-1 min-w-0">
                            {visibleEvents.map((ev) => {
                              const isCancelled = Boolean(ev.treatment.isCancelled);
                              const hasAlert =
                                !isCancelled &&
                                (ev.compatibilityIssues.length > 0 ||
                                  ev.resistanceIssues.length > 0 ||
                                  ev.rotationViolations.length > 0 ||
                                  (ev.systemRuleIssues || []).length > 0);

                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleSelectDay(dayCell.dateISO, ev.id);
                                  }}
                                  title={`${ev.fieldName} · ${t(ev.cropType)} · ${getStageLabel(
                                    ev.cropType,
                                    ev.treatmentNumber
                                  )}`}
                                  className={`w-full text-left px-1.5 py-0.5 rounded border text-[11px] leading-tight truncate transition-colors ${
                                    isCancelled
                                      ? 'bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 line-through'
                                      : STATUS_CHIP_STYLE[ev.status]
                                  }`}
                                >
                                  {hasAlert && (
                                    <span
                                      className="text-rose-600 dark:text-rose-400 font-bold mr-0.5"
                                      aria-hidden="true"
                                    >
                                      !
                                    </span>
                                  )}
                                  <span className="font-semibold">{ev.fieldName}</span>
                                  <span className="opacity-75">
                                    {' '}
                                    · {ev.treatmentNumber > 0 ? `#${ev.treatmentNumber}` : getStageLabel(ev.cropType, ev.treatmentNumber)}
                                  </span>
                                </button>
                              );
                            })}
                            {hiddenCount > 0 && (
                              <span className="text-[10px] font-semibold text-teal-700 dark:text-teal-300 px-1 tabular-nums">
                                +{hiddenCount} {isUk ? 'ще' : 'more'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT: Interactive Day / Week Detail & Operational Inspector */}
      <div
        ref={inspectorRef}
        className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden flex flex-col"
      >
        {/* Inspector Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424] space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {selection.type === 'day'
                  ? isUk
                    ? 'Обраний день'
                    : 'Selected day'
                  : isUk
                    ? `Обраний тиждень · ${t('weekLabel')} ${selection.weekNumber}`
                    : `Selected week · ${t('weekLabel')} ${selection.weekNumber}`}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug mt-0.5 tabular-nums">
                {selection.type === 'day'
                  ? formatFullDayTitle(selection.dateISO)
                  : `${formatISOShort(selection.weekStartISO)} – ${formatISOShort(
                      selection.weekEndISO
                    )}`}
              </h3>
            </div>

            {selection.type === 'day' && selectedDayWeekNumber !== null && (
              <button
                type="button"
                onClick={handleExpandDayToWeek}
                className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-700 bg-white dark:bg-[#11192b] hover:bg-teal-50 dark:hover:bg-teal-950/40 text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap shrink-0 transition-colors"
              >
                {isUk
                  ? `Весь тиждень Т${selectedDayWeekNumber} →`
                  : `Full week W${selectedDayWeekNumber} →`}
              </button>
            )}
          </div>

          {/* Quiet Summary Metadata Strip (unboxed text with · separators) */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              <strong className="text-slate-900 dark:text-white">{selectedEvents.length}</strong>{' '}
              {isUk ? 'обробок' : 'treatments'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-emerald-700 dark:text-emerald-400">
                {demandSummary.executedCount}
              </strong>{' '}
              {isUk ? 'виконано' : 'executed'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-900 dark:text-white">
                {demandSummary.uniqueFieldsCount}
              </strong>{' '}
              {isUk ? 'полів' : 'fields'}
            </span>
            {(demandSummary.totalHa > 0 || demandSummary.totalSotok > 0) && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {demandSummary.totalHa > 0 ? `${demandSummary.totalHa} га` : ''}
                  {demandSummary.totalHa > 0 && demandSummary.totalSotok > 0 ? ' + ' : ''}
                  {demandSummary.totalSotok > 0 ? `${demandSummary.totalSotok} соток` : ''}
                </span>
              </>
            )}
          </div>

          {/* Week Mode: Quick Day Drill-Down Buttons */}
          {selection.type === 'week' && selectedWeekDayBreakdown.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 pt-0.5">
              {selectedWeekDayBreakdown.map((item) => (
                <button
                  key={item.dateISO}
                  type="button"
                  onClick={() => handleSelectDay(item.dateISO)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums transition-colors ${
                    item.count > 0
                      ? 'bg-white dark:bg-[#11192b] border border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                      : 'bg-transparent border border-slate-200/80 dark:border-slate-800 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                  }`}
                >
                  {formatDayHeader(item.date)}
                  {item.count > 0 ? ` (${item.count})` : ''}
                </button>
              ))}
            </div>
          )}

          {/* Quick Operational Actions Row */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {operationalPlans.length > 0 && (
              <>
                {operationalPlans.length > 1 && (
                  <select
                    value={addPlanId}
                    onChange={(e) => setAddPlanId(e.target.value)}
                    aria-label={t('fieldNameLabel')}
                    className="min-h-[36px] max-w-[175px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] text-xs font-medium text-slate-800 dark:text-slate-200 truncate"
                  >
                    {operationalPlans.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.fieldName || t(op.cropType)}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAddTreatmentOnDate(targetDateForQuickAdd, addPlanId || undefined)
                  }
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                >
                  + {isUk ? 'Додати обробку' : 'Add treatment'}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onOpenInterimModal}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700/70 bg-white dark:bg-[#11192b] hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold whitespace-nowrap transition-colors"
            >
              + {isUk ? 'Проміжна' : 'Interim'}
            </button>

            {selectedWeekBucket && (
              <button
                type="button"
                disabled={exportingPdfKey !== null}
                onClick={() =>
                  onExportWeekPdf(selectedWeekBucket, `cal-${selectedWeekBucket.weekKey}`)
                }
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold whitespace-nowrap disabled:opacity-50 transition-colors"
              >
                {exportingPdfKey === `cal-${selectedWeekBucket.weekKey}`
                  ? t('exportingPdfBtn')
                  : isUk
                    ? `PDF тижня Т${selectedWeekBucket.weekNumber}`
                    : `Week W${selectedWeekBucket.weekNumber} PDF`}
              </button>
            )}
          </div>

          {/* Inspector Internal Segmented Control: Treatments vs Product Demand */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#162038]">
            <button
              type="button"
              onClick={() => setInspectorTab('treatments')}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold tabular-nums transition-colors whitespace-nowrap ${
                inspectorTab === 'treatments'
                  ? 'bg-white dark:bg-[#11192b] text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isUk ? `Обробки (${selectedEvents.length})` : `Treatments (${selectedEvents.length})`}
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('products')}
              className={`min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold tabular-nums transition-colors whitespace-nowrap ${
                inspectorTab === 'products'
                  ? 'bg-white dark:bg-[#11192b] text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {isUk
                ? `Потреба в препаратах (${demandSummary.rows.length})`
                : `Product demand (${demandSummary.rows.length})`}
            </button>
          </div>
        </div>

        {/* Inspector Body */}
        <div className="p-4 sm:p-5 space-y-3.5 max-h-[760px] overflow-y-auto">
          {selectedEvents.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {selection.type === 'day'
                  ? isUk
                    ? 'На обраний день обробок не заплановано.'
                    : 'No treatments scheduled for this day.'
                  : isUk
                    ? 'На обраний тиждень обробок не заплановано.'
                    : 'No treatments scheduled for this week.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isUk
                  ? 'Ви можете додати позапланову чи оперативну обробку на цю дату або обрати інший день у календарі.'
                  : 'You can schedule a new operational treatment on this date or select another day on the calendar.'}
              </p>
              {operationalPlans.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    onAddTreatmentOnDate(targetDateForQuickAdd, addPlanId || undefined)
                  }
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
                >
                  +{' '}
                  {isUk
                    ? `Додати обробку на ${formatISOShort(targetDateForQuickAdd)}`
                    : `Add treatment on ${formatISOShort(targetDateForQuickAdd)}`}
                </button>
              )}
            </div>
          ) : inspectorTab === 'products' ? (
            /* PRODUCT DEMAND & STOCK TAB */
            <div className="space-y-3">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {selection.type === 'day'
                  ? isUk
                    ? `Зведена потреба в препаратах на ${formatISOShort(
                        selection.dateISO
                      )} (без урахування скасованих обробок):`
                    : `Aggregated product demand for ${formatISOShort(
                        selection.dateISO
                      )} (excluding cancelled treatments):`
                  : isUk
                    ? `Зведена потреба в препаратах на тиждень Т${selection.weekNumber} (${formatISOShort(
                        selection.weekStartISO
                      )} – ${formatISOShort(selection.weekEndISO)}):`
                    : `Aggregated product demand for week W${selection.weekNumber}:`}
              </div>

              {demandSummary.rows.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                  {isUk
                    ? 'Для обраних обробок немає розрахованої потреби (можливо, обробки скасовані або норми вказані довідково).'
                    : 'No calculated product amounts for the selected treatments.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {demandSummary.rows.map((row) => {
                    const res = getProductResistanceSummary(row.product);
                    return (
                      <div
                        key={`${row.productName}-${row.unit}`}
                        className="p-3 bg-white dark:bg-[#11192b] hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-sm text-slate-900 dark:text-white">
                                {isUk
                                  ? row.product.productName
                                  : row.product.activeIngredientEN || row.product.productName}
                              </span>
                              {res.displayBadge && res.system && (
                                <ResistanceClassBadge
                                  system={res.system}
                                  codes={res.codes}
                                  label={res.displayBadge}
                                />
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {row.product.activeIngredient}
                              {row.manufacturer ? ` · ${row.manufacturer}` : ''}
                              {row.treatmentCount > 1
                                ? ` · ${row.treatmentCount} ${isUk ? 'обр.' : 'sprays'}`
                                : ''}
                            </div>
                          </div>

                          <div className="text-right shrink-0 tabular-nums">
                            <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {formatAmount(row.totalValue, row.unit, language)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {isUk ? 'потрібно' : 'required'}
                            </div>
                          </div>
                        </div>

                        {/* Warehouse stock check line */}
                        {row.stockState !== 'unknown' && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80 text-xs tabular-nums">
                            <span className="text-slate-500 dark:text-slate-400">
                              {isUk ? 'Склад:' : 'Stock:'}{' '}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {row.stockLabel || (isUk ? '0 (відсутній)' : '0 (none)')}
                              </strong>
                            </span>
                            {row.stockState === 'sufficient' ? (
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {isUk ? 'Достатньо на складі' : 'In stock'}
                              </span>
                            ) : row.stockState === 'shortage' ? (
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {isUk
                                  ? `Нестача: ${row.shortageLabel}`
                                  : `Shortage: ${row.shortageLabel}`}
                              </span>
                            ) : (
                              <span className="font-semibold text-rose-700 dark:text-rose-400">
                                {isUk ? 'Потрібна закупівля' : 'Purchase needed'}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* TREATMENTS & OPERATIONAL ACTIONS TAB */
            <div className="space-y-3">
              {selectedEvents.map((ev) => {
                const isBusy =
                  actionBusyId === `${ev.operationalPlanId}_${ev.treatmentIndex}`;
                const isCancelled = Boolean(ev.treatment.isCancelled);
                const isExecuted =
                  ev.status === 'executed' || ev.status === 'executed_modified';
                const isHighlighted = highlightedEventId === ev.id;

                const activeItems =
                  ev.status === 'executed_modified' && ev.actualProductItems.length > 0
                    ? ev.actualProductItems
                    : ev.products;
                const activeProducts = activeItems.map((i) => i.product);

                const systemRuleIssues = ev.systemRuleIssues || [];
                const alertCount =
                  ev.compatibilityIssues.length +
                  ev.resistanceIssues.length +
                  ev.rotationViolations.length +
                  systemRuleIssues.length;

                const phiIssues = !isCancelled
                  ? evaluateSingleEventPhi({
                      products: activeProducts,
                      eventDateISO: ev.dateISO,
                      sowingDate: ev.operationalPlan.sowingDate,
                      period: ev.operationalPlan.period,
                      harvestDateOverride: ev.operationalPlan.harvestDateOverride,
                      treatmentNumber: ev.treatmentNumber,
                    })
                  : [];

                return (
                  <div
                    key={ev.id}
                    className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                      isHighlighted
                        ? 'border-teal-500 bg-teal-50/35 dark:bg-teal-950/25'
                        : isCancelled
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0d1424] opacity-75'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0e1526]'
                    }`}
                  >
                    {/* Event Title & Clean Metadata Line */}
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                            {ev.fieldName}
                            <span className="font-medium text-slate-500 dark:text-slate-400">
                              {' '}
                              · {t(ev.cropType)}
                            </span>
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {selection.type === 'week' && (
                              <>
                                <span className="font-semibold text-slate-700 dark:text-slate-200">
                                  {formatDayHeader(ev.date)}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{getStageLabel(ev.cropType, ev.treatmentNumber)}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {ev.effectiveArea} {ev.areaUnit}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={`font-semibold ${STATUS_TEXT_STYLE[ev.status]}`}>
                              {isCancelled ? t('opCancelledBadge') : getStatusLabel(ev.status)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {ev.baseDateISO && ev.baseDateISO !== ev.dateISO && (
                        <div className="text-[11px] font-medium text-blue-700 dark:text-blue-300 tabular-nums">
                          {t('opBaseDateRef', { date: formatISOShort(ev.baseDateISO) })}
                        </div>
                      )}

                      {ev.treatment.modificationNote && (
                        <div className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#11192b] border border-slate-200/80 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                          <span className="font-semibold">{t('opModificationNoteLabel')}:</span>{' '}
                          {ev.treatment.modificationNote}
                        </div>
                      )}

                      {ev.treatment.executionNote && (
                        <div className="text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 rounded-lg px-2.5 py-1.5">
                          <span className="font-semibold">{t('opExecutionNoteLabel')}:</span>{' '}
                          {ev.treatment.executionNote}
                        </div>
                      )}
                    </div>

                    {/* Verification / PHI Warnings */}
                    {!isCancelled && (alertCount > 0 || phiIssues.length > 0) && (
                      <div className="rounded-lg border border-amber-200 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-2 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                        {alertCount > 0 && (
                          <div className="font-semibold">
                            {isUk
                              ? `Виявлено зауваження перевірки (${alertCount}) — перевірте перед обприскуванням.`
                              : `Verification warnings detected (${alertCount}).`}
                          </div>
                        )}
                        {phiIssues.map((phi, idx) => (
                          <div key={`phi-${idx}`} className="text-rose-800 dark:text-rose-300">
                            {isUk
                              ? `Строк очікування (PHI): ${phi.productName} — ${phi.phiDays} дн. (до збору ${phi.daysUntilHarvest} дн.)`
                              : `PHI alert: ${phi.productName} — ${phi.phiDays}d (${phi.daysUntilHarvest}d to harvest)`}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Products Table */}
                    <div className="border-t border-slate-100 dark:border-slate-800 pt-2">
                      <table className="w-full text-xs">
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
                          {activeItems.map((pItem, pIdx) => {
                            const res = getProductResistanceSummary(pItem.product);
                            return (
                              <tr key={`${ev.id}-p-${pIdx}`}>
                                <td className="py-1.5 pr-2">
                                  <div className="flex flex-wrap items-center gap-1">
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      {isUk
                                        ? pItem.product.productName
                                        : pItem.product.activeIngredientEN ||
                                          pItem.product.productName}
                                    </span>
                                    {res.displayBadge && res.system && (
                                      <ResistanceClassBadge
                                        system={res.system}
                                        codes={res.codes}
                                        label={res.displayBadge}
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {localizeRate(pItem.rate, language) || t('manualReference')}
                                  </div>
                                </td>
                                <td className="py-1.5 pl-2 text-right font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap align-top">
                                  {pItem.amount
                                    ? formatAmount(pItem.amount.value, pItem.amount.unit, language)
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Operational Quick Actions */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onEditEvent(ev)}
                        className="px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-[#11192b] hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        {t('opEditInScheduleBtn')}
                      </button>

                      {!isExecuted && !isCancelled && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onQuickMarkExecuted(ev)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            {t('opMarkExecutedBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onOpenExecutionModal(ev)}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            {isUk ? 'Зі змінами' : 'With changes'}
                          </button>
                        </>
                      )}

                      {isExecuted && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onOpenExecutionModal(ev)}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-900 dark:text-amber-200 text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            {t('opEditExecutionFactBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              onResetExecution(ev.operationalPlan, ev.treatmentIndex)
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-800 dark:text-rose-300 text-xs font-semibold whitespace-nowrap transition-colors"
                          >
                            {t('opResetExecutionBtn')}
                          </button>
                        </>
                      )}

                      {!isCancelled && activeProducts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onOpenTankMix(ev)}
                          className="px-2.5 py-1.5 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/35 hover:bg-teal-100 text-teal-800 dark:text-teal-300 text-xs font-semibold whitespace-nowrap transition-colors"
                        >
                          {isUk ? 'Заправка бака' : 'Tank mix'}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onToggleCancel(ev.operationalPlan, ev.treatmentIndex)
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192b] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold whitespace-nowrap transition-colors"
                      >
                        {isCancelled ? t('opRestoreBtn') : t('opCancelTreatmentBtn')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default OperationalScheduleCalendar;
