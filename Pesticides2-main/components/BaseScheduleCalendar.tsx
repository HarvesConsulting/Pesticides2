import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CropType, Product, SavedPlan } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  formatDateISO,
  getISOWeekInfo,
  getTodayDateISO,
  parseLocalDate,
  WeekScheduleBucket,
  WeeklySprayEvent,
} from '../services/weeklyScheduleService';
import { formatAmount, localizeRate } from '../services/calculationService';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';

interface BaseScheduleCalendarProps {
  weeks: WeekScheduleBucket[];
  selectedWeekFilter: string;
  exportingPdfKey: string | null;
  onLoadPlan: (plan: SavedPlan) => void;
  onExportWeekPdf: (week: WeekScheduleBucket, triggerKey: string) => void;
  onOpenOperationalLevel?: () => void;
  getStageLabel: (cropType: CropType, treatmentNumber: number) => string;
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

const WEEKDAYS_UK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const WEEKDAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const BaseScheduleCalendar: React.FC<BaseScheduleCalendarProps> = ({
  weeks,
  selectedWeekFilter,
  exportingPdfKey,
  onLoadPlan,
  onExportWeekPdf,
  onOpenOperationalLevel,
  getStageLabel,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';
  const locale = isUk ? 'uk-UA' : 'en-US';
  const todayISO = useMemo(() => getTodayDateISO(), []);

  const allEvents = useMemo(() => {
    const list: WeeklySprayEvent[] = [];
    weeks.forEach((w) => w.events.forEach((ev) => list.push(ev)));
    return list.sort((a, b) => {
      if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
      const cmp = a.fieldName.localeCompare(b.fieldName);
      if (cmp !== 0) return cmp;
      return a.treatmentNumber - b.treatmentNumber;
    });
  }, [weeks]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, WeeklySprayEvent[]>();
    allEvents.forEach((ev) => {
      const list = map.get(ev.dateISO);
      if (list) list.push(ev);
      else map.set(ev.dateISO, [ev]);
    });
    return map;
  }, [allEvents]);

  const weekBucketByKey = useMemo(() => {
    const map = new Map<string, WeekScheduleBucket>();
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
      if (existing) existing.count += 1;
      else map.set(key, { year: y, month: m, count: 1 });
    });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => ({ key, ...val }));
  }, [allEvents]);

  const initialAnchor = useMemo(() => {
    const now = parseLocalDate(todayISO) || new Date();
    if (selectedWeekFilter !== 'ALL') {
      const tw = weekBucketByKey.get(selectedWeekFilter);
      if (tw) {
        return {
          year: tw.weekStart.getFullYear(),
          month: tw.weekStart.getMonth(),
          selection: {
            type: 'week' as const,
            weekKey: tw.weekKey,
            weekNumber: tw.weekNumber,
            weekStartISO: formatDateISO(tw.weekStart),
            weekEndISO: formatDateISO(tw.weekEnd),
          },
        };
      }
    }
    const upcoming = allEvents.find((ev) => ev.dateISO >= todayISO) || allEvents[0];
    if (upcoming) {
      return {
        year: upcoming.date.getFullYear(),
        month: upcoming.date.getMonth(),
        selection: { type: 'day' as const, dateISO: upcoming.dateISO },
      };
    }
    return {
      year: now.getFullYear(),
      month: now.getMonth(),
      selection: { type: 'day' as const, dateISO: todayISO },
    };
  }, [todayISO, selectedWeekFilter, weekBucketByKey, allEvents]);

  const [viewYear, setViewYear] = useState<number>(initialAnchor.year);
  const [viewMonth, setViewMonth] = useState<number>(initialAnchor.month);
  const [selection, setSelection] = useState<CalendarSelection>(initialAnchor.selection);
  const [inspectorTab, setInspectorTab] = useState<'treatments' | 'products'>('treatments');
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedWeekFilter === 'ALL') return;
    const tw = weekBucketByKey.get(selectedWeekFilter);
    if (!tw) return;
    setViewYear(tw.weekStart.getFullYear());
    setViewMonth(tw.weekStart.getMonth());
    setSelection({
      type: 'week',
      weekKey: tw.weekKey,
      weekNumber: tw.weekNumber,
      weekStartISO: formatDateISO(tw.weekStart),
      weekEndISO: formatDateISO(tw.weekEnd),
    });
  }, [selectedWeekFilter, weekBucketByKey]);

  const calendarWeeks = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const lastOfMonth = new Date(viewYear, viewMonth + 1, 0);
    const firstMon0 = (firstOfMonth.getDay() + 6) % 7;
    const gridStart = new Date(viewYear, viewMonth, 1 - firstMon0);
    const lastMon0 = (lastOfMonth.getDay() + 6) % 7;
    const gridEnd = new Date(viewYear, viewMonth + 1, 0 + (6 - lastMon0));

    const rows: Array<{
      weekKey: string;
      weekNumber: number;
      weekStartISO: string;
      weekEndISO: string;
      eventCount: number;
      days: Array<{
        date: Date;
        dateISO: string;
        inCurrentMonth: boolean;
        isToday: boolean;
        events: WeeklySprayEvent[];
      }>;
    }> = [];

    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    while (cursor.getTime() <= gridEnd.getTime()) {
      const ws = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      const info = getISOWeekInfo(ws);
      const days = [];
      let count = 0;
      for (let i = 0; i < 7; i++) {
        const d = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() + i);
        const iso = formatDateISO(d);
        const evs = eventsByDate.get(iso) || [];
        count += evs.length;
        days.push({
          date: d,
          dateISO: iso,
          inCurrentMonth: d.getMonth() === viewMonth,
          isToday: iso === todayISO,
          events: evs,
        });
      }
      rows.push({
        weekKey: info.weekKey,
        weekNumber: info.weekNumber,
        weekStartISO: formatDateISO(info.weekStart),
        weekEndISO: formatDateISO(info.weekEnd),
        eventCount: count,
        days,
      });
      cursor.setDate(cursor.getDate() + 7);
    }
    return rows;
  }, [viewYear, viewMonth, eventsByDate, todayISO]);

  const selectedEvents = useMemo(() => {
    if (selection.type === 'day') return eventsByDate.get(selection.dateISO) || [];
    return allEvents.filter(
      (ev) => ev.dateISO >= selection.weekStartISO && ev.dateISO <= selection.weekEndISO
    );
  }, [selection, eventsByDate, allEvents]);

  const selectedWeekBucket = useMemo(() => {
    if (selection.type === 'week') return weekBucketByKey.get(selection.weekKey) || null;
    const d = parseLocalDate(selection.dateISO);
    if (!d) return null;
    return weekBucketByKey.get(getISOWeekInfo(d).weekKey) || null;
  }, [selection, weekBucketByKey]);

  const productDemand = useMemo(() => {
    const map = new Map<
      string,
      { productName: string; product: Product; manufacturer: string; totalValue: number; unit: string }
    >();
    selectedEvents.forEach((ev) => {
      ev.products.forEach(({ product, amount, manufacturer }) => {
        if (!amount) return;
        let val = amount.value;
        let unit = amount.unit;
        if (unit === 'kg') {
          val *= 1000;
          unit = 'g';
        } else if (unit === 'l') {
          val *= 1000;
          unit = 'ml';
        }
        const key = `${product.productName}__${unit}`;
        const existing = map.get(key);
        if (existing) existing.totalValue += val;
        else map.set(key, { productName: product.productName, product, manufacturer, totalValue: val, unit });
      });
    });
    return Array.from(map.values()).sort((a, b) => a.productName.localeCompare(b.productName));
  }, [selectedEvents]);

  const formatMonthTitle = (year: number, month: number) => {
    const label = new Date(year, month, 1).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const formatShortDate = (date: Date) =>
    date.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });

  const formatISOShort = (iso: string) => {
    const d = parseLocalDate(iso);
    return d ? formatShortDate(d) : iso;
  };

  const formatFullDayTitle = (iso: string) => {
    const d = parseLocalDate(iso);
    if (!d) return iso;
    const label = d.toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const weekdays = isUk ? WEEKDAYS_UK : WEEKDAYS_EN;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.42fr)_minmax(380px,1fr)] gap-5 items-start">
      <div className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const n = new Date(viewYear, viewMonth - 1, 1);
                  setViewYear(n.getFullYear());
                  setViewMonth(n.getMonth());
                }}
                aria-label={isUk ? 'Попередній місяць' : 'Previous month'}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] hover:bg-slate-50 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center"
              >
                ‹
              </button>
              <h3 className="min-w-[165px] text-center text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                {formatMonthTitle(viewYear, viewMonth)}
              </h3>
              <button
                type="button"
                onClick={() => {
                  const n = new Date(viewYear, viewMonth + 1, 1);
                  setViewYear(n.getFullYear());
                  setViewMonth(n.getMonth());
                }}
                aria-label={isUk ? 'Наступний місяць' : 'Next month'}
                className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0e1526] hover:bg-slate-50 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center"
              >
                ›
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                const now = parseLocalDate(todayISO) || new Date();
                setViewYear(now.getFullYear());
                setViewMonth(now.getMonth());
                setSelection({ type: 'day', dateISO: todayISO });
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0e1526] text-xs font-semibold text-slate-700 dark:text-slate-200"
            >
              {isUk ? 'Сьогодні' : 'Today'}
            </button>
          </div>

          {activeMonths.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {activeMonths.map((m) => {
                const active = m.year === viewYear && m.month === viewMonth;
                const label = new Date(m.year, m.month, 1).toLocaleDateString(locale, {
                  month: 'short',
                });
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setViewYear(m.year);
                      setViewMonth(m.month);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                      active
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-[#0e1526] text-slate-700 dark:text-slate-300 hover:bg-teal-50'
                    }`}
                  >
                    {label.charAt(0).toUpperCase() + label.slice(1)} ({m.count})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[580px]">
            <div className="grid grid-cols-[54px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d1424]">
              <div className="py-2 text-center text-[11px] font-semibold text-slate-500 border-r border-slate-200 dark:border-slate-800">
                {isUk ? 'Тиж.' : 'Wk'}
              </div>
              {weekdays.map((w) => (
                <div key={w} className="py-2 text-center text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {w}
                </div>
              ))}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {calendarWeeks.map((row) => {
                const isWeekSelected = selection.type === 'week' && selection.weekKey === row.weekKey;
                return (
                  <div
                    key={row.weekKey}
                    className={`grid grid-cols-[54px_repeat(7,minmax(0,1fr))] ${
                      isWeekSelected ? 'bg-teal-50/45 dark:bg-teal-950/25' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSelection({
                          type: 'week',
                          weekKey: row.weekKey,
                          weekNumber: row.weekNumber,
                          weekStartISO: row.weekStartISO,
                          weekEndISO: row.weekEndISO,
                        })
                      }
                      className={`flex flex-col items-center justify-center gap-0.5 p-1.5 border-r border-slate-200 dark:border-slate-800 tabular-nums ${
                        isWeekSelected
                          ? 'bg-teal-600 text-white'
                          : row.eventCount > 0
                            ? 'bg-slate-50 dark:bg-[#0e1526] text-teal-800 dark:text-teal-300 hover:bg-teal-50'
                            : 'bg-slate-50/40 dark:bg-[#0c1220] text-slate-400'
                      }`}
                    >
                      <span className="text-xs font-bold">
                        {isUk ? `Т${row.weekNumber}` : `W${row.weekNumber}`}
                      </span>
                      {row.eventCount > 0 && <span className="text-[10px]">{row.eventCount}</span>}
                    </button>

                    {row.days.map((dayCell) => {
                      const isSelected = selection.type === 'day' && selection.dateISO === dayCell.dateISO;
                      return (
                        <button
                          key={dayCell.dateISO}
                          type="button"
                          onClick={() => setSelection({ type: 'day', dateISO: dayCell.dateISO })}
                          className={`min-h-[88px] p-1.5 flex flex-col items-stretch text-left gap-1 border-r last:border-r-0 border-slate-100 dark:border-slate-800/80 transition-colors ${
                            isSelected
                              ? 'bg-teal-50/75 dark:bg-teal-950/40 ring-2 ring-inset ring-teal-600'
                              : !dayCell.inCurrentMonth
                                ? 'bg-slate-50/60 dark:bg-[#0b1120]'
                                : 'bg-white dark:bg-[#11192b] hover:bg-teal-50/35'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`inline-flex items-center justify-center min-w-[22px] h-5 px-1 rounded text-xs font-bold tabular-nums ${
                                dayCell.isToday
                                  ? 'bg-teal-600 text-white'
                                  : dayCell.inCurrentMonth
                                    ? 'text-slate-800 dark:text-slate-100'
                                    : 'text-slate-400'
                              }`}
                            >
                              {dayCell.date.getDate()}
                            </span>
                            {dayCell.events.length > 0 && (
                              <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                {dayCell.events.length}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col gap-1 min-w-0">
                            {dayCell.events.slice(0, 3).map((ev) => (
                              <div
                                key={ev.id}
                                className="px-1.5 py-0.5 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/50 text-[11px] text-teal-900 dark:text-teal-200 truncate"
                              >
                                <span className="font-semibold">{ev.fieldName}</span>
                              </div>
                            ))}
                            {dayCell.events.length > 3 && (
                              <span className="text-[10px] font-semibold text-teal-700 px-1 tabular-nums">
                                +{dayCell.events.length - 3}
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Detail Panel */}
      <div
        ref={inspectorRef}
        className="bg-white dark:bg-[#11192b] rounded-2xl border border-slate-200 dark:border-slate-700/80 overflow-hidden"
      >
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0d1424] space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                {selection.type === 'day'
                  ? isUk
                    ? 'Обраний день (базовий план)'
                    : 'Selected day (base plan)'
                  : isUk
                    ? `Тиждень Т${selection.weekNumber} (базовий план)`
                    : `Week W${selection.weekNumber} (base plan)`}
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {selection.type === 'day'
                  ? formatFullDayTitle(selection.dateISO)
                  : `${formatISOShort(selection.weekStartISO)} – ${formatISOShort(selection.weekEndISO)}`}
              </h3>
            </div>
            {selectedWeekBucket && (
              <button
                type="button"
                disabled={exportingPdfKey !== null}
                onClick={() => onExportWeekPdf(selectedWeekBucket, `base-cal-${selectedWeekBucket.weekKey}`)}
                className="px-3 py-1.5 rounded-lg border border-teal-200 bg-white dark:bg-[#11192b] text-xs font-semibold text-teal-800 dark:text-teal-300 whitespace-nowrap"
              >
                {exportingPdfKey === `base-cal-${selectedWeekBucket.weekKey}`
                  ? t('exportingPdfBtn')
                  : `PDF Т${selectedWeekBucket.weekNumber}`}
              </button>
            )}
          </div>

          {onOpenOperationalLevel && (
            <button
              type="button"
              onClick={onOpenOperationalLevel}
              className="w-full min-h-[36px] px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors"
            >
              {isUk
                ? 'Перейти до оперативних змін у календарі →'
                : 'Open operational level to edit →'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#162038]">
            <button
              type="button"
              onClick={() => setInspectorTab('treatments')}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold tabular-nums ${
                inspectorTab === 'treatments'
                  ? 'bg-white dark:bg-[#11192b] text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isUk ? `Обробки (${selectedEvents.length})` : `Treatments (${selectedEvents.length})`}
            </button>
            <button
              type="button"
              onClick={() => setInspectorTab('products')}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-bold tabular-nums ${
                inspectorTab === 'products'
                  ? 'bg-white dark:bg-[#11192b] text-teal-700 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isUk
                ? `Потреба (${productDemand.length})`
                : `Demand (${productDemand.length})`}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3 max-h-[680px] overflow-y-auto">
          {selectedEvents.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
              {isUk ? 'На обраний період обробок не заплановано.' : 'No treatments scheduled.'}
            </p>
          ) : inspectorTab === 'products' ? (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              {productDemand.map((item) => {
                const res = getProductResistanceSummary(item.product);
                return (
                  <div
                    key={`${item.productName}-${item.unit}`}
                    className="p-3 flex items-center justify-between gap-2 bg-white dark:bg-[#0e1526]"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-sm text-slate-900 dark:text-white">
                          {isUk
                            ? item.product.productName
                            : item.product.activeIngredientEN || item.product.activeIngredient}
                        </span>
                        {res.displayBadge && res.system && (
                          <ResistanceClassBadge
                            system={res.system}
                            codes={res.codes}
                            label={res.displayBadge}
                          />
                        )}
                      </div>
                      <div className="text-xs text-slate-500 truncate">{item.manufacturer}</div>
                    </div>
                    <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums whitespace-nowrap">
                      {formatAmount(item.totalValue, item.unit, language)}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700/80 p-3.5 space-y-2 bg-white dark:bg-[#0e1526]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">
                      {ev.fieldName} · {t(ev.cropType)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {formatShortDate(ev.date)} · {getStageLabel(ev.cropType, ev.treatmentNumber)} ·{' '}
                      {ev.area} {ev.areaUnit}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoadPlan(ev.plan)}
                    className="text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap"
                  >
                    {t('openInBuilder')} →
                  </button>
                </div>
                <table className="w-full text-xs border-t border-slate-100 dark:border-slate-800">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 tabular-nums">
                    {ev.products.map((pItem, idx) => (
                      <tr key={`${ev.id}-${idx}`}>
                        <td className="py-1.5 pr-2">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {isUk
                              ? pItem.product.productName
                              : pItem.product.activeIngredientEN || pItem.product.activeIngredient}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {localizeRate(pItem.rate, language) || t('manualReference')}
                          </div>
                        </td>
                        <td className="py-1.5 pl-2 text-right font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          {pItem.amount
                            ? formatAmount(pItem.amount.value, pItem.amount.unit, language)
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default BaseScheduleCalendar;
