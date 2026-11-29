
import React, { useState, useMemo, useEffect } from 'react';
import { ProblemType, CropType, PlotType, SavedPlan, Plan, TankMixCompatibilityDatabase, ProductPriceEntry, CropData, Product } from '../types';
import { cropData } from '../data/cropData';
import HerbicideCard from './HerbicideCard';
import FungicideCard from './FungicideCard';
import InsecticideCard from './InsecticideCard';
import IntegratedSystemTable from './IntegratedSystemTable';
import FilterControls, { FilterOption } from './FilterControls';
import { calculateAmountForArea } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';
import { CheckCircleIcon, LeafIcon } from './icons';
import { getFungicideFracInfos, getInsecticideIracInfos } from '../services/resistanceService';
import { FRAC_CLASSES, IRAC_CLASSES } from '../data/resistanceClasses';
import ResistanceClassBadge from './ResistanceClassBadge';
import { getTodayDateISO } from '../services/weeklyScheduleService';
import SaveTemplateModal from './SaveTemplateModal';
import { CreateProtectionTemplateInput } from '../services/templateDbService';
import SystemComparisonPanel from './SystemComparisonPanel';
import { FreeStockRemainder } from '../services/systemsAnalyticsService';
import { normalizeProductNameKey } from '../services/priceCalculationService';
import CollapsibleInfo from './CollapsibleInfo';

