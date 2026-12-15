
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
import {
  analyzePlanEuRegistration,
  EuActiveSubstance,
  loadEuActiveSubstances,
  ProductEuRegistrationResult,
} from '../services/euPesticidesService';
import CollapsibleInfo from './CollapsibleInfo';
import EuSubstanceInspectorModal from './EuSubstanceInspectorModal';
import TankMixCalculatorModal from './TankMixCalculatorModal';
import {
  evaluatePlanPhiCompliance,
  loadCustomPhiOverrides,
  saveCustomPhiOverride,
} from '../services/phiService';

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
  onOpenEuRegistryDb?: (initialQuery?: string) => void;
  onOpenAnalogModal?: (treatmentIndex: number, productIndex: number, product: Product, readOnly?: boolean) => void;
  onOpenStateRegistryReplaceModal?: (
    treatmentIndex: number,
    productIndex: number,
    product: Product,
    checkResult?: ProductRegistryCheckResult
  ) => void;
  readOnly?: boolean;
  compactView?: boolean;
  onSwitchToEditMode?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
  harvestDateOverride?: string;
  onHarvestDateOverrideChange?: (value: string) => void;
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
    onOpenEuRegistryDb,
    onOpenAnalogModal,
    onOpenStateRegistryReplaceModal,
    readOnly = false,
    compactView = false,
    onSwitchToEditMode,
    canUndo = false,
    canRedo = false,
    undoCount = 0,
    redoCount = 0,
    onUndo,
    onRedo,
    harvestDateOverride: controlledHarvestDateOverride,
    onHarvestDateOverrideChange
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
    const [euSubstances, setEuSubstances] = useState<EuActiveSubstance[] | null>(null);
    const [isEuLoading, setIsEuLoading] = useState<boolean>(true);
    const [euLoadError, setEuLoadError] = useState<boolean>(false);
    const [euInspectorResult, setEuInspectorResult] = useState<ProductEuRegistrationResult | null>(null);
    const [tankMixContext, setTankMixContext] = useState<{
      title: string;
      subtitle?: string;
      products: Product[];
    } | null>(null);
    const [internalHarvestDateOverride, setInternalHarvestDateOverride] = useState<string>('');
    const harvestDateOverride =
      controlledHarvestDateOverride !== undefined
        ? controlledHarvestDateOverride
        : internalHarvestDateOverride;
    const setHarvestDateOverride = (value: string) => {
      if (onHarvestDateOverrideChange) {
        onHarvestDateOverrideChange(value);
      } else {
        setInternalHarvestDateOverride(value);
      }
    };
    const [customPhiOverrides, setCustomPhiOverrides] = useState<Record<string, number>>(() =>
      loadCustomPhiOverrides()
    );
    const [editingPhiProduct, setEditingPhiProduct] = useState<string | null>(null);
    const [editingPhiInput, setEditingPhiInput] = useState<string>('');
    const [showPhiCatalogList, setShowPhiCatalogList] = useState<boolean>(false);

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

    useEffect(() => {
      let isCancelled = false;
      setIsEuLoading(true);
      setEuLoadError(false);
      loadEuActiveSubstances(false)
        .then((dataset) => {
          if (!isCancelled) {
            setEuSubstances(dataset.items);
            setIsEuLoading(false);
          }
        })
        .catch(() => {
          if (!isCancelled) {
            setEuLoadError(true);
            setIsEuLoading(false);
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
    const euReport = useMemo(() => {
      if (!euSubstances) return null;
      return analyzePlanEuRegistration(plan || [], euSubstances);
    }, [plan, euSubstances]);
    const costReport = useMemo(
      () => calculatePlanCostReport(plan || [], plotType, area, productPrices),
      [plan, plotType, area, productPrices]
    );
    const phiReport = useMemo(
      () =>
        evaluatePlanPhiCompliance({
          plan: plan || [],
          period: growingPeriod,
          sowingDate,
          harvestDateOverride: harvestDateOverride || undefined,
          cropType,
          customOverrides: customPhiOverrides,
        }),
      [plan, growingPeriod, sowingDate, harvestDateOverride, cropType, customPhiOverrides]
    );

    const handleSaveCustomPhi = (productName: string) => {
      const trimmed = editingPhiInput.trim();
      if (!trimmed) {
        setCustomPhiOverrides(saveCustomPhiOverride(productName, null));
      } else {
        const parsed = parseInt(trimmed, 10);
        if (!isNaN(parsed) && parsed >= 0) {
          setCustomPhiOverrides(saveCustomPhiOverride(productName, parsed));
        }
      }
      setEditingPhiProduct(null);
      setEditingPhiInput('');
    };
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
      const toCheck = foliarTreatments.length >= 2 ? foliarTreatments.slice(1) : foliarTreatments;
      const first = toCheck[0].interval;
      return toCheck.every((tr) => tr.interval === first) ? first : null;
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

        const presetIntervals = [5, 7, 10, 14];
        const isCustomActive = activeUniformInterval !== null && !presetIntervals.includes(activeUniformInterval);

        return (
            <div className="flex flex-wrap items-center gap-1 normal-case font-medium">
                {presetIntervals.map((days) => {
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

    if (compactView) {
      const hasAnyPricedProduct = costReport.uniquePricedProducts > 0;
      const totalCheckIssues =
        (resistanceReport?.issues?.length ?? 0) +
        (compatibilityReport?.allIssues?.length ?? 0) +
        (rotationReport?.exceededProducts?.length ?? 0) +
        (phiReport?.violations?.length ?? 0) +
        (registryReport?.issueCount ?? 0);

      const formattedTotalCost = !hasAnyPricedProduct
        ? null
        : costReport.mixedCurrencies
          ? (['UAH', 'USD', 'EUR'] as PriceCurrency[])
              .filter((c) => costReport.currencyTotals[c] > 0)
              .map((c) => formatMoney(costReport.currencyTotals[c], c, language))
              .join(' + ')
          : formatMoney(costReport.totalCost, costReport.primaryCurrency, language);

      const formattedCostPerUnit = !hasAnyPricedProduct
        ? null
        : costReport.mixedCurrencies
          ? (['UAH', 'USD', 'EUR'] as PriceCurrency[])
              .filter((c) => costReport.currencyTotalsPerUnitArea[c] > 0)
              .map((c) => formatMoney(costReport.currencyTotalsPerUnitArea[c], c, language))
              .join(' + ')
          : formatMoney(costReport.totalCostPerUnitArea, costReport.primaryCurrency, language);

      const getCompactStageLabel = (treatmentNumber: number): string => {
        if (treatmentNumber > 0) return `${treatmentNumber}`;
        if (treatmentNumber === -1) {
          if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) {
            return t('stageSoilApplication');
          }
          if (cropType === CropType.Potato) return t('stageTuberTreatment');
          return t('stageSeedling');
        }
        if (treatmentNumber === 0) return t('stageFertigation');
        if (treatmentNumber === -2) return t('stageSoilHerbicide');
        if (treatmentNumber === -3) return t('stagePostEmergenceHerbicide');
        if (treatmentNumber === -4) return t('stageSoilInsecticide');
        return `${treatmentNumber}`;
      };

      return (
        <div className="space-y-2.5">
          {/* Slim inline status & cost strip (zero badge clutter) */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-1 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {totalCheckIssues === 0 ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                  <span>{language === 'uk' ? 'Перевірки пройдено' : 'All checks passed'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    {language === 'uk'
                      ? `Зауважень у перевірках: ${totalCheckIssues}`
                      : `Check notices: ${totalCheckIssues}`}
                  </span>
                  {onSwitchToEditMode && (
                    <button
                      type="button"
                      onClick={onSwitchToEditMode}
                      className="text-emerald-700 hover:text-emerald-900 font-semibold underline underline-offset-2 ml-1 cursor-pointer"
                    >
                      {language === 'uk' ? 'Детальніше' : 'Inspect'}
                    </button>
                  )}
                </span>
              )}
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums text-slate-500">
                {language === 'uk'
                  ? `Обробок: ${plan.length}`
                  : `Stages: ${plan.length}`}
              </span>
              {growingPeriod && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="tabular-nums text-slate-500">
                    {language === 'uk' ? `Вегетація: ${growingPeriod} дн.` : `Season: ${growingPeriod} d`}
                  </span>
                </>
              )}
            </div>

            {formattedTotalCost && (
              <div className="flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
                <span className="text-slate-500">
                  {costReport.hasArea
                    ? `${language === 'uk' ? 'Вартість' : 'Total'} (${costReport.area} ${costReport.areaUnit}):`
                    : `${language === 'uk' ? 'Вартість на' : 'Cost per'} 1 ${plotType === 'field' ? (language === 'uk' ? 'га' : 'ha') : (language === 'uk' ? 'сот.' : 'are')}:`}
                </span>
                <span className="font-bold text-emerald-800">{formattedTotalCost}</span>
                {costReport.hasArea && formattedCostPerUnit && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">·</span>
                    <span className="text-slate-500">
                      {formattedCostPerUnit}/{plotType === 'field' ? (language === 'uk' ? 'га' : 'ha') : (language === 'uk' ? 'сот.' : 'are')}
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Clean, compact scannable table */}
          <div
            data-tour="builder-plan-table"
            className="overflow-x-auto rounded-xl border border-emerald-200/80 dark:border-slate-700/80 bg-white dark:bg-[#11192b] shadow-xs"
          >
            <table className="min-w-full bg-white dark:bg-[#11192b] text-sm border-collapse">
              <thead className="bg-emerald-50/90 dark:bg-[#0e1526] border-b border-emerald-200/80 dark:border-slate-700/80">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold text-emerald-900/75 dark:text-slate-300 text-xs w-24 whitespace-nowrap">
                    №
                  </th>
                  <th className="px-3 py-2 text-left font-semibold text-emerald-900/75 dark:text-slate-300 text-xs w-36 whitespace-nowrap">
                    {showDateColumn
                      ? (language === 'uk' ? 'Дата / Інтервал' : 'Date / Interval')
                      : (language === 'uk' ? 'Інтервал' : 'Interval')}
                  </th>
                  <th className="px-3 py-2 text-left font-semibold text-emerald-900/75 dark:text-slate-300 text-xs">
                    {t('products')}
                  </th>
                  <th className="px-3 py-2 text-right font-semibold text-emerald-900/75 dark:text-slate-300 text-xs w-28 whitespace-nowrap">
                    {language === 'uk' ? 'Норма' : 'Rate'}
                  </th>
                  {area && area > 0 && (
                    <th className="px-3 py-2 text-right font-semibold text-emerald-900/75 dark:text-slate-300 text-xs w-28 whitespace-nowrap">
                      {t('amountPerArea')}
                    </th>
                  )}
                  {hasAnyPricedProduct && (
                    <th className="px-3 py-2 text-right font-semibold text-emerald-900/75 dark:text-slate-300 text-xs w-28 whitespace-nowrap">
                      {t('systemCostColHeader')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {plan.map((treatment, treatmentIndex) => {
                  if (!treatment) return null;
                  const products = treatment.products || [];
                  const isSeedlingRow = isSeedlingTreatmentStage(cropType, treatment.treatmentNumber);
                  const seedlingOffset = isSeedlingRow ? getSeedlingOffsetDays(treatment, cropType) : 0;
                  const treatmentDateStr = showDateColumn
                    ? calculateCumulativeDate(sowingDate || new Date().toISOString(), treatmentIndex)
                    : '';
                  const intervalText = isSeedlingRow
                    ? t('seedlingDaysBeforePlanting', { days: seedlingOffset })
                    : treatment.treatmentNumber >= 0 && (treatment.interval || 0) > 0
                      ? `+${treatment.interval} ${language === 'uk' ? 'дн.' : 'd'}`
                      : '—';

                  const trCost = costReport.treatmentCosts[treatmentIndex];
                  const trItems = trCost?.items || [];
                  const rowSpan = Math.max(1, products.length);
                  const isEvenTreatment = treatmentIndex % 2 === 0;
                  const treatmentFillCls = isEvenTreatment
                    ? 'bg-[#f2fbf6] dark:bg-[#0d1d1c]'
                    : 'bg-[#dcf3e6] dark:bg-[#122a27]';
                  const treatmentHoverCls = isEvenTreatment
                    ? 'hover:bg-[#e7f8ef] dark:hover:bg-[#112624]'
                    : 'hover:bg-[#d0edd9] dark:hover:bg-[#173531]';
                  const treatmentAccentBorderCls = isEvenTreatment
                    ? 'border-l-[3px] border-l-emerald-400/90 dark:border-l-emerald-500/75'
                    : 'border-l-[3px] border-l-emerald-600/85 dark:border-l-emerald-400/85';
                  const treatmentTopBorderCls =
                    treatmentIndex > 0
                      ? 'border-t-2 border-emerald-200/90 dark:border-emerald-800/60'
                      : '';

                  if (products.length === 0) {
                    return (
                      <tr
                        key={treatmentIndex}
                        className={`${treatmentFillCls} ${treatmentHoverCls} ${treatmentTopBorderCls} transition-colors`}
                      >
                        <td
                          className={`px-3 py-2.5 align-top font-semibold text-slate-800 dark:text-slate-100 text-xs whitespace-nowrap tabular-nums ${treatmentFillCls} ${treatmentAccentBorderCls}`}
                        >
                          {getCompactStageLabel(treatment.treatmentNumber)}
                        </td>
                        <td
                          className={`px-3 py-2.5 align-top text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums ${treatmentFillCls}`}
                        >
                          {showDateColumn ? (
                            <span>
                              <span className="font-semibold text-slate-900 dark:text-slate-100">{treatmentDateStr}</span>
                              {intervalText !== '—' && (
                                <span className="text-slate-400 dark:text-slate-400"> · {intervalText}</span>
                              )}
                            </span>
                          ) : (
                            <span>{intervalText}</span>
                          )}
                        </td>
                        <td
                          colSpan={2 + (area && area > 0 ? 1 : 0) + (hasAnyPricedProduct ? 1 : 0)}
                          className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400 italic"
                        >
                          {language === 'uk' ? 'Препарати не додано' : 'No products added'}
                        </td>
                      </tr>
                    );
                  }

                  return products.map((p, productIndex) => {
                    const rate = (plotType === 'home' ? p.rateHome : p.rateField) || '';
                    const localizedRate = localizeRate(rate, language);
                    const calculatedAmount =
                      area && area > 0 ? calculateAmountForArea(rate, area, plotType, language) : '';
                    const costItem = trItems[productIndex];
                    const displayName = language === 'en' && p.productNameEN ? p.productNameEN : p.productName;
                    const displayIngredient =
                      language === 'en' && p.activeIngredientEN ? p.activeIngredientEN : p.activeIngredient;

                    return (
                      <tr
                        key={`${treatmentIndex}-${productIndex}`}
                        className={`${treatmentFillCls} ${treatmentHoverCls} transition-colors ${
                          productIndex === 0
                            ? treatmentTopBorderCls
                            : 'border-t border-emerald-900/10 dark:border-emerald-400/10'
                        }`}
                      >
                        {productIndex === 0 && (
                          <td
                            rowSpan={rowSpan}
                            className={`px-3 py-2 align-top font-semibold text-slate-800 dark:text-slate-100 text-xs whitespace-nowrap tabular-nums ${treatmentFillCls} ${treatmentAccentBorderCls}`}
                          >
                            {getCompactStageLabel(treatment.treatmentNumber)}
                          </td>
                        )}
                        {productIndex === 0 && (
                          <td
                            rowSpan={rowSpan}
                            className={`px-3 py-2 align-top text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums ${treatmentFillCls}`}
                          >
                            {showDateColumn ? (
                              <div className="flex flex-col">
                                <span className="font-semibold text-slate-900 dark:text-slate-100">{treatmentDateStr}</span>
                                {intervalText !== '—' && (
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{intervalText}</span>
                                )}
                              </div>
                            ) : (
                              <span className="font-medium text-slate-700 dark:text-slate-200">{intervalText}</span>
                            )}
                          </td>
                        )}
                        <td className="px-3 py-2 align-middle">
                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 text-[13.5px] leading-snug">
                              {displayName}
                            </span>
                            {displayIngredient && (
                              <span className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                                {displayIngredient}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 align-middle text-right whitespace-nowrap text-xs font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                          {localizedRate || '—'}
                        </td>
                        {area && area > 0 && (
                          <td className="px-3 py-2 align-middle text-right whitespace-nowrap text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            {calculatedAmount || '—'}
                          </td>
                        )}
                        {hasAnyPricedProduct && (
                          <td className="px-3 py-2 align-middle text-right whitespace-nowrap text-xs font-semibold text-emerald-800 dark:text-emerald-300 tabular-nums">
                            {costItem && costItem.cost !== null
                              ? formatMoney(costItem.cost, costItem.currency, language)
                              : <span className="text-slate-400 dark:text-slate-500 font-normal">—</span>}
                          </td>
                        )}
                      </tr>
                    );
                  });
                })}
              </tbody>
              {formattedTotalCost && (
                <tfoot className="bg-emerald-50/90 dark:bg-[#0e1526] border-t border-emerald-200/80 dark:border-slate-700/80">
                  <tr>
                    <td
                      colSpan={3 + (area && area > 0 ? 1 : 0) + 1}
                      className="px-3 py-2 text-right text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      {costReport.hasArea
                        ? `${language === 'uk' ? 'Разом за систему' : 'System total'} (${costReport.area} ${costReport.areaUnit})`
                        : `${language === 'uk' ? 'Разом на 1' : 'Total per 1'} ${plotType === 'field' ? (language === 'uk' ? 'га' : 'ha') : (language === 'uk' ? 'сот.' : 'are')}`}
                    </td>
                    <td className="px-3 py-2 text-right text-xs font-bold text-emerald-900 dark:text-emerald-300 whitespace-nowrap tabular-nums">
                      {formattedTotalCost}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      );
    }

  return (
    <>
      <div data-tour="builder-control-checks">
      <CollapsibleInfo
        className="mb-3"
        variant="banner"
        displayMode="accordion"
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
        displayMode="accordion"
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
        displayMode="accordion"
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
          displayMode="accordion"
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

      {/* EU Active Substance Registration Compliance Panel (data.europa.eu) */}
      <CollapsibleInfo
        className="mb-4"
        variant="banner"
        displayMode="accordion"
        tone={
          isEuLoading
            ? 'neutral'
            : euLoadError
              ? 'amber'
              : !euReport || (euReport.isEuCompliant && euReport.approvedWarningCount === 0)
                ? 'emerald'
                : euReport.notApprovedCount > 0
                  ? 'red'
                  : 'amber'
        }
        title={t('euReportTitle')}
        badge={
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded border tabular-nums ${
              isEuLoading
                ? 'bg-white text-slate-600 border-slate-200'
                : euLoadError
                  ? 'bg-white text-amber-800 border-amber-200'
                  : !euReport || (euReport.isEuCompliant && euReport.approvedWarningCount === 0)
                    ? 'bg-white text-emerald-800 border-emerald-200'
                    : euReport.notApprovedCount > 0
                      ? 'bg-white text-red-800 border-red-200'
                      : 'bg-white text-amber-800 border-amber-200'
            }`}
          >
            {isEuLoading
              ? '…'
              : euLoadError
                ? '!'
                : !euReport || euReport.flaggedResults.length === 0
                  ? 'EU OK'
                  : euReport.flaggedResults.length}
          </span>
        }
        actionSlot={
          onOpenEuRegistryDb ? (
            <button
              type="button"
              onClick={() => onOpenEuRegistryDb('')}
              className="text-xs font-bold px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              {t('menuEuRegistryDb')}
            </button>
          ) : undefined
        }
      >
        {isEuLoading ? (
          <p className="font-medium">{t('euReportLoading')}</p>
        ) : euLoadError ? (
          <p className="font-medium">{t('euReportLoadError')}</p>
        ) : euReport ? (
          <div className="space-y-2">
            <p className="font-medium">
              {euReport.flaggedResults.length === 0
                ? t('euReportAllApproved', { total: euReport.totalUniqueProducts })
                : t('euReportIssuesFound', {
                    count: euReport.flaggedResults.length,
                    total: euReport.totalUniqueProducts,
                  })}
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span className="font-semibold text-emerald-800">
                {language === 'uk' ? 'Схвалено' : 'Approved'}: {euReport.approvedCount}
              </span>
              {euReport.approvedWarningCount > 0 && (
                <span className="font-semibold text-amber-800">
                  {language === 'uk' ? 'Кандидат на заміну / строк' : 'CfS / Expiring'}:{' '}
                  {euReport.approvedWarningCount}
                </span>
              )}
              {euReport.pendingCount > 0 && (
                <span className="font-semibold text-sky-800">
                  {language === 'uk' ? 'На розгляді' : 'Pending'}: {euReport.pendingCount}
                </span>
              )}
              {euReport.notApprovedCount > 0 && (
                <span className="font-semibold text-red-700">
                  {language === 'uk' ? 'Не схвалено в ЄС' : 'Not approved in EU'}:{' '}
                  {euReport.notApprovedCount}
                </span>
              )}
              {euReport.notFoundCount > 0 && (
                <span className="font-semibold text-slate-600">
                  {language === 'uk' ? 'Відсутня в реєстрі ЄС' : 'Not listed'}:{' '}
                  {euReport.notFoundCount}
                </span>
              )}
            </div>
            {euReport.flaggedResults.length > 0 && (
              <ul className="space-y-1.5 text-xs list-disc list-inside">
                {euReport.flaggedResults.map((item) => {
                  const ingredientNotes = item.ingredients
                    .filter((ing) => ing.status !== 'approved')
                    .map((ing) => {
                      const sub = ing.matchedSubstance;
                      const label = sub ? sub.name : ing.rawToken;
                      if (ing.status === 'not_approved') {
                        return language === 'uk'
                          ? `${label} — не схвалено в ЄС`
                          : `${label} — not approved in EU`;
                      }
                      if (ing.status === 'pending') {
                        return language === 'uk'
                          ? `${label} — на розгляді`
                          : `${label} — pending`;
                      }
                      if (ing.status === 'approved_warning') {
                        const reasons: string[] = [];
                        if (sub?.cfs) {
                          reasons.push(language === 'uk' ? 'кандидат на заміну (CfS)' : 'Candidate for Substitution');
                        }
                        if (ing.isExpiringSoon && sub?.expiryDate) {
                          reasons.push(
                            language === 'uk'
                              ? `строк до ${sub.expiryDate}`
                              : `expires ${sub.expiryDate}`
                          );
                        }
                        return `${label} (${reasons.join(', ') || (language === 'uk' ? 'увага' : 'warning')})`;
                      }
                      return language === 'uk'
                        ? `${label} — немає в реєстрі ЄС`
                        : `${label} — not in EU registry`;
                    });
                  const firstSearchToken =
                    item.ingredients.find((ing) => ing.status !== 'approved')?.matchedSubstance?.name ||
                    item.ingredients[0]?.matchedSubstance?.name ||
                    item.activeIngredientEN ||
                    item.activeIngredient;

                  return (
                    <li key={item.productKey}>
                      <span className="font-semibold text-slate-900">{item.productName}:</span>{' '}
                      <span>{ingredientNotes.join('; ')}</span>
                      <button
                        type="button"
                        onClick={() => setEuInspectorResult(item)}
                        className="ml-2 px-2 py-0.5 rounded bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold text-[11px] whitespace-nowrap transition-colors"
                      >
                        {t('euInspectDetailsBtn')}
                      </button>
                      {onOpenEuRegistryDb && (
                        <button
                          type="button"
                          onClick={() => onOpenEuRegistryDb(firstSearchToken)}
                          className="ml-2 font-bold underline hover:opacity-80 whitespace-nowrap"
                        >
                          {t('euDbOpenInspector')} →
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

      {/* Pre-Harvest Interval (PHI) Compliance Banner */}
      <CollapsibleInfo
        variant="banner"
        displayMode="accordion"
        tone={
          phiReport.violations.length > 0
            ? 'red'
            : phiReport.warnings.length > 0
              ? 'amber'
              : 'emerald'
        }
        title={
          language === 'uk'
            ? phiReport.violations.length > 0
              ? `Строк очікування (PHI): порушення (${phiReport.violations.length})`
              : phiReport.warnings.length > 0
                ? `Строк очікування (PHI): близько до збору (${phiReport.warnings.length})`
                : 'Строк очікування до збору (PHI): у нормі'
            : phiReport.violations.length > 0
              ? `Pre-Harvest Interval (PHI): ${phiReport.violations.length} violation(s)`
              : phiReport.warnings.length > 0
                ? `Pre-Harvest Interval (PHI): ${phiReport.warnings.length} tight margin(s)`
                : 'Pre-Harvest Interval (PHI): compliant'
        }
        badge={
          <span className="text-xs font-bold tabular-nums opacity-80">
            {phiReport.harvestDateISO
              ? `${language === 'uk' ? 'Збір' : 'Harvest'}: ${new Date(`${phiReport.harvestDateISO}T00:00:00`).toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-US')}`
              : `${language === 'uk' ? 'Вегетація' : 'Season'}: ${phiReport.harvestDay} ${language === 'uk' ? 'дн.' : 'd'}`}
          </span>
        }
        summary={
          phiReport.violations.length > 0
            ? language === 'uk'
              ? 'Деякі обробки заплановані занадто близько до збору врожаю. Замініть препарат на варіант із коротшим PHI або перенесіть обробку.'
              : 'Some sprays are too close to harvest. Replace with shorter-PHI products or shift spray timing.'
            : phiReport.warnings.length > 0
              ? language === 'uk'
                ? 'Запас до збору врожаю становить 3 дні або менше.'
                : 'Safety margin to harvest is 3 days or less.'
              : language === 'uk'
                ? `Перевірено ${phiReport.checkedProductsCount} внесень. Всі препарати безпечно вписуються у строк очікування.`
                : `Checked ${phiReport.checkedProductsCount} applications. All products comply with PHI.`
        }
      >
        <div className="space-y-3 text-xs">
          {/* Interactive Harvest Date Control */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-white/80 border border-slate-200 rounded-lg px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-semibold text-slate-700 whitespace-nowrap">
                {language === 'uk' ? 'Орієнтовна дата збору:' : 'Estimated harvest date:'}
              </label>
              <input
                type="date"
                value={harvestDateOverride || phiReport.harvestDateISO || ''}
                onChange={(e) => setHarvestDateOverride(e.target.value)}
                className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-xs font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {harvestDateOverride && (
                <button
                  type="button"
                  onClick={() => setHarvestDateOverride('')}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline whitespace-nowrap"
                >
                  {language === 'uk' ? 'Скинути до вегетації' : 'Reset to season length'}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowPhiCatalogList((prev) => !prev)}
              className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold whitespace-nowrap transition-colors"
            >
              {showPhiCatalogList
                ? language === 'uk'
                  ? 'Сховати PHI препаратів'
                  : 'Hide product PHIs'
                : language === 'uk'
                  ? `Налаштувати PHI (${phiReport.allProductPhis.length})`
                  : `Edit product PHIs (${phiReport.allProductPhis.length})`}
            </button>
          </div>

          {phiReport.violations.length > 0 && (
            <ul className="space-y-1.5 list-disc pl-4 text-red-900">
              {phiReport.violations.map((v, idx) => (
                <li key={`phi-v-${idx}`} className="tabular-nums">
                  <span className="font-bold">
                    {language === 'uk' ? `Обробка №${v.treatmentNumber}` : `Spray #${v.treatmentNumber}`}
                  </span>{' '}
                  — <span className="font-semibold">{v.productName}</span>:{' '}
                  {language === 'uk'
                    ? `PHI ${v.phiDays} дн., а до збору залишилось ${v.daysUntilHarvest} дн. (перевищення на ${v.shortfallDays} дн.)`
                    : `PHI is ${v.phiDays}d, but only ${v.daysUntilHarvest}d left until harvest (${v.shortfallDays}d shortfall)`}
                </li>
              ))}
            </ul>
          )}

          {phiReport.warnings.length > 0 && (
            <ul className="space-y-1 list-disc pl-4 text-amber-900">
              {phiReport.warnings.map((w, idx) => (
                <li key={`phi-w-${idx}`} className="tabular-nums">
                  <span className="font-bold">
                    {language === 'uk' ? `Обробка №${w.treatmentNumber}` : `Spray #${w.treatmentNumber}`}
                  </span>{' '}
                  — <span className="font-semibold">{w.productName}</span>:{' '}
                  {language === 'uk'
                    ? `PHI ${w.phiDays} дн., до збору ${w.daysUntilHarvest} дн. (мінімальний запас)`
                    : `PHI ${w.phiDays}d, ${w.daysUntilHarvest}d to harvest (tight margin)`}
                </li>
              ))}
            </ul>
          )}

          {phiReport.unknownPhiProducts.length > 0 && (
            <div className="text-[11px] text-slate-600">
              {language === 'uk'
                ? `Немає довідкового PHI для: ${phiReport.unknownPhiProducts.join(', ')}. Ви можете вказати його вручну через «Налаштувати PHI».`
                : `No built-in PHI data for: ${phiReport.unknownPhiProducts.join(', ')}. You can set it manually via "Edit product PHIs".`}
            </div>
          )}

          {showPhiCatalogList && phiReport.allProductPhis.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <div className="text-[11px] font-semibold text-slate-500 mb-2">
                {language === 'uk'
                  ? 'Натисніть на препарат, щоб уточнити строк очікування (днів) згідно з етикеткою:'
                  : 'Click a product to override its pre-harvest interval (days) per label:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {phiReport.allProductPhis.map((entry) => {
                  const isEditing = editingPhiProduct === entry.productName;
                  if (isEditing) {
                    return (
                      <div
                        key={entry.productName}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-emerald-400 bg-emerald-50"
                      >
                        <span className="font-semibold text-slate-900">{entry.productName}:</span>
                        <input
                          type="number"
                          min="0"
                          max="120"
                          value={editingPhiInput}
                          onChange={(e) => setEditingPhiInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleSaveCustomPhi(entry.productName);
                            } else if (e.key === 'Escape') {
                              setEditingPhiProduct(null);
                            }
                          }}
                          className="w-12 px-1 py-0.5 text-xs border border-emerald-300 rounded bg-white tabular-nums focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveCustomPhi(entry.productName)}
                          className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-bold text-[11px]"
                        >
                          OK
                        </button>
                      </div>
                    );
                  }
                  return (
                    <button
                      key={entry.productName}
                      type="button"
                      onClick={() => {
                        setEditingPhiProduct(entry.productName);
                        setEditingPhiInput(entry.phiDays !== null ? String(entry.phiDays) : '');
                      }}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors tabular-nums ${
                        entry.source === 'custom'
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                          : entry.phiDays === null
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-semibold">{entry.productName}</span>
                      <span className="text-slate-500">
                        {entry.phiDays !== null
                          ? `${entry.phiDays} ${language === 'uk' ? 'дн.' : 'd'}`
                          : '—'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </CollapsibleInfo>
      </div>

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
            displayMode="accordion"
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

      <div
        data-tour="builder-plan-table"
        className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"
      >
          <table className="min-w-full bg-white text-sm border-collapse">
              <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                      <th className="px-3 py-2.5 text-center font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-24 sm:w-28 align-top border-r border-slate-200/70">
                        №
                      </th>
                      {showDateColumn && (
                        <th className="px-3 py-2.5 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-36 align-top border-r border-slate-200/70">
                          <div>{t('applicationDate')}</div>
                          <div className="mt-1.5">{renderIntervalHeaderControls()}</div>
                          {growingPeriod && foliarTreatments.length > 0 && (
                            <div className="mt-1 text-[10px] font-medium text-slate-400 normal-case tabular-nums">
                              {foliarTreatments.length} обр. / {growingPeriod} дн.
                            </div>
                          )}
                        </th>
                      )}
                      <th className="px-4 py-2.5 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px] min-w-[340px] lg:min-w-[390px] align-top">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>{t('products')}</span>
                          {!readOnly && !showDateColumn && onUpdateAllTreatmentIntervals && foliarTreatments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-semibold text-slate-500 normal-case">
                                {language === 'uk' ? 'Інтервал:' : 'Interval:'}
                              </span>
                              {renderIntervalHeaderControls()}
                              {growingPeriod && (
                                <span className="text-[10px] font-medium text-slate-400 normal-case tabular-nums">
                                  ({foliarTreatments.length} {language === 'uk' ? `обр. / ${growingPeriod} дн.` : `sprays / ${growingPeriod} d`})
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </th>
                      {area && (
                        <th className="px-3 py-2.5 text-right font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-24 whitespace-nowrap align-top border-l border-slate-200/70">
                          {t('amountPerArea')}
                        </th>
                      )}
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-36 whitespace-nowrap align-top border-l border-slate-200/70">
                        {t('freeStockColHeader')}
                      </th>
                      <th className="px-3 py-2.5 text-right font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-32 whitespace-nowrap align-top border-l border-slate-200/70">
                        {t('systemCostColHeader')}
                      </th>
                      <th className="px-3.5 py-2.5 text-left font-semibold text-slate-500 uppercase tracking-wider text-[11px] w-56 xl:w-64 align-top border-l border-slate-200/70">
                        {t('harmfulObjects')}
                      </th>
                  </tr>
              </thead>
              {plan.map((treatment, treatmentIndex) => {
                  if (!treatment) return null;
                  const uncoveredTargets = treatment.uncoveredTargets || [];
                  const products = treatment.products || [];
                  const coveredTargets = Object.keys(targetNameMap).filter(t => !uncoveredTargets.includes(t));
                  const treatmentDateStr = showDateColumn ? calculateCumulativeDate(sowingDate || new Date().toISOString(), treatmentIndex) : '';

                  const isSeedlingRow = isSeedlingTreatmentStage(cropType, treatment.treatmentNumber);
                  const seedlingOffset = isSeedlingRow ? getSeedlingOffsetDays(treatment, cropType) : 0;

                  let treatmentLabel: React.ReactNode = (
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 text-slate-800 font-bold text-xs tabular-nums border border-slate-200/80">
                      {treatment.treatmentNumber}
                    </span>
                  );
                  if (treatment.treatmentNumber === -1) {
                      if (cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Corn) {
                          treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageSoilApplication')}</span>;
                      } else if (cropType === CropType.Potato) {
                          treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageTuberTreatment')}</span>;
                      } else {
                          treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageSeedling')}</span>;
                      }
                  } else if (treatment.treatmentNumber === 0) {
                      treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageFertigation')}</span>;
                  } else if (treatment.treatmentNumber === -2) {
                      treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageSoilHerbicide')}</span>;
                  } else if (treatment.treatmentNumber === -3) {
                      treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300/80 text-[10px] font-bold uppercase tracking-wide">{t('stagePostEmergenceHerbicide')}</span>;
                  } else if (treatment.treatmentNumber === -4) {
                      treatmentLabel = <span className="inline-block px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200/80 text-[10px] font-bold uppercase tracking-wide">{t('stageSoilInsecticide')}</span>;
                  }

                  const trCost = costReport.treatmentCosts[treatmentIndex];
                  const trItems = trCost?.items || [];
                  const hasCostSubtotal = Boolean(trCost && trCost.pricedCount > 0 && !costReport.mixedCurrencies);
                  const canAddProduct = !readOnly && products.length < 4;
                  const hasFooterRow = products.length > 0 && (canAddProduct || hasCostSubtotal);
                  const totalRows = products.length === 0 ? 1 : products.length + (hasFooterRow ? 1 : 0);
                  const isEvenEditTreatment = treatmentIndex % 2 === 0;
                  const editTreatmentFillCls = isEvenEditTreatment
                    ? 'bg-[#f2fbf6] dark:bg-[#0d1d1c]'
                    : 'bg-[#dcf3e6] dark:bg-[#122a27]';
                  const editTreatmentHoverCls = isEvenEditTreatment
                    ? 'hover:bg-[#e7f8ef] dark:hover:bg-[#112624]'
                    : 'hover:bg-[#d0edd9] dark:hover:bg-[#173531]';
                  const editTreatmentAccentBorderCls = isEvenEditTreatment
                    ? 'border-l-[3px] border-l-emerald-400/90 dark:border-l-emerald-500/75'
                    : 'border-l-[3px] border-l-emerald-600/85 dark:border-l-emerald-400/85';

                  const stageCell = (
                    <td rowSpan={totalRows} className={`px-3 py-3.5 align-top font-bold text-slate-800 dark:text-slate-100 border-r border-emerald-200/60 dark:border-emerald-800/40 ${editTreatmentFillCls} ${editTreatmentAccentBorderCls}`}>
                      <div className="flex flex-col items-center gap-1.5 text-center">
                        <span>{treatmentLabel}</span>
                        {isSeedlingRow && !showDateColumn && (
                          <span className="text-[11px] font-medium text-emerald-700 normal-case tabular-nums">
                            {t('seedlingDaysBeforePlanting', { days: seedlingOffset })}
                          </span>
                        )}
                        {products.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setTankMixContext({
                                title:
                                  treatment.treatmentNumber > 0
                                    ? language === 'uk'
                                      ? `Обробка №${treatment.treatmentNumber}`
                                      : `Spray #${treatment.treatmentNumber}`
                                    : language === 'uk'
                                      ? 'Заправка бака'
                                      : 'Tank Mix',
                                subtitle: treatmentDateStr || undefined,
                                products,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-teal-200 bg-teal-50/70 hover:bg-teal-100 text-teal-800 text-[11px] font-semibold whitespace-nowrap transition-colors"
                            title={
                              language === 'uk'
                                ? 'Калькулятор заправки бака та порядок змішування'
                                : 'Sprayer tank-mix calculator & mixing order'
                            }
                          >
                            <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                            </svg>
                            <span>{language === 'uk' ? 'Бак' : 'Tank'}</span>
                          </button>
                        )}
                        {!readOnly && (
                          <button
                            onClick={() => onDeleteTreatment(treatmentIndex)}
                            className="mt-0.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded p-1 transition-colors"
                            title={t('deleteTreatment')}
                          >
                            <TrashIcon className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  );

                  const dateCell = showDateColumn ? (
                    <td rowSpan={totalRows} className={`px-3 py-3.5 align-top text-slate-800 dark:text-slate-100 font-medium whitespace-nowrap border-r border-emerald-200/60 dark:border-emerald-800/40 ${editTreatmentFillCls}`}>
                      <div className="flex flex-col">
                        <span className="text-[13px] font-bold text-slate-900 tabular-nums">{treatmentDateStr}</span>
                        {treatmentIndex >= 0 && (treatment.treatmentNumber > -1 || isSeedlingRow) && (
                          <div className="mt-1.5">
                            {readOnly ? (
                              <span className="text-[11px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded inline-block tabular-nums">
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
                                  className="w-14 border border-sky-300 rounded px-1.5 py-0.5 text-xs focus:ring-1 focus:ring-sky-500 outline-none tabular-nums"
                                  autoFocus
                                />
                                <span className="text-[10px] text-slate-400">дн.</span>
                              </div>
                            ) : (
                              <button
                                onClick={() => startEditingInterval(treatmentIndex, isSeedlingRow ? seedlingOffset : (treatment.interval || 0))}
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded transition-colors inline-flex items-center gap-1 tabular-nums ${
                                  isSeedlingRow
                                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/70'
                                    : 'bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200/70'
                                }`}
                                title={isSeedlingRow ? (language === 'uk' ? 'Змінити строк до висадки (дн.)' : 'Edit days before planting') : 'Змінити інтервал'}
                              >
                                {isSeedlingRow
                                  ? t('seedlingDaysBeforePlanting', { days: seedlingOffset })
                                  : `+${treatment.interval || 0} дн.`}
                                <PencilIcon className="w-2.5 h-2.5 opacity-70" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  ) : null;

                  const targetsCell = (
                    <td rowSpan={totalRows} className={`px-3.5 py-3.5 align-top border-l border-emerald-200/60 dark:border-emerald-800/40 ${editTreatmentFillCls}`}>
                      {coveredTargets.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {coveredTargets.map(target => (
                            <span
                              key={target}
                              className="px-1.5 py-0.5 bg-emerald-50/90 text-emerald-800 text-[11px] font-medium rounded border border-emerald-200/70 leading-tight"
                            >
                              {targetNameMap[target]}
                            </span>
                          ))}
                        </div>
                      )}
                      {uncoveredTargets.length > 0 && (
                        <div className={coveredTargets.length > 0 ? 'mt-2 pt-1.5 border-t border-slate-100' : ''}>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-600/80 mb-1">
                            {language === 'uk' ? 'Не перекрито' : 'Uncovered'}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {uncoveredTargets.map(target => (
                              <span
                                key={target}
                                className="px-1.5 py-0.5 bg-rose-50/80 text-rose-700 text-[11px] font-medium rounded border border-rose-200/80 leading-tight"
                                title={language === 'uk' ? 'Не знайдено ефективного препарату' : 'No effective product covered'}
                              >
                                {targetNameMap[target] || target}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {resistanceReport.issuesByTreatment[treatmentIndex]?.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {resistanceReport.issuesByTreatment[treatmentIndex].map((issue, iIdx) => (
                            <div
                              key={iIdx}
                              className={`text-[11px] px-2 py-1 rounded border font-medium leading-snug ${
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
                              className={`text-[11px] px-2 py-1 rounded border font-medium leading-snug ${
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
                  );

                  return (
                    <tbody
                      key={treatmentIndex}
                      className={`${editTreatmentFillCls} ${treatmentIndex > 0 ? 'border-t-2 border-emerald-200/90 dark:border-emerald-800/60' : ''}`}
                    >
                      {products.length === 0 ? (
                        <tr className={`${editTreatmentFillCls} ${editTreatmentHoverCls} ${treatmentIndex > 0 ? 'border-t-2 border-emerald-200/90 dark:border-emerald-800/60' : ''}`}>
                          {stageCell}
                          {dateCell}
                          <td colSpan={area ? 4 : 3} className="px-4 py-4 align-middle text-slate-400 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span>{language === 'uk' ? 'Немає препаратів у цій обробці' : 'No products in this treatment'}</span>
                              {!readOnly && (
                                <button
                                  type="button"
                                  onClick={() => onOpenReplacementModal(treatmentIndex, null)}
                                  className="px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 bg-white hover:bg-emerald-50 rounded-md border border-dashed border-emerald-300 hover:border-emerald-500 transition-colors"
                                >
                                  {t('addPreparation')}
                                </button>
                              )}
                            </div>
                          </td>
                          {targetsCell}
                        </tr>
                      ) : (
                        <>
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
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors ${badgeCls}`}
                                  title={badgeTooltip}
                                >
                                  {badgeLabel}
                                </button>
                              ) : (
                                <span
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${badgeCls}`}
                                  title={badgeTooltip}
                                >
                                  {badgeLabel}
                                </span>
                              );
                            }

                            const euCheck: ProductEuRegistrationResult | undefined =
                              euReport?.resultsByProductKey[
                                p.productName.trim().toLowerCase()
                              ];

                            let euBadgeNode: React.ReactNode = null;
                            if (euCheck) {
                              let euLabel = '';
                              let euCls = '';
                              if (euCheck.overallStatus === 'approved') {
                                euLabel = language === 'uk' ? 'ЄС ✓' : 'EU ✓';
                                euCls = 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100';
                              } else if (euCheck.overallStatus === 'approved_warning') {
                                euLabel = t('euBadgeWarning');
                                euCls = 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100';
                              } else if (euCheck.overallStatus === 'pending') {
                                euLabel = t('euBadgePending');
                                euCls = 'bg-sky-50 text-sky-800 border-sky-300 hover:bg-sky-100';
                              } else if (euCheck.overallStatus === 'not_approved') {
                                euLabel = t('euBadgeNotApproved');
                                euCls = 'bg-rose-50 text-rose-800 border-rose-300 hover:bg-rose-100';
                              } else {
                                euLabel = t('euBadgeNotFound');
                                euCls = 'bg-slate-100 text-slate-600 border-slate-300 hover:bg-slate-200';
                              }

                              const euTooltip = euCheck.ingredients
                                .map((ing) => {
                                  const nm = ing.matchedSubstance?.name || ing.rawToken;
                                  const st = ing.matchedSubstance?.status || (language === 'uk' ? 'відсутня' : 'not listed');
                                  const exp = ing.matchedSubstance?.expiryDate ? `, до ${ing.matchedSubstance.expiryDate}` : '';
                                  return `${nm}: ${st}${exp}`;
                                })
                                .join(' | ');

                              euBadgeNode = (
                                <button
                                  type="button"
                                  onClick={() => setEuInspectorResult(euCheck)}
                                  className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${euCls}`}
                                  title={`${t('euReportTitle')} — ${euTooltip}`}
                                >
                                  {euLabel}
                                </button>
                              );
                            }

                            const calculatedAmount = area
                              ? calculateAmountForArea(rate || '', area, plotType, language)
                              : '';

                            const stockKey = normalizeProductNameKey(p.productName);
                            const stockRec = freeStockMap?.get(stockKey);
                            const appNeed = planStockConsumption.appNeedByCell.get(`${treatmentIndex}-${productIndex}`);
                            const planTotal = planStockConsumption.totalByKey.get(stockKey);

                            let stockCellNode: React.ReactNode;
                            let stockTooltip: string | undefined;

                            if (
                              !stockRec ||
                              (stockRec.warehouseMassG <= 0.0001 && stockRec.warehouseVolumeMl <= 0.0001)
                            ) {
                              stockCellNode = (
                                <div className="flex flex-col items-end">
                                  <span className="font-semibold text-slate-400">0</span>
                                  {onOpenStockDb ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenStockDb([p.productName])}
                                      className="text-[11px] font-medium text-slate-500 hover:text-teal-700 underline whitespace-normal text-right leading-tight"
                                    >
                                      {t('stockNoneInWarehouse')}
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400 whitespace-normal text-right leading-tight">
                                      {t('stockNoneInWarehouse')}
                                    </span>
                                  )}
                                </div>
                              );
                            } else {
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
                                stockTooltip = warehouseLabel;
                                stockCellNode = (
                                  <div className="flex flex-col items-end">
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
                                  </div>
                                );
                              } else {
                                const hasFree =
                                  stockRec.freeMassG > 0.0001 || stockRec.freeVolumeMl > 0.0001;

                                if (!hasFree) {
                                  stockTooltip = t('stockWarehouseAndAllocated', {
                                    warehouse: warehouseLabel,
                                    allocated: allocatedLabel || '0',
                                  });
                                  stockCellNode = (
                                    <div className="flex flex-col items-end">
                                      <span className="font-bold text-amber-700">0</span>
                                      <span className="text-[11px] text-slate-500 whitespace-normal text-right leading-tight">
                                        {stockTooltip}
                                      </span>
                                    </div>
                                  );
                                } else {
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
                                      <span className="text-[11px] text-teal-700 whitespace-normal text-right leading-tight">
                                        {t('stockAvailableOnWarehouse')}
                                      </span>
                                    );
                                  }

                                  stockTooltip = tooltipParts.join(' • ');
                                  stockCellNode = (
                                    <div className="flex flex-col items-end">
                                      <span className={`font-bold ${primaryColorClass}`}>
                                        {freeLabel}
                                      </span>
                                      {subLine}
                                    </div>
                                  );
                                }
                              }
                            }

                            const costItem = trItems[productIndex];

                            return (
                              <tr
                                key={`${p.productName}-${productIndex}`}
                                className={`group/row ${editTreatmentFillCls} ${editTreatmentHoverCls} transition-colors ${
                                  productIndex > 0
                                    ? 'border-t border-emerald-900/10 dark:border-emerald-400/10'
                                    : treatmentIndex > 0
                                      ? 'border-t-2 border-emerald-200/90 dark:border-emerald-800/60'
                                      : ''
                                }`}
                              >
                                {productIndex === 0 && stageCell}
                                {productIndex === 0 && dateCell}

                                {/* Product cell */}
                                <td className="px-4 py-3 align-middle">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                        <span className="font-bold text-slate-900 text-[15px] leading-snug">
                                          {displayName}
                                        </span>
                                        {manufacturer && (
                                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                            {manufacturer}
                                          </span>
                                        )}
                                      </div>

                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 leading-snug">
                                        {isUkrainian && subHeading && (
                                          <span>{subHeading}</span>
                                        )}
                                        {isUkrainian && subHeading && (
                                          <span className="text-slate-300" aria-hidden="true">·</span>
                                        )}
                                        {readOnly ? (
                                          <span className="font-semibold text-slate-800 tabular-nums">
                                            {localizedRate || t('manualReference')}
                                          </span>
                                        ) : isEditing ? (
                                          <input
                                            type="text"
                                            value={editValue}
                                            onChange={(e) => setEditValue(e.target.value)}
                                            onBlur={() => saveRate(treatmentIndex, productIndex)}
                                            onKeyDown={(e) => handleRateKeyDown(e, treatmentIndex, productIndex)}
                                            className="font-semibold text-slate-800 bg-white border border-emerald-400 px-1.5 py-0.5 rounded text-xs w-24 focus:outline-none focus:ring-1 focus:ring-emerald-500 tabular-nums"
                                            autoFocus
                                          />
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => startEditingRate(treatmentIndex, productIndex, rate || '')}
                                            className="font-semibold text-slate-800 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200/70 hover:border-emerald-300 px-1.5 py-0.5 rounded inline-flex items-center gap-1 transition-colors tabular-nums"
                                            title={language === 'uk' ? 'Натисніть, щоб змінити норму' : 'Click to edit rate'}
                                          >
                                            <span>{localizedRate || t('manualReference')}</span>
                                            <PencilIcon className="w-2.5 h-2.5 text-slate-400" />
                                          </button>
                                        )}
                                      </div>

                                      {(resistance.displayBadge ||
                                        formulation ||
                                        registryBadgeNode ||
                                        euBadgeNode ||
                                        isRotationExceeded ||
                                        (p.type === 'insecticide' && p.preCare) ||
                                        isPreCare) && (
                                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                          {resistance.displayBadge && resistance.system && (
                                            <ResistanceClassBadge
                                              system={resistance.system}
                                              codes={resistance.codes}
                                              label={resistance.displayBadge}
                                            />
                                          )}
                                          {formulation && (
                                            <span
                                              className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-slate-100 text-slate-600"
                                              title={formulationFull || t('compatDirectionFormulation')}
                                            >
                                              {formulation}
                                            </span>
                                          )}
                                          {registryBadgeNode}
                                          {euBadgeNode}
                                          {p.type === 'insecticide' && p.preCare && (
                                            <span
                                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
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
                                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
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
                                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
                                                title={t('preCareTooltip')}
                                              >
                                                <LeafIcon className="h-3 w-3" />
                                                {t('preCarePirinexFertigationBadge')}
                                              </span>
                                            )}
                                          {isRotationExceeded && (
                                            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-red-50 text-red-700 border border-red-200">
                                              {t('rotationProductExceededBadge', {
                                                count: rotationCount,
                                                max: rotationMax,
                                              })}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>

                                    <div className="flex items-center justify-end gap-1 shrink-0 pt-0.5">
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
                                            className="px-2 py-1 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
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
                                          className="px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-800 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1"
                                          title={t('findAnalogBtn')}
                                        >
                                          <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                                          </svg>
                                          <span>{t('findAnalogBtn')}</span>
                                        </button>
                                      )}
                                      {!readOnly && (
                                        <div className="flex items-center opacity-100 lg:opacity-0 lg:group-hover/row:opacity-100 focus-within:opacity-100 transition-opacity duration-150">
                                          <button
                                            onClick={() => onOpenReplacementModal(treatmentIndex, productIndex)}
                                            className="p-1.5 rounded-md hover:bg-emerald-50 text-slate-400 hover:text-emerald-700 transition-colors"
                                            aria-label={`${t('replacePreparation')} ${displayName}`}
                                          >
                                            <PencilIcon className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => onDeleteProduct(treatmentIndex, productIndex)}
                                            className="p-1.5 rounded-md hover:bg-red-50 text-slate-400 hover:text-red-600 transition-colors"
                                            aria-label={`${t('delete')} ${displayName}`}
                                          >
                                            <TrashIcon className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* Amount cell */}
                                {area && (
                                  <td className="px-3 py-3 align-middle whitespace-nowrap text-right font-bold text-slate-900 text-[13.5px] border-l border-slate-100 tabular-nums">
                                    {calculatedAmount}
                                  </td>
                                )}

                                {/* Stock cell */}
                                <td
                                  className="px-3 py-3 align-middle whitespace-nowrap text-right text-[13.5px] border-l border-slate-100 tabular-nums"
                                  title={stockTooltip}
                                >
                                  {stockCellNode}
                                </td>

                                {/* Cost cell */}
                                <td className="px-3 py-3 align-middle whitespace-nowrap text-right text-[13.5px] border-l border-slate-100 tabular-nums">
                                  <div className="flex flex-col items-end">
                                    {costItem && costItem.cost !== null ? (
                                      <>
                                        <span className="font-bold text-emerald-800">
                                          {formatMoney(costItem.cost, costItem.currency, language)}
                                        </span>
                                        {costReport.hasArea && costItem.costPerUnitArea !== null && (
                                          <span className="text-[11px] text-slate-500 mt-0.5">
                                            {formatMoney(costItem.costPerUnitArea, costItem.currency, language)}/{plotType === 'field' ? 'га' : 'сот.'}
                                          </span>
                                        )}
                                      </>
                                    ) : costItem?.reason === 'non_area_rate' ? (
                                      <span className="text-[11px] text-slate-400">
                                        {language === 'uk' ? 'На тонну' : 'Per ton'}
                                      </span>
                                    ) : costItem?.reason === 'unit_mismatch' ? (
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
                                  </div>
                                </td>

                                {productIndex === 0 && targetsCell}
                              </tr>
                            );
                          })}

                          {hasFooterRow && (
                            <tr className={`border-t border-emerald-900/10 dark:border-emerald-400/10 ${editTreatmentFillCls}`}>
                              <td colSpan={area ? 3 : 2} className="px-4 py-2 align-middle">
                                {canAddProduct && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenReplacementModal(treatmentIndex, null)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 bg-white hover:bg-emerald-50 rounded-md border border-dashed border-emerald-300 hover:border-emerald-500 transition-colors"
                                  >
                                    {t('addPreparation')}
                                  </button>
                                )}
                              </td>
                              <td className="px-3 py-2 align-middle text-right border-l border-slate-100 tabular-nums">
                                {hasCostSubtotal && (
                                  <div className="flex flex-col items-end">
                                    <span className="text-[10px] font-medium text-slate-500">
                                      {t('systemCostPerTreatment')}:
                                    </span>
                                    <span className="text-xs font-bold text-emerald-900 whitespace-nowrap">
                                      {formatMoney(trCost.totalCost, costReport.primaryCurrency, language)}
                                    </span>
                                  </div>
                                )}
                              </td>
                            </tr>
                          )}
                        </>
                      )}
                    </tbody>
                  );
              })}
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

      <EuSubstanceInspectorModal
        isOpen={Boolean(euInspectorResult)}
        result={euInspectorResult}
        onClose={() => setEuInspectorResult(null)}
        onOpenInEuDb={
          onOpenEuRegistryDb
            ? (query) => {
                setEuInspectorResult(null);
                onOpenEuRegistryDb(query);
              }
            : undefined
        }
      />

      <TankMixCalculatorModal
        isOpen={Boolean(tankMixContext)}
        onClose={() => setTankMixContext(null)}
        title={tankMixContext?.title || ''}
        subtitle={tankMixContext?.subtitle}
        products={tankMixContext?.products || []}
        area={area && area > 0 ? area : 1}
        plotType={plotType}
        compatibilityDb={compatibilityDb || { version: 1, rules: [], formulations: {}, maxApplications: {} }}
      />
    </>
  );
};

export default IntegratedSystemTable;
