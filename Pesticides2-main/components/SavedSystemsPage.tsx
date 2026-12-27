import React, { useState, useEffect, useRef, useMemo } from 'react';
import { SavedPlan, CropType, ProductPriceEntry, ProductStockEntry, PriceCurrency, FieldPassport, FieldSeason } from '../types';
import { calculateAmountForArea, localizeRate, formatAmount } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import {
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
} from '../services/weeklyScheduleService';
import { calculatePlanCostReport, formatMoney } from '../services/priceCalculationService';
import {
  buildConsolidatedProcurementSummary,
  exportConsolidatedReportToPdf,
} from '../services/consolidatedReportPdfService';
import ConfirmDeletePlanModal from './ConfirmDeletePlanModal';
import CollapsibleInfo from './CollapsibleInfo';
import { sortFieldSeasonsDesc } from '../services/fieldPassportDbService';

const TrashIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
  </svg>
);

const LockClosedIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const LockOpenIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
  </svg>
);

const ExternalLinkIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
  </svg>
);

export interface SavedSystemsPageProps {
  savedPlans: SavedPlan[];
  fields?: FieldPassport[];
  fieldSeasons?: FieldSeason[];
  productPrices?: ProductPriceEntry[];
  productStock?: ProductStockEntry[];
  onDeletePlan: (planId: string) => Promise<void> | void;
  onTogglePlanLock?: (planId: string, isLocked: boolean) => Promise<void> | void;
  onLinkPlanToFieldSeason?: (planId: string, fieldId?: string, seasonId?: string) => Promise<void>;
  onPromoteBasePlanToFieldPassport?: (plan: SavedPlan) => Promise<FieldPassport>;
  onOpenFieldsPage?: () => void;
  onLoadPlan: (plan: SavedPlan) => void;
  onImportProfile: (plans: SavedPlan[]) => void;
  onOpenAnalytics?: () => void;
  onCreateNewPlan?: () => void;
}

