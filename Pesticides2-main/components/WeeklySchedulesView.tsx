import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import { CropType, SavedPlan } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  buildWeeklySchedules,
  getSeedlingOffsetDays,
  isSeedlingTreatmentStage,
  parseLocalDate,
  WeekScheduleBucket,
} from '../services/weeklyScheduleService';
import { formatAmount, localizeRate } from '../services/calculationService';
import { exportBaseWeeksToPdf } from '../services/weeklySchedulePdfService';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import ConfirmDeletePlanModal from './ConfirmDeletePlanModal';
import CollapsibleInfo from './CollapsibleInfo';
import BaseScheduleCalendar from './BaseScheduleCalendar';

interface WeeklySchedulesViewProps {
  savedPlans: SavedPlan[];
  firebaseUser: User | null;
  isDbLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onLoadPlan: (plan: SavedPlan) => void;
  onDeletePlan: (planId: string) => Promise<void> | void;
  onTogglePlanLock?: (planId: string, isLocked: boolean) => Promise<void> | void;
  onCreateNewPlan: () => void;
  onOpenOperationalLevel?: () => void;
}

const WeeklySchedulesView: React.FC<WeeklySchedulesViewProps> = ({
  savedPlans,
  firebaseUser,
  isDbLoading,
  dbError,
  onSignInGoogle,
  onLoadPlan,
  onDeletePlan,
  onTogglePlanLock,
  onCreateNewPlan,
  onOpenOperationalLevel,
}) => {
  const { t, language } = useTranslation();

  const [selectedFieldFilter, setSelectedFieldFilter] = useState<string>('ALL');
  const [selectedCropFilter, setSelectedCropFilter] = useState<string>('ALL');
  const [selectedWeekFilter, setSelectedWeekFilter] = useState<string>('ALL');
  const [scheduleViewMode, setScheduleViewMode] = useState<'table' | 'calendar'>('table');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [collapsedWeeks, setCollapsedWeeks] = useState<Record<string, boolean>>({});
  const [exportingPdfKey, setExportingPdfKey] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showSavedFieldsPanel, setShowSavedFieldsPanel] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);
  const [planPendingDelete, setPlanPendingDelete] = useState<SavedPlan | null>(null);
  const [togglingLockPlanId, setTogglingLockPlanId] = useState<string | null>(null);

  const uniqueFields = useMemo(() => {
    const map = new Map<string, string>();
    savedPlans.forEach((plan) => {
      const label = (plan.fieldName || '').trim() || t(plan.cropType);
      map.set(label, label);
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [savedPlans, t]);

  const uniqueCrops = useMemo(() => {
    const set = new Set<CropType>();
    savedPlans.forEach((plan) => set.add(plan.cropType));
    return Array.from(set).sort((a, b) => t(a).localeCompare(t(b)));
  }, [savedPlans, t]);

  const filteredPlans = useMemo(() => {
    const queryLower = searchQuery.trim().toLowerCase();
    return savedPlans.filter((plan) => {
      const fieldLabel = (plan.fieldName || '').trim() || t(plan.cropType);
      if (selectedFieldFilter !== 'ALL' && fieldLabel !== selectedFieldFilter) {
        return false;
      }
      if (selectedCropFilter !== 'ALL' && plan.cropType !== selectedCropFilter) {
        return false;
      }
      if (!queryLower) return true;

      const matchesMeta =
        fieldLabel.toLowerCase().includes(queryLower) ||
        t(plan.cropType).toLowerCase().includes(queryLower) ||
        (plan.hybridName || '').toLowerCase().includes(queryLower);

      if (matchesMeta) return true;

      return (plan.plan || []).some((tr) =>
        (tr.products || []).some(
          (p) =>
            p.productName.toLowerCase().includes(queryLower) ||
            (p.activeIngredient || '').toLowerCase().includes(queryLower) ||
            (p.activeIngredientEN || '').toLowerCase().includes(queryLower)
        )
      );
    });
  }, [savedPlans, selectedFieldFilter, selectedCropFilter, searchQuery, t]);

  const { weeks, plansWithoutDates, totalEvents } = useMemo(
    () => buildWeeklySchedules(filteredPlans),
    [filteredPlans]
  );

  useEffect(() => {
    if (
      selectedWeekFilter !== 'ALL' &&
      !weeks.some((week) => week.weekKey === selectedWeekFilter)
    ) {
      setSelectedWeekFilter('ALL');
    }
  }, [weeks, selectedWeekFilter]);

  const visibleWeeks = useMemo((): WeekScheduleBucket[] => {
    if (selectedWeekFilter === 'ALL') return weeks;
    return weeks.filter((week) => week.weekKey === selectedWeekFilter);
  }, [weeks, selectedWeekFilter]);

  const locale = language === 'uk' ? 'uk-UA' : 'en-US';

  const formatShortDate = (date: Date): string =>
    date.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const formatDayHeader = (date: Date): string =>
    date.toLocaleDateString(locale, {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });

  const formatMonthLabel = (date: Date): string => {
    const label = date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };

  const getStageLabel = (cropType: CropType, treatmentNumber: number): string => {
    if (treatmentNumber === -1) {
      if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) {
        return t('stageSoilApplication');
      }
      if (cropType === CropType.Potato) {
        return t('stageTuberTreatment');
      }
      return t('stageSeedling');
    }
    if (treatmentNumber === 0) return t('stageFertigation');
    if (treatmentNumber === -2) return t('stageSoilHerbicide');
    if (treatmentNumber === -3) return t('stagePostEmergenceHerbicide');
    if (treatmentNumber === -4) return t('stageSoilInsecticide');
    return t('treatment', { number: treatmentNumber });
  };

  const getStageBadgeClass = (treatmentNumber: number): string => {
    if (treatmentNumber === -1) return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (treatmentNumber === 0) return 'bg-blue-100 text-blue-800 border-blue-200';
    if (treatmentNumber === -2) return 'bg-amber-100 text-amber-800 border-amber-200';
    if (treatmentNumber === -3) return 'bg-orange-100 text-orange-800 border-orange-200';
    if (treatmentNumber === -4) return 'bg-rose-100 text-rose-800 border-rose-200';
    return 'bg-teal-50 text-teal-800 border-teal-200';
  };

  const toggleWeek = (weekKey: string) => {
    setCollapsedWeeks((prev) => ({ ...prev, [weekKey]: !prev[weekKey] }));
  };

  const expandAllWeeks = () => setCollapsedWeeks({});

  const collapseAllWeeks = () => {
    const next: Record<string, boolean> = {};
    visibleWeeks.forEach((w) => {
      next[w.weekKey] = true;
    });
    setCollapsedWeeks(next);
  };

  const handleExportWeeksToPdf = async (
    weeksToExport: WeekScheduleBucket[],
    triggerKey: string
  ) => {
    if (weeksToExport.length === 0 || exportingPdfKey !== null) return;
    setExportingPdfKey(triggerKey);
    setPdfError(null);
    try {
      const filterParts: string[] = [];
      if (selectedFieldFilter !== 'ALL') filterParts.push(selectedFieldFilter);
      if (selectedCropFilter !== 'ALL') filterParts.push(t(selectedCropFilter as CropType));
      if (weeksToExport.length === 1) {
        const w = weeksToExport[0];
        filterParts.push(
          `${t('weekLabel')} ${w.weekNumber} (${formatShortDate(w.weekStart)} – ${formatShortDate(
            w.weekEnd
          )})`
        );
      }

      const filename =
        weeksToExport.length === 1
          ? `base-week-${weeksToExport[0].weekNumber}-${weeksToExport[0].weekKey}.pdf`
          : 'base-weekly-schedules.pdf';

      await exportBaseWeeksToPdf(weeksToExport, {
        language,
        title: t('pdfBaseScheduleTitle'),
        filterSummary: filterParts.length > 0 ? filterParts.join(' • ') : undefined,
        filename,
        labels: {
          generatedAt: t('pdfGeneratedAtLabel'),
          filterLabel: t('pdfFilterSummaryLabel'),
          weekHeader: (num, range) => t('pdfWeekHeaderLabel', { num, range }),
          fieldsList: t('pdfFieldsListLabel'),
          fieldsBadge: (count) => t('weeklyFieldsBadge', { count }),
          spraysBadge: (count) => t('weeklySpraysBadge', { count }),
          productTotalsTitle: t('weeklyProductTotalsTitle'),
          colProduct: t('pdfColProduct'),
          colActiveIngredient: t('pdfColActiveIngredient'),
          colManufacturer: t('pdfColManufacturer'),
          colTotalNeed: t('pdfColTotalNeed'),
          colDate: t('pdfColDate'),
          colFieldCrop: t('pdfColFieldCrop'),
          colStage: t('pdfColStage'),
          colStatus: t('pdfColStatus'),
          colProductsRates: t('pdfColProductsRates'),
          colNotesFact: t('pdfColNotesFact'),
          colRate: t('pdfColRate'),
          colAmount: t('pdfColAmount'),
          manualReference: t('manualReference'),
          cancelledBadge: t('opCancelledBadge'),
          baseDateRef: (date) => t('opBaseDateRef', { date }),
          actualDateLabel: t('opActualDateLabel'),
          actualAreaLabel: t('opActualAreaLabel'),
          actualProductsTitle: t('opActualProductsTitle'),
          modNoteLabel: t('opModificationNoteLabel'),
          execNoteLabel: t('opExecutionNoteLabel'),
          pageFooter: (page, total) => t('pdfPageFooter', { page, total }),
        },
        getCropLabel: (crop) => t(crop),
        getStageLabel,
      });
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : t('pdfExportError'));
    } finally {
      setExportingPdfKey(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Не вдалося увійти через Google.'
            : 'Failed to sign in with Google.'
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!planPendingDelete || planPendingDelete.isLocked) return;
    setDeletingPlanId(planPendingDelete.id);
    try {
      await onDeletePlan(planPendingDelete.id);
      setPlanPendingDelete(null);
    } finally {
      setDeletingPlanId(null);
    }
  };

  const handleToggleLock = async (plan: SavedPlan) => {
    if (!onTogglePlanLock) return;
    setTogglingLockPlanId(plan.id);
    try {
      await onTogglePlanLock(plan.id, !plan.isLocked);
    } finally {
      setTogglingLockPlanId(null);
    }
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header Banner */}
      <div
        data-tour="schedules-header"
        className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-teal-100 text-teal-700">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              </span>
              <div>
                <h2 className="text-xl md:text-2xl font-bold text-gray-800">
                  {t('weeklySchedulesTitle')}
                </h2>
                <CollapsibleInfo variant="inline" className="mt-1">
                  <p className="text-sm text-gray-500">{t('weeklySchedulesDesc')}</p>
                </CollapsibleInfo>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {firebaseUser ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>
                  {t('dbConnectedAs')}: {firebaseUser.email}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
              >
                {isSigningIn ? t('signingIn') : t('connectGoogleDb')}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowSavedFieldsPanel((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold transition-colors"
            >
              <span>
                {t('savedSystemsCountLabel')}: {savedPlans.length}
              </span>
              <span className="text-xs">{showSavedFieldsPanel ? '▲' : '▼'}</span>
            </button>
          </div>
        </div>

        {/* Summary metrics */}
        {savedPlans.length > 0 && (
          <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
              <div className="text-xs text-gray-500 font-medium">{t('weeklyStatFields')}</div>
              <div className="text-xl font-bold text-gray-800 mt-0.5">{filteredPlans.length}</div>
            </div>
            <div className="bg-teal-50/70 rounded-xl p-3 border border-teal-100">
              <div className="text-xs text-teal-700 font-medium">{t('weeklyStatWeeks')}</div>
              <div className="text-xl font-bold text-teal-800 mt-0.5">{weeks.length}</div>
            </div>
            <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
              <div className="text-xs text-emerald-700 font-medium">{t('weeklyStatTreatments')}</div>
              <div className="text-xl font-bold text-emerald-800 mt-0.5">{totalEvents}</div>
            </div>
            <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100">
              <div className="text-xs text-blue-700 font-medium">{t('weeklyStatNextWeek')}</div>
              <div className="text-sm font-bold text-blue-800 mt-1 truncate">
                {weeks.length > 0
                  ? `${t('weekLabel')} ${weeks[0].weekNumber} (${formatShortDate(weeks[0].weekStart)})`
                  : '—'}
              </div>
            </div>
          </div>
        )}

        {authError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {authError}
          </div>
        )}

        {dbError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {dbError}
          </div>
        )}

        {pdfError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {pdfError}
          </div>
        )}

        {onOpenOperationalLevel && (
          <div className="mt-4 p-3.5 rounded-xl bg-teal-50 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-teal-900 font-medium">
              {t('baseWeeklyReadOnlyHint')}
            </p>
            <button
              type="button"
              onClick={onOpenOperationalLevel}
              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 shadow-sm transition-colors"
            >
              {t('opPlotCardBtn')} →
            </button>
          </div>
        )}

        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="amber"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {isSigningIn ? t('signingIn') : t('signInWithGoogle')}
              </button>
            }
          >
            <span className="text-xs sm:text-sm text-amber-900">{t('dbAuthRequiredDesc')}</span>
          </CollapsibleInfo>
        )}

        {/* Saved Fields Accordion */}
        {showSavedFieldsPanel && savedPlans.length > 0 && (
          <div className="mt-4 pt-4 border-t border-gray-200">
            <h3 className="text-sm font-bold text-gray-700 mb-3">{t('savedSystemsTitle')}</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {savedPlans.map((plan) => {
                const sowingParsed = parseLocalDate(plan.sowingDate);
                const isLocked = Boolean(plan.isLocked);
                const isTogglingLock = togglingLockPlanId === plan.id;
                return (
                  <div
                    key={plan.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-gray-200 bg-gray-50/70"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-gray-800 text-sm truncate flex items-center gap-1.5">
                        <span className="truncate">
                          {plan.fieldName || t(plan.cropType)} • {t(plan.cropType)}
                          {plan.hybridName ? ` (${plan.hybridName})` : ''}
                        </span>
                        {isLocked && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold shrink-0">
                            {t('planProtectedBadge')}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {plan.area} {plan.areaUnit}
                        {sowingParsed
                          ? ` • ${t('sowingDateLabel')}: ${formatShortDate(sowingParsed)}`
                          : ''}
                        {plan.period ? ` • ${plan.period} дн.` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadPlan(plan)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs font-semibold transition-colors"
                      >
                        {t('openInBuilder')}
                      </button>
                      {onTogglePlanLock && (
                        <button
                          type="button"
                          onClick={() => void handleToggleLock(plan)}
                          disabled={isTogglingLock}
                          title={isLocked ? t('tooltipUnprotectPlan') : t('tooltipProtectPlan')}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 ${
                            isLocked
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-100'
                          }`}
                        >
                          {isLocked ? t('planUnlockBtn') : t('planProtectBtn')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (!isLocked) setPlanPendingDelete(plan);
                        }}
                        disabled={isLocked || deletingPlanId === plan.id}
                        title={isLocked ? t('tooltipDeleteLockedPlan') : t('delete')}
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                          isLocked
                            ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
                            : 'bg-white border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50'
                        }`}
                      >
                        {t('delete')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Filters Bar */}
      {savedPlans.length > 0 && (
        <div
          data-tour="schedules-filters"
          className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        >
          <div className="flex flex-wrap items-center gap-3 flex-grow">
            <select
              value={selectedFieldFilter}
              onChange={(e) => setSelectedFieldFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              aria-label={t('fieldNameLabel')}
            >
              <option value="ALL">{t('allFieldsFilter')}</option>
              {uniqueFields.map((field) => (
                <option key={field} value={field}>
                  {field}
                </option>
              ))}
            </select>

            <select
              value={selectedCropFilter}
              onChange={(e) => setSelectedCropFilter(e.target.value)}
              className="px-3 py-2 min-h-[40px] border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              aria-label={t('cropSelectorTitle')}
            >
              <option value="ALL">{t('allCropsFilter')}</option>
              {uniqueCrops.map((crop) => (
                <option key={crop} value={crop}>
                  {t(crop)}
                </option>
              ))}
            </select>

            {weeks.length > 0 && (
              <select
                value={selectedWeekFilter}
                onChange={(e) => {
                  const nextWeek = e.target.value;
                  setSelectedWeekFilter(nextWeek);
                  if (nextWeek !== 'ALL') {
                    setCollapsedWeeks((prev) => ({ ...prev, [nextWeek]: false }));
                  }
                }}
                aria-label={t('weekLabel')}
                className="px-3 py-2 min-h-[40px] border border-teal-300 rounded-lg text-sm font-medium bg-teal-50/40 text-gray-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                <option value="ALL">{t('allWeeksFilter')}</option>
                {weeks.map((week) => (
                  <option key={week.weekKey} value={week.weekKey}>
                    {t('weekLabel')} {week.weekNumber} ({formatShortDate(week.weekStart)} –{' '}
                    {formatShortDate(week.weekEnd)}) • {week.events.length}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchByNameOrAI')}
              className="px-3 py-2 min-h-[40px] border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500 flex-grow min-w-[200px]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <div
              role="group"
              aria-label={language === 'uk' ? 'Режим перегляду графіка' : 'Schedule view mode'}
              className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#0e1526] border border-slate-200 dark:border-slate-700 shrink-0"
            >
              <button
                type="button"
                onClick={() => setScheduleViewMode('table')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                  scheduleViewMode === 'table'
                    ? 'bg-white dark:bg-[#162038] text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{language === 'uk' ? 'Таблиця' : 'Table'}</span>
              </button>
              <button
                type="button"
                onClick={() => setScheduleViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-md text-xs font-bold whitespace-nowrap transition-colors ${
                  scheduleViewMode === 'calendar'
                    ? 'bg-white dark:bg-[#162038] text-teal-700 dark:text-teal-300 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{language === 'uk' ? 'Календар' : 'Calendar'}</span>
              </button>
            </div>

            {visibleWeeks.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => void handleExportWeeksToPdf(visibleWeeks, 'FILTERED')}
                  disabled={exportingPdfKey !== null}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-bold rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white shadow-sm whitespace-nowrap shrink-0 transition-colors"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-4 h-4 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                    />
                  </svg>
                  <span>
                    {exportingPdfKey === 'FILTERED'
                      ? t('exportingPdfBtn')
                      : selectedWeekFilter !== 'ALL'
                        ? t('saveWeekPdfBtn')
                        : t('saveFilteredWeeksPdfBtn')}
                  </span>
                </button>
                {scheduleViewMode === 'table' && (
                  <>
                    <button
                      type="button"
                      onClick={expandAllWeeks}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {t('expandAllWeeks')}
                    </button>
                    <button
                      type="button"
                      onClick={collapseAllWeeks}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {t('collapseAllWeeks')}
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Loading / Empty / Weekly List */}
      {isDbLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-teal-600 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm font-medium">{t('loadingWeeklySchedules')}</p>
        </div>
      ) : savedPlans.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full bg-teal-50 text-teal-600 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-8 h-8"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.8}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-gray-800">{t('noWeeklySchedulesTitle')}</h3>
          <p className="text-sm text-gray-500 max-w-xl mx-auto">{t('noWeeklySchedulesDesc')}</p>
          <button
            type="button"
            onClick={onCreateNewPlan}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white font-semibold text-sm shadow-sm transition-colors"
          >
            <span>{t('createProtectionSystemCta')}</span>
          </button>
        </div>
      ) : scheduleViewMode === 'calendar' ? (
        <BaseScheduleCalendar
          weeks={weeks}
          selectedWeekFilter={selectedWeekFilter}
          exportingPdfKey={exportingPdfKey}
          onLoadPlan={onLoadPlan}
          onExportWeekPdf={(week, triggerKey) => void handleExportWeeksToPdf([week], triggerKey)}
          onOpenOperationalLevel={onOpenOperationalLevel}
          getStageLabel={getStageLabel}
        />
      ) : visibleWeeks.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
          <p className="text-gray-600 text-sm">{t('noFilteredWeeklyEvents')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleWeeks.map((week: WeekScheduleBucket, weekIdx: number) => {
            const isCollapsed = !!collapsedWeeks[week.weekKey];
            return (
              <div
                key={week.weekKey}
                data-tour={weekIdx === 0 ? 'schedules-weeks' : undefined}
                className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden"
              >
                {/* Week Header */}
                <div className="w-full px-5 py-4 bg-gradient-to-r from-teal-50 via-emerald-50/50 to-white border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleWeek(week.weekKey)}
                    className="flex-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left rounded-lg hover:bg-teal-100/35 p-1 -m-1 transition-colors"
                    aria-expanded={!isCollapsed}
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="px-3 py-1 rounded-lg bg-teal-600 text-white font-bold text-sm shadow-sm tabular-nums">
                        {t('weekLabel')} {week.weekNumber}
                      </span>
                      <div>
                        <div className="font-bold text-gray-900 text-base tabular-nums">
                          {formatShortDate(week.weekStart)} – {formatShortDate(week.weekEnd)}
                        </div>
                        <div className="text-xs text-gray-500 font-medium">
                          {formatMonthLabel(week.weekStart)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                      <span className="px-2.5 py-1 rounded-md bg-white border border-gray-200 text-xs font-semibold text-gray-700">
                        {t('weeklyFieldsBadge', { count: week.fieldsSummary.length })}
                      </span>
                      <span className="px-2.5 py-1 rounded-md bg-emerald-100/80 border border-emerald-200 text-xs font-bold text-emerald-800">
                        {t('weeklySpraysBadge', { count: week.events.length })}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleExportWeeksToPdf([week], week.weekKey)}
                      disabled={exportingPdfKey !== null}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-lg border border-teal-300 bg-white hover:bg-teal-50 disabled:opacity-50 text-teal-800 text-xs font-bold shadow-sm whitespace-nowrap shrink-0 transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      <span>
                        {exportingPdfKey === week.weekKey
                          ? t('exportingPdfBtn')
                          : t('saveWeekPdfBtn')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWeek(week.weekKey)}
                      aria-label={isCollapsed ? t('expandAllWeeks') : t('collapseAllWeeks')}
                      className="inline-flex items-center justify-center w-10 h-10 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-500 shrink-0 transition-colors"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className={`h-5 w-5 transition-transform ${
                          isCollapsed ? '' : 'rotate-180'
                        }`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M19 9l-7 7-7-7"
                        />
                      </svg>
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="p-5 space-y-5">
                    {/* Weekly Aggregated Product Need */}
                    {week.productTotals.length > 0 && (
                      <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
                          {t('weeklyProductTotalsTitle')}
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {week.productTotals.map((item, idx) => {
                            const res = getProductResistanceSummary(item.product);
                            const isUk = language === 'uk';
                            const displayName = isUk
                              ? item.product.productName
                              : item.product.activeIngredientEN || item.product.activeIngredient;
                            return (
                              <div
                                key={`${item.productName}-${item.unit}-${idx}`}
                                className="bg-white rounded-lg border border-slate-200 px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-gray-900 text-sm truncate">
                                      {displayName}
                                    </span>
                                    {res.displayBadge && res.system && (
                                      <ResistanceClassBadge
                                        system={res.system}
                                        codes={res.codes}
                                        label={res.displayBadge}
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-gray-500 truncate">
                                    {item.manufacturer}
                                  </div>
                                </div>
                                <div className="text-sm font-bold text-green-700 whitespace-nowrap">
                                  {formatAmount(item.totalValue, item.unit, language)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Chronological Field Spray Events */}
                    <div className="space-y-3">
                      {week.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-gray-200 bg-white p-4 hover:border-teal-300 transition-colors"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="px-2.5 py-1 rounded-md bg-gray-900 text-white text-xs font-bold">
                                {formatDayHeader(ev.date)}
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-md border text-xs font-bold ${getStageBadgeClass(
                                  ev.treatmentNumber
                                )}`}
                              >
                                {getStageLabel(ev.cropType, ev.treatmentNumber)}
                              </span>
                              <span className="font-bold text-gray-800 text-sm">
                                {ev.fieldName}
                              </span>
                              <span className="text-xs text-gray-500 font-medium">
                                • {t(ev.cropType)}
                                {ev.hybridName ? ` (${ev.hybridName})` : ''} • {ev.area} {ev.areaUnit}
                                {isSeedlingTreatmentStage(ev.cropType, ev.treatmentNumber)
                                  ? ` • ${t('seedlingDaysBeforePlanting', {
                                      days: getSeedlingOffsetDays(ev.plan.plan[ev.treatmentIndex], ev.cropType),
                                    })}`
                                  : ''}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onLoadPlan(ev.plan)}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-800 hover:underline self-start sm:self-center"
                            >
                              {t('openInBuilder')} →
                            </button>
                          </div>

                          <div className="mt-3 overflow-x-auto">
                            <table className="min-w-full text-sm">
                              <thead>
                                <tr className="text-xs text-gray-500 border-b border-gray-100">
                                  <th className="py-1.5 pr-3 text-left font-semibold">
                                    {t('products')}
                                  </th>
                                  <th className="py-1.5 px-3 text-left font-semibold">
                                    {t('rate')}
                                  </th>
                                  <th className="py-1.5 pl-3 text-right font-semibold">
                                    {t('amountPerArea')}
                                  </th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-gray-50">
                                {ev.products.map((pItem, pIdx) => {
                                  const isUk = language === 'uk';
                                  const displayName = isUk
                                    ? pItem.product.productName
                                    : pItem.product.activeIngredientEN ||
                                      pItem.product.activeIngredient;
                                  const res = getProductResistanceSummary(pItem.product);
                                  return (
                                    <tr key={`${ev.id}-${pItem.product.productName}-${pIdx}`}>
                                      <td className="py-2 pr-3">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-semibold text-gray-900">
                                            {displayName}
                                          </span>
                                          {res.displayBadge && res.system && (
                                            <ResistanceClassBadge
                                              system={res.system}
                                              codes={res.codes}
                                              label={res.displayBadge}
                                            />
                                          )}
                                        </div>
                                        <div className="text-xs text-gray-500">
                                          {isUk ? pItem.product.activeIngredient : ''}{' '}
                                          {pItem.manufacturer ? `• ${pItem.manufacturer}` : ''}
                                        </div>
                                      </td>
                                      <td className="py-2 px-3 whitespace-nowrap text-gray-600 text-xs font-medium">
                                        {localizeRate(pItem.rate, language) || t('manualReference')}
                                      </td>
                                      <td className="py-2 pl-3 whitespace-nowrap text-right font-bold text-green-700">
                                        {pItem.amount
                                          ? formatAmount(
                                              pItem.amount.value,
                                              pItem.amount.unit,
                                              language
                                            )
                                          : '—'}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {plansWithoutDates.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900">
          <div className="font-bold mb-1">{t('plansWithoutDatesTitle')}</div>
          <CollapsibleInfo variant="inline" className="mb-2">
            <p className="text-xs text-amber-800">{t('plansWithoutDatesDesc')}</p>
          </CollapsibleInfo>
          <div className="flex flex-wrap gap-2">
            {plansWithoutDates.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onLoadPlan(p)}
                className="px-3 py-1 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                {(p.fieldName || t(p.cropType)) + ` (${p.area} ${p.areaUnit})`}
              </button>
            ))}
          </div>
        </div>
      )}
      <ConfirmDeletePlanModal
        plan={planPendingDelete}
        isDeleting={!!deletingPlanId}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPlanPendingDelete(null)}
      />
    </div>
  );
};

export default WeeklySchedulesView;
