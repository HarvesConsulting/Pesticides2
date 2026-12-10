import React, { useEffect, useMemo, useState } from 'react';
import {
  CropData,
  CropType,
  InterimStockDeduction,
  OperationalPlan,
  OperationalTreatment,
  PlotType,
  PricePackUnit,
  Product,
  ProductStockEntry,
  TankMixCompatibilityDatabase,
  UnifiedCatalogProduct,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { getProductResistanceSummary } from '../services/resistanceService';
import { getProductFormulation } from '../services/compatibilityService';
import { verifyOperationalPlan } from '../services/weeklyScheduleService';
import {
  evaluateOperationalCandidate,
  OperationalRuleViolation,
} from '../services/operationalRulesService';
import { isExecutionModifiedFromOperational } from '../services/operationalPlanDbService';
import { getNumericAmountForArea } from '../services/calculationService';
import {
  fromBaseDimensionAmount,
  rawUnitToPackUnit,
} from '../services/interimProcurementService';
import {
  findProductStockEntry,
  toBaseDimensionAmount,
} from '../services/systemsAnalyticsService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { LeafIcon } from './icons';

export interface ExecutionStockSyncPayload {
  prevDeductions: InterimStockDeduction[];
  nextDeductions: InterimStockDeduction[];
}

interface OperationalExecutionModalProps {
  isOpen: boolean;
  operationalPlan: OperationalPlan | null;
  treatmentIndex: number | null;
  scheduledDateISO: string;
  effectiveCropData: Record<CropType, CropData>;
  unifiedCatalogProducts: UnifiedCatalogProduct[];
  compatibilityDb: TankMixCompatibilityDatabase;
  productStock?: ProductStockEntry[];
  onClose: () => void;
  onSave: (
    updatedPlan: OperationalPlan,
    stockSync?: ExecutionStockSyncPayload
  ) => Promise<void> | void;
  onResetExecution?: () => Promise<void> | void;
}

function unifiedToProduct(u: UnifiedCatalogProduct): Product {
  if (u.productType === 'fungicide') {
    return {
      type: 'fungicide',
      productName: u.productName,
      manufacturer: u.manufacturer || undefined,
      formulation: u.formulation || undefined,
      activeIngredient: u.activeIngredient,
      activeIngredientEN: u.activeIngredientEN,
      fracCode: u.resistanceCode,
      category: u.category || 2,
      applicationType: u.applicationType || 'foliar',
      rateHome: u.rateHome || '',
      rateField: u.rateField || '',
      controls: {
        bacteriosis: Boolean(u.controls?.bacteriosis),
        phytophthora: Boolean(u.controls?.phytophthora),
        rots: Boolean(u.controls?.rots),
        rootRots: Boolean(u.controls?.rootRots),
      },
    };
  }
  if (u.productType === 'insecticide') {
    return {
      type: 'insecticide',
      productName: u.productName,
      manufacturer: u.manufacturer || undefined,
      formulation: u.formulation || undefined,
      activeIngredient: u.activeIngredient,
      activeIngredientEN: u.activeIngredientEN,
      iracCode: u.resistanceCode,
      applicationType: u.applicationType || 'foliar',
      systemicType: u.systemicType || 'системно-контактний',
      preCare: u.preCare,
      rateHome: u.rateHome || '',
      rateField: u.rateField || '',
      controls: {
        aphids: Boolean(u.controls?.aphids),
        thrips: Boolean(u.controls?.thrips),
        whiteflies: Boolean(u.controls?.whiteflies),
        mites: Boolean(u.controls?.mites),
        lepidoptera: Boolean(u.controls?.lepidoptera),
        coleoptera: Boolean(u.controls?.coleoptera),
      },
    };
  }
  const rateText = u.applicationInfo || u.rateField || u.rateHome || '';
  return {
    type: 'herbicide',
    productName: u.productName,
    manufacturer: u.manufacturer || undefined,
    formulation: u.formulation || undefined,
    activeIngredient: u.activeIngredient,
    activeIngredientEN: u.activeIngredientEN,
    applicationTime: u.applicationTime || 'до/після',
    registrationUA: '+',
    description: u.description || u.activeIngredient,
    applicationInfo: rateText,
    rateHome: u.rateHome || rateText,
    rateField: u.rateField || rateText,
    spectrum: u.spectrum || { sensitive: [], moderatelySensitive: [], resistant: [] },
    controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false },
  };
}

