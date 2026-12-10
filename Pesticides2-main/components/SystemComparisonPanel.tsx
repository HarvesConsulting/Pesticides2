import React, { useMemo, useState } from 'react';
import {
  CropType,
  Plan,
  PlotType,
  PriceCurrency,
  Product,
  ProductPriceEntry,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { compareProtectionPlans, TreatmentDiffRow } from '../services/planComparisonService';
import { formatMoney } from '../services/priceCalculationService';
import { localizeRate } from '../services/calculationService';
import { FreeStockRemainder } from '../services/systemsAnalyticsService';
import IntegratedSystemTable from './IntegratedSystemTable';
import CollapsibleInfo from './CollapsibleInfo';
import type { ProductRegistryCheckResult } from '../services/stateRegistryService';

type ComparisonSubView = 'edit_clone' | 'diff_table' | 'view_base';

interface SystemComparisonPanelProps {
  basePlan: Plan[];
  clonePlan: Plan[];
  cropType: CropType;
  plotType: PlotType;
  area?: number;
  sowingDate?: string;
  growingPeriod?: number;
  isPreCare?: boolean;
  compatibilityDb?: TankMixCompatibilityDatabase;
  productPrices?: ProductPriceEntry[];
  freeStockMap?: Map<string, FreeStockRemainder>;
  onOpenCompatibilityDb?: () => void;
  onOpenPriceDb?: (planProducts?: string[]) => void;
  onOpenStockDb?: (planProducts?: string[]) => void;
  onOpenStateRegistryDb?: (initialQuery?: string, cropFilter?: CropType | 'ALL') => void;
  onOpenEuRegistryDb?: (initialQuery?: string) => void;
  onOpenAnalogModal?: (treatmentIndex: number, productIndex: number, product: Product, readOnly?: boolean) => void;
  onOpenStateRegistryReplaceModal?: (
    treatmentIndex: number,
    productIndex: number,
    product: Product,
    checkResult?: ProductRegistryCheckResult
  ) => void;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
  onDeleteProduct: (treatmentIndex: number, productIndex: number) => void;
  onAddTreatment: (type?: 'foliar' | 'soilHerbicide' | 'postHerbicide' | 'soilInsecticide') => void;
  onDeleteTreatment: (treatmentIndex: number) => void;
  onUpdateProductRate: (treatmentIndex: number, productIndex: number, newRate: string) => void;
  onUpdateTreatmentInterval: (treatmentIndex: number, newInterval: number) => void;
  onUpdateAllTreatmentIntervals?: (newInterval: number) => void;
  onResetClone: () => void;
  onPromoteCloneToBase: () => void;
  onSaveClonePlan: () => Promise<void> | void;
  onExitComparison: () => void;
  isSavingClone?: boolean;
  isCloneSaved?: boolean;
  cloneSaveError?: string | null;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
}

const SystemComparisonPanel: React.FC<SystemComparisonPanelProps> = ({
  basePlan,
  clonePlan,
  cropType,
  plotType,
  area,
  sowingDate,
  growingPeriod,
  isPreCare = false,
  compatibilityDb,
  productPrices = [],
  freeStockMap,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenStockDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  onOpenAnalogModal,
  onOpenStateRegistryReplaceModal,
  onOpenReplacementModal,
  onDeleteProduct,
  onAddTreatment,
  onDeleteTreatment,
  onUpdateProductRate,
  onUpdateTreatmentInterval,
  onUpdateAllTreatmentIntervals,
  onResetClone,
  onPromoteCloneToBase,
  onSaveClonePlan,
  onExitComparison,
  isSavingClone = false,
  isCloneSaved = false,
  cloneSaveError = null,
  canUndo = false,
  canRedo = false,
  undoCount = 0,
  redoCount = 0,
  onUndo,
  onRedo,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [activeSubView, setActiveSubView] = useState<ComparisonSubView>('edit_clone');
  const [onlyChangedRows, setOnlyChangedRows] = useState(false);

  const report = useMemo(
    () =>
      compareProtectionPlans(
        basePlan,
        clonePlan,
        plotType,
        area,
        productPrices,
        compatibilityDb
      ),
    [basePlan, clonePlan, plotType, area, productPrices, compatibilityDb]
  );

  const currency: PriceCurrency = report.clone.costReport.primaryCurrency || 'UAH';
  const areaUnitLabel = plotType === 'field' ? (isUk ? 'га' : 'ha') : (isUk ? 'сот.' : '100m²');

  const formatSignedMoney = (val: number, curr: PriceCurrency) => {
    const absFormatted = formatMoney(Math.abs(val), curr, language);
    if (val > 0) return `+${absFormatted}`;
    if (val < 0) return `−${absFormatted}`;
    return formatMoney(0, curr, language);
  };

  const formatSignedInt = (val: number) => {
    if (val > 0) return `+${val}`;
    if (val < 0) return `−${Math.abs(val)}`;
    return '0';
  };

  const getStageLabel = (treatmentNumber: number): string => {
    if (treatmentNumber === -1) {
      if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) return t('stageSoilApplication');
      if (cropType === CropType.Potato) return t('stageTuberTreatment');
      return t('stageSeedling');
    }
    if (treatmentNumber === 0) return t('stageFertigation');
    if (treatmentNumber === -2) return t('stageSoilHerbicide');
    if (treatmentNumber === -3) return t('stagePostEmergenceHerbicide');
    if (treatmentNumber === -4) return t('stageSoilInsecticide');
    return `#${treatmentNumber}`;
  };

  const renderPlanCostSummary = (
    total: number,
    curr: PriceCurrency,
    mixed: boolean,
    totalsRecord: Record<PriceCurrency, number>,
    pricedCount: number
  ) => {
    if (pricedCount === 0) return '—';
    if (mixed) {
      return (['UAH', 'USD', 'EUR'] as PriceCurrency[])
        .filter((c) => totalsRecord[c] > 0)
        .map((c) => formatMoney(totalsRecord[c], c, language))
        .join(' + ');
    }
    return formatMoney(total, curr, language);
  };

  const visibleDiffRows = useMemo(() => {
    if (!onlyChangedRows) return report.treatmentDiffs;
    return report.treatmentDiffs.filter((r) => r.status !== 'unchanged');
  }, [report.treatmentDiffs, onlyChangedRows]);

  const getStatusText = (row: TreatmentDiffRow): { label: string; toneClass: string } => {
    switch (row.status) {
      case 'added_in_clone':
        return {
          label: isUk ? 'Додано в клоні' : 'Added in clone',
          toneClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
        };
      case 'removed_in_clone':
        return {
          label: isUk ? 'Видалено з клону' : 'Removed in clone',
          toneClass: 'text-red-700 bg-red-50 border-red-200',
        };
      case 'modified':
        return {
          label: isUk ? 'Змінено' : 'Modified',
          toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
        };
      default:
        return {
          label: isUk ? 'Без змін' : 'Unchanged',
          toneClass: 'text-slate-600 bg-slate-50 border-slate-200',
        };
    }
  };

  return (
    <section className="mb-8 space-y-4">
      {/* Top Comparison Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-base font-bold tracking-tight">
                {t('compareSystemsTitle')}
              </h3>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 tabular-nums">
                {report.hasAnyChanges
                  ? t('compareChangedTreatmentsCount', { count: report.changedTreatmentsCount })
                  : t('compareNoChangesYet')}
              </span>
            </div>
            <CollapsibleInfo variant="dark" className="mt-1">
              <p className="text-xs text-slate-300">
                {t('compareSubtitle')}
              </p>
            </CollapsibleInfo>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResetClone}
              disabled={!report.hasAnyChanges}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-600 text-slate-100 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {t('compareResetCloneBtn')}
            </button>
            <button
              type="button"
              onClick={onSaveClonePlan}
              disabled={isSavingClone || isCloneSaved}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
            >
              {isSavingClone
                ? t('savingToDb')
                : isCloneSaved
                  ? t('savedToDbSuccess')
                  : t('compareSaveCloneBtn')}
            </button>
            <button
              type="button"
              onClick={onPromoteCloneToBase}
              disabled={!report.hasAnyChanges}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              {t('comparePromoteCloneBtn')}
            </button>
            <button
              type="button"
              onClick={onExitComparison}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t('compareExitBtn')}
            </button>
          </div>
        </div>

        {cloneSaveError && (
          <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs font-semibold text-red-700">
            {cloneSaveError}
          </div>
        )}

        {/* 4-column Flat Comparison KPI Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-white">
          {/* KPI 1: Total Cost */}
          <div className="p-4">
            <div className="text-xs font-semibold text-slate-500">
              {report.clone.costReport.hasArea
                ? `${t('systemCostTotalLabel')} (${report.clone.costReport.area} ${report.clone.costReport.areaUnit})`
                : plotType === 'field'
                  ? t('systemCostPerUnitField')
                  : t('systemCostPerUnitHome')}
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500">{t('compareBaseShort')}</div>
                <div className="text-sm font-bold text-slate-700">
                  {renderPlanCostSummary(
                    report.base.costReport.totalCost,
                    report.base.costReport.primaryCurrency,
                    report.base.costReport.mixedCurrencies,
                    report.base.costReport.currencyTotals,
                    report.base.costReport.uniquePricedProducts
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">{t('compareCloneShort')}</div>
                <div className="text-base font-bold text-slate-900">
                  {renderPlanCostSummary(
                    report.clone.costReport.totalCost,
                    report.clone.costReport.primaryCurrency,
                    report.clone.costReport.mixedCurrencies,
                    report.clone.costReport.currencyTotals,
                    report.clone.costReport.uniquePricedProducts
                  )}
                </div>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500">{t('compareDeltaLabel')}</span>
              {report.costComparable && report.totalCostDelta !== null ? (
                <span
                  className={`font-bold ${
                    report.totalCostDelta < 0
                      ? 'text-emerald-700'
                      : report.totalCostDelta > 0
                        ? 'text-red-700'
                        : 'text-slate-600'
                  }`}
                >
                  {formatSignedMoney(report.totalCostDelta, currency)}
                  {report.totalCostDeltaPercent !== null && (
                    <span className="ml-1 font-semibold">
                      ({report.totalCostDeltaPercent > 0 ? '+' : ''}
                      {report.totalCostDeltaPercent}%)
                    </span>
                  )}
                </span>
              ) : (
                <span className="text-slate-400">—</span>
              )}
            </div>
          </div>

          {/* KPI 2: Per-ha / Per-100m2 Cost & Coverage */}
          <div className="p-4">
            <div className="text-xs font-semibold text-slate-500">
              {plotType === 'field' ? t('systemCostPerUnitField') : t('systemCostPerUnitHome')}
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500">{t('compareBaseShort')}</div>
                <div className="text-sm font-bold text-slate-700">
                  {renderPlanCostSummary(
                    report.base.costReport.totalCostPerUnitArea,
                    report.base.costReport.primaryCurrency,
                    report.base.costReport.mixedCurrencies,
                    report.base.costReport.currencyTotalsPerUnitArea,
                    report.base.costReport.uniquePricedProducts
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">{t('compareCloneShort')}</div>
                <div className="text-base font-bold text-slate-900">
                  {renderPlanCostSummary(
                    report.clone.costReport.totalCostPerUnitArea,
                    report.clone.costReport.primaryCurrency,
                    report.clone.costReport.mixedCurrencies,
                    report.clone.costReport.currencyTotalsPerUnitArea,
                    report.clone.costReport.uniquePricedProducts
                  )}
                </div>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500">
                {isUk ? 'Оцінено цін' : 'Priced'}
              </span>
              <span className="font-semibold text-slate-700">
                {report.base.costReport.uniquePricedProducts}/{report.base.costReport.uniqueTotalProducts} →{' '}
                {report.clone.costReport.uniquePricedProducts}/{report.clone.costReport.uniqueTotalProducts}
              </span>
            </div>
          </div>

          {/* KPI 3: Treatments & Applications Structure */}
          <div className="p-4">
            <div className="text-xs font-semibold text-slate-500">
              {t('compareStructureTitle')}
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500">{t('compareTreatmentsLabel')}</div>
                <div className="text-sm font-bold text-slate-900">
                  {report.base.treatmentsCount} → {report.clone.treatmentsCount}
                  {report.treatmentsDelta !== 0 && (
                    <span
                      className={`ml-1.5 text-xs ${
                        report.treatmentsDelta > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      ({formatSignedInt(report.treatmentsDelta)})
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">{t('compareApplicationsLabel')}</div>
                <div className="text-sm font-bold text-slate-900">
                  {report.base.applicationsCount} → {report.clone.applicationsCount}
                  {report.applicationsDelta !== 0 && (
                    <span
                      className={`ml-1.5 text-xs ${
                        report.applicationsDelta > 0 ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      ({formatSignedInt(report.applicationsDelta)})
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-xs tabular-nums">
              <span className="text-slate-500">{isUk ? 'Період (фоліарні)' : 'Foliar span'}</span>
              <span className="font-semibold text-slate-700">
                {report.base.totalDurationDays} → {report.clone.totalDurationDays}{' '}
                {isUk ? 'дн.' : 'd'}
              </span>
            </div>
          </div>

          {/* KPI 4: Agronomic Risks */}
          <div className="p-4">
            <div className="text-xs font-semibold text-slate-500">
              {t('compareRisksTitle')}
            </div>
            <div className="mt-2 flex items-baseline justify-between gap-2 tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500">{t('compareBaseShort')}</div>
                <div className="text-sm font-bold text-slate-700">
                  {report.base.totalRiskIssuesCount}
                </div>
              </div>
              <div className="text-center">
                <div className="text-[11px] text-slate-500">{t('compareCloneShort')}</div>
                <div
                  className={`text-base font-bold ${
                    report.clone.totalRiskIssuesCount === 0
                      ? 'text-emerald-700'
                      : 'text-red-700'
                  }`}
                >
                  {report.clone.totalRiskIssuesCount}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-slate-500">{t('compareDeltaLabel')}</div>
                <div
                  className={`text-sm font-bold ${
                    report.totalRiskIssuesDelta < 0
                      ? 'text-emerald-700'
                      : report.totalRiskIssuesDelta > 0
                        ? 'text-red-700'
                        : 'text-slate-600'
                  }`}
                >
                  {formatSignedInt(report.totalRiskIssuesDelta)}
                </div>
              </div>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600 flex flex-wrap gap-x-2 gap-y-0.5 tabular-nums">
              <span>
                FRAC/IRAC: {report.base.resistanceReport.issues.length}→
                {report.clone.resistanceReport.issues.length}
              </span>
              <span>·</span>
              <span>
                {isUk ? 'Сумісн.' : 'Mix'}: {report.base.compatibilityReport.allIssues.length}→
                {report.clone.compatibilityReport.allIssues.length}
              </span>
              <span>·</span>
              <span>
                {isUk ? 'Ротація' : 'Rot.'}: {report.base.rotationReport.exceededProducts.length}→
                {report.clone.rotationReport.exceededProducts.length}
              </span>
            </div>
          </div>
        </div>

        {/* Category cost breakdown strip when comparable */}
        {report.costComparable && report.hasAnyChanges && (
          <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
              <span className="font-semibold text-slate-800">
                {isUk ? 'Різниця по категоріях:' : 'Delta by category:'}
              </span>
              {report.categoryCostDeltas.fungicide !== null && (
                <span>
                  {t('fungicides')}:{' '}
                  <strong
                    className={
                      report.categoryCostDeltas.fungicide < 0
                        ? 'text-emerald-700'
                        : report.categoryCostDeltas.fungicide > 0
                          ? 'text-red-700'
                          : 'text-slate-700'
                    }
                  >
                    {formatSignedMoney(report.categoryCostDeltas.fungicide, currency)}
                  </strong>
                </span>
              )}
              {report.categoryCostDeltas.insecticide !== null && (
                <span>
                  {t('insecticides')}:{' '}
                  <strong
                    className={
                      report.categoryCostDeltas.insecticide < 0
                        ? 'text-emerald-700'
                        : report.categoryCostDeltas.insecticide > 0
                          ? 'text-red-700'
                          : 'text-slate-700'
                    }
                  >
                    {formatSignedMoney(report.categoryCostDeltas.insecticide, currency)}
                  </strong>
                </span>
              )}
              {(report.base.costReport.categoryTotals.herbicide > 0 ||
                report.clone.costReport.categoryTotals.herbicide > 0) &&
                report.categoryCostDeltas.herbicide !== null && (
                  <span>
                    {t('herbicides')}:{' '}
                    <strong
                      className={
                        report.categoryCostDeltas.herbicide < 0
                          ? 'text-emerald-700'
                          : report.categoryCostDeltas.herbicide > 0
                            ? 'text-red-700'
                            : 'text-slate-700'
                      }
                    >
                      {formatSignedMoney(report.categoryCostDeltas.herbicide, currency)}
                    </strong>
                  </span>
                )}
            </div>
            {report.perUnitCostDelta !== null && (
              <span className="text-slate-600">
                {isUk ? `На 1 ${areaUnitLabel}:` : `Per 1 ${areaUnitLabel}:`}{' '}
                <strong
                  className={
                    report.perUnitCostDelta < 0
                      ? 'text-emerald-700'
                      : report.perUnitCostDelta > 0
                        ? 'text-red-700'
                        : 'text-slate-700'
                  }
                >
                  {formatSignedMoney(report.perUnitCostDelta, currency)}
                </strong>
              </span>
            )}
          </div>
        )}

        {/* Sub-view Switcher */}
        <div className="px-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveSubView('edit_clone')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSubView === 'edit_clone'
                  ? 'border-emerald-600 text-emerald-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('compareTabEditClone')}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('diff_table')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                activeSubView === 'diff_table'
                  ? 'border-indigo-600 text-indigo-700 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>{t('compareTabDiffTable')}</span>
              {report.changedTreatmentsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 text-[10px] tabular-nums">
                  {report.changedTreatmentsCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubView('view_base')}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeSubView === 'view_base'
                  ? 'border-slate-700 text-slate-900 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t('compareTabViewBase')}
            </button>
          </div>

          {activeSubView === 'edit_clone' && (
            <CollapsibleInfo variant="inline" className="py-1" title={t('expandNoteAndInfo')}>
              <span className="text-[11px] font-medium text-emerald-800">
                {t('compareEditingCloneHint')}
              </span>
            </CollapsibleInfo>
          )}
          {activeSubView === 'view_base' && (
            <CollapsibleInfo variant="inline" className="py-1" title={t('expandNoteAndInfo')}>
              <span className="text-[11px] font-medium text-slate-600">
                {t('compareBaseReadonlyHint')}
              </span>
            </CollapsibleInfo>
          )}
        </div>
      </div>

      {/* Sub-view Content */}
      {activeSubView === 'diff_table' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
            <div className="text-sm font-bold text-slate-900">
              {t('compareDiffTableHeading')}
            </div>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={onlyChangedRows}
                  onChange={(e) => setOnlyChangedRows(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                {t('compareFilterOnlyChanged')}
              </label>
              <button
                type="button"
                onClick={() => setActiveSubView('edit_clone')}
                className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                {t('compareGoEditCloneBtn')}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm divide-y divide-slate-200">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-600">
                <tr>
                  <th className="px-4 py-3 text-left w-28">{isUk ? 'Обробка' : 'Stage'}</th>
                  <th className="px-4 py-3 text-left">{t('compareBaseSystemCol')}</th>
                  <th className="px-4 py-3 text-left">{t('compareCloneSystemCol')}</th>
                  <th className="px-4 py-3 text-right w-40">{t('compareCostDiffCol')}</th>
                  <th className="px-4 py-3 text-left w-64">{t('compareChangesCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {visibleDiffRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm text-slate-500">
                      {onlyChangedRows
                        ? t('compareNoDiffRowsFiltered')
                        : t('compareNoTreatments')}
                    </td>
                  </tr>
                ) : (
                  visibleDiffRows.map((row) => {
                    const badge = getStatusText(row);
                    return (
                      <tr
                        key={row.key}
                        className={
                          row.status === 'unchanged'
                            ? 'hover:bg-slate-50/70'
                            : row.status === 'added_in_clone'
                              ? 'bg-emerald-50/30 hover:bg-emerald-50/50'
                              : row.status === 'removed_in_clone'
                                ? 'bg-red-50/30 hover:bg-red-50/50'
                                : 'bg-amber-50/25 hover:bg-amber-50/45'
                        }
                      >
                        <td className="px-4 py-3.5 align-top font-bold text-slate-900">
                          <div>{getStageLabel(row.treatmentNumber)}</div>
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 text-[10px] font-bold rounded border ${badge.toneClass}`}
                          >
                            {badge.label}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {row.baseTreatment ? (
                            <div className="space-y-1">
                              {(row.baseTreatment.products || []).length === 0 ? (
                                <span className="text-xs text-slate-400">
                                  {isUk ? 'Без препаратів' : 'No products'}
                                </span>
                              ) : (
                                (row.baseTreatment.products || []).map((p, idx) => {
                                  const rate =
                                    (plotType === 'home' ? p.rateHome : p.rateField) || '';
                                  const isRemoved = row.removedProducts.some(
                                    (r) => r.productName === p.productName
                                  );
                                  return (
                                    <div
                                      key={`${p.productName}-b-${idx}`}
                                      className={`text-xs ${
                                        isRemoved ? 'line-through text-red-700' : 'text-slate-800'
                                      }`}
                                    >
                                      <span className="font-semibold">{p.productName}</span>
                                      {rate && (
                                        <span className="text-slate-500 ml-1.5">
                                          ({localizeRate(rate, language)})
                                        </span>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                              {row.treatmentNumber > -1 && (
                                <div className="text-[11px] text-slate-500 tabular-nums">
                                  {isUk ? 'Інтервал' : 'Interval'}: +{row.intervalBase ?? 0}{' '}
                                  {isUk ? 'дн.' : 'd'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {row.cloneTreatment ? (
                            <div className="space-y-1">
                              {(row.cloneTreatment.products || []).length === 0 ? (
                                <span className="text-xs text-slate-400">
                                  {isUk ? 'Без препаратів' : 'No products'}
                                </span>
                              ) : (
                                (row.cloneTreatment.products || []).map((p, idx) => {
                                  const rate =
                                    (plotType === 'home' ? p.rateHome : p.rateField) || '';
                                  const isAdded = row.addedProducts.some(
                                    (a) => a.productName === p.productName
                                  );
                                  const isRateEdited = row.rateChanges.some(
                                    (rc) => rc.productName === p.productName
                                  );
                                  return (
                                    <div
                                      key={`${p.productName}-c-${idx}`}
                                      className={`text-xs ${
                                        isAdded
                                          ? 'font-bold text-emerald-800'
                                          : isRateEdited
                                            ? 'font-semibold text-amber-900'
                                            : 'text-slate-800'
                                      }`}
                                    >
                                      <span className="font-semibold">{p.productName}</span>
                                      {rate && (
                                        <span className="text-slate-600 ml-1.5">
                                          ({localizeRate(rate, language)})
                                        </span>
                                      )}
                                    </div>
                                  );
                                })
                              )}
                              {row.treatmentNumber > -1 && (
                                <div
                                  className={`text-[11px] tabular-nums ${
                                    row.intervalChanged
                                      ? 'font-bold text-amber-800'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {isUk ? 'Інтервал' : 'Interval'}: +{row.intervalClone ?? 0}{' '}
                                  {isUk ? 'дн.' : 'd'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-right tabular-nums text-xs">
                          <div className="text-slate-500">
                            {row.baseCost !== null
                              ? formatMoney(row.baseCost, currency, language)
                              : '—'}{' '}
                            →{' '}
                            <span className="font-bold text-slate-900">
                              {row.cloneCost !== null
                                ? formatMoney(row.cloneCost, currency, language)
                                : '—'}
                            </span>
                          </div>
                          {row.costDelta !== null && row.costDelta !== 0 && (
                            <div
                              className={`mt-1 font-bold ${
                                row.costDelta < 0 ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {formatSignedMoney(row.costDelta, currency)}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs space-y-1">
                          {row.status === 'unchanged' && (
                            <span className="text-slate-400">—</span>
                          )}
                          {row.removedProducts.map((p, idx) => (
                            <div key={`rem-${idx}`} className="text-red-700 font-medium">
                              − {p.productName}
                            </div>
                          ))}
                          {row.addedProducts.map((p, idx) => (
                            <div key={`add-${idx}`} className="text-emerald-700 font-medium">
                              + {p.productName}
                            </div>
                          ))}
                          {row.rateChanges.map((rc, idx) => (
                            <div key={`rate-${idx}`} className="text-amber-800 font-medium">
                              {rc.productName}: {localizeRate(rc.baseRate || '—', language)} →{' '}
                              {localizeRate(rc.cloneRate || '—', language)}
                            </div>
                          ))}
                          {row.intervalChanged && (
                            <div className="text-indigo-700 font-medium tabular-nums">
                              {isUk ? 'Інтервал:' : 'Interval:'} {row.intervalBase}{' '}
                              {isUk ? 'дн.' : 'd'} → {row.intervalClone} {isUk ? 'дн.' : 'd'}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeSubView === 'view_base' ? (
        <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50">
          <IntegratedSystemTable
            plan={basePlan}
            plotType={plotType}
            cropType={cropType}
            area={area}
            onOpenReplacementModal={onOpenReplacementModal}
            onDeleteProduct={onDeleteProduct}
            sowingDate={sowingDate}
            onAddTreatment={onAddTreatment}
            onDeleteTreatment={onDeleteTreatment}
            onUpdateProductRate={onUpdateProductRate}
            onUpdateTreatmentInterval={onUpdateTreatmentInterval}
            growingPeriod={growingPeriod}
            isPreCare={isPreCare}
            compatibilityDb={compatibilityDb}
            onOpenCompatibilityDb={onOpenCompatibilityDb}
            productPrices={productPrices}
            onOpenPriceDb={onOpenPriceDb}
            freeStockMap={freeStockMap}
            onOpenStockDb={onOpenStockDb}
            onOpenStateRegistryDb={onOpenStateRegistryDb}
            onOpenEuRegistryDb={onOpenEuRegistryDb}
            onOpenAnalogModal={onOpenAnalogModal}
            onOpenStateRegistryReplaceModal={onOpenStateRegistryReplaceModal}
            readOnly={true}
          />
        </div>
      ) : (
        <div className="border-2 border-emerald-200 rounded-xl p-4 bg-white">
          <IntegratedSystemTable
            plan={clonePlan}
            plotType={plotType}
            cropType={cropType}
            area={area}
            onOpenReplacementModal={onOpenReplacementModal}
            onDeleteProduct={onDeleteProduct}
            sowingDate={sowingDate}
            onAddTreatment={onAddTreatment}
            onDeleteTreatment={onDeleteTreatment}
            onUpdateProductRate={onUpdateProductRate}
            onUpdateTreatmentInterval={onUpdateTreatmentInterval}
            onUpdateAllTreatmentIntervals={onUpdateAllTreatmentIntervals}
            growingPeriod={growingPeriod}
            isPreCare={isPreCare}
            compatibilityDb={compatibilityDb}
            onOpenCompatibilityDb={onOpenCompatibilityDb}
            productPrices={productPrices}
            onOpenPriceDb={onOpenPriceDb}
            freeStockMap={freeStockMap}
            onOpenStockDb={onOpenStockDb}
            onOpenStateRegistryDb={onOpenStateRegistryDb}
            onOpenEuRegistryDb={onOpenEuRegistryDb}
            onOpenAnalogModal={onOpenAnalogModal}
            onOpenStateRegistryReplaceModal={onOpenStateRegistryReplaceModal}
            canUndo={canUndo}
            canRedo={canRedo}
            undoCount={undoCount}
            redoCount={redoCount}
            onUndo={onUndo}
            onRedo={onRedo}
          />
        </div>
      )}
    </section>
  );
};

export default SystemComparisonPanel;
