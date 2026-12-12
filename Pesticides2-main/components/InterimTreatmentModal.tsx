import React, { useEffect, useMemo, useState } from 'react';
import {
  CropData,
  CropType,
  OperationalPlan,
  OperationalTreatment,
  PlotType,
  Product,
  ProductPriceEntry,
  ProductStockEntry,
  ProcurementRequest,
  SavedPlan,
  TankMixCompatibilityDatabase,
  UnifiedCatalogProduct,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { getProductResistanceSummary } from '../services/resistanceService';
import { getProductFormulation } from '../services/compatibilityService';
import { verifyOperationalPlan, getTodayDateISO } from '../services/weeklyScheduleService';
import {
  evaluateOperationalCandidate,
  OperationalRuleViolation,
} from '../services/operationalRulesService';
import { buildOperationalPlanFromBase } from '../services/operationalPlanDbService';
import {
  buildProcurementLineItems,
  computeWarehouseDeductionInputs,
  evaluateInterimProductDemands,
} from '../services/interimProcurementService';
import { CreateProcurementRequestInput } from '../services/procurementDbService';
import { SaveProductStockInput } from '../services/stockDbService';
import { normalizeProductNameKey } from '../services/priceCalculationService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { LeafIcon } from './icons';

interface InterimTreatmentModalProps {
  isOpen: boolean;
  operationalPlans: OperationalPlan[];
  savedPlans: SavedPlan[];
  productStock: ProductStockEntry[];
  productPrices: ProductPriceEntry[];
  effectiveCropData: Record<CropType, CropData>;
  unifiedCatalogProducts: UnifiedCatalogProduct[];
  compatibilityDb: TankMixCompatibilityDatabase;
  onClose: () => void;
  onCreateOperationalPlan: (planData: Omit<OperationalPlan, 'id'>) => Promise<OperationalPlan>;
  onUpdateOperationalPlan: (
    operationalPlanId: string,
    planData: Omit<OperationalPlan, 'id'>
  ) => Promise<void>;
  onSaveBasePlan?: (plan: Omit<SavedPlan, 'id'>) => Promise<SavedPlan | void> | SavedPlan | void;
  onSaveProductStock: (input: SaveProductStockInput, existingId?: string) => Promise<void>;
  onCreateProcurementRequest: (
    input: CreateProcurementRequestInput
  ) => Promise<ProcurementRequest>;
  onSwitchToProcurementTab?: () => void;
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

const ALL_CROP_VALUES = Object.values(CropType);

const InterimTreatmentModal: React.FC<InterimTreatmentModalProps> = ({
  isOpen,
  operationalPlans,
  savedPlans,
  productStock,
  productPrices,
  effectiveCropData,
  unifiedCatalogProducts,
  compatibilityDb,
  onClose,
  onCreateOperationalPlan,
  onUpdateOperationalPlan,
  onSaveBasePlan,
  onSaveProductStock,
  onCreateProcurementRequest,
  onSwitchToProcurementTab,
}) => {
  const { t, language } = useTranslation();

  const [selectedHostKey, setSelectedHostKey] = useState<string>('');
  const [fieldName, setFieldName] = useState<string>('');
  const [cropType, setCropType] = useState<CropType>(CropType.Tomato);
  const [plotType, setPlotType] = useState<PlotType>('field');
  const [areaText, setAreaText] = useState<string>('10');
  const [scheduledDate, setScheduledDate] = useState<string>(getTodayDateISO());
  const [treatmentNumber, setTreatmentNumber] = useState<number>(1);
  const [note, setNote] = useState<string>('');
  const [products, setProducts] = useState<Product[]>([]);
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'fungicide' | 'insecticide' | 'herbicide'>('all');
  const [showAllCatalog, setShowAllCatalog] = useState<boolean>(false);
  const [useFreeStockOnly, setUseFreeStockOnly] = useState<boolean>(false);
  const [manualTakeOverrides, setManualTakeOverrides] = useState<Record<string, number>>({});
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const basePlansWithoutOp = useMemo(() => {
    const linkedIds = new Set(operationalPlans.map((op) => op.basePlanId));
    return savedPlans.filter((bp) => !linkedIds.has(bp.id));
  }, [savedPlans, operationalPlans]);

  const hostOptions = useMemo(() => {
    const opts: Array<{
      key: string;
      kind: 'op' | 'base';
      label: string;
      fieldName: string;
      cropType: CropType;
      plotType: PlotType;
      area: number;
      nextTreatmentNumber: number;
      opPlan?: OperationalPlan;
      basePlan?: SavedPlan;
    }> = [];

    operationalPlans.forEach((op) => {
      const fLabel = (op.fieldName || '').trim() || t(op.cropType);
      const maxTr = Math.max(0, ...(op.plan || []).map((tr) => tr.treatmentNumber));
      opts.push({
        key: `op:${op.id}`,
        kind: 'op',
        label: `${fLabel} • ${t(op.cropType)} (${op.area} ${op.areaUnit})`,
        fieldName: fLabel,
        cropType: op.cropType,
        plotType: op.plotType,
        area: op.area,
        nextTreatmentNumber: maxTr + 1,
        opPlan: op,
      });
    });

    basePlansWithoutOp.forEach((bp) => {
      const fLabel = (bp.fieldName || '').trim() || t(bp.cropType);
      const maxTr = Math.max(0, ...(bp.plan || []).map((tr) => tr.treatmentNumber));
      opts.push({
        key: `base:${bp.id}`,
        kind: 'base',
        label: `${fLabel} • ${t(bp.cropType)} (${bp.area} ${bp.areaUnit}) [${t('planningLevelBase')}]`,
        fieldName: fLabel,
        cropType: bp.cropType,
        plotType: bp.plotType,
        area: bp.area,
        nextTreatmentNumber: maxTr + 1,
        basePlan: bp,
      });
    });

    return opts;
  }, [operationalPlans, basePlansWithoutOp, t]);

  useEffect(() => {
    if (!isOpen) return;
    setSaveError(null);
    setCatalogSearch('');
    setTypeFilter('all');
    setShowAllCatalog(false);
    setProducts([]);
    setManualTakeOverrides({});
    setNote('');
    setScheduledDate(getTodayDateISO());

    if (hostOptions.length > 0) {
      const first = hostOptions[0];
      setSelectedHostKey(first.key);
      setFieldName(first.fieldName);
      setCropType(first.cropType);
      setPlotType(first.plotType);
      setAreaText(String(first.area || 1));
      setTreatmentNumber(first.nextTreatmentNumber);
    } else {
      setSelectedHostKey('custom');
      setFieldName('');
      setCropType(CropType.Tomato);
      setPlotType('field');
      setAreaText('10');
      setTreatmentNumber(1);
    }
  }, [isOpen, hostOptions.length]);

  const handleHostChange = (nextKey: string) => {
    setSelectedHostKey(nextKey);
    const found = hostOptions.find((o) => o.key === nextKey);
    if (found) {
      setFieldName(found.fieldName);
      setCropType(found.cropType);
      setPlotType(found.plotType);
      setAreaText(String(found.area || 1));
      setTreatmentNumber(found.nextTreatmentNumber);
    }
  };

  const areaUnit: 'соток' | 'га' = plotType === 'home' ? 'соток' : 'га';
  const numericArea = useMemo(() => {
    const parsed = parseFloat(areaText.replace(',', '.'));
    return Number.isFinite(parsed) && parsed > 0 ? Math.min(1000000, parsed) : 0;
  }, [areaText]);

  const activeHostOpPlan = useMemo((): OperationalPlan | null => {
    const found = hostOptions.find((o) => o.key === selectedHostKey);
    if (found?.opPlan) return found.opPlan;
    if (found?.basePlan) {
      return {
        ...buildOperationalPlanFromBase(found.basePlan),
        id: `preview_${found.basePlan.id}`,
      };
    }
    return null;
  }, [hostOptions, selectedHostKey]);

  const previewHostOpPlan = useMemo((): OperationalPlan => {
    if (activeHostOpPlan) return activeHostOpPlan;
    return {
      id: 'preview_interim_host',
      basePlanId: 'preview_base',
      basePlanSnapshot: [],
      cropType,
      plotType,
      area: numericArea || 1,
      areaUnit,
      sowingDate: scheduledDate || getTodayDateISO(),
      fieldName: fieldName.trim() || t(cropType),
      plan: [],
    };
  }, [activeHostOpPlan, cropType, plotType, numericArea, areaUnit, scheduledDate, fieldName, t]);

  const cropSpecificProducts = useMemo((): Product[] => {
    const crop = effectiveCropData[cropType];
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
  }, [cropType, effectiveCropData]);

  const evaluatedCandidates = useMemo(() => {
    const baseList = showAllCatalog
      ? unifiedCatalogProducts.map(unifiedToProduct)
      : cropSpecificProducts;
    const q = catalogSearch.trim().toLowerCase();
    const existingKeys = new Set(products.map((p) => p.productName.trim().toLowerCase()));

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
          operationalPlan: previewHostOpPlan,
          mode: 'add',
          treatmentIndex: null,
          treatmentNumber,
          effectiveDateISO: scheduledDate,
          currentMix: products,
          compatibilityDb,
          effectiveCropData,
          cropTypeOverride: cropType,
        }),
      }))
      .filter((entry) => (q ? true : !entry.evalRes.hasHardBlock))
      .slice(0, 60);
  }, [
    showAllCatalog,
    unifiedCatalogProducts,
    cropSpecificProducts,
    catalogSearch,
    typeFilter,
    products,
    previewHostOpPlan,
    treatmentNumber,
    scheduledDate,
    compatibilityDb,
    effectiveCropData,
    cropType,
  ]);

  const verificationBundle = useMemo(() => {
    const priorReport = verifyOperationalPlan(
      previewHostOpPlan,
      compatibilityDb,
      effectiveCropData
    );
    const nextPlanList: OperationalTreatment[] = JSON.parse(
      JSON.stringify(previewHostOpPlan.plan || [])
    );
    const previewIndex = nextPlanList.length;

    nextPlanList.push({
      operationalId: 'op_interim_preview',
      treatmentNumber,
      products,
      uncoveredTargets: [],
      interval: 0,
      scheduledDateOverride: scheduledDate || undefined,
      status: 'planned_modified',
      isAddedOperationally: true,
      isInterimTreatment: true,
      interimFieldName: fieldName.trim() || t(cropType),
      interimCropType: cropType,
      interimArea: numericArea || 1,
      interimAreaUnit: areaUnit,
      interimPlotType: plotType,
      modificationNote: note.trim() || undefined,
    });

    const previewOpPlan: OperationalPlan = {
      ...previewHostOpPlan,
      plan: nextPlanList,
    };

    const fullCheck = verifyOperationalPlan(previewOpPlan, compatibilityDb, effectiveCropData);
    const compatIssues = fullCheck.compatibilityIssuesByTreatment[previewIndex] || [];
    const resIssues = fullCheck.resistanceIssuesByTreatment[previewIndex] || [];
    const rotIssues = fullCheck.rotationViolationsByTreatment[previewIndex] || [];
    const ruleIssues = fullCheck.systemRuleIssuesByTreatment[previewIndex] || [];

    const editedErrorCount =
      compatIssues.filter((c) => c.status === 'incompatible').length +
      resIssues.filter((r) => r.severity === 'error').length +
      rotIssues.length +
      ruleIssues.filter((s) => s.severity === 'error').length;

    const editedWarningCount =
      compatIssues.filter((c) => c.status === 'conditional').length +
      resIssues.filter((r) => r.severity === 'warning').length +
      ruleIssues.filter((s) => s.severity === 'warning').length;

    const hasBlockingErrors =
      editedErrorCount > 0 || fullCheck.totalErrorCount > priorReport.totalErrorCount;

    return {
      compatIssues,
      resIssues,
      rotIssues,
      ruleIssues,
      editedErrorCount,
      editedWarningCount,
      hasBlockingErrors,
    };
  }, [
    previewHostOpPlan,
    compatibilityDb,
    effectiveCropData,
    treatmentNumber,
    products,
    scheduledDate,
    fieldName,
    cropType,
    numericArea,
    areaUnit,
    plotType,
    note,
    t,
  ]);

  const demandEvaluations = useMemo(
    () =>
      evaluateInterimProductDemands({
        products,
        area: numericArea,
        plotType,
        productStock,
        productPrices,
        savedPlans,
        operationalPlans,
        useFreeStockOnly,
      }),
    [
      products,
      numericArea,
      plotType,
      productStock,
      productPrices,
      savedPlans,
      operationalPlans,
      useFreeStockOnly,
    ]
  );

  const procurementSummary = useMemo(
    () =>
      buildProcurementLineItems({
        evaluations: demandEvaluations,
        takeFromStockByProduct: manualTakeOverrides,
      }),
    [demandEvaluations, manualTakeOverrides]
  );

  if (!isOpen) return null;

  const handleRateChange = (idx: number, nextRate: string) => {
    setProducts((prev) =>
      prev.map((p, i) => {
        if (i !== idx) return p;
        return plotType === 'home' ? { ...p, rateHome: nextRate } : { ...p, rateField: nextRate };
      })
    );
  };

  const handleRemoveProduct = (idx: number) => {
    setProducts((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddProduct = (prod: Product) => {
    if (products.length >= 6) return;
    setProducts((prev) => [...prev, JSON.parse(JSON.stringify(prod))]);
  };

  const handleTakeInputChange = (productName: string, valueStr: string, maxAllowed: number) => {
    const key = normalizeProductNameKey(productName);
    if (valueStr.trim() === '') {
      setManualTakeOverrides((prev) => ({ ...prev, [key]: 0 }));
      return;
    }
    const num = parseFloat(valueStr.replace(',', '.'));
    if (!Number.isFinite(num)) return;
    const clamped = Math.min(maxAllowed, Math.max(0, Math.round(num * 1000) / 1000));
    setManualTakeOverrides((prev) => ({ ...prev, [key]: clamped }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedField = fieldName.trim();
    if (!trimmedField) {
      setSaveError(t('opInterimFieldRequiredError'));
      return;
    }
    if (numericArea <= 0) {
      setSaveError(t('opAreaRequiredError'));
      return;
    }
    if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setSaveError(t('opDateRequiredError'));
      return;
    }
    if (products.length === 0) {
      setSaveError(t('opAtLeastOneProductError'));
      return;
    }
    if (verificationBundle.hasBlockingErrors) {
      setSaveError(t('opRulesBlockedSaveError'));
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      // 1. Resolve or initialize host OperationalPlan
      let hostOpPlan: OperationalPlan | null = null;
      const foundHost = hostOptions.find((o) => o.key === selectedHostKey);

      if (foundHost?.opPlan) {
        hostOpPlan = foundHost.opPlan;
      } else if (foundHost?.basePlan) {
        hostOpPlan = await onCreateOperationalPlan(buildOperationalPlanFromBase(foundHost.basePlan));
      } else if (operationalPlans.length > 0) {
        hostOpPlan = operationalPlans[0];
      } else if (savedPlans.length > 0) {
        hostOpPlan = await onCreateOperationalPlan(buildOperationalPlanFromBase(savedPlans[0]));
      } else if (onSaveBasePlan) {
        const createdBase = await onSaveBasePlan({
          cropType,
          plotType,
          area: numericArea,
          areaUnit,
          sowingDate: scheduledDate,
          fieldName: trimmedField,
          plan: [
            {
              treatmentNumber: 1,
              products: JSON.parse(JSON.stringify(products)),
              uncoveredTargets: [],
              interval: 0,
            },
          ],
        });
        if (createdBase) {
          hostOpPlan = await onCreateOperationalPlan(buildOperationalPlanFromBase(createdBase));
        }
      }

      if (!hostOpPlan) {
        throw new Error(t('opInterimNoHostPlanError'));
      }

      const treatmentOpId = `op_interim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

      // 2. Deduct available stock from warehouse
      if (procurementSummary.deductions.length > 0) {
        const stockUpdates = computeWarehouseDeductionInputs(
          procurementSummary.deductions,
          productStock
        );
        for (const upd of stockUpdates) {
          await onSaveProductStock(upd.input, upd.existingId);
        }
      }

      // 3. Create Purchase Request if any additional product needs buying
      let createdProcurementId: string | undefined;
      if (procurementSummary.hasItemsToPurchase && procurementSummary.items.length > 0) {
        const createdReq = await onCreateProcurementRequest({
          fieldName: trimmedField,
          cropType,
          plotType,
          area: numericArea,
          areaUnit,
          scheduledDate,
          operationalPlanId: hostOpPlan.id,
          treatmentOperationalId: treatmentOpId,
          note: note.trim() || undefined,
          items: procurementSummary.items,
          totalEstimatedCost:
            procurementSummary.totalEstimatedCost > 0
              ? procurementSummary.totalEstimatedCost
              : undefined,
          primaryCurrency: procurementSummary.primaryCurrency,
        });
        createdProcurementId = createdReq.id;
      }

      // 4. Append interim treatment to OperationalPlan
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(hostOpPlan.plan || [])
      );
      const interimTreatment: OperationalTreatment = {
        operationalId: treatmentOpId,
        treatmentNumber,
        products: JSON.parse(JSON.stringify(products)),
        uncoveredTargets: [],
        interval: 0,
        scheduledDateOverride: scheduledDate,
        status: 'planned_modified',
        isAddedOperationally: true,
        isInterimTreatment: true,
        interimFieldName: trimmedField,
        interimCropType: cropType,
        interimArea: numericArea,
        interimAreaUnit: areaUnit,
        interimPlotType: plotType,
        modificationNote: note.trim() || undefined,
        procurementRequestId: createdProcurementId,
        stockDeductions:
          procurementSummary.deductions.length > 0 ? procurementSummary.deductions : undefined,
      };
      nextTreatments.push(interimTreatment);

      const { id, createdAtMs: _c, updatedAtMs: _u, ...rest } = hostOpPlan;
      await onUpdateOperationalPlan(id, {
        ...rest,
        plan: nextTreatments,
      });

      onClose();
      if (createdProcurementId && onSwitchToProcurementTab) {
        onSwitchToProcurementTab();
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : t('opSaveError'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="agro-modal-panel bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-indigo-50/60">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{t('opInterimModalTitle')}</h3>
            <p className="text-xs text-gray-600 mt-0.5">{t('opInterimModalDesc')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            aria-label={t('close')}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Field, Crop, Area, Date inputs */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            {hostOptions.length > 0 && (
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opInterimHostPlanLabel')}
                </label>
                <select
                  value={selectedHostKey}
                  onChange={(e) => handleHostChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {hostOptions.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                  <option value="custom">{t('opInterimCustomFieldOption')}</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opInterimFieldLabel')} *
                </label>
                <input
                  type="text"
                  value={fieldName}
                  onChange={(e) => setFieldName(e.target.value)}
                  placeholder={t('opInterimFieldPlaceholder')}
                  maxLength={120}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opInterimCropLabel')} *
                </label>
                <select
                  value={cropType}
                  onChange={(e) => setCropType(e.target.value as CropType)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {ALL_CROP_VALUES.map((c) => (
                    <option key={c} value={c}>
                      {t(c)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opInterimAreaLabel')} *
                </label>
                <div className="flex items-stretch gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="1000000"
                    value={areaText}
                    onChange={(e) => setAreaText(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <select
                    value={plotType}
                    onChange={(e) => setPlotType(e.target.value as PlotType)}
                    className="px-2.5 py-2 rounded-lg border border-gray-300 text-xs font-semibold bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="field">{t('haUnit')}</option>
                    <option value="home">{t('sotkaUnit')}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opScheduledDateLabel')} *
                </label>
                <input
                  type="date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opStageNumberLabel')}
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={treatmentNumber}
                  onChange={(e) => setTreatmentNumber(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  {t('opInterimNoteLabel')}
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t('opInterimNotePlaceholder')}
                  maxLength={300}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>
          </div>

          {/* Selected Tank Mix Products + Editable Rates */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-gray-800">
                {t('opTankMixProductsTitle')} ({products.length})
              </h4>
            </div>
            {products.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-gray-300 text-center text-xs text-gray-500">
                {t('opNoProductsSelectedHint')}
              </div>
            ) : (
              <div className="space-y-2">
                {products.map((prod, idx) => {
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
                          {prod.type === 'insecticide' && prod.preCare && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold border border-emerald-200">
                              <LeafIcon className="h-3 w-3" />
                              PreCare
                            </span>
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
                          className="w-32 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
            )}
          </div>

          {/* Warehouse Stock & Purchase Request Preview */}
          {products.length > 0 && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-indigo-950">
                    {t('opInterimStockProcurementTitle')}
                  </h4>
                  <p className="text-xs text-indigo-800/80">
                    {t('opInterimStockProcurementDesc')}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-950 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={useFreeStockOnly}
                    onChange={(e) => {
                      setUseFreeStockOnly(e.target.checked);
                      setManualTakeOverrides({});
                    }}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>{t('opInterimUseFreeStockOnlyLabel')}</span>
                </label>
              </div>

              <div className="overflow-x-auto bg-white rounded-xl border border-indigo-100">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-200 bg-slate-50 text-gray-600 text-left">
                      <th className="py-2 px-3 font-semibold">{t('analyticsColProduct')}</th>
                      <th className="py-2 px-3 font-semibold text-right">
                        {t('opInterimColRequired')}
                      </th>
                      <th className="py-2 px-3 font-semibold text-right">
                        {t('opInterimColInStock')}
                      </th>
                      <th className="py-2 px-3 font-semibold text-right">
                        {t('opInterimColTakeFromStock')}
                      </th>
                      <th className="py-2 px-3 font-semibold text-right">
                        {t('opInterimColToPurchase')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 tabular-nums">
                    {demandEvaluations.map((ev, idx) => {
                      const key = normalizeProductNameKey(ev.product.productName);
                      const lineItem = procurementSummary.items.find(
                        (it) => normalizeProductNameKey(it.productName) === key
                      );
                      const currentTake =
                        typeof manualTakeOverrides[key] === 'number'
                          ? manualTakeOverrides[key]
                          : ev.defaultTakeFromStockInReqUnit;

                      return (
                        <tr key={`${ev.product.productName}-${idx}`}>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-gray-900">
                              {ev.product.productName}
                            </div>
                            <div className="text-[11px] text-gray-500">
                              {ev.rate || t('manualReference')}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-gray-900 whitespace-nowrap">
                            {ev.requiredAmount > 0
                              ? `${ev.requiredAmount} ${ev.requiredUnit}`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {ev.stockUnitMismatch ? (
                              <span className="text-amber-700 font-semibold">
                                {t('stockUnitMismatchShort')}
                              </span>
                            ) : ev.warehouseAmount > 0 ? (
                              <div>
                                <div className="font-semibold text-emerald-700">
                                  {ev.warehouseAmount} {ev.requiredUnit}
                                </div>
                                {ev.freeAmount < ev.warehouseAmount && (
                                  <div className="text-[10px] text-gray-500">
                                    {t('opInterimFreeHint', {
                                      qty: `${ev.freeAmount} ${ev.requiredUnit}`,
                                    })}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-gray-400">{t('stockNoneInWarehouse')}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {ev.maxTakeFromStockInReqUnit > 0 ? (
                              <div className="inline-flex items-center gap-1 justify-end">
                                <input
                                  type="number"
                                  step="0.001"
                                  min="0"
                                  max={ev.maxTakeFromStockInReqUnit}
                                  value={currentTake}
                                  onChange={(e) =>
                                    handleTakeInputChange(
                                      ev.product.productName,
                                      e.target.value,
                                      ev.maxTakeFromStockInReqUnit
                                    )
                                  }
                                  className="w-20 px-2 py-1 rounded border border-gray-300 text-right text-xs font-semibold bg-white"
                                />
                                <span className="text-gray-600">{ev.requiredUnit}</span>
                              </div>
                            ) : (
                              <span className="text-gray-400">0 {ev.requiredUnit}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            {lineItem ? (
                              lineItem.toPurchaseAmount > 0 ? (
                                <div>
                                  <div className="font-bold text-indigo-700">
                                    {lineItem.toPurchaseAmount} {lineItem.toPurchaseUnit}
                                  </div>
                                  {lineItem.estimatedPacksCeil && lineItem.packAmount && (
                                    <div className="text-[10px] text-gray-500">
                                      ~{lineItem.estimatedPacksCeil} {t('analyticsUnitsShort')} (
                                      {lineItem.packAmount} {lineItem.packUnit})
                                      {lineItem.estimatedCost
                                        ? ` · ${lineItem.estimatedCost} ${lineItem.currency}`
                                        : ''}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                                  {t('stockCoveredLabel')}
                                </span>
                              )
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                <div className="font-semibold text-indigo-950">
                  {procurementSummary.hasItemsToPurchase
                    ? t('opInterimSummaryWillCreatePurchase', {
                        buyCount: procurementSummary.items.filter((i) => i.toPurchaseAmount > 0)
                          .length,
                        stockCount: procurementSummary.deductions.length,
                      })
                    : procurementSummary.deductions.length > 0
                      ? t('opInterimSummaryAllFromStock', {
                          stockCount: procurementSummary.deductions.length,
                        })
                      : t('opInterimSummaryNeedRates')}
                </div>
                {procurementSummary.totalEstimatedCost > 0 && procurementSummary.primaryCurrency && (
                  <div className="font-bold text-indigo-900 tabular-nums">
                    {t('opInterimEstimatedCostLabel')}: {procurementSummary.totalEstimatedCost}{' '}
                    {procurementSummary.primaryCurrency}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Live Operational System Rule Verification */}
          {products.length > 0 && (
            <div
              className={`rounded-xl border p-3.5 space-y-2 ${
                verificationBundle.hasBlockingErrors
                  ? 'border-red-300 bg-red-50/50'
                  : verificationBundle.editedWarningCount > 0
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-emerald-200 bg-emerald-50/40'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-800">
                  {t('opLiveVerificationTitle')}
                </span>
                {verificationBundle.editedErrorCount === 0 &&
                verificationBundle.editedWarningCount === 0 &&
                !verificationBundle.hasBlockingErrors ? (
                  <span className="text-xs font-bold text-emerald-700">
                    {t('opAllFormationRulesPassed')}
                  </span>
                ) : verificationBundle.hasBlockingErrors ? (
                  <span className="text-xs font-bold text-red-700">
                    {t('opCriticalRuleErrorsBadge', {
                      count: Math.max(1, verificationBundle.editedErrorCount),
                    })}
                  </span>
                ) : (
                  <span className="text-xs font-bold text-amber-800">
                    {t('opRuleWarningsBadge', { count: verificationBundle.editedWarningCount })}
                  </span>
                )}
              </div>

              {verificationBundle.compatIssues.map((issue, idx) => (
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

              {verificationBundle.resIssues.map((ri, idx) => (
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

              {verificationBundle.rotIssues.map((rot, idx) => (
                <div
                  key={`rot-${idx}`}
                  className="text-xs px-2.5 py-1.5 rounded-lg border bg-red-50 border-red-200 text-red-900 font-medium"
                >
                  <span className="font-bold">[{t('opRuleCatRotation')}]</span>{' '}
                  {rot.productName}: {rot.count}/{rot.maxAllowed}
                </div>
              ))}

              {verificationBundle.ruleIssues.map((iss, idx) => (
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
            </div>
          )}

          {/* Product Picker */}
          <div className="border-t border-gray-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-gray-600">
                {t('opAddProductToMixTitle')}
              </h4>
              <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showAllCatalog}
                  onChange={(e) => setShowAllCatalog(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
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
                      ? 'bg-indigo-600 text-white border-indigo-600'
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
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />

            <div className="max-h-52 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl">
              {evaluatedCandidates.map(({ product: prod, evalRes }) => {
                const res = getProductResistanceSummary(prod);
                const form = getProductFormulation(
                  prod.productName,
                  compatibilityDb,
                  prod.formulation
                );
                const isErr =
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
                      evalRes.hasHardBlock
                        ? 'bg-red-50/70 opacity-75'
                        : isErr
                          ? 'bg-red-50/40'
                          : evalRes.warnings.length > 0 ||
                              evalRes.compatResult.status === 'conditional'
                            ? 'bg-amber-50/40'
                            : 'hover:bg-indigo-50/40'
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
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddProduct(prod)}
                      disabled={products.length >= 6 || evalRes.hasHardBlock}
                      className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold shrink-0 mt-0.5"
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

          {saveError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              {saveError}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-gray-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 text-sm font-semibold"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving || verificationBundle.hasBlockingErrors}
              className="min-h-[40px] px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm"
            >
              {isSaving ? t('saving') : t('opInterimSubmitBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default InterimTreatmentModal;
