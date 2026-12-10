import React, { useMemo } from 'react';
import {
  OperationalPlan,
  ProcurementRequest,
  ProductStockEntry,
  SavedPlan,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  buildOperationalWeeklySchedules,
  OperationalWeeklySprayEvent,
} from '../services/weeklyScheduleService';
import {
  findProductStockEntry,
  toBaseDimensionAmount,
} from '../services/systemsAnalyticsService';
import {
  fromBaseDimensionAmount,
  rawUnitToPackUnit,
} from '../services/interimProcurementService';
import { normalizeProductNameKey } from '../services/priceCalculationService';

interface HomeOperationalPulseProps {
  operationalPlans: OperationalPlan[];
  savedPlans: SavedPlan[];
  productStock: ProductStockEntry[];
  procurementRequests: ProcurementRequest[];
  compatibilityDb: TankMixCompatibilityDatabase;
  onOpenSchedules: () => void;
  onOpenStockDb: () => void;
}

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addLocalDays(base: Date, days: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + days);
  return d;
}

function diffDaysIso(targetIso: string, baseIso: string): number {
  const t = new Date(`${targetIso}T00:00:00`).getTime();
  const b = new Date(`${baseIso}T00:00:00`).getTime();
  return Math.round((t - b) / (24 * 60 * 60 * 1000));
}

interface DeficitItem {
  productName: string;
  needDisplay: string;
  stockDisplay: string;
  deficitDisplay: string;
  deficitBase: number;
}