const SinglePlanView: React.FC<{
  planData: SavedPlan;
  productPrices?: ProductPriceEntry[];
  linkedField?: FieldPassport;
  linkedSeason?: FieldSeason;
}> = ({
  planData,
  productPrices = [],
  linkedField,
  linkedSeason,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const { t, language } = useTranslation();
  const showDateColumn = !!planData.sowingDate && language === 'uk';
  const costReport = calculatePlanCostReport(planData.plan, planData.plotType, planData.area, productPrices);

  const calculateCumulativeDate = (baseDateString: string, currentIdx: number): string => {
    const date = getCumulativeTreatmentDate(baseDateString, planData.plan, currentIdx, planData.cropType);
    if (!date) return '';
    return date.toLocaleDateString('uk-UA');
  };

  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden bg-white shadow-sm">
      <button
        type="button"
        className="w-full flex justify-between items-center gap-3 p-3 sm:p-3.5 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
        onClick={() => setIsExpanded(!isExpanded)}
        aria-expanded={isExpanded}
      >
        <div className="flex flex-col items-start min-w-0">
          <span className="font-bold text-gray-900 text-base sm:text-lg leading-snug break-words">
            {t(planData.cropType)} {planData.hybridName ? `(${planData.hybridName})` : ''}
          </span>
          <span className="text-xs text-gray-500 font-medium mt-0.5 tabular-nums">
            {planData.fieldName ? `${planData.fieldName} • ` : ''}
            {planData.area} {planData.areaUnit}
            {costReport.uniquePricedProducts > 0 && !costReport.mixedCurrencies
              ? ` • ≈ ${formatMoney(costReport.totalCost, costReport.primaryCurrency, language)}`
              : ''}
          </span>
          {linkedField && (
            <span className="mt-1 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2 py-0.5">
              <span>{linkedField.fieldName}</span>
              {linkedSeason && (
                <span className="text-emerald-700/90">
                  · {linkedSeason.year} ({t(linkedSeason.cropType)})
                </span>
              )}
            </span>
          )}
        </div>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`h-5 w-5 text-gray-400 transition-transform flex-shrink-0 ${
            isExpanded ? 'rotate-180' : ''
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isExpanded && (
        <div className="p-3 text-sm animate-fade-in-down overflow-x-auto bg-white border-t border-gray-100">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">№</th>
                {showDateColumn && (
                  <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('applicationDate')}</th>
                )}
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('products')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('rate')}</th>
                <th className="px-2 py-2 text-left font-semibold text-gray-600">{t('amountPerArea')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {planData.plan.map((treatment, treatmentIndex) => {
                if (!treatment) return null;
                const products = treatment.products || [];
                const treatmentDateStr = showDateColumn
                  ? calculateCumulativeDate(planData.sowingDate!, treatmentIndex)
                  : '';

                let treatmentLabel: React.ReactNode = treatment.treatmentNumber;
                if (treatment.treatmentNumber === -1) {
                  if (
                    planData.cropType === CropType.Beet ||
                    planData.cropType === CropType.Carrot ||
                    planData.cropType === CropType.Corn
                  ) {
                    treatmentLabel = <span className="font-bold text-orange-700">{t('stageSoilApplication')}</span>;
                  } else if (planData.cropType === CropType.Potato) {
                    treatmentLabel = <span className="font-bold text-indigo-700">{t('stageTuberTreatment')}</span>;
                  } else {
                    const seedlingOffset = getSeedlingOffsetDays(treatment, planData.cropType);
                    treatmentLabel = (
                      <span className="inline-flex flex-col">
                        <span className="font-bold text-green-700">{t('stageSeedling')}</span>
                        <span className="text-[11px] font-medium text-emerald-700 tabular-nums">
                          {t('seedlingDaysBeforePlanting', { days: seedlingOffset })}
                        </span>
                      </span>
                    );
                  }
                } else if (treatment.treatmentNumber === 0) {
                  treatmentLabel = <span className="font-bold text-blue-700">{t('stageFertigation')}</span>;
                } else if (treatment.treatmentNumber === -2) {
                  treatmentLabel = <span className="font-bold text-amber-600">{t('stageSoilHerbicide')}</span>;
                } else if (treatment.treatmentNumber === -3) {
                  treatmentLabel = <span className="font-bold text-amber-800">{t('stagePostEmergenceHerbicide')}</span>;
                } else if (treatment.treatmentNumber === -4) {
                  treatmentLabel = <span className="font-bold text-rose-700">{t('stageSoilInsecticide')}</span>;
                }

                if (products.length === 0) {
                  return (
                    <tr key={treatmentIndex}>
                      <td className="px-2 py-2 align-top font-semibold text-gray-800">{treatmentLabel}</td>
                      {showDateColumn && <td className="px-2 py-2 align-top">-</td>}
                      <td colSpan={3} className="px-2 py-2 align-top text-gray-400 italic">-</td>
                    </tr>
                  );
                }

                return products.map((p, productIndex) => {
                  const rate = planData.plotType === 'home' ? p.rateHome : p.rateField;
                  const localizedRate = localizeRate(rate, language);
                  const amount = calculateAmountForArea(rate || '', planData.area, planData.plotType, language);
                  const isUkrainian = language === 'uk';
                  const displayName = isUkrainian ? p.productName : p.activeIngredientEN || p.activeIngredient;
                  const secondaryName = isUkrainian ? `(${p.activeIngredient})` : '';
                  const manufacturer = getManufacturer(p.productName);
                  const res = getProductResistanceSummary(p);

                  return (
                    <tr key={`${treatment.treatmentNumber}-${productIndex}`}>
                      {productIndex === 0 && (
                        <td rowSpan={products.length || 1} className="px-2 py-2 align-top font-semibold text-gray-800">
                          {treatmentLabel}
                        </td>
                      )}
                      {productIndex === 0 && showDateColumn && (
                        <td rowSpan={products.length || 1} className="px-2 py-2 align-top whitespace-nowrap">
                          {treatmentDateStr}
                        </td>
                      )}
                      <td className="px-2 py-2 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-gray-900">{displayName}</span>
                          {res.displayBadge && res.system && (
                            <ResistanceClassBadge
                              system={res.system}
                              codes={res.codes}
                              label={res.displayBadge}
                            />
                          )}
                        </div>
                        <div className="text-gray-500 text-xs">{secondaryName}</div>
                        <div className="text-[10px] text-blue-600 font-medium mt-0.5">{manufacturer}</div>
                      </td>
                      <td className="px-2 py-2 align-top whitespace-nowrap text-gray-600">
                        {localizedRate || t('manualReference')}
                      </td>
                      <td className="px-2 py-2 align-top whitespace-nowrap font-bold text-green-700">{amount}</td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

const SavedSystemsPage: React.FC<SavedSystemsPageProps> = ({
  savedPlans,
  fields = [],
  fieldSeasons = [],
  productPrices = [],
  productStock = [],
  onDeletePlan,
  onTogglePlanLock,
  onLinkPlanToFieldSeason,
  onPromoteBasePlanToFieldPassport,
  onOpenFieldsPage,
  onLoadPlan,
  onImportProfile,
  onOpenAnalytics,
  onCreateNewPlan,
}) => {
  const { t, language } = useTranslation();
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(
    () => new Set(savedPlans.map((p) => p.id))
  );
  const knownPlanIdsRef = useRef<Set<string>>(new Set(savedPlans.map((p) => p.id)));
  const [activeTab, setActiveTab] = useState<'systems' | 'report'>('systems');
  const [planPendingDelete, setPlanPendingDelete] = useState<SavedPlan | null>(null);
  const [isDeletingPlan, setIsDeletingPlan] = useState(false);
  const [togglingLockPlanId, setTogglingLockPlanId] = useState<string | null>(null);
  const [linkingPlanId, setLinkingPlanId] = useState<string | null>(null);
  const [linkDraftFieldId, setLinkDraftFieldId] = useState<string>('');
  const [linkDraftSeasonId, setLinkDraftSeasonId] = useState<string>('');
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fieldById = useMemo(() => {
    const map = new Map<string, FieldPassport>();
    fields.forEach((f) => map.set(f.id, f));
    return map;
  }, [fields]);

  const seasonById = useMemo(() => {
    const map = new Map<string, FieldSeason>();
    fieldSeasons.forEach((s) => map.set(s.seasonId, s));
    return map;
  }, [fieldSeasons]);

  const handleOpenLinkEditor = (plan: SavedPlan) => {
    if (linkingPlanId === plan.id) {
      setLinkingPlanId(null);
      return;
    }
    setLinkingPlanId(plan.id);
    setLinkDraftFieldId(plan.fieldId || '');
    setLinkDraftSeasonId(plan.seasonId || '');
    setPageError(null);
  };

  const handleSavePlanLink = async (planId: string) => {
    if (!onLinkPlanToFieldSeason) return;
    setIsSavingLink(true);
    setPageError(null);
    try {
      const nextFieldId = linkDraftFieldId.trim() || undefined;
      const nextSeasonId =
        nextFieldId && linkDraftSeasonId.trim() ? linkDraftSeasonId.trim() : undefined;
      await onLinkPlanToFieldSeason(planId, nextFieldId, nextSeasonId);
      setLinkingPlanId(null);
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Не вдалося оновити прив’язку до поля.'
            : 'Failed to update field link.'
      );
    } finally {
      setIsSavingLink(false);
    }
  };

  useEffect(() => {
    const currentIds = new Set(savedPlans.map((p) => p.id));
    setSelectedPlanIds((prev) => {
      const next = new Set<string>();
      savedPlans.forEach((p) => {
        if (prev.has(p.id) || !knownPlanIdsRef.current.has(p.id)) {
          next.add(p.id);
        }
      });
      return next;
    });
    knownPlanIdsRef.current = currentIds;
  }, [savedPlans]);

  const selectedPlans = useMemo(
    () => savedPlans.filter((p) => selectedPlanIds.has(p.id)),
    [savedPlans, selectedPlanIds]
  );

  const procurementSummary = useMemo(
    () => buildConsolidatedProcurementSummary(selectedPlans, productStock, productPrices),
    [selectedPlans, productStock, productPrices]
  );

  const handleRequestDelete = (planData: SavedPlan) => {
    if (planData.isLocked) return;
    setPlanPendingDelete(planData);
  };

  const handleConfirmDelete = async () => {
    if (!planPendingDelete || planPendingDelete.isLocked) return;
    setIsDeletingPlan(true);
    try {
      await onDeletePlan(planPendingDelete.id);
      setPlanPendingDelete(null);
    } finally {
      setIsDeletingPlan(false);
    }
  };

  const handleToggleLock = async (planData: SavedPlan) => {
    if (!onTogglePlanLock) return;
    setTogglingLockPlanId(planData.id);
    try {
      await onTogglePlanLock(planData.id, !planData.isLocked);
    } finally {
      setTogglingLockPlanId(null);
    }
  };

  const handleToggleSelection = (planId: string) => {
    setSelectedPlanIds((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(planId)) {
        newSet.delete(planId);
      } else {
        newSet.add(planId);
      }
      return newSet;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedPlanIds.size === savedPlans.length) {
      setSelectedPlanIds(new Set());
    } else {
      setSelectedPlanIds(new Set(savedPlans.map((p) => p.id)));
    }
  };

  const handleExportProfile = () => {
    if (savedPlans.length === 0) return;
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(savedPlans, null, 2));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute('href', dataStr);
    downloadAnchorNode.setAttribute('download', `pesticide_profile_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const handleImportClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        if (Array.isArray(importedData)) {
          setPageError(null);
          onImportProfile(importedData);
        } else if (importedData && importedData.plan) {
          setPageError(null);
          onImportProfile([importedData]);
        } else {
          setPageError(t('importError'));
        }
      } catch {
        setPageError(t('importError'));
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadPdf = async () => {
    if (selectedPlans.length === 0 || isExportingPdf) return;
    setPageError(null);
    setIsExportingPdf(true);
    try {
      await exportConsolidatedReportToPdf({
        plans: selectedPlans,
        summary: procurementSummary,
        language,
        filename: `agro_report_${new Date().toISOString().slice(0, 10)}.pdf`,
        t,
      });
    } catch (err) {
      console.error('Consolidated PDF export failed:', err);
      setPageError(t('pdfExportError'));
    } finally {
      setIsExportingPdf(false);
    }
  };

  const activeEstimateCurrencies = (['UAH', 'USD', 'EUR'] as PriceCurrency[]).filter(
    (c) => procurementSummary.estimatedTotalsByCurrency[c] > 0.0001
  );

  return (
    <div className="max-w-7xl mx-auto space-y-5 animate-fade-in agro-safe-x">
      {/* Page Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-blue-100 text-blue-700 shrink-0 mt-0.5">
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
                  d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"
                />
              </svg>
            </span>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                {t('savedSystemsBlockTitle')}
              </h1>
              <CollapsibleInfo variant="inline" className="mt-1" contentClassName="text-xs text-gray-500">
                <p>
                  {language === 'uk'
                    ? 'Відкривайте збережені системи у конструкторі або обирайте для спільного звіту.'
                    : 'Open saved protection systems in the builder or select them for a consolidated report.'}
                </p>
              </CollapsibleInfo>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".json"
              className="hidden"
            />
            <button
              type="button"
              onClick={handleImportClick}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-white text-indigo-600 font-semibold rounded-lg hover:bg-indigo-50 transition-all border border-indigo-200 text-sm shadow-sm whitespace-nowrap shrink-0"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              <span>{t('importFromFile')}</span>
            </button>
            <button
              type="button"
              onClick={handleExportProfile}
              disabled={savedPlans.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700 transition-all text-sm shadow-sm disabled:bg-gray-400 whitespace-nowrap shrink-0"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span>{t('exportToFile')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6 space-y-4">
        {/* Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('systems')}
              className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                activeTab === 'systems'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>{t('consolidatedTabSystems')}</span>
              <span className="opacity-80">({savedPlans.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                activeTab === 'report'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <span>{t('consolidatedTabPurchaseReport')}</span>
              <span className="opacity-80">({procurementSummary.itemsToPurchase.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenAnalytics && savedPlans.length > 0 && (
              <button
                type="button"
                onClick={onOpenAnalytics}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] bg-slate-900 text-white text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors shadow-sm whitespace-nowrap shrink-0"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                <span>{t('analyticsOpenBtn')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={selectedPlanIds.size === 0 || isExportingPdf}
              className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2 min-h-[40px] bg-blue-600 text-white text-sm font-bold rounded-lg hover:bg-blue-700 transition-all disabled:bg-gray-300 disabled:shadow-none shadow-sm whitespace-nowrap shrink-0"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>{isExportingPdf ? t('exportingPdfBtn') : t('downloadReportPdfBtn')}</span>
            </button>
          </div>
        </div>

        {pageError && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
            <span>{pageError}</span>
            <button
              type="button"
              onClick={() => setPageError(null)}
              className="text-xs font-semibold text-red-700 hover:text-red-900 whitespace-nowrap shrink-0"
            >
              {t('close')}
            </button>
          </div>
        )}

        <div className="space-y-3">
          {activeTab === 'systems' ? (
            savedPlans.length > 0 ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
                  <div className="flex items-center">
                    <input
                      type="checkbox"
                      id="select-all-plans"
                      checked={selectedPlanIds.size === savedPlans.length && savedPlans.length > 0}
                      onChange={handleToggleSelectAll}
                      className="h-5 w-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <label htmlFor="select-all-plans" className="ml-2 font-semibold text-gray-700 cursor-pointer">
                      {t('selectAll')}
                    </label>
                  </div>
                  <span className="text-sm font-medium text-gray-600 tabular-nums">
                    {t('consolidatedSelectedCount')}: {selectedPlanIds.size}
                  </span>
                </div>

                <CollapsibleInfo
                  variant="subtle"
                  tone="emerald"
                  title={
                    <span className="inline-flex items-center gap-1.5">
                      <LockClosedIcon className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>{t('planProtectedBadge')}</span>
                    </span>
                  }
                >
                  <p>{t('planProtectionHint')}</p>
                </CollapsibleInfo>

                <div className="space-y-3">
                  {savedPlans.map((planData) => {
                    const isLocked = Boolean(planData.isLocked);
                    const isTogglingLock = togglingLockPlanId === planData.id;
                    const linkedField = planData.fieldId ? fieldById.get(planData.fieldId) : undefined;
                    const linkedSeason = planData.seasonId ? seasonById.get(planData.seasonId) : undefined;
                    const isEditingLink = linkingPlanId === planData.id;
                    const seasonsForDraftField = linkDraftFieldId
                      ? sortFieldSeasonsDesc(
                          fieldSeasons.filter((s) => s.fieldId === linkDraftFieldId)
                        )
                      : [];
                    return (
                      <div key={planData.id} className="space-y-2 pt-1 animate-fade-in-up">
                      <div
                        className="flex flex-col md:flex-row md:items-start gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 flex-grow min-w-0">
                          <input
                            type="checkbox"
                            checked={selectedPlanIds.has(planData.id)}
                            onChange={() => handleToggleSelection(planData.id)}
                            className="h-5 w-5 mt-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500 shrink-0"
                            aria-label={`${t('select')} ${t(planData.cropType)}`}
                          />
                          <div className="flex-grow min-w-0">
                            <SinglePlanView
                              planData={planData}
                              productPrices={productPrices}
                              linkedField={linkedField}
                              linkedSeason={linkedSeason}
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 pl-7 md:pl-0 md:mt-1.5 shrink-0">
                          {onLinkPlanToFieldSeason && (
                            <button
                              type="button"
                              onClick={() => handleOpenLinkEditor(planData)}
                              className={`inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 ${
                                linkedField
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <span>
                                {linkedField
                                  ? language === 'uk'
                                    ? 'Змінити поле'
                                    : 'Change field'
                                  : language === 'uk'
                                    ? 'Прив’язати поле'
                                    : 'Link field'}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onLoadPlan(planData)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-all whitespace-nowrap shrink-0"
                            aria-label={t('openInBuilder')}
                            title={t('openInBuilder')}
                          >
                            <ExternalLinkIcon className="h-4 w-4 shrink-0" />
                            <span>{t('openInBuilder')}</span>
                          </button>
                          {onTogglePlanLock && (
                            <button
                              type="button"
                              onClick={() => void handleToggleLock(planData)}
                              disabled={isTogglingLock}
                              className={`inline-flex items-center gap-1 px-2.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 has-tooltip ${
                                isLocked
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                                  : 'bg-white text-gray-500 border-gray-200 hover:text-gray-700 hover:bg-gray-50'
                              } disabled:opacity-50`}
                              aria-label={isLocked ? t('planUnlockBtn') : t('planProtectBtn')}
                            >
                              {isLocked ? (
                                <LockClosedIcon className="h-4 w-4 text-emerald-600 shrink-0" />
                              ) : (
                                <LockOpenIcon className="h-4 w-4 shrink-0" />
                              )}
                              <span className="hidden sm:inline">
                                {isLocked ? t('planProtectedBadge') : t('planProtectBtn')}
                              </span>
                              <span role="tooltip" className="tooltip font-normal">
                                {isLocked ? t('tooltipUnprotectPlan') : t('tooltipProtectPlan')}
                              </span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRequestDelete(planData)}
                            disabled={isLocked}
                            className={`p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg has-tooltip transition-all ${
                              isLocked
                                ? 'text-gray-300 bg-gray-50 cursor-not-allowed'
                                : 'text-gray-400 hover:text-red-600 hover:bg-red-50'
                            }`}
                            aria-label={isLocked ? t('tooltipDeleteLockedPlan') : t('delete')}
                          >
                            <TrashIcon className="h-4 w-4" />
                            <span role="tooltip" className="tooltip font-normal">
                              {isLocked ? t('tooltipDeleteLockedPlan') : t('tooltipDelete')}
                            </span>
                          </button>
                        </div>
                      </div>
                      {isEditingLink && (
                        <div className="ml-7 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-emerald-950">
                            {language === 'uk' ? 'Прив’язка плану:' : 'Link plan:'}
                          </span>
                          {fields.length > 0 ? (
                            <>
                              <select
                                value={linkDraftFieldId}
                                onChange={(e) => {
                                  setLinkDraftFieldId(e.target.value);
                                  setLinkDraftSeasonId('');
                                }}
                                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                              >
                                <option value="">
                                  {language === 'uk' ? '— Без паспорта поля —' : '— No field passport —'}
                                </option>
                                {fields.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.fieldName} ({f.areaHa} {language === 'uk' ? 'га' : 'ha'})
                                  </option>
                                ))}
                              </select>
                              {linkDraftFieldId && (
                                <select
                                  value={linkDraftSeasonId}
                                  onChange={(e) => setLinkDraftSeasonId(e.target.value)}
                                  className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                                >
                                  <option value="">
                                    {language === 'uk' ? '— Без сезону —' : '— No season —'}
                                  </option>
                                  {seasonsForDraftField.map((s) => (
                                    <option key={s.seasonId} value={s.seasonId}>
                                      {s.year} · {t(s.cropType)}
                                      {s.hybridName ? ` (${s.hybridName})` : ''}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                disabled={isSavingLink}
                                onClick={() => void handleSavePlanLink(planData.id)}
                                className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
                              >
                                {isSavingLink
                                  ? language === 'uk'
                                    ? 'Збереження...'
                                    : 'Saving...'
                                  : language === 'uk'
                                    ? 'Зберегти'
                                    : 'Save'}
                              </button>
                            </>
                          ) : (
                            <span className="text-xs text-slate-600">
                              {language === 'uk'
                                ? 'У цьому господарстві ще немає паспортів полів.'
                                : 'No field passports in this farm yet.'}
                              {onOpenFieldsPage && (
                                <button
                                  type="button"
                                  onClick={onOpenFieldsPage}
                                  className="ml-2 font-semibold text-emerald-700 underline"
                                >
                                  {language === 'uk' ? 'Створити поле →' : 'Create field →'}
                                </button>
                              )}
                            </span>
                          )}
                          {!planData.fieldId && onPromoteBasePlanToFieldPassport && (
                            <button
                              type="button"
                              disabled={isSavingLink}
                              onClick={async () => {
                                setIsSavingLink(true);
                                setPageError(null);
                                try {
                                  await onPromoteBasePlanToFieldPassport(planData);
                                  setLinkingPlanId(null);
                                } catch (err) {
                                  setPageError(
                                    err instanceof Error
                                      ? err.message
                                      : language === 'uk'
                                        ? 'Не вдалося створити паспорт поля.'
                                        : 'Failed to create field passport.'
                                  );
                                } finally {
                                  setIsSavingLink(false);
                                }
                              }}
                              className="h-8 px-3 rounded-lg border border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-800 text-xs font-semibold disabled:opacity-50"
                            >
                              {language === 'uk'
                                ? '+ Створити паспорт з цього плану'
                                : '+ Create passport from plan'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLinkingPlanId(null)}
                            className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs text-slate-600"
                          >
                            {language === 'uk' ? 'Скасувати' : 'Cancel'}
                          </button>
                        </div>
                      )}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-14 px-4 text-center">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-16 w-16 text-gray-300 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.25} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                </svg>
                <p className="text-gray-600 mb-4">{t('noSavedCalculations')}</p>
                {onCreateNewPlan && (
                  <button
                    type="button"
                    onClick={onCreateNewPlan}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 transition-colors shadow-sm whitespace-nowrap"
                  >
                    <span>{t('landingBtnBuildSystem')}</span>
                  </button>
                )}
              </div>
            )
          ) : selectedPlans.length === 0 ? (
            <div className="py-12 px-4 text-center bg-gray-50 rounded-xl border border-gray-200">
              <p className="text-sm text-gray-600 mb-3">{t('consolidatedSelectPlanHint')}</p>
              <button
                type="button"
                onClick={() => setActiveTab('systems')}
                className="inline-flex items-center px-4 py-2 min-h-[40px] bg-blue-600 text-white text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                {t('consolidatedTabSystems')}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Header Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 tabular-nums">
                <div>
                  <span className="font-semibold text-slate-900">{t('xlsSummaryTitle')}</span>
                  <span className="text-slate-500">
                    {' · '}
                    {t('consolidatedSelectedCount')}: {selectedPlans.length}
                    {' · '}
                    {t('consolidatedColToBuy')}: {procurementSummary.itemsToPurchase.length}
                    {' · '}
                    {t('stockCoveredLabel')}: {procurementSummary.coveredByStockItems.length}
                  </span>
                </div>
                {activeEstimateCurrencies.length > 0 && (
                  <div className="font-semibold text-emerald-700">
                    {t('opProcurementEstimatedTotal')}: ~{' '}
                    {activeEstimateCurrencies
                      .map((c) => formatMoney(procurementSummary.estimatedTotalsByCurrency[c], c, language))
                      .join(' + ')}
                  </div>
                )}
              </div>

              {/* Products Requiring Purchase */}
              <div>
                <h3 className="text-base font-bold text-slate-800 mb-2">
                  {t('consolidatedToPurchaseTitle')}
                </h3>
                {procurementSummary.itemsToPurchase.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900">
                    <p className="font-semibold text-sm">{t('consolidatedAllCoveredTitle')}</p>
                    <p className="text-xs text-emerald-700 mt-1">{t('consolidatedAllCoveredDesc')}</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="min-w-full text-sm">
                      <thead className="bg-emerald-50 text-emerald-900 border-b border-emerald-100">
                        <tr>
                          <th className="px-3 py-2.5 text-left font-semibold">{t('products')}</th>
                          <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{t('consolidatedColGrossNeed')}</th>
                          <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{t('consolidatedColInStock')}</th>
                          <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{t('consolidatedColToBuy')}</th>
                          <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">{t('consolidatedColPacksCost')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {procurementSummary.itemsToPurchase.map((item) => {
                          const isUk = language === 'uk';
                          const displayName = isUk
                            ? item.productName
                            : item.activeIngredientEN || item.productName;
                          const aiText = isUk
                            ? item.activeIngredient
                            : item.activeIngredientEN || item.activeIngredient;
                          const res = getProductResistanceSummary(item.product);

                          return (
                            <tr key={item.key} className="hover:bg-slate-50/70">
                              <td className="px-3 py-2.5 align-top">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-semibold text-gray-900">{displayName}</span>
                                  {res.displayBadge && res.system && (
                                    <ResistanceClassBadge
                                      system={res.system}
                                      codes={res.codes}
                                      label={res.displayBadge}
                                    />
                                  )}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {aiText} · {item.manufacturer}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 align-top text-right whitespace-nowrap text-gray-700 tabular-nums">
                                {formatAmount(item.grossBase, item.baseUnit, language)}
                              </td>
                              <td className="px-3 py-2.5 align-top text-right whitespace-nowrap tabular-nums">
                                {item.stockUnitMismatch && item.stockEntry ? (
                                  <span className="text-xs text-amber-700">
                                    {item.stockEntry.quantity} {item.stockEntry.unit} · {t('stockUnitMismatchShort')}
                                  </span>
                                ) : item.usableStockBase > 0.0001 ? (
                                  <span className="text-blue-700 font-medium">
                                    {formatAmount(item.usableStockBase, item.baseUnit, language)}
                                  </span>
                                ) : (
                                  <span className="text-gray-400 text-xs">{t('stockNoneInWarehouse')}</span>
                                )}
                              </td>
                              <td className="px-3 py-2.5 align-top text-right whitespace-nowrap font-bold text-emerald-700 tabular-nums">
                                {formatAmount(item.toPurchaseBase, item.baseUnit, language)}
                              </td>
                              <td className="px-3 py-2.5 align-top text-right whitespace-nowrap text-xs text-gray-600 tabular-nums">
                                {item.estimatedPacksCeil !== null && item.priceEntry ? (
                                  <div>
                                    <div className="font-medium text-gray-800">
                                      {item.estimatedPacksCeil} {t('analyticsUnitsShort')} × {item.priceEntry.packAmount} {item.priceEntry.packUnit}
                                    </div>
                                    {item.estimatedCost !== null && item.currency && (
                                      <div className="text-emerald-700">
                                        ~ {formatMoney(item.estimatedCost, item.currency, language)}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-gray-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Fully covered from stock */}
              {procurementSummary.coveredByStockItems.length > 0 && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                  <div className="font-semibold text-slate-800 mb-1">
                    {t('consolidatedCoveredSectionLabel')} ({procurementSummary.coveredByStockItems.length}):
                  </div>
                  <div className="leading-relaxed tabular-nums">
                    {procurementSummary.coveredByStockItems
                      .map((c) => `${c.productName} (${formatAmount(c.grossBase, c.baseUnit, language)})`)
                      .join(' · ')}
                  </div>
                </div>
              )}

              {/* Monthly Purchase Schedule */}
              {procurementSummary.monthlySchedule.months.length > 0 &&
                procurementSummary.monthlySchedule.rows.length > 0 && (
                  <div>
                    <h3 className="text-base font-bold text-slate-800 mb-2">
                      {t('consolidatedMonthlySection')}
                    </h3>
                    <div className="overflow-x-auto border border-gray-200 rounded-xl">
                      <table className="min-w-full text-sm">
                        <thead className="bg-amber-50 text-amber-900 border-b border-amber-100">
                          <tr>
                            <th className="px-3 py-2 text-left font-semibold">{t('products')}</th>
                            {procurementSummary.monthlySchedule.months.map((m) => {
                              const [y, mm] = m.split('-');
                              const monthName = new Date(
                                parseInt(y, 10),
                                parseInt(mm, 10) - 1
                              ).toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US', {
                                month: 'short',
                                year: '2-digit',
                              });
                              return (
                                <th key={m} className="px-3 py-2 text-right font-semibold whitespace-nowrap">
                                  {monthName.charAt(0).toUpperCase() + monthName.slice(1)}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                          {procurementSummary.monthlySchedule.rows.map((row) => (
                            <tr key={row.key}>
                              <td className="px-3 py-2 font-medium text-gray-900 whitespace-nowrap">
                                {row.productName}
                              </td>
                              {procurementSummary.monthlySchedule.months.map((m) => {
                                const val = row.byMonthToBuy[m] || 0;
                                return (
                                  <td
                                    key={m}
                                    className={`px-3 py-2 text-right whitespace-nowrap tabular-nums ${
                                      val > 0.0001
                                        ? 'font-semibold text-amber-800'
                                        : 'text-gray-300'
                                    }`}
                                  >
                                    {val > 0.0001
                                      ? formatAmount(val, row.baseUnit, language)
                                      : '—'}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
            </div>
          )}
        </div>
      </div>

      <ConfirmDeletePlanModal
        plan={planPendingDelete}
        isDeleting={isDeletingPlan}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPlanPendingDelete(null)}
      />
    </div>
  );
};

export default SavedSystemsPage;
