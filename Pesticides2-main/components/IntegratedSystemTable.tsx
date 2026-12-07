
import React, { useState, useMemo, useEffect } from 'react';
import { PlotType, Plan, CropType, TankMixCompatibilityDatabase, ProductPriceEntry, PriceCurrency, Product } from '../types';
import {
  calculateAmountForArea,
  formatAmount,
  getNumericAmountForArea,
  localizeRate,
} from '../services/calculationService';
import { PencilIcon } from './icons/PencilIcon';
import { useTranslation } from '../contexts/LanguageContext';
import { TrashIcon } from './icons/TrashIcon';
import { LeafIcon } from './icons';
import { getManufacturer } from '../data/manufacturers';
import { analyzePlanResistance, getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import {
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
  isSeedlingTreatmentStage,
} from '../services/weeklyScheduleService';
import {
  analyzePlanCompatibility,
  analyzePlanRotationLimits,
  getFormulationLabel,
  getProductFormulation,
  getProductMaxApplications,
} from '../services/compatibilityService';
import { calculatePlanCostReport, formatMoney, normalizeProductNameKey } from '../services/priceCalculationService';
import {
  formatAggregatedProductQuantity,
  FreeStockRemainder,
  toBaseDimensionAmount,
} from '../services/systemsAnalyticsService';
import {
  analyzePlanStateRegistry,
  loadStateRegistry,
  ProductRegistryCheckResult,
  StateRegistryEntry,
} from '../services/stateRegistryService';
import CollapsibleInfo from './CollapsibleInfo';

interface IntegratedSystemTableProps {
  plan: Plan[];
  plotType: PlotType;
  cropType?: CropType;
  area?: number;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
  onDeleteProduct: (treatmentIndex: number, productIndex: number) => void;
  sowingDate?: string;
  onAddTreatment: (type?: 'foliar' | 'soilHerbicide' | 'postHerbicide' | 'soilInsecticide') => void;
  onDeleteTreatment: (treatmentIndex: number) => void;
  onUpdateProductRate: (treatmentIndex: number, productIndex: number, newRate: string) => void;
  onUpdateTreatmentInterval: (treatmentIndex: number, newInterval: number) => void;
  onUpdateAllTreatmentIntervals?: (newInterval: number) => void;
  growingPeriod?: number;
  isPreCare?: boolean;
  compatibilityDb?: TankMixCompatibilityDatabase;
  onOpenCompatibilityDb?: () => void;
  productPrices?: ProductPriceEntry[];
  onOpenPriceDb?: (planProducts?: string[]) => void;
  freeStockMap?: Map<string, FreeStockRemainder>;
  onOpenStockDb?: (planProducts?: string[]) => void;
  onOpenStateRegistryDb?: (initialQuery?: string, cropFilter?: CropType | 'ALL') => void;
  onOpenAnalogModal?: (treatmentIndex: number, productIndex: number, product: Product, readOnly?: boolean) => void;
  onOpenStateRegistryReplaceModal?: (
    treatmentIndex: number,
    productIndex: number,
    product: Product,
    checkResult?: ProductRegistryCheckResult
  ) => void;
  readOnly?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
}

const IntegratedSystemTable: React.FC<IntegratedSystemTableProps> = ({ 
    plan, 
    plotType, 
    cropType,
    area, 
    onOpenReplacementModal, 
    onDeleteProduct, 
    sowingDate, 
    onAddTreatment, 
    onDeleteTreatment,
    onUpdateProductRate,
    onUpdateTreatmentInterval,
    onUpdateAllTreatmentIntervals,
    growingPeriod,
    isPreCare = false,
    compatibilityDb,
    onOpenCompatibilityDb,
    productPrices = [],
    onOpenPriceDb,
    freeStockMap,
    onOpenStockDb,
    onOpenStateRegistryDb,
    onOpenAnalogModal,
    onOpenStateRegistryReplaceModal,
    readOnly = false,
    canUndo = false,
    canRedo = false,
    undoCount = 0,
    redoCount = 0,
    onUndo,
    onRedo
}) => {
    const { t, language } = useTranslation();
    const showDateColumn = !!sowingDate;
    
    const [editingRateId, setEditingRateId] = useState<string | null>(null);
    const [editValue, setEditValue] = useState('');
    const [editingIntervalIdx, setEditingIntervalIdx] = useState<number | null>(null);
    const [intervalValue, setIntervalValue] = useState('');
    const [isCustomIntervalOpen, setIsCustomIntervalOpen] = useState(false);
    const [customIntervalInput, setCustomIntervalInput] = useState('');
    const [registryEntries, setRegistryEntries] = useState<StateRegistryEntry[] | null>(null);
    const [isRegistryLoading, setIsRegistryLoading] = useState<boolean>(true);
    const [registryLoadError, setRegistryLoadError] = useState<boolean>(false);

    useEffect(() => {
      let isCancelled = false;
      setIsRegistryLoading(true);
      setRegistryLoadError(false);
      loadStateRegistry()
        .then((entries) => {
          if (!isCancelled) {
            setRegistryEntries(entries);
            setIsRegistryLoading(false);
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setRegistryLoadError(true);
            setIsRegistryLoading(false);
          }
        });
      return () => {
        isCancelled = true;
      };
    }, []);

    const resistanceReport = useMemo(() => analyzePlanResistance(plan || []), [plan]);
    const compatibilityReport = useMemo(
      () => analyzePlanCompatibility(plan || [], compatibilityDb),
      [plan, compatibilityDb]
    );
    const rotationReport = useMemo(
      () => analyzePlanRotationLimits(plan || [], compatibilityDb),
      [plan, compatibilityDb]
    );
    const registryReport = useMemo(() => {
      if (!cropType || !registryEntries) return null;
      return analyzePlanStateRegistry(plan || [], cropType, registryEntries);
    }, [plan, cropType, registryEntries]);
    const costReport = useMemo(
      () => calculatePlanCostReport(plan || [], plotType, area, productPrices),
      [plan, plotType, area, productPrices]
    );
    const planProductNames = useMemo(() => {
      const names = new Set<string>();
      (plan || []).forEach((tr) => (tr?.products || []).forEach((p) => names.add(p.productName)));
      return Array.from(names);
    }, [plan]);

    const planStockConsumption = useMemo(() => {
      const totalByKey = new Map<string, { massG: number; volumeMl: number }>();
      const appNeedByCell = new Map<string, { dimension: 'mass' | 'volume'; baseAmount: number }>();

      if (!area || area <= 0) {
        return { totalByKey, appNeedByCell };
      }

      (plan || []).forEach((tr, tIdx) => {
        if (!tr) return;
        (tr.products || []).forEach((p, pIdx) => {
          const rate = (plotType === 'home' ? p.rateHome : p.rateField) || '';
          const numeric = getNumericAmountForArea(rate, area, plotType);
          if (!numeric) return;
          const base = toBaseDimensionAmount(numeric.value, numeric.unit);
          if (!base) return;

          const key = normalizeProductNameKey(p.productName);
          const prev = totalByKey.get(key) || { massG: 0, volumeMl: 0 };
          if (base.dimension === 'mass') prev.massG += base.baseAmount;
          else prev.volumeMl += base.baseAmount;
          totalByKey.set(key, prev);

          appNeedByCell.set(`${tIdx}-${pIdx}`, base);
        });
      });

      return { totalByKey, appNeedByCell };
    }, [plan, plotType, area]);

    const foliarTreatments = useMemo(
      () => (plan || []).filter((tr) => tr && tr.treatmentNumber > 0),
      [plan]
    );

    const activeUniformInterval = useMemo(() => {
      if (foliarTreatments.length === 0) return null;
      const first = foliarTreatments[0].interval;
      return foliarTreatments.every((tr) => tr.interval === first) ? first : null;
    }, [foliarTreatments]);

    const applyBulkInterval = (days: number) => {
      if (!onUpdateAllTreatmentIntervals || isNaN(days) || days < 1) return;
      onUpdateAllTreatmentIntervals(days);
      setIsCustomIntervalOpen(false);
    };

    const handleApplyCustomInterval = () => {
      const parsed = parseInt(customIntervalInput, 10);
      if (!isNaN(parsed) && parsed >= 1) {
        applyBulkInterval(parsed);
      }
    };

    const calculateCumulativeDate = (baseDateString: string, currentIdx: number): string => {
      const date = getCumulativeTreatmentDate(baseDateString, plan, currentIdx, cropType);
      if (!date) return '';
      return date.toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-US');
    };

    const startEditingRate = (tIndex: number, pIndex: number, currentRate: string) => {
        setEditingRateId(`${tIndex}-${pIndex}`);
        setEditValue(currentRate || '');
    };

    const saveRate = (tIndex: number, pIndex: number) => {
        onUpdateProductRate(tIndex, pIndex, editValue);
        setEditingRateId(null);
    };

    const startEditingInterval = (idx: number, currentVal: number) => {
        setEditingIntervalIdx(idx);
        setIntervalValue(currentVal.toString());
    };

    const saveInterval = (idx: number) => {
        const val = parseInt(intervalValue, 10);
        if (!isNaN(val)) {
            const tr = plan[idx];
            const isSeedling = tr ? isSeedlingTreatmentStage(cropType, tr.treatmentNumber) : false;
            const normalizedVal = isSeedling && val > 0 ? -val : val;
            onUpdateTreatmentInterval(idx, normalizedVal);
        }
        setEditingIntervalIdx(null);
    };

    const handleRateKeyDown = (e: React.KeyboardEvent, tIndex: number, pIndex: number) => {
        if (e.key === 'Enter') saveRate(tIndex, pIndex);
        else if (e.key === 'Escape') setEditingRateId(null);
    };

    const handleIntervalKeyDown = (e: React.KeyboardEvent, idx: number) => {
        if (e.key === 'Enter') saveInterval(idx);
        else if (e.key === 'Escape') setEditingIntervalIdx(null);
    };

    const targetNameMap: Record<string, string> = {
        phytophthora: t('phytophthora'),
        rots: t('rots'),
        bacteriosis: t('bacteriosis'),
        lepidoptera: t('lepidoptera'),
        coleoptera: t('coleoptera'),
        aphids: t('aphids'),
        thrips: t('thrips'),
        whiteflies: t('whiteflies'),
        mites: t('mites'),
    };

    if (!plan || plan.length === 0) {
        return <p className="text-center text-gray-500 py-6 text-sm">Не вдалося згенерувати план.</p>
    }

    const renderIntervalHeaderControls = () => {
        if (readOnly || !onUpdateAllTreatmentIntervals || foliarTreatments.length === 0) return null;

        if (isCustomIntervalOpen) {
            return (
                <div className="flex items-center gap-1 normal-case font-medium">
                    <input
                        type="number"
                        min={1}
                        max={90}
                        value={customIntervalInput}
                        onChange={(e) => setCustomIntervalInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') handleApplyCustomInterval();
                            else if (e.key === 'Escape') setIsCustomIntervalOpen(false);
                        }}
                        placeholder={language === 'uk' ? 'дн.' : 'days'}
                        className="w-12 px-1.5 py-0.5 text-[11px] font-semibold bg-white border border-green-400 rounded focus:outline-none focus:ring-1 focus:ring-green-500 text-gray-800"
                        autoFocus
                    />
                    <button
                        type="button"
                        onClick={handleApplyCustomInterval}
                        className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-green-600 text-white hover:bg-green-700"
                        title={language === 'uk' ? 'Застосувати' : 'Apply'}
                    >
                        ✓
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsCustomIntervalOpen(false)}
                        className="px-1.5 py-0.5 text-[11px] font-bold rounded bg-gray-200 text-gray-700 hover:bg-gray-300"
                        title={language === 'uk' ? 'Скасувати' : 'Cancel'}
                    >
                        ✕
                    </button>
                </div>
            );
        }

        const isCustomActive = activeUniformInterval !== null && ![5, 7, 10].includes(activeUniformInterval);

        return (
            <div className="flex flex-wrap items-center gap-1 normal-case font-medium">
                {[5, 7, 10].map((days) => {
                    const isActive = activeUniformInterval === days;
                    return (
                        <button
                            key={days}
                            type="button"
                            onClick={() => applyBulkInterval(days)}
                            className={`px-1.5 py-0.5 text-[11px] font-bold rounded border transition-colors ${
                                isActive
                                    ? 'bg-green-600 text-white border-green-600 shadow-sm'
                                    : 'bg-white text-gray-700 border-gray-300 hover:bg-green-50 hover:border-green-400 hover:text-green-800'
                            }`}
                            title={language === 'uk' ? `Інтервал ${days} дн. між обробками` : `Set ${days}-day interval`}
                        >
                            {days} {language === 'uk' ? 'дн' : 'd'}
                        </button>
                    );
                })}
                <button
                    type="button"
                    onClick={() => {
                        setCustomIntervalInput(isCustomActive ? String(activeUniformInterval) : '');
                        setIsCustomIntervalOpen(true);
                    }}
                    className={`px-1.5 py-0.5 text-[11px] font-bold rounded border transition-colors ${
                        isCustomActive
                            ? 'bg-green-600 text-white border-green-600 shadow-sm'
                            : 'bg-white text-gray-700 border-gray-300 hover:bg-green-50 hover:border-green-400 hover:text-green-800'
                    }`}
                    title={language === 'uk' ? 'Задати свій інтервал у днях' : 'Set custom interval'}
                >
                    {isCustomActive ? `${activeUniformInterval} ${language === 'uk' ? 'дн' : 'd'}` : (language === 'uk' ? 'Свій' : 'Custom')}
                </button>
            </div>
        );
    };

  return (
    <>
      <CollapsibleInfo
        className="mb-3"
        variant="banner"
        tone={
          resistanceReport.issues.length === 0
            ? 'emerald'
            : resistanceReport.isCompliant
              ? 'amber'
              : 'red'
        }
        title={t('resistanceControlTitle')}
        badge={
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${
              resistanceReport.issues.length === 0
                ? 'bg-white text-emerald-800 border-emerald-200'
                : resistanceReport.isCompliant
                  ? 'bg-white text-amber-800 border-amber-200'
                  : 'bg-white text-red-800 border-red-200'
            }`}
          >
            {resistanceReport.issues.length === 0 ? 'OK' : resistanceReport.issues.length}
          </span>
        }
      >
        <div className="space-y-2.5">
          <p className="font-medium">
            {resistanceReport.issues.length === 0
              ? t('resistanceCompliant')
              : t('resistanceConflictsFound', { count: resistanceReport.issues.length })}
          </p>
          {resistanceReport.issues.length > 0 && (
            <ul className="space-y-1 text-xs list-disc list-inside">
              {resistanceReport.issues.map((issue, idx) => (
                <li key={idx}>
                  <span className="font-bold">[{issue.system} {issue.code}]</span>{' '}
                  {language === 'uk' ? issue.messageUK : issue.messageEN}
                </li>
              ))}
            </ul>
          )}
          {(resistanceReport.fracUsage.length > 0 || resistanceReport.iracUsage.length > 0) && (
            <div className="pt-2 border-t border-black/10 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {resistanceReport.fracUsage.length > 0 && (
                <div>
                  <p className="font-bold text-indigo-900 mb-1.5">FRAC ({t('fungicides')}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {resistanceReport.fracUsage.map((item) => (
                      <ResistanceClassBadge
                        key={item.code}
                        system="FRAC"
                        codes={[item.meta]}
                        label={`FRAC ${item.code}: ${item.count}×`}
                        className="px-2 py-0.5 rounded bg-white/90 border border-indigo-200 text-indigo-900 font-semibold hover:bg-indigo-100"
                      />
                    ))}
                  </div>
                </div>
              )}
              {resistanceReport.iracUsage.length > 0 && (
                <div>
                  <p className="font-bold text-rose-900 mb-1.5">IRAC ({t('insecticides')}):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {resistanceReport.iracUsage.map((item) => (
                      <ResistanceClassBadge
                        key={item.code}
                        system="IRAC"
                        codes={[item.meta]}
                        label={`IRAC ${item.code}: ${item.count}×`}
                        className="px-2 py-0.5 rounded bg-white/90 border border-rose-200 text-rose-900 font-semibold hover:bg-rose-100"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </CollapsibleInfo>

      <CollapsibleInfo
        className="mb-3"
        variant="banner"
        tone={
          compatibilityReport.errorCount > 0
            ? 'red'
            : compatibilityReport.warningCount > 0
              ? 'amber'
              : 'indigo'
        }
        title={t('compatPlanControlTitle')}
        badge={
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${
              compatibilityReport.allIssues.length === 0
                ? 'bg-white text-indigo-800 border-indigo-200'
                : compatibilityReport.errorCount > 0
                  ? 'bg-white text-red-800 border-red-200'
                  : 'bg-white text-amber-800 border-amber-200'
            }`}
          >
            {compatibilityReport.allIssues.length === 0 ? 'OK' : compatibilityReport.allIssues.length}
          </span>
        }
        actionSlot={
          onOpenCompatibilityDb ? (
            <button
              type="button"
              onClick={onOpenCompatibilityDb}
              className="text-xs font-bold px-2.5 py-1 rounded bg-white border border-indigo-300 text-indigo-800 hover:bg-indigo-100 transition-colors"
            >
              {t('compatManageDbLink')}
            </button>
          ) : undefined
        }
      >
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium">
              {compatibilityReport.allIssues.length === 0
                ? t('compatPlanCompliant')
                : t('compatPlanIssuesFound', { count: compatibilityReport.allIssues.length })}
            </span>
            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white/80 border border-black/10">
              {t('compatRulesCountBadge', { count: compatibilityReport.activeRulesCount })}
            </span>
          </div>
          {compatibilityReport.allIssues.length > 0 && (
            <ul className="space-y-1 text-xs list-disc list-inside">
              {compatibilityReport.allIssues.map((issue, idx) => (
                <li key={`${issue.ruleId}-${issue.treatmentIndex}-${idx}`}>
                  <span className="font-bold">
                    [{issue.treatmentNumber > 0 ? `#${issue.treatmentNumber}` : t('stageSoilApplication')} •{' '}
                    {issue.direction === 'formulation' ? t('compatDirectionFormulation') : t('compatDirectionAi')}]
                  </span>{' '}
                  <span className="font-semibold">
                    {issue.productAName} + {issue.productBName}
                  </span>{' '}
                  ({issue.matchedA} + {issue.matchedB})
                  {issue.note ? ` — ${issue.note}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CollapsibleInfo>

      <CollapsibleInfo
        className="mb-3"
        variant="banner"
        tone={rotationReport.exceededProducts.length > 0 ? 'red' : 'neutral'}
        title={t('rotationPlanControlTitle')}
        badge={
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${
              rotationReport.exceededProducts.length > 0
                ? 'bg-white text-red-800 border-red-200'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {rotationReport.isCompliant ? 'OK' : rotationReport.exceededProducts.length}
          </span>
        }
        actionSlot={
          onOpenCompatibilityDb ? (
            <button
              type="button"
              onClick={onOpenCompatibilityDb}
              className="text-xs font-bold px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors"
            >
              {t('rotationManageDbLink')}
            </button>
          ) : undefined
        }
      >
        <div className="space-y-2">
          <p className="font-medium">
            {rotationReport.isCompliant
              ? t('rotationPlanCompliant')
              : t('rotationPlanIssuesFound', { count: rotationReport.exceededProducts.length })}
          </p>
          {rotationReport.exceededProducts.length > 0 && (
            <ul className="space-y-1 text-xs list-disc list-inside">
              {rotationReport.exceededProducts.map((item) => (
                <li key={item.productName}>
                  {t('rotationExceededLine', {
                    name: item.productName,
                    count: item.count,
                    max: item.maxAllowed,
                  })}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CollapsibleInfo>

      {cropType && (
        <CollapsibleInfo
          className="mb-4"
          variant="banner"
          tone={
            isRegistryLoading
              ? 'neutral'
              : registryLoadError
                ? 'amber'
                : !registryReport || registryReport.isFullyCompliant
                  ? 'emerald'
                  : registryReport.notFoundCount > 0 || registryReport.cancelledCount > 0
                    ? 'red'
                    : 'amber'
          }
          title={t('stateRegistryCheckTitle')}
          badge={
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${
                isRegistryLoading
                  ? 'bg-white text-slate-600 border-slate-200'
                  : registryLoadError
                    ? 'bg-white text-amber-800 border-amber-200'
                    : !registryReport || registryReport.isFullyCompliant
                      ? 'bg-white text-emerald-800 border-emerald-200'
                      : registryReport.notFoundCount > 0 || registryReport.cancelledCount > 0
                        ? 'bg-white text-red-800 border-red-200'
                        : 'bg-white text-amber-800 border-amber-200'
              }`}
            >
              {isRegistryLoading
                ? '…'
                : registryLoadError
                  ? '!'
                  : !registryReport || registryReport.isFullyCompliant
                    ? 'OK'
                    : registryReport.issueCount}
            </span>
          }
          actionSlot={
            onOpenStateRegistryDb ? (
              <button
                type="button"
                onClick={() => onOpenStateRegistryDb('', cropType)}
                className="text-xs font-bold px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors"
              >
                {t('stateRegistryCheckManageBtn')}
              </button>
            ) : undefined
          }
        >
          {isRegistryLoading ? (
            <p className="font-medium">{t('stateRegistryCheckLoading')}</p>
          ) : registryLoadError ? (
            <p className="font-medium">{t('stateRegistryCheckLoadError')}</p>
          ) : registryReport ? (
            <div className="space-y-2">
              <p className="font-medium">
                {registryReport.isFullyCompliant
                  ? t('stateRegistryCheckCompliant', {
                      total: registryReport.totalUniqueProducts,
                      crop: t(cropType),
                    })
                  : t('stateRegistryCheckIssuesFound', {
                      count: registryReport.issueCount,
                      total: registryReport.totalUniqueProducts,
                      crop: t(cropType),
                    })}
              </p>
              {registryReport.flaggedResults.length > 0 && (
                <ul className="space-y-1 text-xs list-disc list-inside">
                  {registryReport.flaggedResults.map((item) => {
                    const cropLabel = t(cropType);
                    const reg = item.matchedEntry?.regNumber || '—';
                    const exp = item.matchedEntry?.expirationDateDisplay || '—';
                    let text: string;
                    if (item.status === 'other_crops') {
                      text =
                        item.otherCropsList.length > 0
                          ? t('stateRegistryLineOtherCrops', {
                              name: item.productName,
                              crop: cropLabel,
                              crops: item.otherCropsList.map((c) => t(c)).join(', '),
                              reg,
                              exp,
                            })
                          : t('stateRegistryLineOtherCropsNoVeg', {
                              name: item.productName,
                              crop: cropLabel,
                              reg,
                              exp,
                            });
                    } else if (item.status === 'registered_expired') {
                      text = t('stateRegistryLineExpired', {
                        name: item.productName,
                        crop: cropLabel,
                        exp,
                        reg,
                      });
                    } else if (item.status === 'registered_cancelled') {
                      text = t('stateRegistryLineCancelled', {
                        name: item.productName,
                        crop: cropLabel,
                        reg,
                      });
                    } else {
                      text = t('stateRegistryLineNotFound', {
                        name: item.productName,
                      });
                    }

                    let firstOccurrence: { tIdx: number; pIdx: number; product: Product } | null = null;
                    if (!readOnly && onOpenStateRegistryReplaceModal) {
                      for (let tIdx = 0; tIdx < (plan || []).length; tIdx += 1) {
                        const prods = plan[tIdx]?.products || [];
                        for (let pIdx = 0; pIdx < prods.length; pIdx += 1) {
                          if (prods[pIdx]?.productName?.trim().toLowerCase() === item.productKey) {
                            firstOccurrence = { tIdx, pIdx, product: prods[pIdx] };
                            break;
                          }
                        }
                        if (firstOccurrence) break;
                      }
                    }

                    return (
                      <li key={item.productKey}>
                        <span>{text}</span>
                        {firstOccurrence && onOpenStateRegistryReplaceModal && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStateRegistryReplaceModal(
                                firstOccurrence.tIdx,
                                firstOccurrence.pIdx,
                                firstOccurrence.product,
                                item
                              )
                            }
                            className="ml-2 px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] whitespace-nowrap transition-colors"
                          >
                            {t('stateRegistryReplaceBtn')}
                          </button>
                        )}
                        {onOpenStateRegistryDb && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenStateRegistryDb(
                                item.searchQuerySuggestion || item.productName,
                                'ALL'
                              )
                            }
                            className="ml-2 font-bold underline hover:opacity-80 whitespace-nowrap"
                          >
                            {t('stateRegistryCheckManageBtn')} →
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </CollapsibleInfo>
      )}

      {/* Protection System Cost Evaluation Panel */}
      <div className="mb-4 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h4 className="font-bold text-slate-900 text-base">{t('systemCostTitle')}</h4>
          {onOpenPriceDb && (
            <button
              type="button"
              onClick={() => onOpenPriceDb(planProductNames)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors shadow-sm"
            >
              {t('systemCostManagePricesBtn')}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200">
            <div className="text-xs font-medium text-emerald-800">
              {costReport.hasArea
                ? `${t('systemCostTotalLabel')} (${costReport.area} ${costReport.areaUnit})`
                : plotType === 'field'
                  ? t('systemCostPerUnitField')
                  : t('systemCostPerUnitHome')}
            </div>
            <div className="text-xl font-bold text-emerald-900 mt-1 tabular-nums">
              {costReport.uniquePricedProducts === 0
                ? '—'
                : costReport.mixedCurrencies
                  ? (['UAH', 'USD', 'EUR'] as PriceCurrency[])
                      .filter((c) => costReport.currencyTotals[c] > 0)
                      .map((c) => formatMoney(costReport.currencyTotals[c], c, language))
                      .join(' + ')
                  : formatMoney(costReport.totalCost, costReport.primaryCurrency, language)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">
              {plotType === 'field' ? t('systemCostPerUnitField') : t('systemCostPerUnitHome')}
            </div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {costReport.uniquePricedProducts === 0
                ? '—'
                : costReport.mixedCurrencies
                  ? (['UAH', 'USD', 'EUR'] as PriceCurrency[])
                      .filter((c) => costReport.currencyTotalsPerUnitArea[c] > 0)
                      .map((c) => formatMoney(costReport.currencyTotalsPerUnitArea[c], c, language))
                      .join(' + ')
                  : formatMoney(costReport.totalCostPerUnitArea, costReport.primaryCurrency, language)}
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">{t('systemCostCoverageLabel')}</div>
            <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
              {costReport.uniquePricedProducts} / {costReport.uniqueTotalProducts}
              <span className="text-xs font-normal text-slate-500 ml-1.5">
                ({costReport.pricedApplications}/{costReport.totalApplications} {language === 'uk' ? 'внесень' : 'apps'})
              </span>
            </div>
          </div>
        </div>

        {(!costReport.hasArea ||
          (costReport.uniquePricedProducts > 0 && !costReport.mixedCurrencies) ||
          costReport.missingPriceProducts.length > 0) && (
          <CollapsibleInfo
            className="mt-3"
            variant="subtle"
            tone={costReport.missingPriceProducts.length > 0 ? 'amber' : 'neutral'}
            title={t('additionalInfoLabel')}
            badge={
              costReport.missingPriceProducts.length > 0 ? (
                <span className="text-xs font-bold text-amber-800 tabular-nums">
                  ({costReport.missingPriceProducts.length})
                </span>
              ) : undefined
            }
          >
            <div className="space-y-2.5 text-xs">
              {!costReport.hasArea && (
                <p className="text-slate-600">
                  {t('systemCostEnterAreaHint', { unit: costReport.areaUnit })}
                </p>
              )}
              {costReport.uniquePricedProducts > 0 && !costReport.mixedCurrencies && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 tabular-nums">
                  <span className="font-semibold text-slate-700">{t('systemCostCategoryBreakdown')}:</span>
                  <span>
                    {t('fungicides')}:{' '}
                    <strong className="text-slate-900">
                      {formatMoney(costReport.categoryTotals.fungicide, costReport.primaryCurrency, language)}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>
                    {t('insecticides')}:{' '}
                    <strong className="text-slate-900">
                      {formatMoney(costReport.categoryTotals.insecticide, costReport.primaryCurrency, language)}
                    </strong>
                  </span>
                  {costReport.categoryTotals.herbicide > 0 && (
                    <>
                      <span>·</span>
                      <span>
                        {language === 'uk' ? 'Гербіциди' : 'Herbicides'}:{' '}
                        <strong className="text-slate-900">
                          {formatMoney(costReport.categoryTotals.herbicide, costReport.primaryCurrency, language)}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              )}
              {costReport.missingPriceProducts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-amber-900 pt-1 border-t border-amber-200/70">
                  <div>
                    <span className="font-semibold">
                      {t('systemCostMissingNotice', { count: costReport.missingPriceProducts.length })}
                    </span>{' '}
                    <span>{costReport.missingPriceProducts.join(', ')}</span>
                  </div>
                  {onOpenPriceDb && (
                    <button
                      type="button"
                      onClick={() => onOpenPriceDb(costReport.missingPriceProducts)}
                      className="font-bold underline hover:text-amber-950 whitespace-nowrap"
                    >
                      {language === 'uk' ? 'Вказати / спарсити ціни →' : 'Set or scrape prices →'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </CollapsibleInfo>
        )}
      </div>

      {!readOnly && onUndo && onRedo && (
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold text-slate-500">
            {language === 'uk' ? 'Редагування таблиці обробок' : 'Treatment table editing'}
          </span>
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title={t('undoTooltip')}
              aria-label={t('undoTooltip')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l-4-4m0 0l4-4m-4 4h11a4 4 0 010 8h-1" />
              </svg>
              <span>{t('undoAction')}</span>
              {undoCount > 0 && <span className="text-[11px] font-bold text-slate-500">({undoCount})</span>}
            </button>
            <div className="w-px h-4 bg-slate-200" aria-hidden="true" />
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title={t('redoTooltip')}
              aria-label={t('redoTooltip')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 14l4-4m0 0l-4-4m4 4H8a4 4 0 000 8h1" />
              </svg>
              <span>{t('redoAction')}</span>
              {redoCount > 0 && <span className="text-[11px] font-bold text-slate-500">({redoCount})</span>}
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg shadow-sm border border-gray-200">
          <table className="min-w-full bg-white text-sm">
              <thead className="bg-gray-100 border-b border-gray-200">
                  <tr>
                      <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider text-xs w-32 align-top">№</th>
                      {showDateColumn && (
                        <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider text-xs min-w-[180px] align-top">
                          <div>{t('applicationDate')}</div>
                          <div className="mt-1.5">{renderIntervalHeaderControls()}</div>
                          {growingPeriod && foliarTreatments.length > 0 && (
                            <div className="mt-1 text-[10px] font-medium text-gray-500 normal-case">
                              {foliarTreatments.length} обр. / {growingPeriod} дн.
                            </div>
                          )}
                        </th>
                      )}
                      <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider text-xs align-top">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>{t('products')}</span>
                          {!readOnly && !showDateColumn && onUpdateAllTreatmentIntervals && foliarTreatments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-gray-500 normal-case">
                                {language === 'uk' ? 'Інтервал:' : 'Interval:'}
                              </span>
                              {renderIntervalHeaderControls()}
                              {growingPeriod && (
                                <span className="text-[10px] font-medium text-gray-500 normal-case">
                                  ({foliarTreatments.length} {language === 'uk' ? `обр. / ${growingPeriod} дн.` : `sprays / ${growingPeriod} d`})
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </th>
                      {area && <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider text-xs w-32 align-top">{t('amountPerArea')}</th>}
                      <th className="px-4 py-3 text-right font-semibold text-gray-700 uppercase tracking-wider text-xs w-44 align-top">
                        {t('freeStockColHeader')}
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-700 uppercase tracking-wider text-xs w-36 align-top">
                        {t('systemCostColHeader')}
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-700 uppercase tracking-wider text-xs w-72 align-top">{t('harmfulObjects')}</th>
                  </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                  {plan.map((treatment, treatmentIndex) => {
                      if (!treatment) return null;
                      const uncoveredTargets = treatment.uncoveredTargets || [];
                      const products = treatment.products || [];
                      const coveredTargets = Object.keys(targetNameMap).filter(t => !uncoveredTargets.includes(t));
                      const treatmentDateStr = showDateColumn ? calculateCumulativeDate(sowingDate || new Date().toISOString(), treatmentIndex) : '';
                      
                      const isSeedlingRow = isSeedlingTreatmentStage(cropType, treatment.treatmentNumber);
                      const seedlingOffset = isSeedlingRow ? getSeedlingOffsetDays(treatment, cropType) : 0;

                      let treatmentLabel: React.ReactNode = treatment.treatmentNumber;
                      if (treatment.treatmentNumber === -1) {
                          if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) {
                              treatmentLabel = <span className="text-xs font-bold text-orange-700 uppercase">{t('stageSoilApplication')}</span>;
                          } else if (cropType === CropType.Potato) {
                              treatmentLabel = <span className="text-xs font-bold text-indigo-700 uppercase">{t('stageTuberTreatment')}</span>;
                          } else {
                              treatmentLabel = <span className="text-xs font-bold text-green-700 uppercase">{t('stageSeedling')}</span>;
                          }
                      } else if (treatment.treatmentNumber === 0) {
                          treatmentLabel = <span className="text-xs font-bold text-blue-700 uppercase">{t('stageFertigation')}</span>;
                      } else if (treatment.treatmentNumber === -2) {
                          treatmentLabel = <span className="text-xs font-bold text-amber-600 uppercase">{t('stageSoilHerbicide')}</span>;
                      } else if (treatment.treatmentNumber === -3) {
                          treatmentLabel = <span className="text-xs font-bold text-amber-800 uppercase">{t('stagePostEmergenceHerbicide')}</span>;
                      } else if (treatment.treatmentNumber === -4) {
                          treatmentLabel = <span className="text-xs font-bold text-rose-700 uppercase">{t('stageSoilInsecticide')}</span>;
                      }

                      return (
                          <tr key={treatmentIndex} className="hover:bg-gray-50 transition-colors">
                              <td className="px-4 py-4 align-top font-bold text-gray-800 relative group/treatment">
                                <div className="flex flex-col items-center gap-1.5 text-center">
                                    <span>{treatmentLabel}</span>
                                    {isSeedlingRow && !showDateColumn && (
                                      <span className="text-[11px] font-medium text-emerald-700 normal-case tabular-nums">
                                        {t('seedlingDaysBeforePlanting', { days: seedlingOffset })}
                                      </span>
                                    )}
                                    {!readOnly && (
                                      <button
                                          onClick={() => onDeleteTreatment(treatmentIndex)}
                                          className="text-gray-400 hover:text-red-500 transition-colors p-1"
                                          title={t('deleteTreatment')}
                                      >
                                          <TrashIcon className="w-4 h-4" />
                                      </button>
                                    )}
                                </div>
                              </td>
                              {showDateColumn && (
                                <td className="px-4 py-4 align-top text-gray-800 font-medium whitespace-nowrap">
                                    <div className="flex flex-col">
                                        <span className="text-sm font-bold tabular-nums">{treatmentDateStr}</span>
                                        {treatmentIndex >= 0 && (treatment.treatmentNumber > -1 || isSeedlingRow) && (
                                            <div className="mt-1">
                                                {readOnly ? (
                                                    <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded inline-block tabular-nums">
                                                        {isSeedlingRow
                                                          ? t('seedlingDaysBeforePlanting', { days: seedlingOffset })
                                                          : `+${treatment.interval || 0} дн.`}
                                                    </span>
                                                ) : editingIntervalIdx === treatmentIndex ? (
                                                    <div className="flex items-center gap-1">
                                                        <input 
                                                            type="number"
                                                            value={intervalValue}
                                                            onChange={(e) => setIntervalValue(e.target.value)}
                                                            onBlur={() => saveInterval(treatmentIndex)}
                                                            onKeyDown={(e) => handleIntervalKeyDown(e, treatmentIndex)}
                                                            className="w-14 border border-blue-300 rounded px-1 py-0.5 text-xs focus:ring-1 focus:ring-blue-500 outline-none tabular-nums"
                                                            autoFocus
                                                        />
                                                        <span className="text-[10px] text-gray-400">дн.</span>
                                                    </div>
                                                ) : (
                                                    <button 
                                                        onClick={() => startEditingInterval(treatmentIndex, isSeedlingRow ? seedlingOffset : (treatment.interval || 0))}
                                                        className={`text-[10px] px-1.5 py-0.5 rounded transition-colors flex items-center gap-1 tabular-nums ${
                                                          isSeedlingRow
                                                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                                            : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                                                        }`}
                                                        title={isSeedlingRow ? (language === 'uk' ? 'Змінити строк до висадки (дн.)' : 'Edit days before planting') : 'Змінити інтервал'}
                                                    >
                                                        {isSeedlingRow
                                                          ? t('seedlingDaysBeforePlanting', { days: seedlingOffset })
                                                          : `+${treatment.interval || 0} дн.`}
                                                        <PencilIcon className="w-2.5 h-2.5" />
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </td>
                              )}
                              <td className="px-4 py-4 align-top">
                                  <ul className="space-y-3">
                                      {products.map((p, productIndex) => {
                                          const isUkrainian = language === 'uk';
                                          const displayName = isUkrainian ? p.productName : (p.activeIngredientEN || p.activeIngredient);
                                          const subHeading = isUkrainian ? p.activeIngredient : '';
                                          const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                          const localizedRate = localizeRate(rate, language);
                                          const manufacturer = getManufacturer(p.productName);
                                          const resistance = getProductResistanceSummary(p);
                                          const formulation = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                                          const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
                                          const groupTitle = resistance.codes
                                            .map((c) => (isUkrainian ? c.groupNameUK : c.groupNameEN))
                                            .join(' + ');
                                          
                                          const isEditing = editingRateId === `${treatmentIndex}-${productIndex}`;
                                          const rotationCount =
                                            rotationReport.countsByProduct[
                                              p.productName.trim().toLowerCase()
                                            ] || 0;
                                          const rotationMax = getProductMaxApplications(
                                            p.productName,
                                            compatibilityDb
                                          );
                                          const isRotationExceeded = rotationCount > rotationMax;
                                          const registryCheck: ProductRegistryCheckResult | undefined =
                                            registryReport?.resultsByProductKey[
                                              p.productName.trim().toLowerCase()
                                            ];

                                          let registryBadgeNode: React.ReactNode = null;
                                          if (registryCheck && cropType) {
                                            const cropLabel = t(cropType);
                                            const reg = registryCheck.matchedEntry?.regNumber || '—';
                                            const exp = registryCheck.matchedEntry?.expirationDateDisplay || '—';

                                            let badgeLabel = '';
                                            let badgeCls = '';
                                            let badgeTooltip = '';

                                            if (registryCheck.status === 'registered_active') {
                                              badgeLabel = t('stateRegistryStatusActiveBadge');
                                              badgeCls = 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100';
                                              badgeTooltip = t('stateRegistryLineActive', {
                                                name: registryCheck.matchedEntry?.tradeName || p.productName,
                                                crop: cropLabel,
                                                reg,
                                                exp,
                                              });
                                            } else if (registryCheck.status === 'other_crops') {
                                              badgeLabel = t('stateRegistryStatusOtherCropsBadge', { crop: cropLabel });
                                              badgeCls = 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100';
                                              badgeTooltip =
                                                registryCheck.otherCropsList.length > 0
                                                  ? t('stateRegistryLineOtherCrops', {
                                                      name: p.productName,
                                                      crop: cropLabel,
                                                      crops: registryCheck.otherCropsList.map((c) => t(c)).join(', '),
                                                      reg,
                                                      exp,
                                                    })
                                                  : t('stateRegistryLineOtherCropsNoVeg', {
                                                      name: p.productName,
                                                      crop: cropLabel,
                                                      reg,
                                                      exp,
                                                    });
                                            } else if (registryCheck.status === 'registered_expired') {
                                              badgeLabel = t('stateRegistryStatusExpiredBadge');
                                              badgeCls = 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100';
                                              badgeTooltip = t('stateRegistryLineExpired', {
                                                name: p.productName,
                                                crop: cropLabel,
                                                exp,
                                                reg,
                                              });
                                            } else if (registryCheck.status === 'registered_cancelled') {
                                              badgeLabel = t('stateRegistryStatusCancelledBadge');
                                              badgeCls = 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100';
                                              badgeTooltip = t('stateRegistryLineCancelled', {
                                                name: p.productName,
                                                crop: cropLabel,
                                                reg,
                                              });
                                            } else {
                                              badgeLabel = t('stateRegistryStatusNotFoundBadge');
                                              badgeCls = 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100';
                                              badgeTooltip = t('stateRegistryLineNotFound', {
                                                name: p.productName,
                                              });
                                            }

                                            registryBadgeNode = onOpenStateRegistryDb ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  onOpenStateRegistryDb(
                                                    registryCheck.searchQuerySuggestion || p.productName,
                                                    registryCheck.status === 'registered_active' ? cropType : 'ALL'
                                                  )
                                                }
                                                className={`px-1.5 py-0.5 text-[10px] font-bold rounded border transition-colors ${badgeCls}`}
                                                title={badgeTooltip}
                                              >
                                                {badgeLabel}
                                              </button>
                                            ) : (
                                              <span
                                                className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${badgeCls}`}
                                                title={badgeTooltip}
                                              >
                                                {badgeLabel}
                                              </span>
                                            );
                                          }

                                          return (
                                              <li key={`${p.productName}-${productIndex}`} className="flex items-start justify-between group p-1 -m-1 rounded hover:bg-white">
                                                  <div className="flex-grow">
                                                      <div className="flex flex-wrap items-center gap-1.5">
                                                          <span className="font-bold text-gray-900 text-base">
                                                              {displayName}
                                                          </span>
                                                          {resistance.displayBadge && resistance.system && (
                                                            <ResistanceClassBadge
                                                              system={resistance.system}
                                                              codes={resistance.codes}
                                                              label={resistance.displayBadge}
                                                            />
                                                          )}
                                                          {formulation && (
                                                            <span
                                                              className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200"
                                                              title={formulationFull || t('compatDirectionFormulation')}
                                                            >
                                                              {formulation}
                                                            </span>
                                                          )}
                                                          {p.type === 'insecticide' && p.preCare && (
                                                            <span
                                                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-green-100 text-green-800 border border-green-200"
                                                              title={t('preCareTooltip')}
                                                            >
                                                              <LeafIcon className="h-3 w-3" />
                                                              {t('preCareBadge')}
                                                            </span>
                                                          )}
                                                          {isPreCare &&
                                                            p.type === 'insecticide' &&
                                                            !p.preCare &&
                                                            isSeedlingRow &&
                                                            (p.productName.trim().toLowerCase() === 'актара' ||
                                                              p.productName.trim().toLowerCase().startsWith('актара ')) && (
                                                            <span
                                                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                                                              title={t('preCareTooltip')}
                                                            >
                                                              <LeafIcon className="h-3 w-3" />
                                                              {t('preCareAktaraSeedlingBadge')}
                                                            </span>
                                                          )}
                                                          {isPreCare &&
                                                            p.type === 'insecticide' &&
                                                            !p.preCare &&
                                                            treatment.treatmentNumber === 0 &&
                                                            (p.productName.trim().toLowerCase() === 'пірінекс супер' ||
                                                              p.productName.trim().toLowerCase() === 'пірінекс' ||
                                                              p.productName.trim().toLowerCase().startsWith('пірінекс ')) && (
                                                            <span
                                                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-emerald-100 text-emerald-800 border border-emerald-200"
                                                              title={t('preCareTooltip')}
                                                            >
                                                              <LeafIcon className="h-3 w-3" />
                                                              {t('preCarePirinexFertigationBadge')}
                                                            </span>
                                                          )}
                                                          {registryBadgeNode}
                                                          {isRotationExceeded && (
                                                            <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-red-100 text-red-700 border border-red-200">
                                                              {t('rotationProductExceededBadge', {
                                                                count: rotationCount,
                                                                max: rotationMax,
                                                              })}
                                                            </span>
                                                          )}
                                                      </div>
                                                      <div className="text-[10px] text-blue-600 font-medium leading-none mb-1 mt-0.5">{manufacturer}</div>
                                                      {isUkrainian && subHeading && (
                                                          <span className="text-gray-500 text-xs block mt-0.5">
                                                              {subHeading} <span className="mx-1">•</span> 
                                                              {readOnly ? (
                                                                  <span className="font-semibold text-gray-700">
                                                                    {localizedRate || t('manualReference')}
                                                                  </span>
                                                              ) : isEditing ? (
                                                                  <input 
                                                                    type="text"
                                                                    value={editValue}
                                                                    onChange={(e) => setEditValue(e.target.value)}
                                                                    onBlur={() => saveRate(treatmentIndex, productIndex)}
                                                                    onKeyDown={(e) => handleRateKeyDown(e, treatmentIndex, productIndex)}
                                                                    className="font-semibold text-gray-700 bg-white border border-green-300 px-1 py-0.5 rounded text-xs w-24 focus:outline-none focus:ring-1 focus:ring-green-500"
                                                                    autoFocus
                                                                  />
                                                              ) : (
                                                                  <span 
                                                                    onClick={() => startEditingRate(treatmentIndex, productIndex, rate || '')}
                                                                    className="font-semibold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded cursor-pointer hover:bg-gray-200 hover:text-green-700 inline-flex items-center gap-1 transition-colors"
                                                                    title="Натисніть, щоб змінити норму"
                                                                  >
                                                                    {localizedRate || t('manualReference')}
                                                                    <PencilIcon className="w-3 h-3 text-gray-400" />
                                                                  </span>
                                                              )}
                                                          </span>
                                                      )}
                                                  </div>
                                                   <div className="flex flex-wrap items-center justify-end gap-1 ml-3 flex-shrink-0">
                                                      {!readOnly &&
                                                        registryCheck &&
                                                        registryCheck.status !== 'registered_active' &&
                                                        onOpenStateRegistryReplaceModal && (
                                                          <button
                                                            type="button"
                                                            onClick={() =>
                                                              onOpenStateRegistryReplaceModal(
                                                                treatmentIndex,
                                                                productIndex,
                                                                p,
                                                                registryCheck
                                                              )
                                                            }
                                                            className="px-2 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                                                            title={t('stateRegistryReplaceBtn')}
                                                          >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                                              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                                            </svg>
                                                            <span>{t('stateRegistryReplaceShortBtn')}</span>
                                                          </button>
                                                        )}
                                                      {onOpenAnalogModal && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onOpenAnalogModal(treatmentIndex, productIndex, p, readOnly)}
                                                            className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-700 hover:text-emerald-800 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                                                            title={t('findAnalogBtn')}
                                                        >
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                                              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                                                            </svg>
                                                            <span>{t('findAnalogBtn')}</span>
                                                        </button>
                                                      )}
                                                      {!readOnly && (
                                                        <div className="flex items-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                                                            <button
                                                                onClick={() => onOpenReplacementModal(treatmentIndex, productIndex)}
                                                                className="p-1.5 rounded-full hover:bg-green-100 text-gray-400 hover:text-green-600 transition-colors"
                                                                aria-label={`${t('replacePreparation')} ${displayName}`}
                                                            >
                                                                <PencilIcon className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={() => onDeleteProduct(treatmentIndex, productIndex)}
                                                                className="p-1.5 rounded-full hover:bg-red-100 text-gray-400 hover:text-red-600 ml-1 transition-colors"
                                                                aria-label={`${t('delete')} ${displayName}`}
                                                            >
                                                                <TrashIcon className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                      )}
                                                  </div>
                                              </li>
                                          );
                                      })}
                                  </ul>
                                  {!readOnly && products.length < 4 && (
                                      <button
                                        onClick={() => onOpenReplacementModal(treatmentIndex, null)}
                                        className="mt-3 w-full text-center text-xs font-semibold text-green-600 hover:text-green-800 hover:bg-green-50 py-1.5 rounded border border-dashed border-green-300 hover:border-green-500 transition-all"
                                      >
                                        {t('addPreparation')}
                                      </button>
                                  )}
                              </td>
                              {area && (
                                  <td className="px-4 py-4 align-top whitespace-nowrap text-sm font-bold text-gray-800 bg-gray-50/50">
                                      <ul className="space-y-3">
                                          {products.map((p, pIdx) => {
                                          const rate = plotType === 'home' ? p.rateHome : p.rateField;
                                          const calculatedAmount = calculateAmountForArea(rate || '', area, plotType, language);
                                          return (
                                              <li key={`${p.productName}-${pIdx}-amount`} className="flex items-center min-h-[2.5rem]">
                                                  {calculatedAmount}
                                              </li>
                                          );
                                          })}
                                      </ul>
                                  </td>
                              )}
                              <td className="px-4 py-4 align-top whitespace-nowrap text-right text-sm bg-teal-50/20 tabular-nums">
                                  <ul className="space-y-3">
                                    {products.map((p, pIdx) => {
                                      const stockKey = normalizeProductNameKey(p.productName);
                                      const stockRec = freeStockMap?.get(stockKey);
                                      const appNeed = planStockConsumption.appNeedByCell.get(`${treatmentIndex}-${pIdx}`);
                                      const planTotal = planStockConsumption.totalByKey.get(stockKey);

                                      if (
                                        !stockRec ||
                                        (stockRec.warehouseMassG <= 0.0001 && stockRec.warehouseVolumeMl <= 0.0001)
                                      ) {
                                        return (
                                          <li
                                            key={`${p.productName}-${pIdx}-stock`}
                                            className="flex flex-col items-end justify-center min-h-[2.5rem]"
                                          >
                                            <span className="font-semibold text-slate-400">0</span>
                                            {onOpenStockDb ? (
                                              <button
                                                type="button"
                                                onClick={() => onOpenStockDb([p.productName])}
                                                className="text-[11px] font-medium text-slate-500 hover:text-teal-700 underline"
                                              >
                                                {t('stockNoneInWarehouse')}
                                              </button>
                                            ) : (
                                              <span className="text-[11px] text-slate-400">
                                                {t('stockNoneInWarehouse')}
                                              </span>
                                            )}
                                          </li>
                                        );
                                      }

                                      const warehouseLabel = formatAggregatedProductQuantity(
                                        stockRec.warehouseMassG,
                                        stockRec.warehouseVolumeMl,
                                        language
                                      );
                                      const allocatedLabel = formatAggregatedProductQuantity(
                                        stockRec.allocatedMassG,
                                        stockRec.allocatedVolumeMl,
                                        language
                                      );
                                      const hasCellDimensionMismatch = Boolean(
                                        appNeed &&
                                          ((appNeed.dimension === 'mass' &&
                                            stockRec.warehouseVolumeMl > 0.0001 &&
                                            stockRec.warehouseMassG <= 0.0001) ||
                                            (appNeed.dimension === 'volume' &&
                                              stockRec.warehouseMassG > 0.0001 &&
                                              stockRec.warehouseVolumeMl <= 0.0001))
                                      );

                                      if (stockRec.unitMismatch || hasCellDimensionMismatch) {
                                        return (
                                          <li
                                            key={`${p.productName}-${pIdx}-stock`}
                                            className="flex flex-col items-end justify-center min-h-[2.5rem]"
                                            title={warehouseLabel}
                                          >
                                            <span className="font-bold text-amber-700">{warehouseLabel}</span>
                                            {onOpenStockDb ? (
                                              <button
                                                type="button"
                                                onClick={() => onOpenStockDb([p.productName])}
                                                className="text-[11px] font-medium text-amber-700 hover:text-amber-900 underline"
                                              >
                                                {t('stockUnitMismatchShort')}
                                              </button>
                                            ) : (
                                              <span className="text-[11px] text-amber-700">
                                                {t('stockUnitMismatchShort')}
                                              </span>
                                            )}
                                          </li>
                                        );
                                      }

                                      const hasFree =
                                        stockRec.freeMassG > 0.0001 || stockRec.freeVolumeMl > 0.0001;

                                      if (!hasFree) {
                                        return (
                                          <li
                                            key={`${p.productName}-${pIdx}-stock`}
                                            className="flex flex-col items-end justify-center min-h-[2.5rem]"
                                            title={t('stockWarehouseAndAllocated', {
                                              warehouse: warehouseLabel,
                                              allocated: allocatedLabel || '0',
                                            })}
                                          >
                                            <span className="font-bold text-amber-700">0</span>
                                            <span className="text-[11px] text-slate-500 whitespace-normal text-right leading-tight">
                                              {t('stockWarehouseAndAllocated', {
                                                warehouse: warehouseLabel,
                                                allocated: allocatedLabel || '0',
                                              })}
                                            </span>
                                          </li>
                                        );
                                      }

                                      const freeLabel = formatAggregatedProductQuantity(
                                        stockRec.freeMassG,
                                        stockRec.freeVolumeMl,
                                        language
                                      );
                                      const isVolume = stockRec.freeVolumeMl > 0.0001;
                                      const freeBase = isVolume ? stockRec.freeVolumeMl : stockRec.freeMassG;
                                      const needBase = isVolume
                                        ? planTotal?.volumeMl || 0
                                        : planTotal?.massG || 0;
                                      const baseUnit = isVolume ? 'ml' : 'g';

                                      const tooltipParts = [
                                        `${t('analyticsColStock')}: ${warehouseLabel}`,
                                        ...(allocatedLabel
                                          ? [`${language === 'uk' ? 'Зайнято іншими системами' : 'Reserved by other plans'}: ${allocatedLabel}`]
                                          : []),
                                        `${t('freeStockColHeader')}: ${freeLabel}`,
                                      ];

                                      let subLine: React.ReactNode;
                                      let primaryColorClass = 'text-teal-800';

                                      if (area && area > 0 && needBase > 0.0001) {
                                        const needLabel = formatAmount(needBase, baseUnit, language);
                                        tooltipParts.push(
                                          `${language === 'uk' ? 'Потреба цього плану' : 'This plan need'}: ${needLabel}`
                                        );
                                        if (freeBase + 0.0001 >= needBase) {
                                          const afterVal = Math.max(0, freeBase - needBase);
                                          const afterLabel =
                                            afterVal > 0.0001 ? formatAmount(afterVal, baseUnit, language) : '0';
                                          subLine = (
                                            <span className="text-[11px] text-emerald-700 whitespace-normal text-right leading-tight">
                                              {t('stockAfterPlanLabel', { qty: afterLabel })}
                                            </span>
                                          );
                                        } else {
                                          primaryColorClass = 'text-amber-700';
                                          const deficitLabel = formatAmount(
                                            needBase - freeBase,
                                            baseUnit,
                                            language
                                          );
                                          subLine = (
                                            <span className="text-[11px] font-medium text-amber-700 whitespace-normal text-right leading-tight">
                                              {t('stockShortfallLabel', {
                                                deficit: deficitLabel,
                                                need: needLabel,
                                              })}
                                            </span>
                                          );
                                        }
                                      } else if (allocatedLabel) {
                                        subLine = (
                                          <span className="text-[11px] text-slate-500 whitespace-normal text-right leading-tight">
                                            {t('stockWarehouseAndAllocated', {
                                              warehouse: warehouseLabel,
                                              allocated: allocatedLabel,
                                            })}
                                          </span>
                                        );
                                      } else {
                                        subLine = (
                                          <span className="text-[11px] text-teal-700">
                                            {t('stockAvailableOnWarehouse')}
                                          </span>
                                        );
                                      }

                                      return (
                                        <li
                                          key={`${p.productName}-${pIdx}-stock`}
                                          className="flex flex-col items-end justify-center min-h-[2.5rem]"
                                          title={tooltipParts.join(' • ')}
                                        >
                                          <span className={`font-bold ${primaryColorClass}`}>
                                            {freeLabel}
                                          </span>
                                          {subLine}
                                        </li>
                                      );
                                    })}
                                  </ul>
                              </td>
                              <td className="px-4 py-4 align-top whitespace-nowrap text-right text-sm bg-emerald-50/20 tabular-nums">
                                  {(() => {
                                    const trCost = costReport.treatmentCosts[treatmentIndex];
                                    const trItems = trCost?.items || [];
                                    return (
                                      <div className="flex flex-col justify-between h-full">
                                        <ul className="space-y-3">
                                          {products.map((p, pIdx) => {
                                            const item = trItems[pIdx];
                                            return (
                                              <li
                                                key={`${p.productName}-${pIdx}-cost`}
                                                className="flex flex-col items-end justify-center min-h-[2.5rem]"
                                              >
                                                {item && item.cost !== null ? (
                                                  <>
                                                    <span className="font-bold text-emerald-800">
                                                      {formatMoney(item.cost, item.currency, language)}
                                                    </span>
                                                    {costReport.hasArea && item.costPerUnitArea !== null && (
                                                      <span className="text-[10px] text-slate-500">
                                                        {formatMoney(item.costPerUnitArea, item.currency, language)}/{plotType === 'field' ? 'га' : 'сот.'}
                                                      </span>
                                                    )}
                                                  </>
                                                ) : item?.reason === 'non_area_rate' ? (
                                                  <span className="text-[11px] text-slate-400">
                                                    {language === 'uk' ? 'На тонну' : 'Per ton'}
                                                  </span>
                                                ) : item?.reason === 'unit_mismatch' ? (
                                                  onOpenPriceDb ? (
                                                    <button
                                                      type="button"
                                                      onClick={() => onOpenPriceDb([p.productName])}
                                                      className="text-[11px] font-medium text-amber-700 hover:text-amber-900 underline"
                                                      title={language === 'uk' ? 'Невідповідність одиниць (л / кг) — натисніть для виправлення' : 'Unit mismatch — click to fix'}
                                                    >
                                                      {language === 'uk' ? 'Перевірте од.' : 'Unit mismatch'}
                                                    </button>
                                                  ) : (
                                                    <span className="text-[11px] text-amber-700" title={language === 'uk' ? 'Невідповідність одиниць (л / кг)' : 'Unit mismatch'}>
                                                      {language === 'uk' ? 'Перевірте од.' : 'Unit mismatch'}
                                                    </span>
                                                  )
                                                ) : onOpenPriceDb ? (
                                                  <button
                                                    type="button"
                                                    onClick={() => onOpenPriceDb([p.productName])}
                                                    className="text-xs font-medium text-amber-700 hover:text-amber-900 underline"
                                                  >
                                                    {t('systemCostNoPriceShort')}
                                                  </button>
                                                ) : (
                                                  <span className="text-xs text-slate-400">—</span>
                                                )}
                                              </li>
                                            );
                                          })}
                                        </ul>
                                        {trCost && trCost.pricedCount > 0 && !costReport.mixedCurrencies && (
                                          <div className="mt-3 pt-2 border-t border-emerald-200/70 text-xs font-bold text-emerald-900">
                                            {t('systemCostPerTreatment')}: {formatMoney(trCost.totalCost, costReport.primaryCurrency, language)}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                              </td>
                              <td className="px-4 py-4 align-top">
                                  <div className="flex flex-wrap gap-1.5">
                                      {coveredTargets.map(target => (
                                          <span key={target} className="px-2 py-1 bg-green-100 text-green-800 text-xs font-semibold rounded-md border border-green-200">
                                              {targetNameMap[target]}
                                          </span>
                                      ))}
                                      {uncoveredTargets.length > 0 && uncoveredTargets.map(target => (
                                          <span key={target} className="px-2 py-1 bg-red-50 text-red-700 text-xs font-semibold rounded-md border border-red-200 opacity-75" title="Не знайдено ефективного препарату">
                                              {targetNameMap[target] || target}
                                          </span>
                                      ))}
                                  </div>
                                  {resistanceReport.issuesByTreatment[treatmentIndex]?.length > 0 && (
                                    <div className="mt-2 space-y-1">
                                      {resistanceReport.issuesByTreatment[treatmentIndex].map((issue, iIdx) => (
                                        <div
                                          key={iIdx}
                                          className={`text-[11px] px-2 py-1 rounded border font-medium ${
                                            issue.severity === 'error'
                                              ? 'bg-red-50 text-red-700 border-red-200'
                                              : 'bg-amber-50 text-amber-800 border-amber-200'
                                          }`}
                                        >
                                          {language === 'uk' ? issue.messageUK : issue.messageEN}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {compatibilityReport.issuesByTreatment[treatmentIndex]?.length > 0 && (
                                    <div className="mt-2 space-y-1">
                                      {compatibilityReport.issuesByTreatment[treatmentIndex].map((issue, cIdx) => (
                                        <div
                                          key={`${issue.ruleId}-${cIdx}`}
                                          className={`text-[11px] px-2 py-1 rounded border font-medium ${
                                            issue.status === 'incompatible'
                                              ? 'bg-red-50 text-red-700 border-red-200'
                                              : 'bg-amber-50 text-amber-800 border-amber-200'
                                          }`}
                                        >
                                          <span className="font-bold">
                                            {issue.status === 'incompatible'
                                              ? t('compatMixIncompatibleBadge')
                                              : t('compatMixConditionalBadge')}
                                            :
                                          </span>{' '}
                                          {issue.productAName} + {issue.productBName} ({issue.matchedA} + {issue.matchedB})
                                          {issue.note ? ` — ${issue.note}` : ''}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                              </td>
                          </tr>
                      );
                  })}
              </tbody>
          </table>
      </div>
      
      {!readOnly && (
        <div className="mt-6 flex flex-wrap gap-3 justify-center sm:justify-start">
          <button
              onClick={() => onAddTreatment('foliar')}
              className="flex items-center gap-2 px-4 py-2.5 bg-green-600 text-white text-sm font-bold rounded-lg hover:bg-green-700 transition-all shadow hover:shadow-md transform hover:-translate-y-0.5"
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span>{t('addTreatment')}</span>
          </button>
          
          <button
              onClick={() => onAddTreatment('soilHerbicide')}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-500 text-white text-sm font-bold rounded-lg hover:bg-amber-600 transition-all shadow hover:shadow-md transform hover:-translate-y-0.5"
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <span>+ {t('addSoilHerbicide')}</span>
          </button>

          <button
              onClick={() => onAddTreatment('soilInsecticide')}
              className="flex items-center gap-2 px-4 py-2.5 bg-rose-600 text-white text-sm font-bold rounded-lg hover:bg-rose-700 transition-all shadow hover:shadow-md transform hover:-translate-y-0.5"
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <span>+ {t('addSoilInsecticide')}</span>
          </button>
          
          <button
              onClick={() => onAddTreatment('postHerbicide')}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-700 text-white text-sm font-bold rounded-lg hover:bg-amber-800 transition-all shadow hover:shadow-md transform hover:-translate-y-0.5"
          >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              <span>+ {t('addPostHerbicide')}</span>
          </button>
        </div>
      )}
    </>
  );
};

export default IntegratedSystemTable;
