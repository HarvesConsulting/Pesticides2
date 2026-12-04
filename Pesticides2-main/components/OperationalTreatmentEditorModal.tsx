import React, { useEffect, useMemo, useState } from 'react';
import {
  CropData,
  CropType,
  OperationalPlan,
  OperationalTreatment,
  PlotType,
  Product,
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
import { isTreatmentModifiedFromBase } from '../services/operationalPlanDbService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { LeafIcon } from './icons';

interface OperationalTreatmentEditorModalProps {
  isOpen: boolean;
  mode: 'edit' | 'add';
  operationalPlan: OperationalPlan | null;
  treatmentIndex: number | null;
  initialDateISO: string;
  effectiveCropData: Record<CropType, CropData>;
  unifiedCatalogProducts: UnifiedCatalogProduct[];
  compatibilityDb: TankMixCompatibilityDatabase;
  onClose: () => void;
  onSave: (updatedPlan: OperationalPlan) => Promise<void> | void;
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

const OperationalTreatmentEditorModal: React.FC<OperationalTreatmentEditorModalProps> = ({
  isOpen,
  mode,
  operationalPlan,
  treatmentIndex,
  initialDateISO,
  effectiveCropData,
  unifiedCatalogProducts,
  compatibilityDb,
  onClose,
  onSave,
}) => {
  const { t, language } = useTranslation();

  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [treatmentNumber, setTreatmentNumber] = useState<number>(1);
  const [products, setProducts] = useState<Product[]>([]);
  const [modificationNote, setModificationNote] = useState<string>('');
  const [catalogSearch, setCatalogSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'fungicide' | 'insecticide' | 'herbicide'>('all');
  const [showAllCatalog, setShowAllCatalog] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !operationalPlan) return;
    setSaveError(null);
    setCatalogSearch('');
    setTypeFilter('all');
    setShowAllCatalog(false);

    if (mode === 'edit' && treatmentIndex !== null && operationalPlan.plan[treatmentIndex]) {
      const tr = operationalPlan.plan[treatmentIndex];
      setScheduledDate(tr.scheduledDateOverride || initialDateISO);
      setTreatmentNumber(tr.treatmentNumber);
      setProducts(JSON.parse(JSON.stringify(tr.products || [])));
      setModificationNote(tr.modificationNote || '');
    } else {
      const maxTrNum = Math.max(
        0,
        ...(operationalPlan.plan || []).map((item) => item.treatmentNumber)
      );
      setScheduledDate(initialDateISO);
      setTreatmentNumber(maxTrNum + 1);
      setProducts([]);
      setModificationNote('');
    }
  }, [isOpen, mode, operationalPlan, treatmentIndex, initialDateISO]);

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

  const evaluatedCandidates = useMemo(() => {
    if (!operationalPlan) return [];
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
          operationalPlan,
          mode,
          treatmentIndex,
          treatmentNumber,
          effectiveDateISO: scheduledDate,
          currentMix: products,
          compatibilityDb,
          effectiveCropData,
        }),
      }))
      // When no search is entered, hide mode-forbidden PreCare / ADAMA / Pirinex-stage candidates;
      // when explicitly searched, keep them visible with red restriction badges & disabled button.
      .filter((entry) => (q ? true : !entry.evalRes.hasHardBlock))
      .slice(0, 60);
  }, [
    operationalPlan,
    showAllCatalog,
    unifiedCatalogProducts,
    cropSpecificProducts,
    catalogSearch,
    typeFilter,
    products,
    mode,
    treatmentIndex,
    treatmentNumber,
    scheduledDate,
    compatibilityDb,
    effectiveCropData,
  ]);

  const verificationBundle = useMemo(() => {
    if (!operationalPlan) return null;

    const priorReport = verifyOperationalPlan(operationalPlan, compatibilityDb, effectiveCropData);

    const nextPlanList: OperationalTreatment[] = JSON.parse(
      JSON.stringify(operationalPlan.plan || [])
    );
    const candidateTreatment: OperationalTreatment =
      mode === 'edit' && treatmentIndex !== null && nextPlanList[treatmentIndex]
        ? {
            ...nextPlanList[treatmentIndex],
            scheduledDateOverride: scheduledDate || undefined,
            products,
            modificationNote: modificationNote.trim() || undefined,
          }
        : {
            operationalId: `op_tr_preview`,
            treatmentNumber,
            products,
            uncoveredTargets: [],
            interval: 0,
            scheduledDateOverride: scheduledDate || undefined,
            status: 'planned_modified',
            isAddedOperationally: true,
            modificationNote: modificationNote.trim() || undefined,
          };

    const previewIndex =
      mode === 'edit' && treatmentIndex !== null ? treatmentIndex : nextPlanList.length;
    if (mode === 'edit' && treatmentIndex !== null) {
      nextPlanList[treatmentIndex] = candidateTreatment;
    } else {
      nextPlanList.push(candidateTreatment);
    }

    const previewOpPlan: OperationalPlan = {
      ...operationalPlan,
      plan: nextPlanList,
    };

    const fullCheck = verifyOperationalPlan(previewOpPlan, compatibilityDb, effectiveCropData);

    const compatIssues = fullCheck.compatibilityIssuesByTreatment[previewIndex] || [];
    const resIssues = fullCheck.resistanceIssuesByTreatment[previewIndex] || [];
    const rotIssues = fullCheck.rotationViolationsByTreatment[previewIndex] || [];
    const ruleIssues = fullCheck.systemRuleIssuesByTreatment[previewIndex] || [];

    // Also capture any errors on chronological neighbors newly triggered by this edit
    const neighborErrors: Array<{ trNumber: number; message: string }> = [];
    Object.entries(fullCheck.resistanceIssuesByTreatment).forEach(([idxStr, issues]) => {
      const idx = Number(idxStr);
      if (idx === previewIndex) return;
      const tr = nextPlanList[idx];
      if (!tr) return;
      const priorMsgSet = new Set(
        (priorReport.resistanceIssuesByTreatment[idx] || []).map((pi) => pi.messageUK)
      );
      issues.forEach((ri) => {
        if (ri.severity === 'error' && !priorMsgSet.has(ri.messageUK)) {
          neighborErrors.push({
            trNumber: tr.treatmentNumber,
            message: language === 'uk' ? ri.messageUK : ri.messageEN,
          });
        }
      });
    });

    const editedErrorCount =
      compatIssues.filter((c) => c.status === 'incompatible').length +
      resIssues.filter((r) => r.severity === 'error').length +
      rotIssues.length +
      ruleIssues.filter((s) => s.severity === 'error').length +
      neighborErrors.length;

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
      neighborErrors,
      editedErrorCount,
      editedWarningCount,
      hasBlockingErrors,
      fullCheck,
    };
  }, [
    operationalPlan,
    mode,
    treatmentIndex,
    scheduledDate,
    treatmentNumber,
    products,
    modificationNote,
    compatibilityDb,
    effectiveCropData,
    language,
  ]);

  if (!isOpen || !operationalPlan) return null;

  const plotType: PlotType = operationalPlan.plotType;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduledDate || !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
      setSaveError(t('opDateRequiredError'));
      return;
    }
    if (products.length === 0) {
      setSaveError(t('opAtLeastOneProductError'));
      return;
    }
    if (verificationBundle?.hasBlockingErrors) {
      setSaveError(t('opRulesBlockedSaveError'));
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const nextTreatments: OperationalTreatment[] = JSON.parse(
        JSON.stringify(operationalPlan.plan || [])
      );

      if (mode === 'edit' && treatmentIndex !== null && nextTreatments[treatmentIndex]) {
        const current = nextTreatments[treatmentIndex];
        const updatedDraft: OperationalTreatment = {
          ...current,
          products,
          scheduledDateOverride: scheduledDate,
          modificationNote: modificationNote.trim() || undefined,
        };

        if (
          updatedDraft.status !== 'executed' &&
          updatedDraft.status !== 'executed_modified'
        ) {
          const isModified = isTreatmentModifiedFromBase(
            updatedDraft,
            operationalPlan.basePlanSnapshot || [],
            operationalPlan.plotType,
            operationalPlan.sowingDate,
            operationalPlan.cropType
          );
          updatedDraft.status = isModified ? 'planned_modified' : 'planned';
        }
        nextTreatments[treatmentIndex] = updatedDraft;
      } else {
        const added: OperationalTreatment = {
          operationalId: `op_tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          treatmentNumber,
          products,
          uncoveredTargets: [],
          interval: 0,
          scheduledDateOverride: scheduledDate,
          status: 'planned_modified',
          isAddedOperationally: true,
          modificationNote: modificationNote.trim() || undefined,
        };
        nextTreatments.push(added);
      }

      await onSave({
        ...operationalPlan,
        plan: nextTreatments,
      });
      onClose();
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
      <div className="agro-modal-panel bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-gray-900">
                {mode === 'edit' ? t('opEditScheduleTitle') : t('opAddTreatmentTitle')}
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
            <p className="text-xs text-gray-500 mt-0.5">
              {operationalPlan.fieldName || t(operationalPlan.cropType)} • {t(operationalPlan.cropType)} •{' '}
              {operationalPlan.area} {operationalPlan.areaUnit}
            </p>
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
          <div className="rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-2.5 text-xs text-teal-900 font-medium">
            {t('opImmutabilityNotice')}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t('opScheduledDateLabel')}
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                required
              />
            </div>

            {mode === 'add' && (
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
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            )}

            <div className={mode === 'add' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {t('opModificationNoteLabel')}
              </label>
              <input
                type="text"
                value={modificationNote}
                onChange={(e) => setModificationNote(e.target.value)}
                placeholder={t('opModificationNotePlaceholder')}
                maxLength={300}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          {/* Current tank mix */}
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
                          className="w-32 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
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

          {/* Comprehensive Live Operational System Formation Verification */}
          {verificationBundle && (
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

              {verificationBundle.neighborErrors.map((ne, idx) => (
                <div
                  key={`nb-${idx}`}
                  className="text-xs px-2.5 py-1.5 rounded-lg border bg-red-50 border-red-200 text-red-900 font-medium"
                >
                  <span className="font-bold">
                    [{t('opRuleCatResistance')} • #{ne.trNumber}]
                  </span>{' '}
                  {ne.message}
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

              {verificationBundle.hasBlockingErrors && (
                <p className="text-xs text-red-800 font-semibold pt-1">
                  {t('opRulesBlockedSaveError')}
                </p>
              )}
            </div>
          )}

          {/* Add product picker */}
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
                  className="rounded text-teal-600 focus:ring-teal-500"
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
                      ? 'bg-teal-600 text-white border-teal-600'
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
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-teal-500"
            />

            <div className="max-h-56 overflow-y-auto divide-y divide-gray-100 border border-gray-200 rounded-xl">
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
                            : 'hover:bg-teal-50/50'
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
                        {evalRes.rotationUsed > 0 && (
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-semibold ${
                              evalRes.isRotationReached
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {evalRes.rotationUsed}/{evalRes.rotationMax}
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
                      disabled={products.length >= 6 || evalRes.hasHardBlock}
                      className="px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold shrink-0 mt-0.5"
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
              className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 text-sm font-semibold"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={isSaving || Boolean(verificationBundle?.hasBlockingErrors)}
              className="px-5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-sm font-bold shadow-sm"
            >
              {isSaving ? t('saving') : t('opSaveChangesBtn')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OperationalTreatmentEditorModal;