const RULE_CATEGORY_LABEL_KEY: Record<OperationalRuleViolation['category'], string> = {
  compatibility: 'opRuleCatCompatibility',
  resistance: 'opRuleCatResistance',
  rotation: 'opRuleCatRotation',
  precare: 'opRuleCatPreCare',
  adama: 'opRuleCatAdama',
  stage: 'opRuleCatStage',
  composition: 'opRuleCatComposition',
};

const OperationalExecutionModal: React.FC<OperationalExecutionModalProps> = ({
  isOpen,
  operationalPlan,
  treatmentIndex,
  scheduledDateISO,
  effectiveCropData,
  unifiedCatalogProducts,
  compatibilityDb,
  productStock = [],
  onClose,
  onSave,
  onResetExecution,
}) => {
  const { t, language } = useTranslation();

  const [actualDate, setActualDate] = useState<string>('');
  const [actualArea, setActualArea] = useState<string>('');
  const [actualProducts, setActualProducts] = useState<Product[]>([]);
  const [executionNote, setExecutionNote] = useState<string>('');
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'fungicide' | 'insecticide' | 'herbicide'>('all');
  const [showAllCatalog, setShowAllCatalog] = useState<boolean>(false);
  const [acknowledgeRuleViolation, setAcknowledgeRuleViolation] = useState<boolean>(false);
  const [shouldDeductStock, setShouldDeductStock] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !operationalPlan || treatmentIndex === null) return;
    const tr = operationalPlan.plan[treatmentIndex];
    if (!tr) return;

    setSaveError(null);
    setCatalogSearch('');
    setTypeFilter('all');
    setShowAllCatalog(false);
    setAcknowledgeRuleViolation(false);
    setActualDate(tr.actualDate || scheduledDateISO);
    setActualArea(String(tr.actualArea ?? operationalPlan.area));
    const seedProducts =
      tr.actualProducts && tr.actualProducts.length > 0 ? tr.actualProducts : tr.products || [];
    setActualProducts(JSON.parse(JSON.stringify(seedProducts)));
    setExecutionNote(tr.executionNote || '');
    const alreadyExecuted = tr.status === 'executed' || tr.status === 'executed_modified';
    const hadPrevDeductions = Boolean(tr.stockDeductions && tr.stockDeductions.length > 0);
    setShouldDeductStock(!alreadyExecuted || hadPrevDeductions);
  }, [isOpen, operationalPlan, treatmentIndex, scheduledDateISO]);

  // Reset override checkbox if actual products or date change
  useEffect(() => {
    setAcknowledgeRuleViolation(false);
  }, [actualProducts, actualDate]);

  const cropSpecificProducts = useMemo((): Product[] => {
    if (!operationalPlan) return [];
    const crop = effectiveCropData[operationalPlan.cropType];
    if (!crop) return [];

    const items: Product[] = [
      ...crop.fungicides.map((f) => ({ ...f, type: 'fungicide' as const })),
      ...crop.insecticides.map((i) => ({ ...i, type: 'insecticide' as const })),
      ...crop.herbicides.map((h) => ({
        ...h,
        type: 'herbicide' as const,
        rateHome: h.applicationInfo,
        rateField: h.applicationInfo,
        controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false },
      })),
    ];
    const seen = new Set<string>();
    return items.filter((p) => {
      const k = p.productName.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [operationalPlan, effectiveCropData]);

  const currentTreatmentNumber =
    operationalPlan && treatmentIndex !== null
      ? operationalPlan.plan[treatmentIndex]?.treatmentNumber ?? 1
      : 1;

  const evaluatedCandidates = useMemo(() => {
    if (!operationalPlan || treatmentIndex === null) return [];
    const baseList = showAllCatalog
      ? unifiedCatalogProducts.map(unifiedToProduct)
      : cropSpecificProducts;
    const q = catalogSearch.trim().toLowerCase();
    const existingKeys = new Set(actualProducts.map((p) => p.productName.trim().toLowerCase()));

    return baseList
      .filter((p) => {
        if (existingKeys.has(p.productName.trim().toLowerCase())) return false;
        if (typeFilter !== 'all' && p.type !== typeFilter) return false;
        if (!q) return true;
        const res = getProductResistanceSummary(p);
        const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
        return (
          p.productName.toLowerCase().includes(q) ||
          (p.activeIngredient || '').toLowerCase().includes(q) ||
          (p.activeIngredientEN || '').toLowerCase().includes(q) ||
          res.displayBadge.toLowerCase().includes(q) ||
          form.toLowerCase().includes(q)
        );
      })
      .map((prod) => ({
        product: prod,
        evalRes: evaluateOperationalCandidate({
          candidate: prod,
          operationalPlan,
          mode: 'execution',
          treatmentIndex,
          treatmentNumber: currentTreatmentNumber,
          effectiveDateISO: actualDate || scheduledDateISO,
          currentMix: actualProducts,
          compatibilityDb,
          effectiveCropData,
        }),
      }))
      .slice(0, 60);
  }, [
    operationalPlan,
    treatmentIndex,
    showAllCatalog,
    unifiedCatalogProducts,
    cropSpecificProducts,
    catalogSearch,
    typeFilter,
    actualProducts,
    currentTreatmentNumber,
    actualDate,
    scheduledDateISO,
    compatibilityDb,
    effectiveCropData,
  ]);

  const previewChecks = useMemo(() => {
    if (!operationalPlan || treatmentIndex === null) return null;
    const parsedArea = parseFloat(actualArea.replace(',', '.'));
    const nextPlanList: OperationalTreatment[] = JSON.parse(
      JSON.stringify(operationalPlan.plan || [])
    );
    const current = nextPlanList[treatmentIndex];
    if (!current) return null;

    nextPlanList[treatmentIndex] = {
      ...current,
      status: 'executed_modified',
      actualDate: actualDate || scheduledDateISO,
      actualArea: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : operationalPlan.area,
      actualProducts,
      executionNote: executionNote.trim() || undefined,
    };

    const previewOpPlan: OperationalPlan = {
      ...operationalPlan,
      plan: nextPlanList,
    };

    const fullCheck = verifyOperationalPlan(previewOpPlan, compatibilityDb, effectiveCropData);
    const compatIssues = fullCheck.compatibilityIssuesByTreatment[treatmentIndex] || [];
    const resIssues = fullCheck.resistanceIssuesByTreatment[treatmentIndex] || [];
    const rotIssues = fullCheck.rotationViolationsByTreatment[treatmentIndex] || [];
    const ruleIssues = fullCheck.systemRuleIssuesByTreatment[treatmentIndex] || [];

    const hasDeviation = isExecutionModifiedFromOperational(
      nextPlanList[treatmentIndex],
      operationalPlan.plotType,
      scheduledDateISO,
      operationalPlan.area
    );

    const errorCount =
      compatIssues.filter((c) => c.status === 'incompatible').length +
      resIssues.filter((r) => r.severity === 'error').length +
      rotIssues.length +
      ruleIssues.filter((s) => s.severity === 'error').length;

    const warningCount =
      compatIssues.filter((c) => c.status === 'conditional').length +
      resIssues.filter((r) => r.severity === 'warning').length +
      ruleIssues.filter((s) => s.severity === 'warning').length;

    return {
      compatIssues,
      resIssues,
      rotIssues,
      ruleIssues,
      errorCount,
      warningCount,
      hasDeviation,
    };
  }, [
    operationalPlan,
    treatmentIndex,
    actualArea,
    actualDate,
    scheduledDateISO,
    actualProducts,
    executionNote,
    compatibilityDb,
    effectiveCropData,
  ]);

  const stockPreview = useMemo(() => {
    if (!operationalPlan || treatmentIndex === null) {
      return { rows: [], nextDeductions: [] as InterimStockDeduction[], matchedCount: 0 };
    }
    const currentTr = operationalPlan.plan[treatmentIndex];
    const prevDeductions = currentTr?.stockDeductions || [];
    const parsedArea = parseFloat(actualArea.replace(',', '.'));
    const safeArea = Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : operationalPlan.area;

    // Build virtual stock with previous deductions from this treatment restored so re-editing shows accurate before/after
    const virtualStock: ProductStockEntry[] = productStock.map((s) => ({ ...s }));
    prevDeductions.forEach((ded) => {
      if (!ded || ded.quantity <= 0.0001) return;
      const addBase = toBaseDimensionAmount(ded.quantity, ded.unit);
      if (!addBase) return;
      const existing = findProductStockEntry(ded.productName, virtualStock);
      if (existing) {
        const exBase = toBaseDimensionAmount(existing.quantity, existing.unit);
        if (exBase && exBase.dimension === addBase.dimension) {
          const restored = fromBaseDimensionAmount(
            exBase.baseAmount + addBase.baseAmount,
            exBase.dimension,
            existing.unit
          );
          existing.quantity = restored.value;
        }
      }
    });

    const runningBaseByStockId = new Map<string, number>();
    const rows: Array<{
      productName: string;
      needValue: number;
      needUnit: PricePackUnit;
      beforeValue: number | null;
      afterValue: number | null;
      stockUnit: PricePackUnit | null;
      status: 'ok' | 'partial' | 'missing' | 'mismatch' | 'no_rate';
    }> = [];
    const nextDeductions: InterimStockDeduction[] = [];

    actualProducts.forEach((prod) => {
      const rate = (operationalPlan.plotType === 'home' ? prod.rateHome : prod.rateField) || '';
      const numeric = safeArea > 0 ? getNumericAmountForArea(rate, safeArea, operationalPlan.plotType) : null;
      if (!numeric || numeric.value <= 0) {
        rows.push({
          productName: prod.productName,
          needValue: 0,
          needUnit: 'л',
          beforeValue: null,
          afterValue: null,
          stockUnit: null,
          status: 'no_rate',
        });
        return;
      }

      const reqUnit = rawUnitToPackUnit(numeric.unit);
      const reqBase = toBaseDimensionAmount(numeric.value, reqUnit);
      if (!reqBase) return;

      const stockEntry = findProductStockEntry(prod.productName, virtualStock);
      if (!stockEntry) {
        rows.push({
          productName: prod.productName,
          needValue: Math.round(numeric.value * 1000) / 1000,
          needUnit: reqUnit,
          beforeValue: null,
          afterValue: null,
          stockUnit: null,
          status: 'missing',
        });
        return;
      }

      const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
      if (!stockBase || stockBase.dimension !== reqBase.dimension) {
        rows.push({
          productName: prod.productName,
          needValue: Math.round(numeric.value * 1000) / 1000,
          needUnit: reqUnit,
          beforeValue: stockEntry.quantity,
          afterValue: stockEntry.quantity,
          stockUnit: stockEntry.unit,
          status: 'mismatch',
        });
        return;
      }

      const currentBase = runningBaseByStockId.has(stockEntry.id)
        ? runningBaseByStockId.get(stockEntry.id)!
        : stockBase.baseAmount;
      const deductBase = Math.min(currentBase, reqBase.baseAmount);
      const afterBase = Math.max(0, currentBase - deductBase);
      runningBaseByStockId.set(stockEntry.id, afterBase);

      const beforeDisplay = fromBaseDimensionAmount(currentBase, stockBase.dimension, stockEntry.unit);
      const afterDisplay = fromBaseDimensionAmount(afterBase, stockBase.dimension, stockEntry.unit);
      const deductInStockUnit = fromBaseDimensionAmount(deductBase, stockBase.dimension, stockEntry.unit);

      if (deductInStockUnit.value > 0.0001) {
        nextDeductions.push({
          productName: stockEntry.productName,
          quantity: deductInStockUnit.value,
          unit: deductInStockUnit.unit,
        });
      }

      rows.push({
        productName: prod.productName,
        needValue: Math.round(numeric.value * 1000) / 1000,
        needUnit: reqUnit,
        beforeValue: beforeDisplay.value,
        afterValue: afterDisplay.value,
        stockUnit: stockEntry.unit,
        status: reqBase.baseAmount > currentBase + 0.0001 ? 'partial' : 'ok',
      });
    });

    const matchedCount = rows.filter((r) => r.status === 'ok' || r.status === 'partial').length;
    return { rows, nextDeductions, matchedCount };
  }, [operationalPlan, treatmentIndex, actualArea, actualProducts, productStock]);

  if (!isOpen || !operationalPlan || treatmentIndex === null) return null;

  const plotType: PlotType = operationalPlan.plotType;
  const currentTreatmentStatus = operationalPlan.plan[treatmentIndex]?.status;
  const isCurrentlyExecuted =
    currentTreatmentStatus === 'executed' || currentTreatmentStatus === 'executed_modified';

  const handleRateChange = (idx: number, nextRate: string) => {
    setActualProducts((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        return plotType === 'home' ? { ...p, rateHome: nextRate } : { ...p, rateField: nextRate };
      })
    );
  };

  const handleRemoveProduct = (idx: number) => {
    setActualProducts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddProduct = (prod: Product) => {
    if (actualProducts.length >= 6) return;
    setActualProducts((prev) => [...prev, JSON.parse(JSON.stringify(prod))]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualDate || !/^\d{4}-\d{2}-\d{2}$/.test(actualDate)) {
      setSaveError(t('opDateRequiredError'));
      return;
    }
    const parsedArea = parseFloat(actualArea.replace(',', '.'));
    if (!Number.isFinite(parsedArea) || parsedArea <= 0 || parsedArea > 1000000) {
      setSaveError(t('opAreaRequiredError'));
      return;
    }
    if (actualProducts.length === 0) {
      setSaveError(t('opAtLeastOneProductError'));
      return;
    }
    if (previewChecks && previewChecks.errorCount > 0 && !acknowledgeRuleViolation) {
      setSaveError(t('opExecutionAckRequiredError'));
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(operationalPlan.plan || [])
      );
      const current = nextTreatments[treatmentIndex];
      if (!current) return;

      const draft: OperationalTreatment = {
        ...current,
        actualDate,
        actualArea: parsedArea,
        actualProducts,
        executionNote: executionNote.trim() || undefined,
        executedAtMs: Date.now(),
        status: 'executed_modified',
      };

      const isModified = isExecutionModifiedFromOperational(
        draft,
        operationalPlan.plotType,
        scheduledDateISO,
        operationalPlan.area
      );

      draft.status = isModified ? 'executed_modified' : 'executed';
      if (!isModified) {
        delete draft.actualProducts;
      }

      const prevDeductions = current.stockDeductions || [];
      const appliedDeductions = shouldDeductStock ? stockPreview.nextDeductions : [];
      if (appliedDeductions.length > 0) {
        draft.stockDeductions = appliedDeductions;
      } else {
        delete draft.stockDeductions;
      }

      nextTreatments[treatmentIndex] = draft;
      await onSave(
        {
          ...operationalPlan,
          plan: nextTreatments,
        },
        {
          prevDeductions,
          nextDeductions: appliedDeductions,
        }
      );
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelExecutedStatus = async () => {
    if (!onResetExecution) return;
    setIsSaving(true);
    setSaveError(null);
    try {
      await onResetExecution();
      onClose();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setIsSaving(false);
    }
  };

  const hasAnyAlert =
    previewChecks && (previewChecks.errorCount > 0 || previewChecks.warningCount > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="agro-modal-panel bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-amber-50/70">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-gray-900">
                {t('opRecordExecutionModalTitle')}
              </h3>
              {operationalPlan.isPreCare && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-xs font-bold">
                  <LeafIcon className="h-3.5 w-3.5" />
                  {t('preCareBadge')}
                </span>
              )}
              {operationalPlan.isAdamaOnly && (
                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 border border-sky-300 text-xs font-bold">
                  ADAMA
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600 mt-0.5">
              {operationalPlan.fieldName || t(operationalPlan.cropType)} • {t(operationalPlan.cropType)} •{' '}
              {t('opScheduledDateShort')}: {scheduledDateISO}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-white"
            aria-label={t('close')}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t('opActualDateLabel')}
              </label>
              <input
                type="date"
                value={actualDate}
                onChange={(e) => setActualDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t('opActualAreaLabel')} ({operationalPlan.areaUnit})
              </label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={actualArea}
                onChange={(e) => setActualArea(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t('opExecutionNoteLabel')}
              </label>
              <input
                type="text"
                value={executionNote}
                onChange={(e) => setExecutionNote(e.target.value)}
                placeholder={t('opExecutionNotePlaceholder')}
                maxLength={300}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-gray-800">
                {t('opActualProductsTitle')} ({actualProducts.length})
              </h4>
              {previewChecks && (
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-md ${
                    previewChecks.hasDeviation
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {previewChecks.hasDeviation
                    ? t('opStatusExecutedModified')
                    : t('opStatusExecuted')}
                </span>
              )}
            </div>

            <div className="space-y-2">
              {actualProducts.map((prod, idx) => {
                const res = getProductResistanceSummary(prod);
                const form = getProductFormulation(
                  prod.productName,
                  compatibilityDb,
                  prod.formulation
                );
                const rateVal = (plotType === 'home' ? prod.rateHome : prod.rateField) || '';
                return (
                  <div
                    key={`${prod.productName}-${idx}`}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-gray-200 bg-gray-50"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-sm text-gray-900">
                          {prod.productName}
                        </span>
                        {form && (
                          <span className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[10px] font-bold border border-violet-200">
                            {form}
                          </span>
                        )}
                        {res.displayBadge && res.system && (
                          <ResistanceClassBadge
                            system={res.system}
                            codes={res.codes}
                            label={res.displayBadge}
                          />
                        )}
                      </div>
                      <div className="text-xs text-gray-500 truncate">
                        {language === 'uk'
                          ? prod.activeIngredient
                          : prod.activeIngredientEN || prod.activeIngredient}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="text"
                        value={rateVal}
                        onChange={(e) => handleRateChange(idx, e.target.value)}
                        placeholder={t('rate')}
                        className="w-32 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveProduct(idx)}
                        className="px-2.5 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 text-xs font-semibold"
                      >
                        {t('delete')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {previewChecks && hasAnyAlert && (
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                previewChecks.errorCount > 0
                  ? 'border-red-300 bg-red-50/70'
                  : 'border-amber-200 bg-amber-50/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  {t('opLiveVerificationTitle')}
                </span>
                {previewChecks.errorCount > 0 ? (
                  <span className="text-xs font-bold text-red-700">
                    {t('opCriticalRuleErrorsBadge', { count: previewChecks.errorCount })}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-amber-800">
                    {t('opRuleWarningsBadge', { count: previewChecks.warningCount })}
                  </span>
                )}
              </div>

              {previewChecks.compatIssues.map((issue, idx) => (
                <div
                  key={`mix-${idx}`}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                    issue.status === 'incompatible'
                      ? 'bg-red-50 border-red-200 text-red-900 font-medium'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="font-bold">[{t('opRuleCatCompatibility')}]</span>{' '}
                  <span className="font-semibold">
                    {issue.productAName} + {issue.productBName}:
                  </span>{' '}
                  {issue.note || `${issue.matchedA} ↔ ${issue.matchedB}`}
                </div>
              ))}

              {previewChecks.resIssues.map((ri, idx) => (
                <div
                  key={`res-${idx}`}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                    ri.severity === 'error'
                      ? 'bg-red-50 border-red-200 text-red-900 font-medium'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="font-bold">[{t('opRuleCatResistance')}]</span>{' '}
                  {language === 'uk' ? ri.messageUK : ri.messageEN}
                </div>
              ))}

              {previewChecks.rotIssues.map((rot, idx) => (
                <div
                  key={`rot-${idx}`}
                  className="text-xs px-2.5 py-1.5 rounded-lg border bg-red-50 border-red-200 text-red-900 font-medium"
                >
                  <span className="font-bold">[{t('opRuleCatRotation')}]</span>{' '}
                  {rot.productName}: {rot.count}/{rot.maxAllowed}
                </div>
              ))}

              {previewChecks.ruleIssues.map((iss, idx) => (
                <div
                  key={`rule-${idx}`}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border ${
                    iss.severity === 'error'
                      ? 'bg-red-50 border-red-200 text-red-900 font-medium'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span className="font-bold">
                    [{t(RULE_CATEGORY_LABEL_KEY[iss.category] as any)}]
                  </span>{' '}
                  {language === 'uk' ? iss.messageUK : iss.messageEN}
                </div>
              ))}

              {previewChecks.errorCount > 0 && (
                <label className="flex items-start gap-2 pt-2 border-t border-red-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acknowledgeRuleViolation}
                    onChange={(e) => setAcknowledgeRuleViolation(e.target.checked)}
                    className="mt-0.5 rounded text-red-600 focus:ring-red-500"
                  />
                  <span className="text-xs font-semibold text-red-900 leading-snug">
                    {t('opExecutionAckCheckboxLabel')}
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="border-t border-gray-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-600">
                {t('opAddActualProductTitle')}
              </h4>
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllCatalog}
                  onChange={(e) => setShowAllCatalog(e.target.checked)}
                  className="rounded text-amber-600 focus:ring-amber-500"
                />
                <span>{t('opShowAllCatalogCheckbox')}</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {(['all', 'fungicide', 'insecticide', 'herbicide'] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  onClick={() => setTypeFilter(kind)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                    typeFilter === kind
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {kind === 'all'
                    ? t('opFilterAllTypes')
                    : kind === 'fungicide'
                      ? t('fungicides')
                      : kind === 'insecticide'
                        ? t('insecticides')
                        : t('herbicides')}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder={t('searchByNameOrAI')}
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="max-h-48 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl">
              {evaluatedCandidates.map(({ product: prod, evalRes }) => {
                const res = getProductResistanceSummary(prod);
                const form = getProductFormulation(
                  prod.productName,
                  compatibilityDb,
                  prod.formulation
                );
                const hasRed =
                  evalRes.hasHardBlock ||
                  evalRes.compatResult.status === 'incompatible' ||
                  evalRes.hasDuplicateAiInMix ||
                  evalRes.hasMixFracIracConflict ||
                  evalRes.hasAdjacentFracIracConflict ||
                  evalRes.isRotationReached;

                return (
                  <div
                    key={`${prod.type}-${prod.productName}`}
                    className={`px-3 py-2 flex items-start justify-between gap-2 ${
                      hasRed
                        ? 'bg-red-50/40'
                        : evalRes.warnings.length > 0 ||
                            evalRes.compatResult.status === 'conditional'
                          ? 'bg-amber-50/40'
                          : 'hover:bg-amber-50/50'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-xs text-gray-900">
                          {prod.productName}
                        </span>
                        {form && (
                          <span className="px-1 py-0.2 rounded bg-violet-100 text-violet-800 text-[10px] font-bold">
                            {form}
                          </span>
                        )}
                        {res.displayBadge && res.system && (
                          <ResistanceClassBadge
                            system={res.system}
                            codes={res.codes}
                            label={res.displayBadge}
                          />
                        )}
                        {prod.type === 'insecticide' && prod.preCare && (
                          <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                            PreCare
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-500 truncate">
                        {prod.activeIngredient} •{' '}
                        {(plotType === 'home' ? prod.rateHome : prod.rateField) || '—'}
                      </div>
                      {evalRes.blockReasons.length > 0 && (
                        <div className="text-[11px] text-red-700 font-semibold">
                          {evalRes.blockReasons
                            .map((b) => (language === 'uk' ? b.messageUK : b.messageEN))
                            .join(' • ')}
                        </div>
                      )}
                      {evalRes.warnings.length > 0 && (
                        <div className="text-[11px] text-amber-800">
                          {evalRes.warnings
                            .map((w) => (language === 'uk' ? w.messageUK : w.messageEN))
                            .join(' • ')}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddProduct(prod)}
                      disabled={actualProducts.length >= 6}
                      className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-semibold shrink-0 mt-0.5"
                    >
                      + {t('add')}
                    </button>
                  </div>
                );
              })}
              {evaluatedCandidates.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-500">{t('noResultsFound')}</div>
              )}
            </div>
          </div>

          {/* Automatic Warehouse Stock Deduction Panel */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-2.5">
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shouldDeductStock}
                onChange={(e) => setShouldDeductStock(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <div>
                <div className="text-xs font-bold text-slate-900">
                  {language === 'uk'
                    ? 'Автоматично списати фактично витрачені препарати зі складу'
                    : 'Automatically deduct actual product usage from warehouse stock'}
                </div>
                <div className="text-[11px] text-slate-600">
                  {language === 'uk'
                    ? 'При скасуванні виконання або редагуванні факту залишки автоматично перерахуються без подвійного списання.'
                    : 'Resetting or editing execution automatically reconciles stock without double-deduction.'}
                </div>
              </div>
            </label>

            {shouldDeductStock && stockPreview.rows.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-xs tabular-nums">
                {stockPreview.rows.map((row, rIdx) => (
                  <div
                    key={`stock-prev-${rIdx}`}
                    className="px-3 py-1.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-slate-900">{row.productName}</span>
                    {row.status === 'ok' || row.status === 'partial' ? (
                      <div className="flex items-center gap-2">
                        <span className="text-slate-500">
                          -{row.needValue} {row.needUnit}
                        </span>
                        <span
                          className={`font-bold ${
                            row.status === 'partial' ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          {row.beforeValue} → {row.afterValue} {row.stockUnit}
                        </span>
                        {row.status === 'partial' && (
                          <span className="text-[10px] font-bold text-amber-700">
                            ({language === 'uk' ? 'недостатньо, спишеться до 0' : 'shortage, deducts to 0'})
                          </span>
                        )}
                      </div>
                    ) : row.status === 'missing' ? (
                      <span className="text-[11px] text-slate-400">
                        {language === 'uk' ? 'Немає на складі (пропущено)' : 'Not in warehouse (skipped)'}
                      </span>
                    ) : row.status === 'mismatch' ? (
                      <span className="text-[11px] text-amber-700">
                        {language === 'uk' ? 'Різні одиниці виміру (пропущено)' : 'Unit mismatch (skipped)'}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">—</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {saveError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {saveError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-gray-200">
            <div>
              {isCurrentlyExecuted && onResetExecution && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => void handleCancelExecutedStatus()}
                  className="px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-800 text-xs sm:text-sm font-semibold transition-colors"
                >
                  {t('opResetExecutionBtn')}
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 text-sm font-semibold"
              >
                {t('cancel')}
              </button>
              <button
                type="submit"
                disabled={
                  isSaving ||
                  Boolean(previewChecks && previewChecks.errorCount > 0 && !acknowledgeRuleViolation)
                }
                className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm"
              >
                {isSaving ? t('saving') : t('opConfirmExecutionBtn')}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OperationalExecutionModal;