interface ResultsDisplayProps {
  problemType: ProblemType;
  cropType: CropType;
  plotType: PlotType;
  integratedSystemPlan?: Plan[] | null;
  onSavePlan: (plan: Omit<SavedPlan, 'id'>) => Promise<SavedPlan | void> | SavedPlan | void;
  editingPlanId?: string | null;
  editingPlanIsLocked?: boolean;
  onUpdatePlan?: (planId: string, plan: Omit<SavedPlan, 'id'>) => Promise<void> | void;
  allSavedPlans: SavedPlan[];
  onSaveTemplate?: (input: CreateProtectionTemplateInput) => Promise<void>;
  savedTemplatesCount?: number;
  onOpenTemplates?: () => void;
  activeTemplateName?: string | null;
  onShowConsolidated: () => void;
  onOpenWeeklySchedules?: () => void;
  compatibilityDb?: TankMixCompatibilityDatabase;
  onOpenCompatibilityDb?: () => void;
  productPrices?: ProductPriceEntry[];
  onOpenPriceDb?: (planProducts?: string[]) => void;
  freeStockMap?: Map<string, FreeStockRemainder>;
  onOpenStockDb?: (highlightProducts?: string[]) => void;
  customCropData?: Record<CropType, CropData>;
  analogAutoSavedNotice?: string | null;
  onOpenProductDb?: () => void;
  onOpenAnalogModal?: (treatmentIndex: number, productIndex: number, product: Product, readOnly?: boolean) => void;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
  onDeleteProduct: (treatmentIndex: number, productIndex: number) => void;
  onAddTreatment: (type?: 'foliar' | 'soilHerbicide' | 'postHerbicide' | 'soilInsecticide') => void;
  onDeleteTreatment: (treatmentIndex: number) => void;
  onUpdateProductRate: (treatmentIndex: number, productIndex: number, newRate: string) => void;
  onUpdateTreatmentInterval: (treatmentIndex: number, newInterval: number) => void;
  onUpdateAllTreatmentIntervals?: (newInterval: number) => void;
  growingPeriod?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  initialArea?: string;
  initialSowingDate?: string;
  initialFieldName?: string;
  initialHybridName?: string;
  onAreaChange?: (value: string) => void;
  onSowingDateChange?: (value: string) => void;
  onFieldNameChange?: (value: string) => void;
  onHybridNameChange?: (value: string) => void;
  onPlanSaved?: (meta: {
    savedPlanId?: string;
    area: string;
    sowingDate: string;
    fieldName: string;
    hybridName: string;
    isUpdate: boolean;
  }) => void;
  hasUnsavedChanges?: boolean;
  comparedSystemPlan?: Plan[] | null;
  onStartComparison?: () => void;
  onResetComparisonClone?: () => void;
  onPromoteCloneToBase?: () => void;
  onExitComparison?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
}

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ 
  problemType, 
  cropType, 
  plotType, 
  integratedSystemPlan,
  onSavePlan,
  editingPlanId = null,
  editingPlanIsLocked = false,
  onUpdatePlan,
  allSavedPlans,
  onSaveTemplate,
  savedTemplatesCount = 0,
  onOpenTemplates,
  activeTemplateName = null,
  onShowConsolidated,
  onOpenWeeklySchedules,
  compatibilityDb,
  onOpenCompatibilityDb,
  productPrices = [],
  onOpenPriceDb,
  freeStockMap,
  onOpenStockDb,
  customCropData,
  analogAutoSavedNotice,
  onOpenProductDb,
  onOpenAnalogModal,
  onOpenReplacementModal,
  onDeleteProduct,
  onAddTreatment,
  onDeleteTreatment,
  onUpdateProductRate,
  onUpdateTreatmentInterval,
  onUpdateAllTreatmentIntervals,
  growingPeriod,
  isPreCare,
  isAdamaOnly,
  initialArea = '',
  initialSowingDate = '',
  initialFieldName = '',
  initialHybridName = '',
  onAreaChange,
  onSowingDateChange,
  onFieldNameChange,
  onHybridNameChange,
  onPlanSaved,
  hasUnsavedChanges = false,
  comparedSystemPlan = null,
  onStartComparison,
  onResetComparisonClone,
  onPromoteCloneToBase,
  onExitComparison,
  canUndo = false,
  canRedo = false,
  undoCount = 0,
  redoCount = 0,
  onUndo,
  onRedo,
}) => {
  const [isPlanSaved, setIsPlanSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUpdatingChanges, setIsUpdatingChanges] = useState(false);
  const [isChangesSaved, setIsChangesSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasSavedThisSession, setHasSavedThisSession] = useState(false);
  const [isCloneSaved, setIsCloneSaved] = useState(false);
  const [isSavingClone, setIsSavingClone] = useState(false);
  const [cloneSaveError, setCloneSaveError] = useState<string | null>(null);
  const [isSaveTemplateModalOpen, setIsSaveTemplateModalOpen] = useState(false);
  const [fungicideFilters, setFungicideFilters] = useState<Record<string, boolean>>({});
  const [insecticideFilters, setInsecticideFilters] = useState<Record<string, boolean>>({});
  const [fracFilters, setFracFilters] = useState<Record<string, boolean>>({});
  const [iracFilters, setIracFilters] = useState<Record<string, boolean>>({});
  const [groupByClass, setGroupByClass] = useState(false);
  const [area, setArea] = useState(initialArea);
  const [sowingDate, setSowingDate] = useState(initialSowingDate);
  const [fieldName, setFieldName] = useState(initialFieldName);
  const [hybridName, setHybridName] = useState(initialHybridName);
  const { t, language } = useTranslation();

  useEffect(() => {
    setArea(initialArea);
    setSowingDate(initialSowingDate);
    setFieldName(initialFieldName);
    setHybridName(initialHybridName);
  }, [initialArea, initialSowingDate, initialFieldName, initialHybridName]);

  useEffect(() => {
    setIsCloneSaved(false);
    setCloneSaveError(null);
  }, [comparedSystemPlan]);

  const usedFreeStockProducts = useMemo(() => {
    if (!integratedSystemPlan || !freeStockMap || freeStockMap.size === 0) return [];
    const seen = new Set<string>();
    const names: string[] = [];
    integratedSystemPlan.forEach((tr) => {
      (tr?.products || []).forEach((p) => {
        if (!p?.productName) return;
        const key = normalizeProductNameKey(p.productName);
        if (seen.has(key)) return;
        const rem = freeStockMap.get(key);
        if (rem && !rem.unitMismatch && (rem.freeMassG > 0.0001 || rem.freeVolumeMl > 0.0001)) {
          seen.add(key);
          names.push(p.productName);
        }
      });
    });
    return names;
  }, [integratedSystemPlan, freeStockMap]);

  const data = (customCropData || cropData)[cropType];

  const fungicides = useMemo(() => data.fungicides, [data.fungicides]);
  const insecticides = useMemo(() => data.insecticides, [data.insecticides]);
  
  const fungicideControlKeys: (keyof typeof fungicideControlLabels)[] = ['bacteriosis', 'phytophthora', 'rots', 'rootRots'];
  const insecticideControlKeys: (keyof typeof insecticideControlLabels)[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
  
  const fungicideControlLabels = {
    bacteriosis: t('bacteriosis'),
    phytophthora: t('phytophthora'),
    rots: t('rots'),
    rootRots: t('rootRots'),
  };
  
  const insecticideControlLabels = {
    aphids: t('aphids'),
    thrips: t('thrips'),
    whiteflies: t('whiteflies'),
    mites: t('mites'),
    lepidoptera: t('lepidoptera'),
    coleoptera: t('coleoptera'),
  };

  const fungicideOptions: FilterOption[] = useMemo(() => {
    if (problemType !== ProblemType.Diseases) return [];
    const availableOptions = new Set<string>();
    fungicides.forEach(f => {
      Object.entries(f.controls).forEach(([key, value]) => {
        if (value && fungicideControlKeys.includes(key as any)) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: fungicideControlLabels[key as keyof typeof fungicideControlLabels] }));
  }, [fungicides, problemType, t]);

  const availableFracCodes = useMemo(() => {
    if (problemType !== ProblemType.Diseases) return [];
    const codeSet = new Set<string>();
    fungicides.forEach(f => {
      getFungicideFracInfos(f.activeIngredient, f.fracCode).forEach(info => codeSet.add(info.code));
    });
    return Array.from(codeSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [fungicides, problemType]);

  const filteredFungicides = useMemo(() => {
    const activeTargetFilters = Object.keys(fungicideFilters).filter(key => fungicideFilters[key]);
    const activeFracFilters = Object.keys(fracFilters).filter(key => fracFilters[key]);
    return fungicides.filter(f => {
      const matchesTarget = activeTargetFilters.length === 0 || activeTargetFilters.some(filterKey => f.controls[filterKey as keyof typeof f.controls]);
      const fCodes = getFungicideFracInfos(f.activeIngredient, f.fracCode).map(c => c.code);
      const matchesFrac = activeFracFilters.length === 0 || activeFracFilters.some(code => fCodes.includes(code));
      return matchesTarget && matchesFrac;
    });
  }, [fungicides, fungicideFilters, fracFilters]);

  const insecticideOptions: FilterOption[] = useMemo(() => {
    if (problemType !== ProblemType.Pests) return [];
    const availableOptions = new Set<string>();
    insecticides.forEach(i => {
      Object.entries(i.controls).forEach(([key, value]) => {
        if (value && insecticideControlKeys.includes(key as any)) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: insecticideControlLabels[key as keyof typeof insecticideControlLabels] }));
  }, [insecticides, problemType, t]);

  const availableIracCodes = useMemo(() => {
    if (problemType !== ProblemType.Pests) return [];
    const codeSet = new Set<string>();
    insecticides.forEach(i => {
      getInsecticideIracInfos(i.activeIngredient, i.iracCode).forEach(info => codeSet.add(info.code));
    });
    return Array.from(codeSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [insecticides, problemType]);

  const filteredInsecticides = useMemo(() => {
    const activeTargetFilters = Object.keys(insecticideFilters).filter(key => insecticideFilters[key]);
    const activeIracFilters = Object.keys(iracFilters).filter(key => iracFilters[key]);
    return insecticides.filter(i => {
      const matchesTarget = activeTargetFilters.length === 0 || activeTargetFilters.some(filterKey => i.controls[filterKey as keyof typeof i.controls]);
      const iCodes = getInsecticideIracInfos(i.activeIngredient, i.iracCode).map(c => c.code);
      const matchesIrac = activeIracFilters.length === 0 || activeIracFilters.some(code => iCodes.includes(code));
      return matchesTarget && matchesIrac;
    });
  }, [insecticides, insecticideFilters, iracFilters]);

  const handleFungicideFilterChange = (key: string) => {
    setFungicideFilters(prev => ({...prev, [key]: !prev[key]}));
  };
  
  const handleInsecticideFilterChange = (key: string) => {
    setInsecticideFilters(prev => ({...prev, [key]: !prev[key]}));
  };

  const handleFracFilterChange = (code: string) => {
    setFracFilters(prev => ({ ...prev, [code]: !prev[code] }));
  };

  const handleIracFilterChange = (code: string) => {
    setIracFilters(prev => ({ ...prev, [code]: !prev[code] }));
  };
  
  const getTitle = () => {
      const cropName = t(cropType);
      switch(problemType) {
          case ProblemType.Weeds: return `${t('resultsHerbicides')} ${cropName}`;
          case ProblemType.Diseases: return `${t('resultsFungicides')} ${cropName}`;
          case ProblemType.Pests: return `${t('resultsPestcides')} ${cropName}`;
          case ProblemType.Integrated: return `${t('resultsIntegrated')} ${cropName}`;
          default: return "Результати";
      }
  };

  const areaUnit: 'соток' | 'га' = plotType === 'home' ? 'соток' : 'га';
  const numericArea = parseFloat(area.replace(',', '.'));

  const handleSaveInternal = async () => {
    if (!integratedSystemPlan || isPlanSaved || isSaving) return;

    if (!numericArea || numericArea <= 0) {
      setSaveError(t('areaValidationHint'));
      const areaEl = document.getElementById('area-input');
      areaEl?.focus();
      return;
    }

    const effectiveFieldName = fieldName.trim() || t(cropType);
    const effectiveSowingDate = sowingDate || getTodayDateISO();

    if (!fieldName.trim()) setFieldName(effectiveFieldName);
    if (!sowingDate) setSowingDate(effectiveSowingDate);

    const planData: Omit<SavedPlan, 'id'> = {
        cropType,
        plotType,
        area: numericArea,
        areaUnit,
        plan: integratedSystemPlan,
        sowingDate: effectiveSowingDate,
        fieldName: effectiveFieldName,
        hybridName: hybridName.trim() || undefined,
        period: growingPeriod,
        isPreCare,
        isAdamaOnly,
    };

    setIsSaving(true);
    setSaveError(null);
    try {
      const createdPlan = await onSavePlan(planData);
      if (!fieldName.trim()) onFieldNameChange?.(effectiveFieldName);
      if (!sowingDate) onSowingDateChange?.(effectiveSowingDate);
      onPlanSaved?.({
        savedPlanId:
          createdPlan && typeof createdPlan === 'object' && 'id' in createdPlan
            ? createdPlan.id
            : undefined,
        area,
        sowingDate: effectiveSowingDate,
        fieldName: effectiveFieldName,
        hybridName,
        isUpdate: false,
      });
      setIsPlanSaved(true);
      setHasSavedThisSession(true);
      setTimeout(() => setIsPlanSaved(false), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Помилка збереження в базу даних.'
            : 'Failed to save to database.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveChangesInternal = async () => {
    if (!integratedSystemPlan || !editingPlanId || !onUpdatePlan || isUpdatingChanges || isChangesSaved) {
      return;
    }

    if (!numericArea || numericArea <= 0) {
      setSaveError(t('areaValidationHint'));
      const areaEl = document.getElementById('area-input');
      areaEl?.focus();
      return;
    }

    const effectiveFieldName = fieldName.trim() || t(cropType);
    const effectiveSowingDate = sowingDate || getTodayDateISO();

    if (!fieldName.trim()) setFieldName(effectiveFieldName);
    if (!sowingDate) setSowingDate(effectiveSowingDate);

    const planData: Omit<SavedPlan, 'id'> = {
      cropType,
      plotType,
      area: numericArea,
      areaUnit,
      plan: integratedSystemPlan,
      sowingDate: effectiveSowingDate,
      fieldName: effectiveFieldName,
      hybridName: hybridName.trim() || undefined,
      period: growingPeriod,
      isPreCare,
      isAdamaOnly,
      isLocked: editingPlanIsLocked,
    };

    setIsUpdatingChanges(true);
    setSaveError(null);
    try {
      await onUpdatePlan(editingPlanId, planData);
      if (!fieldName.trim()) onFieldNameChange?.(effectiveFieldName);
      if (!sowingDate) onSowingDateChange?.(effectiveSowingDate);
      onPlanSaved?.({
        savedPlanId: editingPlanId,
        area,
        sowingDate: effectiveSowingDate,
        fieldName: effectiveFieldName,
        hybridName,
        isUpdate: true,
      });
      setIsChangesSaved(true);
      setHasSavedThisSession(true);
      setTimeout(() => setIsChangesSaved(false), 3000);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Помилка оновлення системи в базі даних.'
            : 'Failed to update system in database.'
      );
    } finally {
      setIsUpdatingChanges(false);
    }
  };

  const handleSaveCloneInternal = async () => {
    if (!comparedSystemPlan || isCloneSaved || isSavingClone) return;

    if (!numericArea || numericArea <= 0) {
      setCloneSaveError(t('areaValidationHint'));
      const areaEl = document.getElementById('area-input');
      areaEl?.focus();
      return;
    }

    const baseFieldLabel = fieldName.trim() || t(cropType);
    const cloneSuffix = language === 'uk' ? '(Клон)' : '(Clone)';
    const effectiveFieldName = `${baseFieldLabel} ${cloneSuffix}`;
    const effectiveSowingDate = sowingDate || getTodayDateISO();

    const planData: Omit<SavedPlan, 'id'> = {
      cropType,
      plotType,
      area: numericArea,
      areaUnit,
      plan: comparedSystemPlan,
      sowingDate: effectiveSowingDate,
      fieldName: effectiveFieldName,
      hybridName: hybridName.trim() || undefined,
      period: growingPeriod,
      isPreCare,
      isAdamaOnly,
    };

    setIsSavingClone(true);
    setCloneSaveError(null);
    try {
      await onSavePlan(planData);
      setIsCloneSaved(true);
      setHasSavedThisSession(true);
      setTimeout(() => setIsCloneSaved(false), 3000);
    } catch (err) {
      setCloneSaveError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Помилка збереження в базу даних.'
            : 'Failed to save to database.'
      );
    } finally {
      setIsSavingClone(false);
    }
  };

  const handleExportToFile = () => {
    if (!integratedSystemPlan) return;

    const dataToExport: Omit<SavedPlan, 'id'> = {
        cropType,
        plotType,
        area: numericArea || 0,
        areaUnit,
        plan: integratedSystemPlan,
        sowingDate: sowingDate || undefined,
        fieldName: fieldName || undefined,
        hybridName: hybridName || undefined,
        period: growingPeriod,
        isPreCare,
        isAdamaOnly,
    };

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(dataToExport, null, 2));
    const downloadAnchorNode = document.createElement('a');
    
    const cropLabel = t(cropType).replace(/ /g, '_');
    const fileName = `${cropLabel}_Система_Захисту.json`;
    
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", fileName);
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const renderContent = () => {
    switch (problemType) {
      case ProblemType.Weeds:
        return data.herbicides.length > 0 ? (
          <div className="space-y-4">
            {data.herbicides.map((h, index) => <HerbicideCard key={index} herbicide={h} compatibilityDb={compatibilityDb} />)}
          </div>
        ) : (
          <p className="text-center text-gray-500 py-4">{t('noDataForCrop')}</p>
        );
      case ProblemType.Diseases: {
        const groupedByFrac = availableFracCodes
          .map(code => ({
            code,
            meta: FRAC_CLASSES[code],
            items: filteredFungicides.filter(f =>
              getFungicideFracInfos(f.activeIngredient, f.fracCode).some(c => c.code === code)
            ),
          }))
          .filter(g => g.items.length > 0);

        return (
          <>
            <FilterControls options={fungicideOptions} activeFilters={fungicideFilters} onFilterChange={handleFungicideFilterChange} />
            {availableFracCodes.length > 0 && (
              <div className="mb-6 bg-indigo-50/70 p-4 rounded-lg border border-indigo-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="font-semibold text-indigo-900">{t('filterByFrac')}</h4>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-indigo-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={groupByClass}
                      onChange={(e) => setGroupByClass(e.target.checked)}
                      className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    {t('groupByFrac')}
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableFracCodes.map(code => {
                    const meta = FRAC_CLASSES[code];
                    const isActive = !!fracFilters[code];
                    return (
                      <button
                        key={code}
                        onClick={() => handleFracFilterChange(code)}
                        title={language === 'uk' ? meta?.groupNameUK : meta?.groupNameEN}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-colors border ${
                          isActive
                            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                            : 'bg-white text-indigo-800 border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        FRAC {code}{meta ? ` • ${language === 'uk' ? meta.groupNameUK.split('(')[0].trim() : meta.groupNameEN.split('(')[0].trim()}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {filteredFungicides.length > 0 ? (
              groupByClass ? (
                <div className="space-y-6">
                  {groupedByFrac.map(group => (
                    <div key={group.code} className="space-y-3">
                      <div className="flex items-center gap-2 border-b border-indigo-200 pb-1.5">
                        {group.meta ? (
                          <ResistanceClassBadge
                            system="FRAC"
                            codes={[group.meta]}
                            label={`FRAC ${group.code}`}
                            className="px-2.5 py-0.5 bg-indigo-600 text-white text-xs font-bold rounded hover:bg-indigo-700"
                          />
                        ) : (
                          <span className="px-2.5 py-0.5 bg-indigo-600 text-white text-xs font-bold rounded">
                            FRAC {group.code}
                          </span>
                        )}
                        <h4 className="font-bold text-gray-800 text-sm">
                          {language === 'uk' ? group.meta?.groupNameUK : group.meta?.groupNameEN}
                        </h4>
                        <span className="text-xs text-gray-400">({group.items.length})</span>
                      </div>
                      <div className="space-y-3">
                        {group.items.map((f, idx) => (
                          <FungicideCard key={`${group.code}-${f.productName}-${idx}`} fungicide={f} plotType={plotType} compatibilityDb={compatibilityDb} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredFungicides.map((f, index) => <FungicideCard key={index} fungicide={f} plotType={plotType} compatibilityDb={compatibilityDb} />)}
                </div>
              )
            ) : (
              <p className="text-center text-gray-500 py-4">{t('noFilteredProducts')}</p>
            )}
          </>
        );
      }
      case ProblemType.Pests: {
        const groupedByIrac = availableIracCodes
          .map(code => ({
            code,
            meta: IRAC_CLASSES[code],
            items: filteredInsecticides.filter(i =>
              getInsecticideIracInfos(i.activeIngredient, i.iracCode).some(c => c.code === code)
            ),
          }))
          .filter(g => g.items.length > 0);

        return (
          <>
            <FilterControls options={insecticideOptions} activeFilters={insecticideFilters} onFilterChange={handleInsecticideFilterChange} />
            {availableIracCodes.length > 0 && (
              <div className="mb-6 bg-rose-50/70 p-4 rounded-lg border border-rose-100">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h4 className="font-semibold text-rose-900">{t('filterByIrac')}</h4>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-800 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={groupByClass}
                      onChange={(e) => setGroupByClass(e.target.checked)}
                      className="rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                    />
                    {t('groupByIrac')}
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {availableIracCodes.map(code => {
                    const meta = IRAC_CLASSES[code];
                    const isActive = !!iracFilters[code];
                    return (
                      <button
                        key={code}
                        onClick={() => handleIracFilterChange(code)}
                        title={language === 'uk' ? meta?.groupNameUK : meta?.groupNameEN}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition-colors border ${
                          isActive
                            ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                            : 'bg-white text-rose-800 border-rose-200 hover:bg-rose-100'
                        }`}
                      >
                        IRAC {code}{meta ? ` • ${language === 'uk' ? meta.groupNameUK.split('(')[0].trim() : meta.groupNameEN.split('(')[0].trim()}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {filteredInsecticides.length > 0 ? (
              groupByClass ? (
                <div className="space-y-6">
                  {groupedByIrac.map(group => (
                    <div key={group.code} className="space-y-3">
                      <div className="flex items-center gap-2 border-b border-rose-200 pb-1.5">
                        {group.meta ? (
                          <ResistanceClassBadge
                            system="IRAC"
                            codes={[group.meta]}
                            label={`IRAC ${group.code}`}
                            className="px-2.5 py-0.5 bg-rose-600 text-white text-xs font-bold rounded hover:bg-rose-700"
                          />
                        ) : (
                          <span className="px-2.5 py-0.5 bg-rose-600 text-white text-xs font-bold rounded">
                            IRAC {group.code}
                          </span>
                        )}
                        <h4 className="font-bold text-gray-800 text-sm">
                          {language === 'uk' ? group.meta?.groupNameUK : group.meta?.groupNameEN}
                        </h4>
                        <span className="text-xs text-gray-400">({group.items.length})</span>
                      </div>
                      <div className="space-y-3">
                        {group.items.map((i, idx) => (
                          <InsecticideCard key={`${group.code}-${i.productName}-${idx}`} insecticide={i} plotType={plotType} compatibilityDb={compatibilityDb} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredInsecticides.map((i, index) => <InsecticideCard key={index} insecticide={i} plotType={plotType} compatibilityDb={compatibilityDb} />)}
                </div>
              )
            ) : (
              <p className="text-center text-gray-500 py-4">{t('noFilteredProducts')}</p>
            )}
          </>
        );
      }
      case ProblemType.Integrated:
        return integratedSystemPlan ? (
          <>
            {activeTemplateName && (
              <CollapsibleInfo
                variant="subtle"
                tone="violet"
                title={activeTemplateName}
                className="mb-4"
              >
                <p>{t('templateAppliedBanner', { name: activeTemplateName })}</p>
              </CollapsibleInfo>
            )}
            <div className="my-6 p-4 bg-gray-50 rounded-lg border shadow-sm space-y-3">
              <div className="flex flex-col lg:flex-row items-center gap-4 flex-wrap justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button 
                    onClick={onShowConsolidated} 
                    className="px-4 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition-colors shadow-sm text-sm"
                  >
                    {t('savedPlansButton')} ({allSavedPlans.length})
                  </button>
                  {onSaveTemplate && (
                    <button
                      type="button"
                      onClick={() => setIsSaveTemplateModalOpen(true)}
                      className="px-4 py-2 bg-violet-600 text-white font-semibold rounded-lg hover:bg-violet-700 transition-colors flex items-center gap-1.5 shadow-sm text-sm"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                      </svg>
                      <span>{t('saveAsTemplateBtn')}</span>
                    </button>
                  )}
                  {onOpenTemplates && (
                    <button
                      type="button"
                      onClick={onOpenTemplates}
                      className="px-3.5 py-2 bg-violet-50 text-violet-800 border border-violet-200 font-semibold rounded-lg hover:bg-violet-100 transition-colors shadow-sm text-sm"
                    >
                      {t('templatesButton')} ({savedTemplatesCount})
                    </button>
                  )}
                  <button 
                    onClick={handleExportToFile} 
                    className="px-4 py-2 bg-indigo-500 text-white font-semibold rounded-lg hover:bg-indigo-600 transition-colors flex items-center gap-2 has-tooltip shadow-sm text-sm"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    {t('exportCurrentSystem')}
                    <span className="tooltip">{t('saveProfileTooltip')}</span>
                  </button>
                  {onOpenWeeklySchedules && (
                    <button
                      type="button"
                      onClick={onOpenWeeklySchedules}
                      className="px-4 py-2 bg-teal-600 text-white font-semibold rounded-lg hover:bg-teal-700 transition-colors shadow-sm text-sm whitespace-nowrap shrink-0"
                    >
                      {t('weeklySchedulesButton')}
                    </button>
                  )}
                  {onStartComparison && !comparedSystemPlan && (
                    <button
                      type="button"
                      onClick={onStartComparison}
                      className="px-4 py-2 bg-slate-900 text-white font-semibold rounded-lg hover:bg-slate-800 transition-colors flex items-center gap-1.5 shadow-sm text-sm whitespace-nowrap shrink-0"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                      </svg>
                      <span>{t('compareSystemsBtn')}</span>
                    </button>
                  )}
                  {onUndo && onRedo && (
                    <div
                      className="inline-flex items-center rounded-lg border border-slate-200 bg-white shadow-sm overflow-hidden shrink-0"
                      role="group"
                      aria-label={`${t('undoAction')} / ${t('redoAction')}`}
                    >
                      <button
                        type="button"
                        onClick={onUndo}
                        disabled={!canUndo}
                        title={t('undoTooltip')}
                        aria-label={t('undoTooltip')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l-4-4m0 0l4-4m-4 4h11a4 4 0 010 8h-1" />
                        </svg>
                        <span>{t('undoAction')}</span>
                        {undoCount > 0 && (
                          <span className="text-[11px] font-bold text-slate-500">({undoCount})</span>
                        )}
                      </button>
                      <div className="w-px h-5 bg-slate-200" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={onRedo}
                        disabled={!canRedo}
                        title={t('redoTooltip')}
                        aria-label={t('redoTooltip')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 14l4-4m0 0l-4-4m4 4H8a4 4 0 000 8h1" />
                        </svg>
                        <span>{t('redoAction')}</span>
                        {redoCount > 0 && (
                          <span className="text-[11px] font-bold text-slate-500">({redoCount})</span>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-4 border-t lg:border-t-0 lg:border-l pt-4 lg:pt-0 lg:pl-4 flex-wrap">
                    <div className="flex items-center gap-2">
                        <label htmlFor="field-name-input" className="font-semibold text-gray-700 whitespace-nowrap text-sm">
                            {t('fieldNameLabel')}:
                        </label>
                        <input
                            id="field-name-input"
                            type="text"
                            value={fieldName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFieldName(val);
                              onFieldNameChange?.(val);
                            }}
                            className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-32 bg-white"
                            placeholder={t('fieldNamePlaceholder')}
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <label htmlFor="hybrid-name-input" className="font-semibold text-gray-700 whitespace-nowrap text-sm">
                            {t('hybridNameLabel')}:
                        </label>
                        <input
                            id="hybrid-name-input"
                            type="text"
                            value={hybridName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setHybridName(val);
                              onHybridNameChange?.(val);
                            }}
                            className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-32 bg-white"
                            placeholder={t('hybridNamePlaceholder')}
                        />
                    </div>
                    <div className="flex items-center gap-2">
                       <label htmlFor="sowing-date-input" className="font-semibold text-gray-700 whitespace-nowrap text-sm">
                           {t('sowingDateLabel')}:
                       </label>
                       <input
                           id="sowing-date-input"
                           type="date"
                           value={sowingDate}
                           onChange={(e) => {
                             const val = e.target.value;
                             setSowingDate(val);
                             onSowingDateChange?.(val);
                           }}
                           className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm bg-white"
                           placeholder={t('sowingDatePlaceholder')}
                       />
                    </div>
                    <div className="flex items-center gap-2">
                        <label htmlFor="area-input" className="font-semibold text-gray-700 whitespace-nowrap text-sm">
                         {t('areaLabel')} ({areaUnit}):
                       </label>
                       <input
                         id="area-input"
                         type="number"
                         value={area}
                         onChange={(e) => {
                           const val = e.target.value;
                           setArea(val);
                           onAreaChange?.(val);
                           if (saveError) setSaveError(null);
                         }}
                         className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-24 bg-white"
                         placeholder={`e.g., ${plotType === 'home' ? '5' : '10'}`}
                         min="0"
                         step="any"
                       />
                     </div>
                    {editingPlanId && onUpdatePlan && (
                      <button
                        type="button"
                        onClick={handleSaveChangesInternal}
                        disabled={isChangesSaved || isUpdatingChanges}
                        className={`px-4 py-2 font-bold rounded-lg transition-all flex items-center justify-center shadow-md text-sm whitespace-nowrap shrink-0 ${
                          isChangesSaved
                            ? 'bg-teal-600 text-white cursor-default scale-100'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800 hover:shadow-lg transform hover:-translate-y-0.5 active:scale-95 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:transform-none'
                        }`}
                      >
                        {isUpdatingChanges ? (
                          <span>{t('savingToDb')}</span>
                        ) : isChangesSaved ? (
                          <>
                            <CheckCircleIcon className="w-5 h-5 mr-2" />
                            {t('changesSavedSuccess')}
                          </>
                        ) : (
                          t('saveChangesBtn')
                        )}
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={handleSaveInternal}
                    disabled={isPlanSaved || isSaving}
                    className={`px-4 py-2 font-bold rounded-lg transition-all flex items-center justify-center shadow-md text-sm whitespace-nowrap shrink-0 ${
                      isPlanSaved 
                        ? 'bg-teal-600 text-white cursor-default scale-100' 
                        : editingPlanId
                        ? 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-sm disabled:opacity-50'
                        : 'bg-green-600 text-white hover:bg-green-700 hover:shadow-lg transform hover:-translate-y-0.5 active:scale-95 disabled:bg-gray-400 disabled:cursor-not-allowed disabled:transform-none'
                    }`}
                  >
                    {isSaving ? (
                        <span>{t('savingToDb')}</span>
                    ) : isPlanSaved ? (
                        <>
                            <CheckCircleIcon className="w-5 h-5 mr-2"/>
                            {t('savedToDbSuccess')} 
                        </>
                    ) : (
                        editingPlanId ? t('saveAsNewPlanBtn') : t('saveCurrentSystemDb')
                    )}
                  </button>
                </div>
              </div>

              {saveError && (
                <div className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {saveError}
                </div>
              )}

              {hasSavedThisSession && !saveError && onOpenWeeklySchedules && (
                <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span>{t('savedToDbSuccess')}</span>
                  <button
                    type="button"
                    onClick={onOpenWeeklySchedules}
                    className="font-bold underline hover:text-teal-950"
                  >
                    {t('openWeeklySchedulesLink')} →
                  </button>
                </div>
              )}
              {analogAutoSavedNotice && (
                <CollapsibleInfo
                  variant="subtle"
                  tone="emerald"
                  title={t('analogOpenProductDbLink')}
                  actionSlot={
                    onOpenProductDb ? (
                      <button
                        type="button"
                        onClick={onOpenProductDb}
                        className="text-xs font-bold underline text-emerald-900 hover:text-emerald-950 whitespace-nowrap shrink-0"
                      >
                        {t('analogOpenProductDbLink')} →
                      </button>
                    ) : undefined
                  }
                >
                  <p className="font-medium">{analogAutoSavedNotice}</p>
                </CollapsibleInfo>
              )}
              {usedFreeStockProducts.length > 0 && (
                <CollapsibleInfo
                  variant="subtle"
                  tone="teal"
                  title={t('freeStockUsedBannerTitle', { count: usedFreeStockProducts.length })}
                  actionSlot={
                    onOpenStockDb ? (
                      <button
                        type="button"
                        onClick={() => onOpenStockDb(usedFreeStockProducts)}
                        className="text-xs font-bold underline text-teal-900 hover:text-teal-950 whitespace-nowrap shrink-0"
                      >
                        {t('analyticsOpenStockDbBtn')} →
                      </button>
                    ) : undefined
                  }
                >
                  <p>{usedFreeStockProducts.join(', ')}</p>
                </CollapsibleInfo>
              )}
            </div>
            {comparedSystemPlan && onResetComparisonClone && onPromoteCloneToBase && onExitComparison ? (
              <SystemComparisonPanel
                basePlan={integratedSystemPlan}
                clonePlan={comparedSystemPlan}
                cropType={cropType}
                plotType={plotType}
                area={numericArea > 0 ? numericArea : undefined}
                sowingDate={sowingDate}
                growingPeriod={growingPeriod}
                isPreCare={isPreCare}
                compatibilityDb={compatibilityDb}
                productPrices={productPrices}
                freeStockMap={freeStockMap}
                onOpenCompatibilityDb={onOpenCompatibilityDb}
                onOpenPriceDb={onOpenPriceDb}
                onOpenStockDb={onOpenStockDb}
                onOpenAnalogModal={onOpenAnalogModal}
                onOpenReplacementModal={onOpenReplacementModal}
                onDeleteProduct={onDeleteProduct}
                onAddTreatment={onAddTreatment}
                onDeleteTreatment={onDeleteTreatment}
                onUpdateProductRate={onUpdateProductRate}
                onUpdateTreatmentInterval={onUpdateTreatmentInterval}
                onUpdateAllTreatmentIntervals={onUpdateAllTreatmentIntervals}
                onResetClone={onResetComparisonClone}
                onPromoteCloneToBase={onPromoteCloneToBase}
                onSaveClonePlan={handleSaveCloneInternal}
                onExitComparison={onExitComparison}
                isSavingClone={isSavingClone}
                isCloneSaved={isCloneSaved}
                cloneSaveError={cloneSaveError}
                canUndo={canUndo}
                canRedo={canRedo}
                undoCount={undoCount}
                redoCount={redoCount}
                onUndo={onUndo}
                onRedo={onRedo}
              />
            ) : (
              <>
                <CollapsibleInfo
                  variant="inline"
                  tone="amber"
                  title={t('footerNoteTitle')}
                  className="mb-4"
                  contentClassName="text-sm text-gray-600"
                >
                  <p>{t('noteInterval')}</p>
                </CollapsibleInfo>
                <IntegratedSystemTable 
                  plan={integratedSystemPlan} 
                  plotType={plotType}
                  cropType={cropType} 
                  area={numericArea > 0 ? numericArea : undefined}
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
                  onOpenAnalogModal={onOpenAnalogModal}
                  canUndo={canUndo}
                  canRedo={canRedo}
                  undoCount={undoCount}
                  redoCount={redoCount}
                  onUndo={onUndo}
                  onRedo={onRedo}
                />
              </>
            )}
            {onSaveTemplate && (
              <SaveTemplateModal
                isOpen={isSaveTemplateModalOpen}
                onClose={() => setIsSaveTemplateModalOpen(false)}
                cropType={cropType}
                plotType={plotType}
                period={growingPeriod}
                isPreCare={isPreCare}
                isAdamaOnly={isAdamaOnly}
                plan={comparedSystemPlan || integratedSystemPlan}
                onSaveTemplate={onSaveTemplate}
                onOpenTemplates={onOpenTemplates}
              />
            )}
          </>
        ) : (
            <p className="text-center text-gray-500 py-4">План не згенеровано. Спробуйте ще раз.</p>
        );
      default:
        return null;
    }
  }

  return (
    <div className="mt-8 animate-fade-in">
        <div className="flex flex-wrap items-center gap-3 mb-6 pb-2 border-b-2 border-green-200">
          <h3 className="text-2xl font-bold text-left text-gray-700">{getTitle()}</h3>
          {problemType === ProblemType.Integrated && isPreCare && (
            <span
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-green-100 text-green-800 border border-green-300 text-xs font-bold"
              title={t('preCareTooltip')}
            >
              <LeafIcon className="h-3.5 w-3.5" />
              {t('preCareTitle')}
            </span>
          )}
          {problemType === ProblemType.Integrated && hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-300 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-amber-500" aria-hidden="true" />
              {t('unsavedChangesBadge')}
            </span>
          )}
        </div>
        {renderContent()}
    </div>
  );
};

export default ResultsDisplay;