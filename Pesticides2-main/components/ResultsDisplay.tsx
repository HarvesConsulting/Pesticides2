
import React, { useState, useMemo, useEffect } from 'react';
import { ProblemType, CropType, PlotType, SavedPlan, Plan, TankMixCompatibilityDatabase, ProductPriceEntry, CropData, Product, RotDiseaseKey, FieldCultivationType, FieldPassport, FieldSeason } from '../types';
import { cropData } from '../data/cropData';
import { ROT_DISEASE_DEFINITIONS, getEffectiveFungicideRotDetails } from '../data/fungicideRotDetails';
import HerbicideCard from './HerbicideCard';
import HerbicideWeedMatrix from './HerbicideWeedMatrix';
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
import type { ProductRegistryCheckResult } from '../services/stateRegistryService';
import {
  convertHaToPlanArea,
  deriveSeasonYearFromDate,
  sortFieldSeasonsDesc,
} from '../services/fieldPassportDbService';

interface ResultsDisplayProps {
  problemType: ProblemType;
  cropType: CropType;
  plotType: PlotType;
  integratedSystemPlan?: Plan[] | null;
  onSavePlan: (
    plan: Omit<SavedPlan, 'id'>,
    saveOptions?: {
      cultivationType?: FieldCultivationType;
      syncExisting?: boolean;
      skipAutoCreatePassport?: boolean;
    }
  ) => Promise<SavedPlan | void> | SavedPlan | void;
  editingPlanId?: string | null;
  editingPlanIsLocked?: boolean;
  onUpdatePlan?: (
    planId: string,
    plan: Omit<SavedPlan, 'id'>,
    saveOptions?: {
      cultivationType?: FieldCultivationType;
      syncExisting?: boolean;
    }
  ) => Promise<SavedPlan | void> | SavedPlan | void;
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
  onOpenStateRegistryDb?: (initialQuery?: string, cropFilter?: CropType | 'ALL') => void;
  onOpenEuRegistryDb?: (initialQuery?: string) => void;
  customCropData?: Record<CropType, CropData>;
  analogAutoSavedNotice?: string | null;
  onOpenProductDb?: () => void;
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
  growingPeriod?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  initialArea?: string;
  initialSowingDate?: string;
  initialFieldName?: string;
  initialHybridName?: string;
  initialHarvestDateOverride?: string;
  initialFieldId?: string;
  initialSeasonId?: string;
  fields?: FieldPassport[];
  fieldSeasons?: FieldSeason[];
  onAreaChange?: (value: string) => void;
  onSowingDateChange?: (value: string) => void;
  onFieldNameChange?: (value: string) => void;
  onHybridNameChange?: (value: string) => void;
  onHarvestDateOverrideChange?: (value: string) => void;
  onFieldIdChange?: (value: string) => void;
  onSeasonIdChange?: (value: string) => void;
  onOpenFieldsPage?: () => void;
  onPlanSaved?: (meta: {
    savedPlanId?: string;
    area: string;
    sowingDate: string;
    fieldName: string;
    hybridName: string;
    harvestDateOverride: string;
    fieldId?: string;
    seasonId?: string;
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
  onNewCalculation?: () => void;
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
  onSaveTemplate,
  savedTemplatesCount = 0,
  onOpenTemplates,
  activeTemplateName = null,
  onOpenWeeklySchedules,
  compatibilityDb,
  onOpenCompatibilityDb,
  productPrices = [],
  onOpenPriceDb,
  freeStockMap,
  onOpenStockDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  customCropData,
  analogAutoSavedNotice,
  onOpenProductDb,
  onOpenAnalogModal,
  onOpenStateRegistryReplaceModal,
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
  isUaLawOnly,
  isEuLawOnly,
  initialArea = '',
  initialSowingDate = '',
  initialFieldName = '',
  initialHybridName = '',
  initialHarvestDateOverride = '',
  initialFieldId = '',
  initialSeasonId = '',
  fields = [],
  fieldSeasons = [],
  onAreaChange,
  onSowingDateChange,
  onFieldNameChange,
  onHybridNameChange,
  onHarvestDateOverrideChange,
  onFieldIdChange,
  onSeasonIdChange,
  onOpenFieldsPage,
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
  onNewCalculation,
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
  const [rotSubFilters, setRotSubFilters] = useState<Partial<Record<RotDiseaseKey, boolean>>>({});
  const [insecticideFilters, setInsecticideFilters] = useState<Record<string, boolean>>({});
  const [fracFilters, setFracFilters] = useState<Record<string, boolean>>({});
  const [iracFilters, setIracFilters] = useState<Record<string, boolean>>({});
  const [groupByClass, setGroupByClass] = useState(false);
  const [weedsViewMode, setWeedsViewMode] = useState<'both' | 'matrix' | 'cards'>('both');
  const [area, setArea] = useState(initialArea);
  const [sowingDate, setSowingDate] = useState(initialSowingDate);
  const [fieldName, setFieldName] = useState(initialFieldName);
  const [hybridName, setHybridName] = useState(initialHybridName);
  const [harvestDateOverride, setHarvestDateOverride] = useState(initialHarvestDateOverride);
  const [selectedFieldId, setSelectedFieldId] = useState(initialFieldId);
  const [selectedSeasonId, setSelectedSeasonId] = useState(initialSeasonId);
  const [cultivationType, setCultivationType] = useState<FieldCultivationType>('open_field');
  const [constructorMode, setConstructorMode] = useState<'view' | 'edit'>('view');
  const { t, language } = useTranslation();

  useEffect(() => {
    setArea(initialArea);
    setSowingDate(initialSowingDate);
    setFieldName(initialFieldName);
    setHybridName(initialHybridName);
    setHarvestDateOverride(initialHarvestDateOverride);
    setSelectedFieldId(initialFieldId);
    setSelectedSeasonId(initialSeasonId);
  }, [
    initialArea,
    initialSowingDate,
    initialFieldName,
    initialHybridName,
    initialHarvestDateOverride,
    initialFieldId,
    initialSeasonId,
  ]);

  const selectedFieldPassport = useMemo(
    () => (selectedFieldId ? fields.find((f) => f.id === selectedFieldId) || null : null),
    [fields, selectedFieldId]
  );

  useEffect(() => {
    if (selectedFieldPassport) {
      setCultivationType(selectedFieldPassport.cultivationType);
    }
  }, [selectedFieldPassport]);

  const nameMatchCandidate = useMemo(() => {
    if (selectedFieldId) return null;
    const normalized = fieldName.trim().toLowerCase();
    if (!normalized) return null;
    return fields.find((f) => f.fieldName.trim().toLowerCase() === normalized) || null;
  }, [fields, fieldName, selectedFieldId]);

  const seasonsForSelectedField = useMemo(() => {
    if (!selectedFieldId) return [];
    return sortFieldSeasonsDesc(fieldSeasons.filter((s) => s.fieldId === selectedFieldId));
  }, [fieldSeasons, selectedFieldId]);

  const handleSelectFieldPassport = (nextFieldId: string) => {
    setSelectedFieldId(nextFieldId);
    onFieldIdChange?.(nextFieldId);

    if (!nextFieldId) {
      setSelectedSeasonId('');
      onSeasonIdChange?.('');
      return;
    }

    const field = fields.find((f) => f.id === nextFieldId);
    if (!field) return;

    setCultivationType(field.cultivationType);
    setFieldName(field.fieldName);
    onFieldNameChange?.(field.fieldName);

    const convertedArea = String(convertHaToPlanArea(field.areaHa, plotType));
    setArea(convertedArea);
    onAreaChange?.(convertedArea);
    if (saveError) setSaveError(null);

    const matchingSeasons = sortFieldSeasonsDesc(
      fieldSeasons.filter((s) => s.fieldId === nextFieldId)
    );

    const preferredSeason =
      matchingSeasons.find((s) => s.cropType === cropType) || matchingSeasons[0] || null;

    if (preferredSeason) {
      setSelectedSeasonId(preferredSeason.seasonId);
      onSeasonIdChange?.(preferredSeason.seasonId);
      if (preferredSeason.hybridName) {
        setHybridName(preferredSeason.hybridName);
        onHybridNameChange?.(preferredSeason.hybridName);
      }
      if (preferredSeason.plantingDate) {
        setSowingDate(preferredSeason.plantingDate);
        onSowingDateChange?.(preferredSeason.plantingDate);
      }
      if (preferredSeason.harvestDate) {
        setHarvestDateOverride(preferredSeason.harvestDate);
        onHarvestDateOverrideChange?.(preferredSeason.harvestDate);
      }
    } else {
      setSelectedSeasonId('');
      onSeasonIdChange?.('');
    }
  };

  const handleSelectFieldSeason = (nextSeasonId: string) => {
    setSelectedSeasonId(nextSeasonId);
    onSeasonIdChange?.(nextSeasonId);

    if (!nextSeasonId) return;
    const season = fieldSeasons.find((s) => s.seasonId === nextSeasonId);
    if (!season) return;

    if (season.hybridName) {
      setHybridName(season.hybridName);
      onHybridNameChange?.(season.hybridName);
    }
    if (season.plantingDate) {
      setSowingDate(season.plantingDate);
      onSowingDateChange?.(season.plantingDate);
    }
    if (season.harvestDate) {
      setHarvestDateOverride(season.harvestDate);
      onHarvestDateOverrideChange?.(season.harvestDate);
    }
  };

  useEffect(() => {
    setIsCloneSaved(false);
    setCloneSaveError(null);
    if (comparedSystemPlan) {
      setConstructorMode('edit');
    }
  }, [comparedSystemPlan]);

  useEffect(() => {
    setRotSubFilters({});
  }, [cropType, problemType]);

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

  const rotDiseaseCounts = useMemo(() => {
    const counts: Record<RotDiseaseKey, number> = {
      alternaria: 0,
      grayMold: 0,
      anthracnose: 0,
      septoria: 0,
      stemphylium: 0,
      fusarium: 0,
      powderyMildew: 0,
      whiteMold: 0,
      phoma: 0,
      cladosporium: 0,
    };
    if (problemType !== ProblemType.Diseases) return counts;
    fungicides.forEach((f) => {
      const eff = getEffectiveFungicideRotDetails(f.productName, f.rotDetails);
      ROT_DISEASE_DEFINITIONS.forEach((def) => {
        if (eff[def.key]) counts[def.key] += 1;
      });
    });
    return counts;
  }, [fungicides, problemType]);

  const filteredFungicides = useMemo(() => {
    const activeTargetFilters = Object.keys(fungicideFilters).filter(key => fungicideFilters[key]);
    const activeRotFilters = (Object.keys(rotSubFilters) as RotDiseaseKey[]).filter(key => rotSubFilters[key]);
    const activeFracFilters = Object.keys(fracFilters).filter(key => fracFilters[key]);
    return fungicides.filter(f => {
      const matchesTarget = activeTargetFilters.length === 0 || activeTargetFilters.some(filterKey => f.controls[filterKey as keyof typeof f.controls]);
      const effRots = getEffectiveFungicideRotDetails(f.productName, f.rotDetails);
      const matchesRotSub = activeRotFilters.length === 0 || activeRotFilters.some(rotKey => Boolean(effRots[rotKey]));
      const fCodes = getFungicideFracInfos(f.activeIngredient, f.fracCode).map(c => c.code);
      const matchesFrac = activeFracFilters.length === 0 || activeFracFilters.some(code => fCodes.includes(code));
      return matchesTarget && matchesRotSub && matchesFrac;
    });
  }, [fungicides, fungicideFilters, rotSubFilters, fracFilters]);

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

  const handleRotSubFilterChange = (key: RotDiseaseKey) => {
    setRotSubFilters(prev => ({ ...prev, [key]: !prev[key] }));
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

    const effectiveFieldId = selectedFieldId.trim() || undefined;
    const effectiveSeasonId =
      effectiveFieldId && selectedSeasonId.trim() ? selectedSeasonId.trim() : undefined;

    const planData: Omit<SavedPlan, 'id'> = {
        cropType,
        plotType,
        area: numericArea,
        areaUnit,
        plan: integratedSystemPlan,
        sowingDate: effectiveSowingDate,
        fieldName: effectiveFieldName,
        hybridName: hybridName.trim() || undefined,
        fieldId: effectiveFieldId,
        seasonId: effectiveSeasonId,
        period: growingPeriod,
        harvestDateOverride: harvestDateOverride.trim() || undefined,
        isPreCare,
        isAdamaOnly,
        isUaLawOnly,
        isEuLawOnly,
    };

    setIsSaving(true);
    setSaveError(null);
    try {
      const createdPlan = await onSavePlan(planData, {
        cultivationType,
        syncExisting: true,
      });
      const resolvedFieldId =
        createdPlan && typeof createdPlan === 'object' && createdPlan.fieldId
          ? createdPlan.fieldId
          : effectiveFieldId;
      const resolvedSeasonId =
        createdPlan && typeof createdPlan === 'object' && createdPlan.seasonId
          ? createdPlan.seasonId
          : effectiveSeasonId;
      if (resolvedFieldId) {
        setSelectedFieldId(resolvedFieldId);
        onFieldIdChange?.(resolvedFieldId);
      }
      if (resolvedSeasonId) {
        setSelectedSeasonId(resolvedSeasonId);
        onSeasonIdChange?.(resolvedSeasonId);
      }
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
        harvestDateOverride: harvestDateOverride.trim(),
        fieldId: resolvedFieldId,
        seasonId: resolvedSeasonId,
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

    const effectiveFieldId = selectedFieldId.trim() || undefined;
    const effectiveSeasonId =
      effectiveFieldId && selectedSeasonId.trim() ? selectedSeasonId.trim() : undefined;

    const planData: Omit<SavedPlan, 'id'> = {
      cropType,
      plotType,
      area: numericArea,
      areaUnit,
      plan: integratedSystemPlan,
      sowingDate: effectiveSowingDate,
      fieldName: effectiveFieldName,
      hybridName: hybridName.trim() || undefined,
      fieldId: effectiveFieldId,
      seasonId: effectiveSeasonId,
      period: growingPeriod,
      harvestDateOverride: harvestDateOverride.trim() || undefined,
      isPreCare,
      isAdamaOnly,
      isUaLawOnly,
      isEuLawOnly,
      isLocked: editingPlanIsLocked,
    };

    setIsUpdatingChanges(true);
    setSaveError(null);
    try {
      const updatedPlan = await onUpdatePlan(editingPlanId, planData, {
        cultivationType,
        syncExisting: true,
      });
      const resolvedFieldId =
        updatedPlan && typeof updatedPlan === 'object' && updatedPlan.fieldId
          ? updatedPlan.fieldId
          : effectiveFieldId;
      const resolvedSeasonId =
        updatedPlan && typeof updatedPlan === 'object' && updatedPlan.seasonId
          ? updatedPlan.seasonId
          : effectiveSeasonId;
      if (resolvedFieldId) {
        setSelectedFieldId(resolvedFieldId);
        onFieldIdChange?.(resolvedFieldId);
      }
      if (resolvedSeasonId) {
        setSelectedSeasonId(resolvedSeasonId);
        onSeasonIdChange?.(resolvedSeasonId);
      }
      if (!fieldName.trim()) onFieldNameChange?.(effectiveFieldName);
      if (!sowingDate) onSowingDateChange?.(effectiveSowingDate);
      onPlanSaved?.({
        savedPlanId: editingPlanId,
        area,
        sowingDate: effectiveSowingDate,
        fieldName: effectiveFieldName,
        hybridName,
        harvestDateOverride: harvestDateOverride.trim(),
        fieldId: resolvedFieldId,
        seasonId: resolvedSeasonId,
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
    const effectiveFieldId = selectedFieldId.trim() || undefined;
    const effectiveSeasonId =
      effectiveFieldId && selectedSeasonId.trim() ? selectedSeasonId.trim() : undefined;

    const planData: Omit<SavedPlan, 'id'> = {
      cropType,
      plotType,
      area: numericArea,
      areaUnit,
      plan: comparedSystemPlan,
      sowingDate: effectiveSowingDate,
      fieldName: effectiveFieldName,
      hybridName: hybridName.trim() || undefined,
      fieldId: effectiveFieldId,
      seasonId: effectiveSeasonId,
      period: growingPeriod,
      harvestDateOverride: harvestDateOverride.trim() || undefined,
      isPreCare,
      isAdamaOnly,
      isUaLawOnly,
      isEuLawOnly,
    };

    setIsSavingClone(true);
    setCloneSaveError(null);
    try {
      await onSavePlan(planData, {
        cultivationType,
        syncExisting: false,
        skipAutoCreatePassport: !effectiveFieldId,
      });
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
        isUaLawOnly,
        isEuLawOnly,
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
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-1 text-xs">
                {(
                  [
                    { id: 'both', label: t('weedsViewBoth') },
                    { id: 'matrix', label: t('weedsViewMatrix') },
                    { id: 'cards', label: t('weedsViewCards') },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setWeedsViewMode(mode.id)}
                    className={`px-3 py-1.5 rounded-md font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      weedsViewMode === mode.id
                        ? 'bg-white text-emerald-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {(weedsViewMode === 'both' || weedsViewMode === 'matrix') && (
              <HerbicideWeedMatrix herbicides={data.herbicides} cropType={cropType} />
            )}

            {(weedsViewMode === 'both' || weedsViewMode === 'cards') && (
              <div className="space-y-4">
                {data.herbicides.map((h, index) => (
                  <HerbicideCard key={index} herbicide={h} compatibilityDb={compatibilityDb} />
                ))}
              </div>
            )}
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

        const hasActiveRotSubFilters = Object.values(rotSubFilters).some(Boolean);

        return (
          <>
            <FilterControls options={fungicideOptions} activeFilters={fungicideFilters} onFilterChange={handleFungicideFilterChange} />
            <div className="mb-4 bg-emerald-50/60 p-4 rounded-lg border border-emerald-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h4 className="font-semibold text-emerald-900 text-sm">
                  {language === 'uk'
                    ? 'Фільтр за видами гнилей та плямистостей:'
                    : 'Filter by rot & foliar diseases:'}
                </h4>
                {hasActiveRotSubFilters && (
                  <button
                    type="button"
                    onClick={() => setRotSubFilters({})}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline whitespace-nowrap shrink-0"
                  >
                    {language === 'uk' ? 'Скинути вибір' : 'Clear selection'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {ROT_DISEASE_DEFINITIONS.map((def) => {
                  const isActive = Boolean(rotSubFilters[def.key]);
                  const count = rotDiseaseCounts[def.key] || 0;
                  return (
                    <button
                      key={def.key}
                      type="button"
                      onClick={() => handleRotSubFilterChange(def.key)}
                      title={def.latin}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors border whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                          : count > 0
                            ? 'bg-white text-emerald-900 border-emerald-200 hover:bg-emerald-100/70'
                            : 'bg-white/60 text-slate-400 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {language === 'uk' ? def.uk : def.en}{' '}
                      <span className={isActive ? 'text-emerald-100' : 'text-slate-400'}>({count})</span>
                    </button>
                  );
                })}
              </div>
            </div>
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
      case ProblemType.Integrated: {
        const isCompactView = constructorMode === 'view' && !comparedSystemPlan;
        const formattedSowingDate = sowingDate
          ? (() => {
              const d = new Date(sowingDate);
              return isNaN(d.getTime())
                ? sowingDate
                : d.toLocaleDateString(language === 'uk' ? 'uk-UA' : 'en-US');
            })()
          : '';
        const summaryMetaParts: string[] = [];
        if (fieldName.trim()) summaryMetaParts.push(fieldName.trim());
        if (hybridName.trim()) summaryMetaParts.push(hybridName.trim());
        if (formattedSowingDate) {
          summaryMetaParts.push(`${language === 'uk' ? 'Посів' : 'Sowing'}: ${formattedSowingDate}`);
        }
        if (numericArea > 0) {
          summaryMetaParts.push(`${numericArea} ${areaUnit}`);
        }
        if (activeTemplateName) {
          summaryMetaParts.push(`${language === 'uk' ? 'Шаблон' : 'Template'}: ${activeTemplateName}`);
        }

        return integratedSystemPlan ? (
          <>
            {isCompactView ? (
              <div className="my-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-slate-50/80 border border-slate-200/90">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] text-slate-700 min-w-0">
                    {summaryMetaParts.length > 0 ? (
                      summaryMetaParts.map((part, idx) => (
                        <React.Fragment key={idx}>
                          {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
                          <span className={idx === 0 && fieldName.trim() ? 'font-semibold text-slate-900' : 'font-medium text-slate-700 tabular-nums'}>
                            {part}
                          </span>
                        </React.Fragment>
                      ))
                    ) : (
                      <span className="text-slate-500">
                        {language === 'uk'
                          ? 'Компактний перегляд системи захисту'
                          : 'Compact protection system view'}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {editingPlanId && onUpdatePlan ? (
                      <button
                        type="button"
                        onClick={handleSaveChangesInternal}
                        disabled={isChangesSaved || isUpdatingChanges}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isChangesSaved
                            ? 'bg-teal-600 text-white cursor-default'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500'
                        }`}
                      >
                        {isUpdatingChanges ? (
                          <span>{t('savingToDb')}</span>
                        ) : isChangesSaved ? (
                          <>
                            <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('changesSavedSuccess')}</span>
                          </>
                        ) : (
                          <span>{t('saveChangesBtn')}</span>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (!numericArea || numericArea <= 0) {
                            setConstructorMode('edit');
                            setSaveError(t('pleaseEnterArea'));
                            return;
                          }
                          handleSaveInternal();
                        }}
                        disabled={isPlanSaved || isSaving}
                        className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isPlanSaved
                            ? 'bg-teal-600 text-white cursor-default'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500'
                        }`}
                      >
                        {isSaving ? (
                          <span>{t('savingToDb')}</span>
                        ) : isPlanSaved ? (
                          <>
                            <CheckCircleIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{t('savedToDbSuccess')}</span>
                          </>
                        ) : (
                          <span>{t('saveCurrentSystemDb')}</span>
                        )}
                      </button>
                    )}

                    {onOpenWeeklySchedules && (
                      <button
                        type="button"
                        onClick={onOpenWeeklySchedules}
                        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{t('weeklySchedulesButton')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleExportToFile}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-xs transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>{t('exportCurrentSystem')}</span>
                    </button>
                  </div>
                </div>

                {saveError && (
                  <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {saveError}
                  </div>
                )}

                {hasSavedThisSession && !saveError && onOpenWeeklySchedules && (
                  <div className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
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
              </div>
            ) : (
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
            <div className="my-5 bg-white rounded-xl border border-slate-200 shadow-sm divide-y divide-slate-200 overflow-hidden">
              {/* Row 1: Editing History, Comparison, Schedules, Templates & Export */}
              <div
                data-tour="builder-toolbar-actions"
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5"
              >
                <div className="flex flex-wrap items-center gap-2">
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
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 14l-4-4m0 0l4-4m-4 4h11a4 4 0 010 8h-1" />
                        </svg>
                        <span>{t('undoAction')}</span>
                        {undoCount > 0 && (
                          <span className="text-xs font-semibold text-slate-500">({undoCount})</span>
                        )}
                      </button>
                      <div className="w-px h-5 bg-slate-200" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={onRedo}
                        disabled={!canRedo}
                        title={t('redoTooltip')}
                        aria-label={t('redoTooltip')}
                        className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors whitespace-nowrap tabular-nums"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M15 14l4-4m0 0l-4-4m4 4H8a4 4 0 000 8h1" />
                        </svg>
                        <span>{t('redoAction')}</span>
                        {redoCount > 0 && (
                          <span className="text-xs font-semibold text-slate-500">({redoCount})</span>
                        )}
                      </button>
                    </div>
                  )}

                  {onStartComparison && !comparedSystemPlan && (
                    <button
                      type="button"
                      onClick={onStartComparison}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                      </svg>
                      <span>{t('compareSystemsBtn')}</span>
                    </button>
                  )}

                  {onOpenWeeklySchedules && (
                    <button
                      type="button"
                      onClick={onOpenWeeklySchedules}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 font-semibold transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-teal-700 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      <span>{t('weeklySchedulesButton')}</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {onSaveTemplate && (
                    <button
                      type="button"
                      onClick={() => setIsSaveTemplateModalOpen(true)}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-violet-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                      </svg>
                      <span>{t('saveAsTemplateBtn')}</span>
                    </button>
                  )}

                  {onOpenTemplates && (
                    <button
                      type="button"
                      onClick={onOpenTemplates}
                      className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <span>{t('templatesButton')}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-violet-700 font-semibold">{savedTemplatesCount}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleExportToFile}
                    className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 has-tooltip focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>{t('exportCurrentSystem')}</span>
                    <span className="tooltip">{t('saveProfileTooltip')}</span>
                  </button>
                </div>
              </div>

              {/* Row 2: Field Passport Selector & Save Controls */}
              <div
                data-tour="builder-passport-save"
                className="px-4 py-3.5 bg-slate-50/70 space-y-3"
              >
                <div className="space-y-2 pb-2.5 border-b border-slate-200/80">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {language === 'uk' ? 'Паспорт поля та сезон:' : 'Field passport & season:'}
                    </span>
                    <select
                      aria-label={language === 'uk' ? 'Паспорт поля' : 'Field passport'}
                      value={selectedFieldId}
                      onChange={(e) => handleSelectFieldPassport(e.target.value)}
                      className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 max-w-[290px] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="">
                        {language === 'uk'
                          ? '+ Нове поле (паспорт створиться при збереженні)'
                          : '+ New field (passport created on save)'}
                      </option>
                      {fields.map((field) => (
                        <option key={field.id} value={field.id}>
                          {field.fieldName} ({field.areaHa} {language === 'uk' ? 'га' : 'ha'})
                        </option>
                      ))}
                    </select>

                    {selectedFieldId ? (
                      <select
                        aria-label={language === 'uk' ? 'Сезон вирощування' : 'Growing season'}
                        value={selectedSeasonId}
                        onChange={(e) => handleSelectFieldSeason(e.target.value)}
                        className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs sm:text-sm text-slate-800 max-w-[260px] focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="">
                          {language === 'uk'
                            ? `+ Новий сезон (${deriveSeasonYearFromDate(sowingDate)} · ${t(cropType)})`
                            : `+ New season (${deriveSeasonYearFromDate(sowingDate)} · ${t(cropType)})`}
                        </option>
                        {seasonsForSelectedField.map((season) => (
                          <option key={season.seasonId} value={season.seasonId}>
                            {season.year} · {t(season.cropType)}
                            {season.hybridName ? ` (${season.hybridName})` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div
                        className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs"
                        role="group"
                        aria-label={language === 'uk' ? 'Тип вирощування' : 'Cultivation type'}
                      >
                        <button
                          type="button"
                          onClick={() => setCultivationType('open_field')}
                          className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                            cultivationType === 'open_field'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {language === 'uk' ? 'Відкритий ґрунт' : 'Open field'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCultivationType('greenhouse')}
                          className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                            cultivationType === 'greenhouse'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {language === 'uk' ? 'Теплиця' : 'Greenhouse'}
                        </button>
                      </div>
                    )}

                    {onOpenFieldsPage && (
                      <button
                        type="button"
                        onClick={onOpenFieldsPage}
                        className="ml-auto text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline underline-offset-2 whitespace-nowrap"
                      >
                        {language === 'uk' ? 'Відкрити вкладку «Поля» →' : 'Open Fields tab →'}
                      </button>
                    )}
                  </div>

                  {selectedFieldPassport ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-emerald-800">
                      <span>
                        {language === 'uk'
                          ? `Синхронізовано з паспортом «${selectedFieldPassport.fieldName}» — зміни назви, площі, гібриду чи дати оновлять паспорт і сезон при збереженні.`
                          : `Synced with field "${selectedFieldPassport.fieldName}" — edits to name, area, hybrid or date will update the passport and season on save.`}
                      </span>
                      {typeof selectedFieldPassport.latitude !== 'number' && onOpenFieldsPage && (
                        <button
                          type="button"
                          onClick={onOpenFieldsPage}
                          className="font-semibold text-amber-700 hover:text-amber-900 underline underline-offset-2"
                        >
                          {language === 'uk' ? 'Додати координати у «Полях»' : 'Add coordinates in Fields'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-600">
                      {language === 'uk'
                        ? 'При збереженні системи автоматично створиться єдиний паспорт поля та сезон у вкладці «Поля» (координати та ґрунт можна додати пізніше).'
                        : 'Saving this system will automatically create a unified field passport and season in the Fields tab (coordinates & soil can be added later).'}
                    </div>
                  )}

                  {nameMatchCandidate && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                      <span>
                        {language === 'uk'
                          ? `У вкладці «Поля» вже існує паспорт «${nameMatchCandidate.fieldName}» (${nameMatchCandidate.areaHa} га). Автооб’єднання вимкнено — прив’язати до нього?`
                          : `A field passport "${nameMatchCandidate.fieldName}" (${nameMatchCandidate.areaHa} ha) already exists. Auto-merge is off — link to it?`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectFieldPassport(nameMatchCandidate.id)}
                        className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap shrink-0"
                      >
                        {language === 'uk' ? 'Прив’язати до існуючого' : 'Link to existing'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1 min-w-0">
                  <div className="min-w-0">
                    <label htmlFor="field-name-input" className="block text-xs font-medium text-slate-600 mb-1 truncate">
                      {t('fieldNameLabel')}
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
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      placeholder={t('fieldNamePlaceholder')}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="hybrid-name-input" className="block text-xs font-medium text-slate-600 mb-1 truncate">
                      {t('hybridNameLabel')}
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
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      placeholder={t('hybridNamePlaceholder')}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="sowing-date-input" className="block text-xs font-medium text-slate-600 mb-1 truncate">
                      {t('sowingDateLabel')}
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
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      placeholder={t('sowingDatePlaceholder')}
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="area-input" className="block text-xs font-medium text-slate-600 mb-1 truncate">
                      {t('areaLabel')} ({areaUnit})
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
                      className="w-full h-10 px-3 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
                      placeholder={`e.g., ${plotType === 'home' ? '5' : '10'}`}
                      min="0"
                      step="any"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  {editingPlanId && onUpdatePlan && (
                    <button
                      type="button"
                      onClick={handleSaveChangesInternal}
                      disabled={isChangesSaved || isUpdatingChanges}
                      className={`inline-flex items-center justify-center min-h-[40px] px-4 font-semibold rounded-lg transition-colors shadow-sm text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 ${
                        isChangesSaved
                          ? 'bg-teal-600 text-white cursor-default'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed'
                      }`}
                    >
                      {isUpdatingChanges ? (
                        <span>{t('savingToDb')}</span>
                      ) : isChangesSaved ? (
                        <>
                          <CheckCircleIcon className="w-4 h-4 mr-1.5 shrink-0" />
                          <span>{t('changesSavedSuccess')}</span>
                        </>
                      ) : (
                        <span>{t('saveChangesBtn')}</span>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveInternal}
                    disabled={isPlanSaved || isSaving}
                    className={`inline-flex items-center justify-center min-h-[40px] px-4 font-semibold rounded-lg transition-colors text-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 ${
                      isPlanSaved
                        ? 'bg-teal-600 text-white cursor-default shadow-sm'
                        : editingPlanId
                        ? 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 shadow-sm disabled:opacity-50'
                        : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed'
                    }`}
                  >
                    {isSaving ? (
                      <span>{t('savingToDb')}</span>
                    ) : isPlanSaved ? (
                      <>
                        <CheckCircleIcon className="w-4 h-4 mr-1.5 shrink-0" />
                        <span>{t('savedToDbSuccess')}</span>
                      </>
                    ) : (
                      <span>{editingPlanId ? t('saveAsNewPlanBtn') : t('saveCurrentSystemDb')}</span>
                    )}
                  </button>
                </div>
                </div>
              </div>

              {saveError && (
                <div className="mx-4 mb-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {saveError}
                </div>
              )}

              {hasSavedThisSession && !saveError && onOpenWeeklySchedules && (
                <div className="mx-4 mb-3 text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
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
                <div className="px-4 py-2">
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
                </div>
              )}
              {usedFreeStockProducts.length > 0 && (
                <div className="px-4 py-2">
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
                </div>
              )}
            </div>
              </>
            )}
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
                onOpenStateRegistryDb={onOpenStateRegistryDb}
                onOpenEuRegistryDb={onOpenEuRegistryDb}
                onOpenAnalogModal={onOpenAnalogModal}
                onOpenStateRegistryReplaceModal={onOpenStateRegistryReplaceModal}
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
                {!isCompactView && (
                  <CollapsibleInfo
                    variant="inline"
                    tone="amber"
                    title={t('footerNoteTitle')}
                    className="mb-4"
                    contentClassName="text-sm text-gray-600"
                  >
                    <p>{t('noteInterval')}</p>
                  </CollapsibleInfo>
                )}
                <IntegratedSystemTable 
                  plan={integratedSystemPlan} 
                  plotType={plotType}
                  cropType={cropType} 
                  area={numericArea > 0 ? numericArea : undefined}
                  compactView={isCompactView}
                  readOnly={isCompactView}
                  onSwitchToEditMode={() => setConstructorMode('edit')}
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
                  harvestDateOverride={harvestDateOverride}
                  onHarvestDateOverrideChange={(value) => {
                    setHarvestDateOverride(value);
                    onHarvestDateOverrideChange?.(value);
                  }}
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
                isUaLawOnly={isUaLawOnly}
                isEuLawOnly={isEuLawOnly}
                plan={comparedSystemPlan || integratedSystemPlan}
                onSaveTemplate={onSaveTemplate}
                onOpenTemplates={onOpenTemplates}
              />
            )}
          </>
        ) : (
            <p className="text-center text-gray-500 py-4">План не згенеровано. Спробуйте ще раз.</p>
        );
      }
      default:
        return null;
    }
  }

  return (
    <div className="mt-4 animate-fade-in">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">{getTitle()}</h2>
          {problemType === ProblemType.Integrated && isPreCare && (
            <span
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 whitespace-nowrap"
              title={t('preCareTooltip')}
            >
              <span aria-hidden="true" className="text-slate-300">·</span>
              <LeafIcon className="h-3.5 w-3.5 shrink-0" />
              <span>{t('preCareTitle')}</span>
            </span>
          )}
          {problemType === ProblemType.Integrated && isUaLawOnly && (
            <span
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-amber-800 whitespace-nowrap"
              title={t('uaLawOnlyTooltip')}
            >
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{t('uaLawOnlyTitle')}</span>
            </span>
          )}
          {problemType === ProblemType.Integrated && isEuLawOnly && (
            <span
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-indigo-800 whitespace-nowrap"
              title={t('euLawOnlyTooltip')}
            >
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>{t('euLawOnlyTitle')}</span>
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {problemType === ProblemType.Integrated && integratedSystemPlan && !comparedSystemPlan && (
            <div
              role="tablist"
              aria-label={language === 'uk' ? 'Режим конструктора' : 'Builder mode'}
              className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/90 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={constructorMode === 'view'}
                onClick={() => setConstructorMode('view')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  constructorMode === 'view'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <span>{language === 'uk' ? 'Перегляд' : 'View'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={constructorMode === 'edit'}
                onClick={() => setConstructorMode('edit')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  constructorMode === 'edit'
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                <span>{language === 'uk' ? 'Редагування' : 'Edit'}</span>
              </button>
            </div>
          )}
          {problemType === ProblemType.Integrated && hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-amber-700 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
              <span>{t('unsavedChangesBadge')}</span>
            </span>
          )}
          {problemType === ProblemType.Integrated && onNewCalculation && (
            <button
              type="button"
              onClick={onNewCalculation}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 shadow-xs"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              <span>{t('newCalculation')}</span>
            </button>
          )}
        </div>
      </div>
      {renderContent()}
    </div>
  );
};

export default ResultsDisplay;