const HomeOperationalPulse: React.FC<HomeOperationalPulseProps> = ({
  operationalPlans,
  savedPlans,
  productStock,
  procurementRequests,
  compatibilityDb,
  onOpenSchedules,
  onOpenStockDb,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const pulse = useMemo(() => {
    const activeProcurements = procurementRequests.filter(
      (r) => r.status === 'pending' || r.status === 'ordered'
    );

    const now = new Date();
    const todayISO = toLocalIsoDate(now);
    const plus7ISO = toLocalIsoDate(addLocalDays(now, 7));
    const plus14ISO = toLocalIsoDate(addLocalDays(now, 14));

    const bundle = buildOperationalWeeklySchedules(
      operationalPlans,
      savedPlans,
      compatibilityDb
    );

    const allPendingEvents: OperationalWeeklySprayEvent[] = [];
    bundle.weeks.forEach((week) => {
      week.events.forEach((ev) => {
        const isExecuted = ev.status === 'executed' || ev.status === 'executed_modified';
        if (isExecuted || ev.treatment.isCancelled) return;
        allPendingEvents.push(ev);
      });
    });

    allPendingEvents.sort((a, b) => a.dateISO.localeCompare(b.dateISO));

    const overdueEvents = allPendingEvents.filter((ev) => ev.dateISO < todayISO);
    const upcoming7dEvents = allPendingEvents.filter(
      (ev) => ev.dateISO >= todayISO && ev.dateISO <= plus7ISO
    );
    const todayEventsCount = upcoming7dEvents.filter((ev) => ev.dateISO === todayISO).length;
    const window14dEvents = allPendingEvents.filter((ev) => ev.dateISO <= plus14ISO);

    // Aggregate product demand for overdue + next 14 days
    const demandByKey = new Map<
      string,
      { productName: string; dimension: 'volume' | 'mass'; baseAmount: number }
    >();

    window14dEvents.forEach((ev) => {
      ev.products.forEach((pItem) => {
        if (!pItem.amount || pItem.amount.value <= 0) return;
        const unit = rawUnitToPackUnit(pItem.amount.unit);
        const base = toBaseDimensionAmount(pItem.amount.value, unit);
        if (!base) return;

        const key = `${normalizeProductNameKey(pItem.product.productName)}::${base.dimension}`;
        const existing = demandByKey.get(key);
        if (existing) {
          existing.baseAmount += base.baseAmount;
        } else {
          demandByKey.set(key, {
            productName: pItem.product.productName,
            dimension: base.dimension,
            baseAmount: base.baseAmount,
          });
        }
      });
    });

    const deficits: DeficitItem[] = [];
    demandByKey.forEach((req) => {
      const stockEntry = findProductStockEntry(req.productName, productStock);
      let stockBase = 0;
      if (stockEntry && stockEntry.quantity > 0) {
        const sb = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
        if (sb && sb.dimension === req.dimension) {
          stockBase = sb.baseAmount;
        }
      }
      if (req.baseAmount > stockBase + 0.001) {
        const deficitBase = req.baseAmount - stockBase;
        const needDisp = fromBaseDimensionAmount(req.baseAmount, req.dimension);
        const stockDisp = fromBaseDimensionAmount(stockBase, req.dimension);
        const defDisp = fromBaseDimensionAmount(deficitBase, req.dimension);
        deficits.push({
          productName: req.productName,
          needDisplay: `${needDisp.value} ${needDisp.unit}`,
          stockDisplay: `${stockDisp.value} ${stockDisp.unit}`,
          deficitDisplay: `${defDisp.value} ${defDisp.unit}`,
          deficitBase,
        });
      }
    });

    deficits.sort((a, b) => b.deficitBase - a.deficitBase);

    const nextScheduledEvent =
      upcoming7dEvents.length === 0
        ? allPendingEvents.find((ev) => ev.dateISO > plus7ISO) || null
        : null;

    return {
      todayISO,
      overdueEvents,
      upcoming7dEvents,
      todayEventsCount,
      nextScheduledEvent,
      deficits,
      activeProcurementsCount: activeProcurements.length,
      pendingTotalCount: allPendingEvents.length,
    };
  }, [operationalPlans, savedPlans, productStock, procurementRequests, compatibilityDb]);

  const hasNoActiveSchedules =
    operationalPlans.length === 0 && pulse.activeProcurementsCount === 0;

  const urgentEvents = [...pulse.overdueEvents, ...pulse.upcoming7dEvents].slice(0, 4);
  const extraUrgentCount = Math.max(
    0,
    pulse.overdueEvents.length + pulse.upcoming7dEvents.length - urgentEvents.length
  );

  const formatRelativeDayBadge = (dateISO: string) => {
    const delta = diffDaysIso(dateISO, pulse.todayISO);
    if (delta < 0) {
      const abs = Math.abs(delta);
      return {
        label: isUk ? `Прострочено ${abs} дн.` : `${abs}d overdue`,
        className: 'text-rose-700 bg-rose-50 border-rose-200',
      };
    }
    if (delta === 0) {
      return {
        label: isUk ? 'Сьогодні' : 'Today',
        className: 'text-emerald-800 bg-emerald-50 border-emerald-200',
      };
    }
    if (delta === 1) {
      return {
        label: isUk ? 'Завтра' : 'Tomorrow',
        className: 'text-amber-800 bg-amber-50 border-amber-200',
      };
    }
    const formatted = new Date(`${dateISO}T00:00:00`).toLocaleDateString(
      isUk ? 'uk-UA' : 'en-US',
      { day: '2-digit', month: '2-digit' }
    );
    return {
      label: formatted,
      className: 'text-slate-700 bg-slate-100 border-slate-200',
    };
  };

  return (
    <section
      aria-label={isUk ? 'Оперативний пульс господарства' : 'Farm Operational Pulse'}
      className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden"
    >
      {/* Header & KPI strip */}
      <div className="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 truncate">
              {isUk ? 'На найближчий тиждень' : 'Upcoming 7-Day Pulse'}
            </h2>
            <p className="text-[11px] text-slate-500 tabular-nums">
              {isUk
                ? `Активних графіків: ${operationalPlans.length} • Заплановано обробок: ${pulse.pendingTotalCount}`
                : `Active schedules: ${operationalPlans.length} • Pending sprays: ${pulse.pendingTotalCount}`}
            </p>
          </div>
        </div>

        {/* Compact KPI counters */}
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          {pulse.overdueEvents.length > 0 && (
            <button
              type="button"
              onClick={onOpenSchedules}
              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold whitespace-nowrap transition-colors"
            >
              {isUk
                ? `Прострочено: ${pulse.overdueEvents.length}`
                : `Overdue: ${pulse.overdueEvents.length}`}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSchedules}
            className="px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 text-xs font-bold whitespace-nowrap transition-colors"
          >
            {isUk
              ? `На 7 днів: ${pulse.upcoming7dEvents.length}`
              : `Next 7d: ${pulse.upcoming7dEvents.length}`}
            {pulse.todayEventsCount > 0 && (
              <span className="ml-1 text-emerald-700">
                ({isUk ? `сьогодні ${pulse.todayEventsCount}` : `${pulse.todayEventsCount} today`})
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenStockDb}
            className={`px-2.5 py-1 rounded-lg border text-xs font-bold whitespace-nowrap transition-colors ${
              pulse.deficits.length > 0
                ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
                : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200 text-emerald-800'
            }`}
          >
            {pulse.deficits.length > 0
              ? isUk
                ? `Дефіцит (14 дн.): ${pulse.deficits.length}`
                : `14d Shortage: ${pulse.deficits.length}`
              : isUk
                ? 'Склад на 14 дн.: ОК'
                : '14d Stock: OK'}
          </button>
          {pulse.activeProcurementsCount > 0 && (
            <button
              type="button"
              onClick={onOpenSchedules}
              className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 text-xs font-bold whitespace-nowrap transition-colors"
            >
              {isUk
                ? `Закупівлі: ${pulse.activeProcurementsCount}`
                : `Procurement: ${pulse.activeProcurementsCount}`}
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Operational Body */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
        {/* Left: Urgent & 7-Day Sprays */}
        <div className="p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isUk ? 'Найближчі та прострочені обробки' : 'Overdue & Upcoming Sprays'}
              </span>
              <button
                type="button"
                onClick={onOpenSchedules}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 whitespace-nowrap"
              >
                {isUk ? 'До графіків →' : 'Open schedules →'}
              </button>
            </div>

            {urgentEvents.length > 0 ? (
              <div className="space-y-1.5">
                {urgentEvents.map((ev) => {
                  const badge = formatRelativeDayBadge(ev.dateISO);
                  const productNames = ev.products.map((p) => p.product.productName).join(' + ');
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={onOpenSchedules}
                      className="w-full text-left px-3 py-2 rounded-lg border border-slate-100 hover:border-teal-200 hover:bg-teal-50/30 transition-colors flex items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-bold text-slate-900 truncate">{ev.fieldName}</span>
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-600 truncate">{t(ev.cropType)}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {productNames || (isUk ? 'Без препаратів' : 'No products')}
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] font-bold whitespace-nowrap shrink-0 tabular-nums ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </button>
                  );
                })}
                {extraUrgentCount > 0 && (
                  <div className="text-[11px] font-medium text-slate-500 pl-1 pt-0.5 tabular-nums">
                    {isUk
                      ? `+ ще ${extraUrgentCount} обробок у тижневому графіку`
                      : `+ ${extraUrgentCount} more sprays in weekly schedule`}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-slate-50 border border-slate-100 px-3.5 py-3 text-xs text-slate-600">
                {hasNoActiveSchedules ? (
                  <span>
                    {isUk
                      ? 'Поки немає активних тижневих графіків. Створіть систему захисту або переведіть збережену систему в тижневий графік.'
                      : 'No active weekly schedules yet. Build a protection system or activate a saved plan in Weekly Schedules.'}
                  </span>
                ) : pulse.nextScheduledEvent ? (
                  <span className="tabular-nums">
                    {isUk
                      ? `На найближчі 7 днів обробок немає. Наступна: ${pulse.nextScheduledEvent.fieldName} (${new Date(`${pulse.nextScheduledEvent.dateISO}T00:00:00`).toLocaleDateString('uk-UA')}).`
                      : `No sprays in the next 7 days. Next: ${pulse.nextScheduledEvent.fieldName} (${new Date(`${pulse.nextScheduledEvent.dateISO}T00:00:00`).toLocaleDateString('en-US')}).`}
                  </span>
                ) : (
                  <span>
                    {isUk
                      ? 'Усі заплановані обробки в активних графіках виконано.'
                      : 'All scheduled sprays in active schedules are completed.'}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: 14-Day Stock Readiness & Procurement */}
        <div className="p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {isUk ? 'Забезпеченість складу на 14 днів' : '14-Day Warehouse Readiness'}
              </span>
              <button
                type="button"
                onClick={onOpenStockDb}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap"
              >
                {isUk ? 'Відкрити склад →' : 'Open warehouse →'}
              </button>
            </div>

            {pulse.deficits.length > 0 ? (
              <div className="space-y-1.5 tabular-nums">
                {pulse.deficits.slice(0, 4).map((def) => (
                  <div
                    key={def.productName}
                    className="px-3 py-2 rounded-lg border border-amber-200/80 bg-amber-50/40 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{def.productName}</div>
                      <div className="text-[11px] text-slate-600">
                        {isUk
                          ? `Потрібно ${def.needDisplay} • На складі ${def.stockDisplay}`
                          : `Need ${def.needDisplay} • In stock ${def.stockDisplay}`}
                      </div>
                    </div>
                    <span className="font-bold text-amber-800 whitespace-nowrap shrink-0">
                      −{def.deficitDisplay}
                    </span>
                  </div>
                ))}
                {pulse.deficits.length > 4 && (
                  <div className="text-[11px] font-medium text-amber-800 pl-1 pt-0.5 tabular-nums">
                    {isUk
                      ? `+ ще ${pulse.deficits.length - 4} позицій із дефіцитом`
                      : `+ ${pulse.deficits.length - 4} more items with shortage`}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-emerald-50/60 border border-emerald-200/70 px-3.5 py-3 text-xs text-emerald-900 font-medium">
                {isUk
                  ? 'Усі препарати для обробок на найближчі 14 днів є в достатній кількості на складі.'
                  : 'All products needed for the next 14 days are sufficiently stocked.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default HomeOperationalPulse;
