
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AnalogCandidate, AppSection, CropData, CropType, FarmProfile, FieldCultivationType, FieldPassport, FieldSeason, ForecastAdjustmentRecord, ProblemType, PlotType, SaveForecastAdjustmentInput, SavedPlan, Plan, Product, Fungicide, Insecticide, ProductListModalData, TankMixCompatibilityDatabase, ProtectionTemplate, ProductPriceEntry, ProductStockEntry, CustomProductEntry, OperationalPlan, PlanningLevel, ProcurementRequest, ProcurementRequestStatus } from '../types';
import { generateLocalProtectionPlan, isAdamaProduct, isProductRegisteredInUaForCrop, isProductPermittedInEu } from '../services/planService';
import { getTodayDateISO, isSeedlingTreatmentStage } from '../services/weeklyScheduleService';
import { cropData } from '../data/cropData';
import { getEffectiveCropData, getUnifiedCatalogProducts } from '../services/productCatalogService';
import { analogToSaveCustomProductInput, isProductInCropCatalog } from '../services/analogService';
import CropSelector from './CropSelector';
import ProblemSelector from './ProblemSelector';
import PlotTypeSelector from './PlotTypeSelector';
import ResultsDisplay from './ResultsDisplay';
import IntegratedSystemModal, { ModalFreeStockItem } from './IntegratedSystemModal';
import IntegratedPlanLoader from './IntegratedPlanLoader';
import ProductReplacementModal from './ProductReplacementModal';
import AnalogFinderModal from './AnalogFinderModal';
import StateRegistryReplacementModal from './StateRegistryReplacementModal';
import UnsavedChangesModal from './UnsavedChangesModal';
import {
  loadStateRegistry,
  type ProductRegistryCheckResult,
  type StateRegistryEntry,
} from '../services/stateRegistryService';
import {
  loadEuActiveSubstances,
  type EuActiveSubstance,
} from '../services/euPesticidesService';
import { useTranslation } from '../contexts/LanguageContext';
import {
  computeFreeStockRemainders,
  formatAggregatedProductQuantity,
} from '../services/systemsAnalyticsService';
import { normalizeProductNameKey } from '../services/priceCalculationService';
import ProductListModal from './ProductListModal';
import WeeklySchedulesView from './WeeklySchedulesView';
import OperationalLevelView from './OperationalLevelView';
import CompatibilityDatabaseView from './CompatibilityDatabaseView';
import TemplatesView from './TemplatesView';
import PriceDatabaseView from './PriceDatabaseView';
import StockDatabaseView from './StockDatabaseView';
import ProductDatabaseView from './ProductDatabaseView';
import SystemsAnalyticsView from './SystemsAnalyticsView';
import SavedSystemsPage from './SavedSystemsPage';
import StateRegistryDatabaseView from './StateRegistryDatabaseView';
import EuPesticidesDatabaseView from './EuPesticidesDatabaseView';
import ThreatDatabaseView from './ThreatDatabaseView';
import { SaveCompatibilityRuleInput } from '../services/compatibilityDbService';
import { SaveProductPriceInput } from '../services/priceDbService';
import { SaveProductStockInput } from '../services/stockDbService';
import { SaveCustomProductInput } from '../services/productDbService';
import { CreateProtectionTemplateInput } from '../services/templateDbService';
import { CreateProcurementRequestInput } from '../services/procurementDbService';
import { ParsedCompatibilityCsvRule } from '../data/activeIngredientRules';
import { getEffectiveCompatibilityRules, getPlanProductUsageCounts } from '../services/compatibilityService';
import { User } from 'firebase/auth';
import { OnboardingBuilderStage } from './OnboardingGuideOverlay';

type Step = 'plot' | 'crop' | 'problem' | 'results' | 'weeklySchedules' | 'compatibilityDb' | 'templates' | 'priceDb' | 'stockDb' | 'productDb' | 'pestsDb' | 'diseasesDb' | 'weedsDb' | 'threatsDb' | 'stateRegistryDb' | 'euRegistryDb' | 'systemsAnalytics' | 'savedSystems';

interface ReplacementContext {
  treatmentIndex: number;
  productIndexToReplace: number | null;
}

interface AnalogModalContext {
  treatmentIndex: number;
  productIndex: number;
  product: Product;
  readOnly: boolean;
}

interface StateRegistryReplaceContext {
  treatmentIndex: number;
  productIndex: number;
  product: Product;
  checkResult?: ProductRegistryCheckResult;
}

export interface UnsavedChangesGuard {
  isDirty: () => boolean;
  requestLeave: (onProceed: () => void) => void;
}

export interface BuilderNavControls {
  back: () => void;
  forward: () => void;
  newCalculation: () => void;
  discardDraft: () => void;
  startNewSystem: () => void;
}

export interface ActiveBuilderDraftInfo {
  cropType: CropType;
  fieldName?: string;
  templateName?: string;
  treatmentsCount: number;
  isUnsaved: boolean;
  isNewUnsaved: boolean;
}

interface CollectiveAgronomistPageProps {
  onBackToLanding: () => void;
  onSavePlan: (
    plan: Omit<SavedPlan, 'id'>,
    saveOptions?: {
      cultivationType?: FieldCultivationType;
      syncExisting?: boolean;
      skipAutoCreatePassport?: boolean;
    }
  ) => Promise<SavedPlan | void> | SavedPlan | void;
  onUpdatePlan?: (
    planId: string,
    plan: Omit<SavedPlan, 'id'>,
    saveOptions?: {
      cultivationType?: FieldCultivationType;
      syncExisting?: boolean;
    }
  ) => Promise<SavedPlan | void> | SavedPlan | void;
  savedPlans: SavedPlan[];
  savedTemplates: ProtectionTemplate[];
  isTemplatesLoading: boolean;
  templatesError: string | null;
  onSaveTemplate: (input: CreateProtectionTemplateInput) => Promise<void>;
  onUpdateTemplate: (templateId: string, templateName: string, description?: string) => Promise<void>;
  onDeleteTemplate: (templateId: string) => Promise<void>;
  onImportMultiplePlans: (plans: SavedPlan[]) => void;
  onShowConsolidated: () => void;
  loadPlanRequest: SavedPlan | null;
  onLoadPlanHandled: () => void;
  onLoadPlan: (plan: SavedPlan) => void;
  onDeletePlan: (planId: string) => Promise<void> | void;
  onTogglePlanLock?: (planId: string, isLocked: boolean) => Promise<void> | void;
  firebaseUser: User | null;
  isDbLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  compatibilityDb: TankMixCompatibilityDatabase;
  isCompatLoading: boolean;
  compatError: string | null;
  onSaveCompatibilityRule: (input: SaveCompatibilityRuleInput) => Promise<void>;
  onSeedFormulationMatrix: (overwriteExisting?: boolean) => Promise<number>;
  onSeedActiveIngredientRules: (overwriteExisting?: boolean) => Promise<number>;
  onImportActiveIngredientCsv: (rules: ParsedCompatibilityCsvRule[]) => Promise<number>;
  onDeleteCompatibilityRule: (ruleId: string) => Promise<void>;
  onSaveProductFormulation: (productName: string, formulation: string) => Promise<void>;
  onDeleteProductFormulation: (mappingId: string) => Promise<void>;
  onSaveProductRotationLimit: (productName: string, maxApplications: number) => Promise<void>;
  onDeleteProductRotationLimit: (limitId: string) => Promise<void>;
  productPrices: ProductPriceEntry[];
  isPricesLoading: boolean;
  pricesError: string | null;
  onSaveProductPrice: (input: SaveProductPriceInput, existingId?: string) => Promise<void>;
  onSaveProductPricesBatch: (items: SaveProductPriceInput[]) => Promise<number>;
  onDeleteProductPrice: (priceId: string) => Promise<void>;
  productStock: ProductStockEntry[];
  isStockLoading: boolean;
  stockError: string | null;
  onSaveProductStock: (input: SaveProductStockInput, existingId?: string) => Promise<void>;
  onSaveProductStockBatch?: (items: SaveProductStockInput[]) => Promise<number>;
  onDeleteProductStock: (stockId: string) => Promise<void>;
  customProducts: CustomProductEntry[];
  isCustomProductsLoading: boolean;
  customProductsError: string | null;
  onSaveCustomProduct: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
  onSaveCustomProductsBatch: (items: SaveCustomProductInput[]) => Promise<number>;
  onDeleteCustomProduct: (productId: string) => Promise<void>;
  requestedSection?: 'builder' | 'compatibilityDb' | 'weeklySchedules' | 'templates' | 'priceDb' | 'stockDb' | 'productDb' | 'pestsDb' | 'diseasesDb' | 'weedsDb' | 'threatsDb' | 'stateRegistryDb' | 'euRegistryDb' | 'systemsAnalytics' | 'savedSystems' | null;
  onRequestedSectionHandled?: () => void;
  requestedPlanningLevel?: PlanningLevel | null;
  onRequestedPlanningLevelHandled?: () => void;
  onActiveSectionChange?: (section: AppSection) => void;
  onNavHistoryChange?: (state: { canGoBack: boolean; canGoForward: boolean }) => void;
  navControlsRef?: React.MutableRefObject<BuilderNavControls | null>;
  operationalPlans: OperationalPlan[];
  isOperationalLoading: boolean;
  operationalError: string | null;
  onCreateOperationalPlan: (planData: Omit<OperationalPlan, 'id'>) => Promise<OperationalPlan>;
  onUpdateOperationalPlan: (operationalPlanId: string, planData: Omit<OperationalPlan, 'id'>) => Promise<void>;
  onDeleteOperationalPlan: (operationalPlanId: string) => Promise<void>;
  procurementRequests: ProcurementRequest[];
  isProcurementLoading: boolean;
  procurementError: string | null;
  onCreateProcurementRequest: (input: CreateProcurementRequestInput) => Promise<ProcurementRequest>;
  onUpdateProcurementRequestStatus: (
    requestId: string,
    status: ProcurementRequestStatus,
    stockRestockedAtMs?: number
  ) => Promise<void>;
  onDeleteProcurementRequest: (requestId: string) => Promise<void>;
  unsavedGuardRef?: React.MutableRefObject<UnsavedChangesGuard | null>;
  activeFarmProfile?: FarmProfile | null;
  farmSwitchRevision?: number;
  onOpenFarmManager?: () => void;
  fields?: FieldPassport[];
  fieldSeasons?: FieldSeason[];
  initialFieldDraftRequest?: { field: FieldPassport; season?: FieldSeason } | null;
  onInitialFieldDraftHandled?: () => void;
  onOpenFieldsPage?: () => void;
  onLinkBasePlanToFieldSeason?: (
    planId: string,
    fieldId?: string,
    seasonId?: string
  ) => Promise<void>;
  onLinkOperationalPlanToFieldSeason?: (
    operationalPlanId: string,
    fieldId?: string,
    seasonId?: string
  ) => Promise<void>;
  onPromoteBasePlanToFieldPassport?: (plan: SavedPlan) => Promise<FieldPassport>;
  onPromoteOpPlanToFieldPassport?: (opPlan: OperationalPlan) => Promise<FieldPassport>;
  isVisible?: boolean;
  onActiveDraftChange?: (draft: ActiveBuilderDraftInfo | null) => void;
  onOnboardingStageChange?: (stage: OnboardingBuilderStage) => void;
  isAdmin?: boolean;
  cloudUserUid?: string | null;
  onQuotaExceeded?: () => void;
  forecastAdjustments?: ForecastAdjustmentRecord[];
  onSaveForecastAdjustment?: (
    input: SaveForecastAdjustmentInput
  ) => Promise<ForecastAdjustmentRecord | void>;
}

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots', 'rootRots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const ALL_POSSIBLE_FOLIAR_TARGETS = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS].filter(t => t !== 'rootRots');


const CollectiveAgronomistPage: React.FC<CollectiveAgronomistPageProps> = ({ 
  onBackToLanding, 
  onSavePlan,
  onUpdatePlan,
  savedPlans,
  savedTemplates,
  isTemplatesLoading,
  templatesError,
  onSaveTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onImportMultiplePlans,
  onShowConsolidated,
  loadPlanRequest,
  onLoadPlanHandled,
  onLoadPlan,
  onDeletePlan,
  onTogglePlanLock,
  firebaseUser,
  isDbLoading,
  dbError,
  onSignInGoogle,
  compatibilityDb,
  isCompatLoading,
  compatError,
  onSaveCompatibilityRule,
  onSeedFormulationMatrix,
  onSeedActiveIngredientRules,
  onImportActiveIngredientCsv,
  onDeleteCompatibilityRule,
  onSaveProductFormulation,
  onDeleteProductFormulation,
  onSaveProductRotationLimit,
  onDeleteProductRotationLimit,
  productPrices,
  isPricesLoading,
  pricesError,
  onSaveProductPrice,
  onSaveProductPricesBatch,
  onDeleteProductPrice,
  productStock,
  isStockLoading,
  stockError,
  onSaveProductStock,
  onSaveProductStockBatch,
  onDeleteProductStock,
  customProducts,
  isCustomProductsLoading,
  customProductsError,
  onSaveCustomProduct,
  onSaveCustomProductsBatch,
  onDeleteCustomProduct,
  requestedSection,
  onRequestedSectionHandled,
  requestedPlanningLevel,
  onRequestedPlanningLevelHandled,
  onActiveSectionChange,
  onNavHistoryChange,
  navControlsRef,
  operationalPlans,
  isOperationalLoading,
  operationalError,
  onCreateOperationalPlan,
  onUpdateOperationalPlan,
  onDeleteOperationalPlan,
  procurementRequests,
  isProcurementLoading,
  procurementError,
  onCreateProcurementRequest,
  onUpdateProcurementRequestStatus,
  onDeleteProcurementRequest,
  unsavedGuardRef,
  activeFarmProfile = null,
  farmSwitchRevision = 0,
  onOpenFarmManager,
  fields = [],
  fieldSeasons = [],
  initialFieldDraftRequest = null,
  onInitialFieldDraftHandled,
  onOpenFieldsPage,
  onLinkBasePlanToFieldSeason,
  onLinkOperationalPlanToFieldSeason,
  onPromoteBasePlanToFieldPassport,
  onPromoteOpPlanToFieldPassport,
  isVisible = true,
  onActiveDraftChange,
  onOnboardingStageChange,
  isAdmin = false,
  cloudUserUid = null,
  onQuotaExceeded,
  forecastAdjustments = [],
  onSaveForecastAdjustment,
}) => {
  const [planningLevel, setPlanningLevel] = useState<PlanningLevel>(() =>
    loadPlanRequest ? 'base' : requestedPlanningLevel || 'base'
  );
  const [step, setStep] = useState<Step>(() =>
    loadPlanRequest
      ? 'results'
      : requestedSection && requestedSection !== 'builder'
      ? requestedSection
      : 'plot'
  );
  const [enteredViaDirectSection, setEnteredViaDirectSection] = useState<boolean>(() =>
    !loadPlanRequest &&
    ((Boolean(requestedSection) && requestedSection !== 'builder') ||
      requestedPlanningLevel === 'operational')
  );
  const [selectedCrop, setSelectedCrop] = useState<CropType | null>(null);
  const [selectedProblem, setSelectedProblem] = useState<ProblemType | null>(null);
  const [selectedPlotType, setSelectedPlotType] = useState<PlotType | null>(null);
  const [area, setAreaState] = useState('');
  const [sowingDate, setSowingDateState] = useState('');
  const [fieldName, setFieldNameState] = useState('');
  const [hybridName, setHybridNameState] = useState('');
  const [harvestDateOverride, setHarvestDateOverrideState] = useState('');
  const [selectedFieldId, setSelectedFieldId] = useState('');
  const [selectedSeasonId, setSelectedSeasonId] = useState('');

  interface PlanHistoryTrack {
    current: Plan[] | null;
    past: Plan[][];
    future: Plan[][];
  }

  const MAX_HISTORY_STEPS = 50;
  const clonePlanSnapshot = (plan: Plan[]): Plan[] => JSON.parse(JSON.stringify(plan));

  const [basePlanTrack, setBasePlanTrack] = useState<PlanHistoryTrack>({
    current: null,
    past: [],
    future: [],
  });
  const [clonePlanTrack, setClonePlanTrack] = useState<PlanHistoryTrack>({
    current: null,
    past: [],
    future: [],
  });

  const integratedPlan = basePlanTrack.current;
  const comparedPlan = clonePlanTrack.current;
  const isComparing = comparedPlan !== null;
  const activeHistoryTrack = isComparing ? clonePlanTrack : basePlanTrack;
  const canUndoPlan = activeHistoryTrack.past.length > 0;
  const canRedoPlan = activeHistoryTrack.future.length > 0;
  const undoStepsCount = activeHistoryTrack.past.length;
  const redoStepsCount = activeHistoryTrack.future.length;

  const setIntegratedPlanFresh = (nextPlan: Plan[] | null) => {
    setBasePlanTrack({
      current: nextPlan ? clonePlanSnapshot(nextPlan) : null,
      past: [],
      future: [],
    });
  };

  const setComparedPlanFresh = (nextPlan: Plan[] | null) => {
    setClonePlanTrack({
      current: nextPlan ? clonePlanSnapshot(nextPlan) : null,
      past: [],
      future: [],
    });
  };

  const [growingPeriod, setGrowingPeriod] = useState<number>(90);
  const [isPreCare, setIsPreCare] = useState(false);
  const [isAdamaOnly, setIsAdamaOnly] = useState(false);
  const [isUaLawOnly, setIsUaLawOnly] = useState(false);
  const [isEuLawOnly, setIsEuLawOnly] = useState(false);
  const [stateRegistryEntries, setStateRegistryEntries] = useState<StateRegistryEntry[] | null>(null);
  const [euSubstances, setEuSubstances] = useState<EuActiveSubstance[] | null>(null);
  const generationRunIdRef = useRef(0);
  const [prioritizeFreeStock, setPrioritizeFreeStock] = useState(true);

  useEffect(() => {
    if (!isUaLawOnly || stateRegistryEntries) return;
    let cancelled = false;
    loadStateRegistry()
      .then((entries) => {
        if (!cancelled) {
          setStateRegistryEntries(entries);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isUaLawOnly, stateRegistryEntries]);

  useEffect(() => {
    if (!isEuLawOnly || euSubstances) return;
    let cancelled = false;
    loadEuActiveSubstances()
      .then((payload) => {
        if (!cancelled) {
          setEuSubstances(payload.items);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isEuLawOnly, euSubstances]);

  const editablePlan = comparedPlan ?? integratedPlan;
  const setEditablePlan = (updater: React.SetStateAction<Plan[] | null>) => {
    const applyTrackUpdate = (prev: PlanHistoryTrack): PlanHistoryTrack => {
      const nextPlan = typeof updater === 'function' ? updater(prev.current) : updater;
      if (nextPlan === null) {
        return { current: null, past: [], future: [] };
      }
      if (prev.current && JSON.stringify(prev.current) === JSON.stringify(nextPlan)) {
        return prev;
      }
      const nextPast = prev.current
        ? [...prev.past, clonePlanSnapshot(prev.current)].slice(-MAX_HISTORY_STEPS)
        : prev.past;
      return {
        current: clonePlanSnapshot(nextPlan),
        past: nextPast,
        future: [],
      };
    };

    if (comparedPlan !== null) {
      setClonePlanTrack(applyTrackUpdate);
    } else {
      setBasePlanTrack(applyTrackUpdate);
    }
  };

  const handleUndoPlan = () => {
    const applyUndo = (prev: PlanHistoryTrack): PlanHistoryTrack => {
      if (prev.past.length === 0 || !prev.current) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        current: clonePlanSnapshot(previous),
        past: prev.past.slice(0, -1),
        future: [clonePlanSnapshot(prev.current), ...prev.future].slice(0, MAX_HISTORY_STEPS),
      };
    };
    if (comparedPlan !== null) {
      setClonePlanTrack(applyUndo);
    } else {
      setBasePlanTrack(applyUndo);
    }
  };

  const handleRedoPlan = () => {
    const applyRedo = (prev: PlanHistoryTrack): PlanHistoryTrack => {
      if (prev.future.length === 0 || !prev.current) return prev;
      const [next, ...restFuture] = prev.future;
      return {
        current: clonePlanSnapshot(next),
        past: [...prev.past, clonePlanSnapshot(prev.current)].slice(-MAX_HISTORY_STEPS),
        future: restFuture,
      };
    };
    if (comparedPlan !== null) {
      setClonePlanTrack(applyRedo);
    } else {
      setBasePlanTrack(applyRedo);
    }
  };
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isIntegratedModalOpen, setIsIntegratedModalOpen] = useState(false);

  useEffect(() => {
    if (!onOnboardingStageChange) return;
    let nextStage: OnboardingBuilderStage = 'other';
    if (planningLevel === 'operational' || step === 'weeklySchedules') {
      nextStage = 'schedules';
    } else if (step === 'templates') {
      nextStage = 'templates';
    } else if (isIntegratedModalOpen) {
      nextStage = 'modal';
    } else if (isLoading) {
      nextStage = 'loading';
    } else if (step === 'plot' || step === 'crop' || step === 'problem') {
      nextStage = step;
    } else if (
      step === 'results' &&
      selectedProblem === ProblemType.Integrated &&
      integratedPlan &&
      integratedPlan.length > 0 &&
      !comparedPlan
    ) {
      nextStage = 'results';
    }
    onOnboardingStageChange(nextStage);
  }, [
    onOnboardingStageChange,
    planningLevel,
    isIntegratedModalOpen,
    isLoading,
    step,
    selectedProblem,
    integratedPlan,
    comparedPlan,
  ]);
  
  const [isReplacementModalOpen, setIsReplacementModalOpen] = useState(false);
  const [replacementContext, setReplacementContext] = useState<ReplacementContext | null>(null);
  const [analogContext, setAnalogContext] = useState<AnalogModalContext | null>(null);
  const [stateRegistryReplaceContext, setStateRegistryReplaceContext] =
    useState<StateRegistryReplaceContext | null>(null);
  
  const [isProductListModalOpen, setIsProductListModalOpen] = useState(false);
  const [productListModalData, setProductListModalData] = useState<ProductListModalData[]>([]);
  const [productListModalTitle, setProductListModalTitle] = useState('');
  const [templateCropFilter, setTemplateCropFilter] = useState<CropType | 'ALL'>('ALL');
  const [activeTemplateName, setActiveTemplateName] = useState<string | null>(null);
  const [loadedPlanId, setLoadedPlanId] = useState<string | null>(null);
  const [loadedPlanIsLocked, setLoadedPlanIsLocked] = useState(false);
  const [priceDbHighlightProducts, setPriceDbHighlightProducts] = useState<string[]>([]);
  const [priceDbReturnStep, setPriceDbReturnStep] = useState<'plot' | 'results' | 'systemsAnalytics'>('plot');
  const [stockDbHighlightProducts, setStockDbHighlightProducts] = useState<string[]>([]);
  const [stockDbReturnStep, setStockDbReturnStep] = useState<'plot' | 'results' | 'systemsAnalytics'>('plot');
  const [savedSystemsReturnStep, setSavedSystemsReturnStep] = useState<'plot' | 'results' | 'systemsAnalytics'>('plot');
  const [stateRegistrySearchQuery, setStateRegistrySearchQuery] = useState<string>('');
  const [stateRegistryCropFilter, setStateRegistryCropFilter] = useState<'ALL' | CropType>('ALL');
  const [stateRegistryReturnStep, setStateRegistryReturnStep] = useState<'plot' | 'results'>('plot');
  const [euRegistrySearchQuery, setEuRegistrySearchQuery] = useState<string>('');
  const [euRegistryReturnStep, setEuRegistryReturnStep] = useState<'plot' | 'results' | 'productDb'>('plot');
  const [secondaryReturnStep, setSecondaryReturnStep] = useState<'plot' | 'results'>('plot');
  const [analogAutoSavedNotice, setAnalogAutoSavedNotice] = useState<string | null>(null);
  const [savedBaselineSnapshot, setSavedBaselineSnapshot] = useState<string>('');
  interface StepForwardSnapshot {
    planningLevel: PlanningLevel;
    step: Step;
    selectedPlotType: PlotType | null;
    selectedCrop: CropType | null;
    selectedProblem: ProblemType | null;
    basePlanTrack: PlanHistoryTrack;
    clonePlanTrack: PlanHistoryTrack;
    growingPeriod: number;
    isPreCare: boolean;
    isAdamaOnly: boolean;
    isUaLawOnly: boolean;
    isEuLawOnly: boolean;
    prioritizeFreeStock: boolean;
    area: string;
    sowingDate: string;
    fieldName: string;
    hybridName: string;
    harvestDateOverride: string;
    selectedFieldId: string;
    selectedSeasonId: string;
    activeTemplateName: string | null;
    loadedPlanId: string | null;
    loadedPlanIsLocked: boolean;
    savedBaselineSnapshot: string;
    priceDbHighlightProducts: string[];
    priceDbReturnStep: 'plot' | 'results' | 'systemsAnalytics';
    stockDbHighlightProducts: string[];
    stockDbReturnStep: 'plot' | 'results' | 'systemsAnalytics';
    savedSystemsReturnStep: 'plot' | 'results' | 'systemsAnalytics';
    stateRegistrySearchQuery: string;
    stateRegistryCropFilter: 'ALL' | CropType;
    stateRegistryReturnStep: 'plot' | 'results';
    euRegistrySearchQuery: string;
    euRegistryReturnStep: 'plot' | 'results' | 'productDb';
    templateCropFilter: CropType | 'ALL';
  }
  const [forwardStack, setForwardStack] = useState<StepForwardSnapshot[]>([]);
  const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
  const [isSavingBeforeLeave, setIsSavingBeforeLeave] = useState(false);
  const [unsavedSaveError, setUnsavedSaveError] = useState<string | null>(null);
  const pendingLeaveActionRef = useRef<(() => void) | null>(null);
  const generationTimerRef = useRef<number | null>(null);
  const analogNoticeTimerRef = useRef<number | null>(null);
  const lastFarmSwitchRevisionRef = useRef<number>(farmSwitchRevision);
  const effectiveCropData = useMemo(() => getEffectiveCropData(customProducts), [customProducts]);
  const unifiedCatalogProducts = useMemo(
    () => getUnifiedCatalogProducts(customProducts),
    [customProducts]
  );
  const totalCatalogProductsCount = unifiedCatalogProducts.length;
  const catalogProductNames = useMemo(
    () => unifiedCatalogProducts.map((p) => p.productName),
    [unifiedCatalogProducts]
  );

  const { t, language } = useTranslation();

  const freeStockMapForNewPlan = useMemo(
    () => computeFreeStockRemainders(productStock, savedPlans, undefined, operationalPlans),
    [productStock, savedPlans, operationalPlans]
  );

  const freeStockMapForCurrentPlan = useMemo(
    () => computeFreeStockRemainders(productStock, savedPlans, loadedPlanId, operationalPlans),
    [productStock, savedPlans, loadedPlanId, operationalPlans]
  );

  const modalFreeStockItems = useMemo((): ModalFreeStockItem[] => {
    if (!selectedCrop || freeStockMapForNewPlan.size === 0) return [];
    const crop = effectiveCropData[selectedCrop] || cropData[selectedCrop];
    if (!crop) return [];

    const cropProductNames = new Set<string>();
    [...crop.fungicides, ...crop.insecticides].forEach((p) => {
      if (p?.productName) cropProductNames.add(normalizeProductNameKey(p.productName));
    });

    const items: ModalFreeStockItem[] = [];
    freeStockMapForNewPlan.forEach((rem, key) => {
      if (!cropProductNames.has(key)) return;
      if (rem.unitMismatch || (rem.freeMassG <= 0.0001 && rem.freeVolumeMl <= 0.0001)) return;
      const formattedQty = formatAggregatedProductQuantity(rem.freeMassG, rem.freeVolumeMl, language);
      if (formattedQty) {
        items.push({ productName: rem.productName, formattedQty });
      }
    });

    return items.sort((a, b) => a.productName.localeCompare(b.productName, language));
  }, [selectedCrop, effectiveCropData, freeStockMapForNewPlan, language]);

  const buildSystemSnapshot = (
    plan: Plan[] | null,
    meta: {
      area: string;
      sowingDate: string;
      fieldName: string;
      hybridName: string;
      harvestDateOverride?: string;
      fieldId?: string;
      seasonId?: string;
    }
  ): string => {
    if (!plan) return '';
    return JSON.stringify({
      plan,
      area: meta.area.trim(),
      sowingDate: meta.sowingDate.trim(),
      fieldName: meta.fieldName.trim(),
      hybridName: meta.hybridName.trim(),
      harvestDateOverride: (meta.harvestDateOverride || '').trim(),
      fieldId: (meta.fieldId || '').trim(),
      seasonId: (meta.seasonId || '').trim(),
    });
  };

  const currentBaseSnapshot = useMemo(
    () =>
      buildSystemSnapshot(integratedPlan, {
        area,
        sowingDate,
        fieldName,
        hybridName,
        harvestDateOverride,
        fieldId: selectedFieldId,
        seasonId: selectedSeasonId,
      }),
    [integratedPlan, area, sowingDate, fieldName, hybridName, harvestDateOverride, selectedFieldId, selectedSeasonId]
  );

  const isUnsavedNewPlan = Boolean(
    selectedProblem === ProblemType.Integrated &&
      integratedPlan !== null &&
      !isLoading &&
      !loadedPlanId
  );

  const hasUnsavedBaseEdits = Boolean(
    selectedProblem === ProblemType.Integrated &&
      integratedPlan !== null &&
      !isLoading &&
      savedBaselineSnapshot !== '' &&
      currentBaseSnapshot !== savedBaselineSnapshot
  );

  const hasUnsavedBaseChanges = isUnsavedNewPlan || hasUnsavedBaseEdits;

  const hasUnpromotedCloneChanges = Boolean(
    selectedProblem === ProblemType.Integrated &&
      integratedPlan !== null &&
      comparedPlan !== null &&
      !isLoading &&
      JSON.stringify(comparedPlan) !== JSON.stringify(integratedPlan)
  );

  const hasUnsavedIntegratedChanges = hasUnsavedBaseChanges || hasUnpromotedCloneChanges;

  useEffect(() => {
    if (!onActiveDraftChange) return;
    if (
      selectedCrop &&
      selectedProblem === ProblemType.Integrated &&
      integratedPlan &&
      integratedPlan.length > 0 &&
      !isLoading
    ) {
      onActiveDraftChange({
        cropType: selectedCrop,
        fieldName: fieldName.trim() || undefined,
        templateName: activeTemplateName?.trim() || undefined,
        treatmentsCount: integratedPlan.length,
        isUnsaved: hasUnsavedIntegratedChanges,
        isNewUnsaved: isUnsavedNewPlan,
      });
    } else {
      onActiveDraftChange(null);
    }
  }, [
    onActiveDraftChange,
    selectedCrop,
    selectedProblem,
    integratedPlan,
    fieldName,
    activeTemplateName,
    hasUnsavedIntegratedChanges,
    isUnsavedNewPlan,
    isLoading,
  ]);

  const runWithUnsavedGuard = (action: () => void) => {
    if (!hasUnsavedIntegratedChanges) {
      action();
      return;
    }
    pendingLeaveActionRef.current = action;
    setUnsavedSaveError(null);
    setIsUnsavedModalOpen(true);
  };

  useEffect(() => {
    if (!unsavedGuardRef) return;
    unsavedGuardRef.current = {
      isDirty: () => hasUnsavedIntegratedChanges,
      requestLeave: (onProceed: () => void) => {
        if (!hasUnsavedIntegratedChanges) {
          onProceed();
          return;
        }
        pendingLeaveActionRef.current = onProceed;
        setUnsavedSaveError(null);
        setIsUnsavedModalOpen(true);
      },
    };
    return () => {
      if (unsavedGuardRef) {
        unsavedGuardRef.current = null;
      }
    };
  }, [unsavedGuardRef, hasUnsavedIntegratedChanges]);

  useEffect(() => {
    if (!hasUnsavedIntegratedChanges) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedIntegratedChanges]);

  useEffect(() => {
    return () => {
      if (generationTimerRef.current !== null) {
        window.clearTimeout(generationTimerRef.current);
      }
      if (analogNoticeTimerRef.current !== null) {
        window.clearTimeout(analogNoticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (
      !isVisible ||
      planningLevel !== 'base' ||
      step !== 'results' ||
      selectedProblem !== ProblemType.Integrated ||
      isLoading ||
      isReplacementModalOpen ||
      !!analogContext ||
      !!stateRegistryReplaceContext ||
      isProductListModalOpen
    ) {
      return;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndoPlan) {
          e.preventDefault();
          handleUndoPlan();
        }
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        if (canRedoPlan) {
          e.preventDefault();
          handleRedoPlan();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isVisible,
    planningLevel,
    step,
    selectedProblem,
    isLoading,
    isReplacementModalOpen,
    analogContext,
    stateRegistryReplaceContext,
    isProductListModalOpen,
    canUndoPlan,
    canRedoPlan,
    comparedPlan,
  ]);

  const estimatePeriodFromPlan = (plan: Plan[]): number => {
    const postPlanting = (plan || []).filter(t => t.treatmentNumber !== -1);
    if (postPlanting.length === 0) return 90;
    const sumIntervals = postPlanting.reduce((acc, t) => acc + (t.interval || 0), 0);
    return Math.max(21, 20 + sumIntervals);
  };

  // Robust loading from SavedPlan request
  React.useEffect(() => {
    if (loadPlanRequest) {
      setIsLoading(false);
      setError(null);
      
      setSelectedCrop(loadPlanRequest.cropType);
      setSelectedPlotType(loadPlanRequest.plotType);
      setSelectedProblem(ProblemType.Integrated);
      setIntegratedPlanFresh(loadPlanRequest.plan);
      setComparedPlanFresh(null);
      setGrowingPeriod(loadPlanRequest.period || estimatePeriodFromPlan(loadPlanRequest.plan));
      setIsPreCare(!!loadPlanRequest.isPreCare);
      setIsAdamaOnly(!!loadPlanRequest.isAdamaOnly);
      setIsUaLawOnly(!!loadPlanRequest.isUaLawOnly);
      setIsEuLawOnly(!!loadPlanRequest.isEuLawOnly);
      const nextArea = loadPlanRequest.area ? loadPlanRequest.area.toString() : '';
      const nextSowing = loadPlanRequest.sowingDate || '';
      const nextField = loadPlanRequest.fieldName || '';
      const nextHybrid = loadPlanRequest.hybridName || '';
      const nextHarvestOverride = loadPlanRequest.harvestDateOverride || '';
      const nextFieldId = loadPlanRequest.fieldId || '';
      const nextSeasonId = loadPlanRequest.seasonId || '';

      setAreaState(nextArea);
      setSowingDateState(nextSowing);
      setFieldNameState(nextField);
      setHybridNameState(nextHybrid);
      setHarvestDateOverrideState(nextHarvestOverride);
      setSelectedFieldId(nextFieldId);
      setSelectedSeasonId(nextSeasonId);
      setActiveTemplateName(null);
      setLoadedPlanId(loadPlanRequest.id);
      setLoadedPlanIsLocked(!!loadPlanRequest.isLocked);
      setSavedBaselineSnapshot(
        buildSystemSnapshot(loadPlanRequest.plan, {
          area: nextArea,
          sowingDate: nextSowing,
          fieldName: nextField,
          hybridName: nextHybrid,
          harvestDateOverride: nextHarvestOverride,
          fieldId: nextFieldId,
          seasonId: nextSeasonId,
        })
      );
      
      setEnteredViaDirectSection(false);
      setPlanningLevel('base');
      setStep('results');
      setForwardStack([]);
      onLoadPlanHandled();
    }
  }, [loadPlanRequest, onLoadPlanHandled]);

  React.useEffect(() => {
    if (!initialFieldDraftRequest) return;
    const { field, season } = initialFieldDraftRequest;
    setIsLoading(false);
    setError(null);
    setIntegratedPlanFresh(null);
    setComparedPlanFresh(null);
    setLoadedPlanId(null);
    setLoadedPlanIsLocked(false);
    setActiveTemplateName(null);
    setSavedBaselineSnapshot('');
    setSelectedPlotType('field');
    setSelectedFieldId(field.id);
    setSelectedSeasonId(season?.seasonId || '');
    setFieldNameState(field.fieldName);
    setAreaState(String(field.areaHa));
    setHybridNameState(season?.hybridName || '');
    setSowingDateState(season?.plantingDate || '');
    setHarvestDateOverrideState(season?.harvestDate || '');
    setSelectedProblem(null);
    setEnteredViaDirectSection(false);
    setPlanningLevel('base');
    setForwardStack([]);
    if (season?.cropType) {
      setSelectedCrop(season.cropType);
      setStep('problem');
    } else {
      setSelectedCrop(null);
      setStep('crop');
    }
    onInitialFieldDraftHandled?.();
  }, [initialFieldDraftRequest, onInitialFieldDraftHandled]);

  const latestRouteStateRef = React.useRef({
    step,
    integratedPlan,
    selectedCrop,
    selectedProblem,
  });
  latestRouteStateRef.current = { step, integratedPlan, selectedCrop, selectedProblem };

  useEffect(() => {
    if (requestedSection) {
      const current = latestRouteStateRef.current;
      const hasActivePlan = Boolean(current.integratedPlan && current.integratedPlan.length > 0);
      const activeReturnStep: 'plot' | 'results' = hasActivePlan ? 'results' : 'plot';

      if (requestedSection === 'builder') {
        setEnteredViaDirectSection(false);
        setPlanningLevel('base');
        setForwardStack([]);
        if (hasActivePlan) {
          setStep('results');
        } else if (
          current.step !== 'plot' &&
          current.step !== 'crop' &&
          current.step !== 'problem' &&
          current.step !== 'results'
        ) {
          setStep(
            current.selectedProblem && current.selectedCrop
              ? 'problem'
              : current.selectedCrop
              ? 'crop'
              : 'plot'
          );
        }
        onRequestedSectionHandled?.();
        return;
      }
      if (requestedSection === 'templates') {
        setTemplateCropFilter('ALL');
        setSecondaryReturnStep(activeReturnStep);
      }
      if (
        requestedSection === 'compatibilityDb' ||
        requestedSection === 'productDb' ||
        requestedSection === 'pestsDb' ||
        requestedSection === 'diseasesDb' ||
        requestedSection === 'weedsDb' ||
        requestedSection === 'threatsDb' ||
        requestedSection === 'systemsAnalytics' ||
        requestedSection === 'weeklySchedules'
      ) {
        setSecondaryReturnStep(activeReturnStep);
      }
      if (requestedSection === 'priceDb') {
        setPriceDbHighlightProducts([]);
        setPriceDbReturnStep(activeReturnStep);
      }
      if (requestedSection === 'stockDb') {
        setStockDbHighlightProducts([]);
        setStockDbReturnStep(activeReturnStep);
      }
      if (requestedSection === 'savedSystems') {
        setSavedSystemsReturnStep(activeReturnStep);
      }
      if (requestedSection === 'stateRegistryDb') {
        setStateRegistrySearchQuery('');
        setStateRegistryCropFilter('ALL');
        setStateRegistryReturnStep(activeReturnStep);
      }
      if (requestedSection === 'euRegistryDb') {
        setEuRegistrySearchQuery('');
        setEuRegistryReturnStep(activeReturnStep);
      }
      setEnteredViaDirectSection(!hasActivePlan);
      setPlanningLevel('base');
      setForwardStack([]);
      setStep(requestedSection);
      onRequestedSectionHandled?.();
    }
  }, [requestedSection, onRequestedSectionHandled]);

  useEffect(() => {
    if (requestedPlanningLevel) {
      const current = latestRouteStateRef.current;
      const hasActivePlan = Boolean(current.integratedPlan && current.integratedPlan.length > 0);
      if (requestedPlanningLevel === 'operational') {
        if (current.step === 'plot' && !hasActivePlan && !current.selectedCrop) {
          setEnteredViaDirectSection(true);
        } else if (hasActivePlan) {
          setEnteredViaDirectSection(false);
          setStep('results');
        }
        setPlanningLevel('operational');
      } else {
        setPlanningLevel('base');
        if (!loadPlanRequest && !requestedSection) {
          setEnteredViaDirectSection(false);
          setStep(
            hasActivePlan
              ? 'results'
              : current.step === 'crop' || current.step === 'problem' || current.step === 'results'
              ? current.step
              : 'plot'
          );
        }
      }
      setForwardStack([]);
      onRequestedPlanningLevelHandled?.();
    }
  }, [requestedPlanningLevel, requestedSection, loadPlanRequest, onRequestedPlanningLevelHandled]);

  const reportedSection: AppSection =
    planningLevel === 'operational'
      ? 'operational'
      : step === 'plot' || step === 'crop' || step === 'problem' || step === 'results'
      ? 'builder'
      : step;

  useEffect(() => {
    onActiveSectionChange?.(reportedSection);
  }, [reportedSection, onActiveSectionChange]);

  const activeTreatmentIdx = replacementContext?.treatmentIndex ?? analogContext?.treatmentIndex ?? null;

  const isSeedlingTreatment = useMemo(() => {
    if (activeTreatmentIdx === null || !editablePlan) return false;
    const treatment = editablePlan[activeTreatmentIdx];
    return !!treatment && isSeedlingTreatmentStage(selectedCrop ?? undefined, treatment.treatmentNumber);
  }, [activeTreatmentIdx, editablePlan, selectedCrop]);

  const isFertigationTreatment = useMemo(() => {
    if (activeTreatmentIdx === null || !editablePlan) return false;
    const treatment = editablePlan[activeTreatmentIdx];
    return !!treatment && treatment.treatmentNumber === 0;
  }, [activeTreatmentIdx, editablePlan]);

  const planProductUsageCountsForModal = useMemo(() => {
    if (!editablePlan || !replacementContext) return {};
    const sanitizedPlan = editablePlan.map((tr, tIdx) => {
      if (tIdx !== replacementContext.treatmentIndex || replacementContext.productIndexToReplace === null) {
        return tr;
      }
      return {
        ...tr,
        products: (tr.products || []).filter((_, pIdx) => pIdx !== replacementContext.productIndexToReplace),
      };
    });
    return getPlanProductUsageCounts(sanitizedPlan);
  }, [editablePlan, replacementContext]);

  const availableProducts = useMemo((): Product[] => {
    if (!selectedCrop) return [];
    const crop = effectiveCropData[selectedCrop] || cropData[selectedCrop];
    const shouldEnforceUaLaw = Boolean(isUaLawOnly && stateRegistryEntries && stateRegistryEntries.length > 0);
    const shouldEnforceEuLaw = Boolean(isEuLawOnly && euSubstances && euSubstances.length > 0);

    const fungicides: Product[] = crop.fungicides
      .filter(f => !isAdamaOnly || isAdamaProduct(f.productName))
      .filter(f => !shouldEnforceUaLaw || isProductRegisteredInUaForCrop(f.productName, selectedCrop, stateRegistryEntries!, f.activeIngredient))
      .filter(f => !shouldEnforceEuLaw || isProductPermittedInEu(f.productName, f.activeIngredient, f.activeIngredientEN, euSubstances!))
      .map(f => ({
        ...f,
        type: 'fungicide' as 'fungicide',
        ...(isSeedlingTreatment && f.productName === 'Превікур Енерджі' ? { rateField: '0,5 л/га' } : {})
      }));
    const insecticides: Product[] = crop.insecticides
      .filter(i => {
        if (isAdamaOnly && !isAdamaProduct(i.productName)) return false;
        if (shouldEnforceUaLaw && !isProductRegisteredInUaForCrop(i.productName, selectedCrop, stateRegistryEntries!, i.activeIngredient)) return false;
        if (shouldEnforceEuLaw && !isProductPermittedInEu(i.productName, i.activeIngredient, i.activeIngredientEN, euSubstances!)) return false;
        const normalized = i.productName.trim().toLowerCase();
        const isPirinex = normalized === 'пірінекс супер' || normalized === 'пірінекс' || normalized.startsWith('пірінекс ');
        if (isPirinex && !isFertigationTreatment) return false;
        if (!isPreCare) return true;
        if (i.preCare) return true;
        if (isSeedlingTreatment && normalized === 'актара') return true;
        return isFertigationTreatment && isPirinex;
      })
      .map(i => ({
        ...i,
        type: 'insecticide' as 'insecticide',
        ...(isFertigationTreatment && i.productName === 'Конфідор' ? { rateField: '1 л/га' } : {})
      }));
    const herbicides: Product[] = crop.herbicides
      .filter(h => !isAdamaOnly || isAdamaProduct(h.productName))
      .filter(h => !shouldEnforceUaLaw || isProductRegisteredInUaForCrop(h.productName, selectedCrop, stateRegistryEntries!, h.activeIngredient))
      .filter(h => !shouldEnforceEuLaw || isProductPermittedInEu(h.productName, h.activeIngredient, h.activeIngredientEN, euSubstances!))
      .map(h => ({ 
        ...h, 
        type: 'herbicide' as 'herbicide',
        rateHome: h.applicationInfo,
        rateField: h.applicationInfo,
        controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false }
      }));
    const all = [...fungicides, ...insecticides, ...herbicides];
    const seen = new Set<string>();
    return all.filter(p => {
      if (seen.has(p.productName)) return false;
      seen.add(p.productName);
      return true;
    });
  }, [selectedCrop, effectiveCropData, isAdamaOnly, isUaLawOnly, isEuLawOnly, stateRegistryEntries, euSubstances, isPreCare, isSeedlingTreatment, isFertigationTreatment]);

  const { allCatalogProductsForModal, productCropsMapForModal } = useMemo(() => {
    const cropsMap: Record<string, CropType[]> = {};
    const availableByKey = new Map<string, Product>();
    availableProducts.forEach((p) => {
      availableByKey.set(`${p.productName.trim().toLowerCase()}::${p.type}`, p);
    });
    const shouldEnforceUaLaw = Boolean(isUaLawOnly && selectedCrop && stateRegistryEntries && stateRegistryEntries.length > 0);
    const shouldEnforceEuLaw = Boolean(isEuLawOnly && euSubstances && euSubstances.length > 0);

    const items: Product[] = [];
    unifiedCatalogProducts.forEach((u) => {
      if (isAdamaOnly && !isAdamaProduct(u.productName)) return;
      if (
        shouldEnforceUaLaw &&
        !isProductRegisteredInUaForCrop(u.productName, selectedCrop!, stateRegistryEntries!, u.activeIngredient)
      ) {
        return;
      }
      if (
        shouldEnforceEuLaw &&
        !isProductPermittedInEu(u.productName, u.activeIngredient, u.activeIngredientEN, euSubstances!)
      ) {
        return;
      }
      const key = `${u.productName.trim().toLowerCase()}::${u.productType}`;
      cropsMap[key] = u.crops || [];

      const cropSpecific = availableByKey.get(key);
      if (cropSpecific) {
        items.push(cropSpecific);
        return;
      }

      if (u.productType === 'fungicide') {
        items.push({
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
        });
      } else if (u.productType === 'insecticide') {
        items.push({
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
        });
      } else {
        const rateText = u.applicationInfo || u.rateField || u.rateHome || '';
        items.push({
          type: 'herbicide',
          productName: u.productName,
          manufacturer: u.manufacturer || undefined,
          formulation: u.formulation || undefined,
          activeIngredient: u.activeIngredient,
          activeIngredientEN: u.activeIngredientEN,
          applicationTime: 'до/після',
          registrationUA: '+',
          description: u.activeIngredient,
          applicationInfo: rateText,
          rateHome: u.rateHome || rateText,
          rateField: u.rateField || rateText,
          spectrum: {
            sensitive: [],
            moderatelySensitive: [],
            resistant: [],
          },
          controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false },
        });
      }
    });

    return { allCatalogProductsForModal: items, productCropsMapForModal: cropsMap };
  }, [availableProducts, unifiedCatalogProducts, isAdamaOnly, isUaLawOnly, isEuLawOnly, selectedCrop, stateRegistryEntries, euSubstances]);

  const handleGenerateIntegratedPlan = (
    period: number,
    isPreCareVal: boolean,
    isAdamaOnlyVal: boolean,
    prioritizeFreeStockVal: boolean = true,
    optionalArea?: string,
    isUaLawOnlyVal: boolean = false,
    isEuLawOnlyVal: boolean = false
  ) => {
    setIsIntegratedModalOpen(false);
    if (selectedCrop && selectedPlotType && selectedProblem) {
      if (generationTimerRef.current !== null) {
        window.clearTimeout(generationTimerRef.current);
        generationTimerRef.current = null;
      }
      const runId = ++generationRunIdRef.current;

      const nextAreaStr = optionalArea !== undefined ? optionalArea : area;
      if (optionalArea !== undefined) {
        setAreaState(optionalArea);
      }
      const parsedArea = parseFloat(nextAreaStr.replace(',', '.'));
      const effectiveArea = Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : undefined;

      setIsLoading(true);
      setError(null);
      setIntegratedPlanFresh(null);
      setComparedPlanFresh(null);
      setGrowingPeriod(period);
      setIsPreCare(isPreCareVal);
      setIsAdamaOnly(isAdamaOnlyVal);
      setIsUaLawOnly(isUaLawOnlyVal);
      setIsEuLawOnly(isEuLawOnlyVal);
      setPrioritizeFreeStock(prioritizeFreeStockVal);
      setActiveTemplateName(null);
      setLoadedPlanId(null);
      setLoadedPlanIsLocked(false);
      setSavedBaselineSnapshot('');
      setForwardStack([]);
      setStep('results');

      const delayPromise = new Promise<void>((resolve) => {
        generationTimerRef.current = window.setTimeout(() => {
          generationTimerRef.current = null;
          resolve();
        }, 1700);
      });

      const registryPromise: Promise<StateRegistryEntry[] | undefined> = isUaLawOnlyVal
        ? (stateRegistryEntries
            ? Promise.resolve(stateRegistryEntries)
            : loadStateRegistry().catch(() => []))
        : Promise.resolve(undefined);

      const euSubstancesPromise: Promise<EuActiveSubstance[] | undefined> = isEuLawOnlyVal
        ? (euSubstances
            ? Promise.resolve(euSubstances)
            : loadEuActiveSubstances()
                .then((payload) => payload.items)
                .catch(() => []))
        : Promise.resolve(undefined);

      Promise.all([delayPromise, registryPromise, euSubstancesPromise]).then(([, loadedEntries, loadedEuSubstances]) => {
        if (generationRunIdRef.current !== runId) return;
        if (loadedEntries && loadedEntries.length > 0) {
          setStateRegistryEntries(loadedEntries);
        }
        if (loadedEuSubstances && loadedEuSubstances.length > 0) {
          setEuSubstances(loadedEuSubstances);
        }

        const result = generateLocalProtectionPlan(
          selectedCrop,
          selectedPlotType,
          period,
          isPreCareVal,
          isAdamaOnlyVal,
          undefined,
          compatibilityDb,
          effectiveCropData,
          {
            freeStockMap: freeStockMapForNewPlan,
            area: effectiveArea,
            prioritizeFreeStock: prioritizeFreeStockVal,
          },
          isUaLawOnlyVal
            ? {
                isUaLawOnly: true,
                stateRegistryEntries: loadedEntries || [],
              }
            : undefined,
          isEuLawOnlyVal
            ? {
                isEuLawOnly: true,
                euSubstances: loadedEuSubstances || [],
              }
            : undefined
        );
        if (result.length === 0) {
          setError(
            isEuLawOnlyVal
              ? t('euLawOnlyNoProductsError')
              : isUaLawOnlyVal
                ? t('uaLawOnlyNoProductsError')
                : "Не вдалося створити план. Можливо, для цієї культури недостатньо даних по препаратах."
          );
        } else {
          setIntegratedPlanFresh(result);
          setHarvestDateOverrideState('');
          setSavedBaselineSnapshot(
            buildSystemSnapshot(result, {
              area: nextAreaStr,
              sowingDate,
              fieldName,
              hybridName,
              harvestDateOverride: '',
            })
          );
        }
        setIsLoading(false);
      });
    }
  };
  
  const handleSelectProblem = (problem: ProblemType) => {
    setSelectedProblem(problem);
    if (problem === ProblemType.Integrated) {
      if (selectedCrop && selectedPlotType) {
        setIsIntegratedModalOpen(true);
      }
    } else {
      setForwardStack([]);
      setStep('results');
    }
  };

  const handleSelectPlotType = (plotType: PlotType) => {
    setSelectedPlotType(plotType);
    setForwardStack([]);
    setStep('crop');
  };

  const handleSelectCrop = (crop: CropType) => {
    setSelectedCrop(crop);
    setForwardStack([]);
    setStep('problem');
  };
  
  const handleOpenReplacementModal = (treatmentIndex: number, productIndexToReplace: number | null) => {
    setReplacementContext({ treatmentIndex, productIndexToReplace });
    setIsReplacementModalOpen(true);
  };

  const handleStartComparison = () => {
    if (!integratedPlan) return;
    setComparedPlanFresh(integratedPlan);
  };

  const handleResetComparisonClone = () => {
    if (!integratedPlan) return;
    setClonePlanTrack((prev) => {
      if (prev.current && JSON.stringify(prev.current) === JSON.stringify(integratedPlan)) {
        return prev;
      }
      return {
        current: clonePlanSnapshot(integratedPlan),
        past: prev.current
          ? [...prev.past, clonePlanSnapshot(prev.current)].slice(-MAX_HISTORY_STEPS)
          : prev.past,
        future: [],
      };
    });
  };

  const handlePromoteCloneToBase = () => {
    if (!comparedPlan) return;
    setBasePlanTrack((prev) => ({
      current: clonePlanSnapshot(comparedPlan),
      past: prev.current
        ? [...prev.past, clonePlanSnapshot(prev.current)].slice(-MAX_HISTORY_STEPS)
        : prev.past,
      future: [],
    }));
    setComparedPlanFresh(null);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
  };

  const handleExitComparison = () => {
    setComparedPlanFresh(null);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
  };

  const handleOpenAnalogModal = (
    treatmentIndex: number,
    productIndex: number,
    product: Product,
    readOnly = false
  ) => {
    setAnalogContext({ treatmentIndex, productIndex, product, readOnly });
  };

  const handleOpenStateRegistryReplaceModal = (
    treatmentIndex: number,
    productIndex: number,
    product: Product,
    checkResult?: ProductRegistryCheckResult
  ) => {
    setStateRegistryReplaceContext({ treatmentIndex, productIndex, product, checkResult });
  };

  const handleApplyRegistryReplacementProduct = (newProduct: Product) => {
    if (!editablePlan || !stateRegistryReplaceContext) return;
    const { treatmentIndex, productIndex } = stateRegistryReplaceContext;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment || !treatment.products) return;

    treatment.products[productIndex] = newProduct;

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
      const controls = product.controls as Record<string, boolean>;
      if (controls) {
        Object.keys(controls).forEach((target) => {
          if (controls[target]) {
            coveredTargets.add(target);
          }
        });
      }
    });
    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(
      (target) => !coveredTargets.has(target)
    );

    setEditablePlan(newPlan);
    setStateRegistryReplaceContext(null);
  };

  const handleApplyAnalogProduct = async (
    newProduct: Product,
    analog: AnalogCandidate,
    mode: 'replace' | 'add'
  ) => {
    if (!editablePlan || !analogContext || analogContext.readOnly) return;
    const normalizedName = newProduct.productName.trim().toLowerCase();
    const isPirinex =
      normalizedName === 'пірінекс супер' ||
      normalizedName === 'пірінекс' ||
      normalizedName.startsWith('пірінекс ');
    if (isPirinex && !isFertigationTreatment) return;
    const isAllowedAktaraSeedling =
      isSeedlingTreatment &&
      (normalizedName === 'актара' || normalizedName.startsWith('актара '));
    const isAllowedPirinexFertigation = isFertigationTreatment && isPirinex;
    if (
      isPreCare &&
      newProduct.type === 'insecticide' &&
      !newProduct.preCare &&
      !isAllowedAktaraSeedling &&
      !isAllowedPirinexFertigation
    ) {
      return;
    }

    const { treatmentIndex, productIndex, product: originalProduct } = analogContext;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment) return;

    treatment.products = treatment.products || [];
    if (mode === 'replace') {
      treatment.products[productIndex] = newProduct;
    } else {
      if (treatment.products.length >= 4) return;
      treatment.products.push(newProduct);
    }

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
      const controls = product.controls as Record<string, boolean>;
      if (controls) {
        Object.keys(controls).forEach((target) => {
          if (controls[target]) {
            coveredTargets.add(target);
          }
        });
      }
    });

    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(
      (target) => !coveredTargets.has(target)
    );

    setEditablePlan(newPlan);
    setAnalogContext(null);

    if (
      selectedCrop &&
      !isProductInCropCatalog(
        newProduct.productName,
        newProduct.type,
        selectedCrop,
        effectiveCropData
      )
    ) {
      try {
        const targetType = analog.productType || originalProduct.type;
        const existingCustom = customProducts.find(
          (cp) =>
            cp.productName.trim().toLowerCase() === newProduct.productName.trim().toLowerCase() &&
            cp.productType === targetType
        );
        const input = analogToSaveCustomProductInput(analog, originalProduct, selectedCrop, {
          onlyCurrentCrop: true,
          existingCustomEntry: existingCustom,
        });
        await onSaveCustomProduct(input, existingCustom?.id);
        setAnalogAutoSavedNotice(
          t('analogAutoSavedBanner', {
            name: newProduct.productName,
            crop: t(selectedCrop),
          })
        );
        if (analogNoticeTimerRef.current !== null) {
          window.clearTimeout(analogNoticeTimerRef.current);
        }
        analogNoticeTimerRef.current = window.setTimeout(() => {
          setAnalogAutoSavedNotice(null);
          analogNoticeTimerRef.current = null;
        }, 7000);
      } catch (err) {
        console.error('Auto-save selected analog to product DB error:', err);
      }
    }
  };

  const handleUpdatePlan = (newProduct: Product, options?: { fromStateRegistry?: boolean }) => {
    if (!editablePlan || !replacementContext) return;
    const normalizedName = newProduct.productName.trim().toLowerCase();
    const isPirinex = normalizedName === 'пірінекс супер' || normalizedName === 'пірінекс' || normalizedName.startsWith('пірінекс ');
    if (isPirinex && !isFertigationTreatment) return;
    const isAllowedAktaraSeedling =
      isSeedlingTreatment && (normalizedName === 'актара' || normalizedName.startsWith('актара '));
    const isAllowedPirinexFertigation = isFertigationTreatment && isPirinex;
    if (
      !options?.fromStateRegistry &&
      isPreCare &&
      newProduct.type === 'insecticide' &&
      !newProduct.preCare &&
      !isAllowedAktaraSeedling &&
      !isAllowedPirinexFertigation
    ) {
      return;
    }

    const { treatmentIndex, productIndexToReplace } = replacementContext;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment) return;
    
    if (productIndexToReplace !== null) {
      treatment.products[productIndexToReplace] = newProduct;
    } else {
      treatment.products = treatment.products || [];
      treatment.products.push(newProduct);
    }

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
        const controls = product.controls as Record<string, boolean>;
        if (controls) {
            Object.keys(controls).forEach(target => {
                if (controls[target]) {
                    coveredTargets.add(target);
                }
            });
        }
    });

    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(target => !coveredTargets.has(target));

    setEditablePlan(newPlan);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
  };

  const handleUpdateProductRate = (treatmentIndex: number, productIndex: number, newRate: string) => {
    if (!editablePlan || !selectedPlotType) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment || !treatment.products) return;
    const product = treatment.products[productIndex];
    if (!product) return;
    
    if (selectedPlotType === 'home') {
        product.rateHome = newRate;
    } else {
        product.rateField = newRate;
    }

    setEditablePlan(newPlan);
  };

  const handleUpdateTreatmentInterval = (treatmentIndex: number, newInterval: number) => {
    setEditablePlan(prev => {
      if (!prev) return prev;
      const newPlan = [...prev];
      newPlan[treatmentIndex] = { ...newPlan[treatmentIndex], interval: newInterval };
      return newPlan;
    });
  };

  const handleUpdateAllTreatmentIntervals = (newInterval: number) => {
    if (!selectedCrop || !selectedPlotType) {
      setEditablePlan(prev => {
        if (!prev) return prev;
        return prev.map(item =>
          item.treatmentNumber > 0 ? { ...item, interval: newInterval } : item
        );
      });
      return;
    }

    const parsedArea = parseFloat(area.replace(',', '.'));
    const effectiveArea = Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : undefined;

    setEditablePlan(prev => {
      if (!prev) return prev;
      const regenerated = generateLocalProtectionPlan(
        selectedCrop,
        selectedPlotType,
        growingPeriod,
        isPreCare,
        isAdamaOnly,
        newInterval,
        compatibilityDb,
        effectiveCropData,
        {
          freeStockMap: freeStockMapForCurrentPlan,
          area: effectiveArea,
          prioritizeFreeStock,
        },
        isUaLawOnly
          ? {
              isUaLawOnly: true,
              stateRegistryEntries: stateRegistryEntries || undefined,
            }
          : undefined,
        isEuLawOnly
          ? {
              isEuLawOnly: true,
              euSubstances: euSubstances || undefined,
            }
          : undefined
      );
      if (regenerated.length === 0) {
        return prev.map(item =>
          item.treatmentNumber > 0 ? { ...item, interval: newInterval } : item
        );
      }

      // Preserve any manually added herbicide/soil-insecticide stages (-2, -3, -4)
      const manualExtraStages = prev.filter(item => [-2, -3, -4].includes(item.treatmentNumber));
      const merged = [...regenerated, ...manualExtraStages];
      merged.sort((a, b) => {
        const order = { '-1': 1, '-2': 2, '-4': 3, '-3': 4, '0': 5 };
        const valA = a.treatmentNumber <= 0 ? (order[a.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + a.treatmentNumber;
        const valB = b.treatmentNumber <= 0 ? (order[b.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + b.treatmentNumber;
        return valA - valB;
      });
      return merged;
    });
  };

  const handleDeleteProduct = (treatmentIndex: number, productIndex: number) => {
    if (!editablePlan) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment || !treatment.products) return;
    
    treatment.products.splice(productIndex, 1);

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
        const controls = product.controls as Record<string, boolean>;
        if (controls) {
            Object.keys(controls).forEach(target => {
                if (controls[target]) {
                    coveredTargets.add(target);
                }
            });
        }
    });

    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(target => !coveredTargets.has(target));

    setEditablePlan(newPlan);
  };

  const handleDeleteTreatment = (treatmentIndex: number) => {
    if (!editablePlan) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    newPlan.splice(treatmentIndex, 1);
    
    // Correct renumbering logic: skip stages like seedling (-1) or fertigation (0) or herbicides (-2, -3) or soil insecticide (-4)
    let foliarCounter = 1;
    const renumberedPlan = newPlan.map((treatment) => {
        if (treatment.treatmentNumber <= 0) {
            return treatment; 
        } else {
            return {
                ...treatment,
                treatmentNumber: foliarCounter++ 
            };
        }
    });
    setEditablePlan(renumberedPlan);
  };

  const handleAddTreatment = (type: 'foliar' | 'soilHerbicide' | 'postHerbicide' | 'soilInsecticide' = 'foliar') => {
    if (!editablePlan) return;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(editablePlan));
    
    let treatmentNumber = 1;
    let interval = 7;

    if (type === 'foliar') {
        const foliarTreatments = newPlan.filter(t => t.treatmentNumber > 0);
        treatmentNumber = foliarTreatments.length > 0 
            ? Math.max(...foliarTreatments.map(t => t.treatmentNumber)) + 1 
            : 1;
        if (selectedPlotType === 'home') {
            interval = treatmentNumber === 1 ? 10 : 14;
        } else {
            interval = treatmentNumber <= 3 ? 10 : 7;
        }
    } else if (type === 'soilHerbicide') {
        treatmentNumber = -2;
        interval = 0;
    } else if (type === 'postHerbicide') {
        treatmentNumber = -3;
        interval = 0;
    } else if (type === 'soilInsecticide') {
        treatmentNumber = -4;
        interval = 0;
    }

    newPlan.push({
        treatmentNumber: treatmentNumber,
        products: [],
        uncoveredTargets: ALL_POSSIBLE_FOLIAR_TARGETS,
        interval: interval
    });
    
    // Sort to keep logical order: seedling (-1), soil herbicide (-2), soil insecticide (-4), post herbicide (-3), fertigation (0), foliar (1..N)
    newPlan.sort((a, b) => {
        const order = { '-1': 1, '-2': 2, '-4': 3, '-3': 4, '0': 5 };
        const valA = a.treatmentNumber <= 0 ? (order[a.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + a.treatmentNumber;
        const valB = b.treatmentNumber <= 0 ? (order[b.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + b.treatmentNumber;
        return valA - valB;
    });

    setEditablePlan(newPlan);
  };

  const handleShowAllProducts = () => {
    const allData = (Object.entries(effectiveCropData) as Array<[string, CropData]>).map(([cropName, data]) => {
      const filteredFungicides = data.fungicides.filter(f => !isAdamaOnly || isAdamaProduct(f.productName));
      const filteredInsecticides = data.insecticides.filter(i => !isAdamaOnly || isAdamaProduct(i.productName));
      const filteredHerbicides = data.herbicides.filter(h => !isAdamaOnly || isAdamaProduct(h.productName));
      
      return {
        cropName,
        ...data,
        fungicides: filteredFungicides,
        insecticides: filteredInsecticides,
        herbicides: filteredHerbicides
      };
    }).filter(d => d.fungicides.length > 0 || d.insecticides.length > 0 || d.herbicides.length > 0);
    
    setProductListModalData(allData);
    setProductListModalTitle(isAdamaOnly ? `Adama: ${t('allProducts')}` : t('allProducts'));
    setIsProductListModalOpen(true);
  };

  const handleShowCropProducts = () => {
    if (!selectedCrop) return;
    const data = effectiveCropData[selectedCrop] || cropData[selectedCrop];
    const shouldEnforceUaLaw = Boolean(isUaLawOnly && stateRegistryEntries && stateRegistryEntries.length > 0);
    const shouldEnforceEuLaw = Boolean(isEuLawOnly && euSubstances && euSubstances.length > 0);
    const filteredFungicides = data.fungicides
      .filter(f => !isAdamaOnly || isAdamaProduct(f.productName))
      .filter(f => !shouldEnforceUaLaw || isProductRegisteredInUaForCrop(f.productName, selectedCrop, stateRegistryEntries!, f.activeIngredient))
      .filter(f => !shouldEnforceEuLaw || isProductPermittedInEu(f.productName, f.activeIngredient, f.activeIngredientEN, euSubstances!));
    const filteredInsecticides = data.insecticides
      .filter(i => !isAdamaOnly || isAdamaProduct(i.productName))
      .filter(i => !shouldEnforceUaLaw || isProductRegisteredInUaForCrop(i.productName, selectedCrop, stateRegistryEntries!, i.activeIngredient))
      .filter(i => !shouldEnforceEuLaw || isProductPermittedInEu(i.productName, i.activeIngredient, i.activeIngredientEN, euSubstances!));
    const filteredHerbicides = data.herbicides
      .filter(h => !isAdamaOnly || isAdamaProduct(h.productName))
      .filter(h => !shouldEnforceUaLaw || isProductRegisteredInUaForCrop(h.productName, selectedCrop, stateRegistryEntries!, h.activeIngredient))
      .filter(h => !shouldEnforceEuLaw || isProductPermittedInEu(h.productName, h.activeIngredient, h.activeIngredientEN, euSubstances!));

    const cropProducts = [{
      cropName: t(selectedCrop),
      ...data,
      fungicides: filteredFungicides,
      insecticides: filteredInsecticides,
      herbicides: filteredHerbicides
    }];
    const prefixes: string[] = [];
    if (isAdamaOnly) prefixes.push('Adama');
    if (isUaLawOnly) prefixes.push(t('uaLawOnlyBadge'));
    if (isEuLawOnly) prefixes.push(t('euLawOnlyBadge'));
    const baseTitle = t('productsForCrop', { crop: t(selectedCrop) });
    setProductListModalData(cropProducts);
    setProductListModalTitle(prefixes.length > 0 ? `${prefixes.join(' · ')}: ${baseTitle}` : baseTitle);
    setIsProductListModalOpen(true);
  };

  const handleOpenTemplatesView = (cropFilter: CropType | 'ALL' = 'ALL') => {
    setTemplateCropFilter(cropFilter);
    setSecondaryReturnStep(step === 'results' && integratedPlan ? 'results' : 'plot');
    setForwardStack([]);
    setStep('templates');
  };

  const handleApplyTemplate = (template: ProtectionTemplate) => {
    runWithUnsavedGuard(() => {
      setIsLoading(false);
      setError(null);
      setSelectedCrop(template.cropType);
      setSelectedPlotType(template.plotType);
      setSelectedProblem(ProblemType.Integrated);
      setIntegratedPlanFresh(template.plan);
      setComparedPlanFresh(null);
      setGrowingPeriod(template.period || estimatePeriodFromPlan(template.plan));
      setIsPreCare(!!template.isPreCare);
      setIsAdamaOnly(!!template.isAdamaOnly);
      setIsUaLawOnly(!!template.isUaLawOnly);
      setIsEuLawOnly(!!template.isEuLawOnly);
      setAreaState('');
      setSowingDateState('');
      setFieldNameState('');
      setHybridNameState('');
      setHarvestDateOverrideState('');
      setSelectedFieldId('');
      setSelectedSeasonId('');
      setActiveTemplateName(template.templateName);
      setLoadedPlanId(null);
      setLoadedPlanIsLocked(false);
      setSavedBaselineSnapshot(
        buildSystemSnapshot(template.plan, {
          area: '',
          sowingDate: '',
          fieldName: '',
          hybridName: '',
          harvestDateOverride: '',
        })
      );
      setEnteredViaDirectSection(false);
      setPlanningLevel('base');
      setForwardStack([]);
      setStep('results');
    });
  };

  const handlePlanSaved = (meta: {
    savedPlanId?: string;
    area: string;
    sowingDate: string;
    fieldName: string;
    hybridName: string;
    harvestDateOverride: string;
    fieldId?: string;
    seasonId?: string;
    isUpdate: boolean;
  }) => {
    if (meta.savedPlanId && !loadedPlanId) {
      setLoadedPlanId(meta.savedPlanId);
    }
    setAreaState(meta.area);
    setSowingDateState(meta.sowingDate);
    setFieldNameState(meta.fieldName);
    setHybridNameState(meta.hybridName);
    setHarvestDateOverrideState(meta.harvestDateOverride);
    if (typeof meta.fieldId === 'string') setSelectedFieldId(meta.fieldId);
    if (typeof meta.seasonId === 'string') setSelectedSeasonId(meta.seasonId);
    setSavedBaselineSnapshot(
      buildSystemSnapshot(integratedPlan, {
        area: meta.area,
        sowingDate: meta.sowingDate,
        fieldName: meta.fieldName,
        hybridName: meta.hybridName,
        harvestDateOverride: meta.harvestDateOverride,
        fieldId: meta.fieldId ?? selectedFieldId,
        seasonId: meta.seasonId ?? selectedSeasonId,
      })
    );
  };

  const handleSaveBeforeLeave = async () => {
    if (!selectedCrop || !selectedPlotType || !integratedPlan || isSavingBeforeLeave) return;
    const numericArea = parseFloat(area.replace(',', '.'));
    if (!Number.isFinite(numericArea) || numericArea <= 0) {
      setUnsavedSaveError(t('areaValidationHint'));
      return;
    }

    const areaUnit: 'соток' | 'га' = selectedPlotType === 'home' ? 'соток' : 'га';
    const effectiveFieldName = fieldName.trim() || t(selectedCrop);
    const effectiveSowingDate = sowingDate || getTodayDateISO();
    const effectiveFieldId = selectedFieldId.trim() || undefined;
    const effectiveSeasonId =
      effectiveFieldId && selectedSeasonId.trim() ? selectedSeasonId.trim() : undefined;

    setIsSavingBeforeLeave(true);
    setUnsavedSaveError(null);
    try {
      if (!hasUnsavedBaseChanges && hasUnpromotedCloneChanges && comparedPlan) {
        const cloneSuffix = language === 'uk' ? '(Клон)' : '(Clone)';
        await onSavePlan(
          {
            cropType: selectedCrop,
            plotType: selectedPlotType,
            area: numericArea,
            areaUnit,
            plan: comparedPlan,
            sowingDate: effectiveSowingDate,
            fieldName: `${effectiveFieldName} ${cloneSuffix}`,
            hybridName: hybridName.trim() || undefined,
            fieldId: effectiveFieldId,
            seasonId: effectiveSeasonId,
            period: growingPeriod,
            harvestDateOverride: harvestDateOverride.trim() || undefined,
            isPreCare,
            isAdamaOnly,
            isUaLawOnly,
            isEuLawOnly,
          },
          {
            syncExisting: false,
            skipAutoCreatePassport: !effectiveFieldId,
          }
        );
        setComparedPlanFresh(null);
      } else {
        const planData: Omit<SavedPlan, 'id'> = {
          cropType: selectedCrop,
          plotType: selectedPlotType,
          area: numericArea,
          areaUnit,
          plan: integratedPlan,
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
          ...(loadedPlanId ? { isLocked: loadedPlanIsLocked } : {}),
        };

        let resolvedFieldId = effectiveFieldId;
        let resolvedSeasonId = effectiveSeasonId;
        if (loadedPlanId && onUpdatePlan) {
          const updated = await onUpdatePlan(loadedPlanId, planData, { syncExisting: true });
          if (updated && typeof updated === 'object') {
            if (updated.fieldId) resolvedFieldId = updated.fieldId;
            if (updated.seasonId) resolvedSeasonId = updated.seasonId;
          }
        } else {
          const created = await onSavePlan(planData, { syncExisting: true });
          if (created && typeof created === 'object' && 'id' in created) {
            setLoadedPlanId(created.id);
            if (created.fieldId) resolvedFieldId = created.fieldId;
            if (created.seasonId) resolvedSeasonId = created.seasonId;
          }
        }

        if (resolvedFieldId && resolvedFieldId !== selectedFieldId) {
          setSelectedFieldId(resolvedFieldId);
        }
        if (resolvedSeasonId && resolvedSeasonId !== selectedSeasonId) {
          setSelectedSeasonId(resolvedSeasonId);
        }
        if (!fieldName.trim()) setFieldNameState(effectiveFieldName);
        if (!sowingDate) setSowingDateState(effectiveSowingDate);
        setSavedBaselineSnapshot(
          buildSystemSnapshot(integratedPlan, {
            area,
            sowingDate: effectiveSowingDate,
            fieldName: effectiveFieldName,
            hybridName,
            harvestDateOverride,
            fieldId: resolvedFieldId,
            seasonId: resolvedSeasonId,
          })
        );
      }

      setIsUnsavedModalOpen(false);
      const action = pendingLeaveActionRef.current;
      pendingLeaveActionRef.current = null;
      action?.();
    } catch (err) {
      setUnsavedSaveError(
        err instanceof Error
          ? err.message
          : language === 'uk'
            ? 'Помилка збереження в базу даних.'
            : 'Failed to save to database.'
      );
    } finally {
      setIsSavingBeforeLeave(false);
    }
  };

  const handleDiscardAndLeave = () => {
    setIsUnsavedModalOpen(false);
    setUnsavedSaveError(null);
    const action = pendingLeaveActionRef.current;
    pendingLeaveActionRef.current = null;
    action?.();
  };

  const handleCancelUnsavedModal = () => {
    if (isSavingBeforeLeave) return;
    setIsUnsavedModalOpen(false);
    setUnsavedSaveError(null);
    pendingLeaveActionRef.current = null;
  };

  const handleOpenPriceDbView = (
    highlightProducts: string[] = [],
    returnTo: 'plot' | 'results' | 'systemsAnalytics' = 'plot'
  ) => {
    setPriceDbHighlightProducts(highlightProducts);
    setPriceDbReturnStep(returnTo);
    setForwardStack([]);
    setStep('priceDb');
  };

  const handleOpenStockDbView = (
    highlightProducts: string[] = [],
    returnTo: 'plot' | 'results' | 'systemsAnalytics' = 'plot'
  ) => {
    setStockDbHighlightProducts(highlightProducts);
    setStockDbReturnStep(returnTo);
    setForwardStack([]);
    setStep('stockDb');
  };

  const handleOpenSavedSystemsView = (
    returnTo: 'plot' | 'results' | 'systemsAnalytics' = 'plot'
  ) => {
    setSavedSystemsReturnStep(returnTo);
    setForwardStack([]);
    setStep('savedSystems');
  };

  const handleOpenStateRegistryDbView = (
    initialQuery = '',
    cropFilter: CropType | 'ALL' = 'ALL',
    returnTo: 'plot' | 'results' = 'plot'
  ) => {
    setStateRegistrySearchQuery(initialQuery);
    setStateRegistryCropFilter(cropFilter);
    setStateRegistryReturnStep(returnTo);
    setForwardStack([]);
    setStep('stateRegistryDb');
  };

  const handleOpenEuRegistryDbView = (
    initialQuery = '',
    returnTo: 'plot' | 'results' | 'productDb' = 'plot'
  ) => {
    setEuRegistrySearchQuery(initialQuery);
    setEuRegistryReturnStep(returnTo);
    setForwardStack([]);
    setStep('euRegistryDb');
  };

  const cloneHistoryTrack = (track: PlanHistoryTrack): PlanHistoryTrack => ({
    current: track.current ? clonePlanSnapshot(track.current) : null,
    past: track.past.map((p) => clonePlanSnapshot(p)),
    future: track.future.map((p) => clonePlanSnapshot(p)),
  });

  const captureCurrentStepSnapshot = (): StepForwardSnapshot => ({
    planningLevel,
    step,
    selectedPlotType,
    selectedCrop,
    selectedProblem,
    basePlanTrack: cloneHistoryTrack(basePlanTrack),
    clonePlanTrack: cloneHistoryTrack(clonePlanTrack),
    growingPeriod,
    isPreCare,
    isAdamaOnly,
    isUaLawOnly,
    isEuLawOnly,
    prioritizeFreeStock,
    area,
    sowingDate,
    fieldName,
    hybridName,
    harvestDateOverride,
    selectedFieldId,
    selectedSeasonId,
    activeTemplateName,
    loadedPlanId,
    loadedPlanIsLocked,
    savedBaselineSnapshot,
    priceDbHighlightProducts: [...priceDbHighlightProducts],
    priceDbReturnStep,
    stockDbHighlightProducts: [...stockDbHighlightProducts],
    stockDbReturnStep,
    savedSystemsReturnStep,
    stateRegistrySearchQuery,
    stateRegistryCropFilter,
    stateRegistryReturnStep,
    euRegistrySearchQuery,
    euRegistryReturnStep,
    templateCropFilter,
  });

  const handleSwitchPlanningLevel = (nextLevel: PlanningLevel) => {
    if (nextLevel === planningLevel) return;
    const snap = captureCurrentStepSnapshot();
    setForwardStack((prev) => [...prev.slice(-19), snap]);
    setPlanningLevel(nextLevel);
  };

  const executeBack = () => {
    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsLoading(false);
    setError(null);

    if (planningLevel === 'operational') {
      if (enteredViaDirectSection && step === 'plot') {
        onBackToLanding();
        return;
      }
      const snap = captureCurrentStepSnapshot();
      setForwardStack((prev) => [...prev.slice(-19), snap]);
      setPlanningLevel('base');
      return;
    }

    if (step !== 'plot') {
      const snap = captureCurrentStepSnapshot();
      setForwardStack((prev) => [...prev.slice(-19), snap]);
    }
    switch (step) {
      case 'priceDb':
        if (priceDbReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (priceDbReturnStep === 'systemsAnalytics') {
          setStep('systemsAnalytics');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'stockDb':
        if (stockDbReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (stockDbReturnStep === 'systemsAnalytics') {
          setStep('systemsAnalytics');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'savedSystems':
        if (savedSystemsReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (savedSystemsReturnStep === 'systemsAnalytics') {
          setStep('systemsAnalytics');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'stateRegistryDb':
        if (stateRegistryReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'euRegistryDb':
        if (euRegistryReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (euRegistryReturnStep === 'productDb') {
          setStep('productDb');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'weeklySchedules':
      case 'compatibilityDb':
      case 'templates':
      case 'productDb':
      case 'pestsDb':
      case 'diseasesDb':
      case 'weedsDb':
      case 'threatsDb':
      case 'systemsAnalytics':
        if (secondaryReturnStep === 'results' && integratedPlan) {
          setStep('results');
        } else if (enteredViaDirectSection) {
          onBackToLanding();
        } else {
          setStep('plot');
        }
        break;
      case 'results':
        setIntegratedPlanFresh(null);
        setComparedPlanFresh(null);
        setAnalogContext(null);
        setStateRegistryReplaceContext(null);
        setActiveTemplateName(null);
        setLoadedPlanId(null);
        setLoadedPlanIsLocked(false);
        setSavedBaselineSnapshot('');
        setStep('problem');
        break;
      case 'problem':
        setStep('crop');
        break;
      case 'crop':
        setStep('plot');
        break;
      case 'plot':
        onBackToLanding();
        break;
      default:
        onBackToLanding();
    }
  };

  const handleBack = () => {
    // Only guard when backing directly out of 'results' (which clears the active integrated plan)
    if (planningLevel === 'base' && step === 'results') {
      runWithUnsavedGuard(executeBack);
      return;
    }
    executeBack();
  };

  const canGoForward = useMemo(() => {
    if (isLoading) return false;
    if (forwardStack.length > 0) return true;
    if (planningLevel === 'operational') return false;
    if (step === 'plot' && selectedPlotType !== null) return true;
    if (step === 'crop' && selectedCrop !== null) return true;
    if (
      step === 'problem' &&
      selectedProblem !== null &&
      (selectedProblem !== ProblemType.Integrated || integratedPlan !== null)
    ) {
      return true;
    }
    return false;
  }, [isLoading, forwardStack.length, planningLevel, step, selectedPlotType, selectedCrop, selectedProblem, integratedPlan]);

  const executeForward = () => {
    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsLoading(false);
    setError(null);
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);

    if (forwardStack.length > 0) {
      const target = forwardStack[forwardStack.length - 1];
      setForwardStack((prev) => prev.slice(0, -1));

      if (target.planningLevel === 'operational') {
        setPlanningLevel('operational');
        return;
      }

      setPlanningLevel('base');

      const isSectionStep =
        target.step === 'priceDb' ||
        target.step === 'stockDb' ||
        target.step === 'weeklySchedules' ||
        target.step === 'compatibilityDb' ||
        target.step === 'templates' ||
        target.step === 'productDb' ||
        target.step === 'pestsDb' ||
        target.step === 'diseasesDb' ||
        target.step === 'weedsDb' ||
        target.step === 'threatsDb' ||
        target.step === 'stateRegistryDb' ||
        target.step === 'euRegistryDb' ||
        target.step === 'systemsAnalytics' ||
        target.step === 'savedSystems';

      if (isSectionStep) {
        setPriceDbHighlightProducts(target.priceDbHighlightProducts);
        setPriceDbReturnStep(target.priceDbReturnStep);
        setStockDbHighlightProducts(target.stockDbHighlightProducts);
        setStockDbReturnStep(target.stockDbReturnStep);
        setSavedSystemsReturnStep(target.savedSystemsReturnStep);
        setStateRegistrySearchQuery(target.stateRegistrySearchQuery);
        setStateRegistryCropFilter(target.stateRegistryCropFilter);
        setStateRegistryReturnStep(target.stateRegistryReturnStep);
        setEuRegistrySearchQuery(target.euRegistrySearchQuery);
        setEuRegistryReturnStep(target.euRegistryReturnStep);
        setTemplateCropFilter(target.templateCropFilter);
        setStep(target.step);
        return;
      }

      setSelectedPlotType(target.selectedPlotType);
      setSelectedCrop(target.selectedCrop);
      setSelectedProblem(target.selectedProblem);
      if (target.step === 'results') {
        setBasePlanTrack(cloneHistoryTrack(target.basePlanTrack));
        setClonePlanTrack(cloneHistoryTrack(target.clonePlanTrack));
        setGrowingPeriod(target.growingPeriod);
        setIsPreCare(target.isPreCare);
        setIsAdamaOnly(target.isAdamaOnly);
        setIsUaLawOnly(target.isUaLawOnly);
        setIsEuLawOnly(target.isEuLawOnly);
        setPrioritizeFreeStock(target.prioritizeFreeStock);
        setAreaState(target.area);
        setSowingDateState(target.sowingDate);
        setFieldNameState(target.fieldName);
        setHybridNameState(target.hybridName);
        setHarvestDateOverrideState(target.harvestDateOverride || '');
        setSelectedFieldId(target.selectedFieldId || '');
        setSelectedSeasonId(target.selectedSeasonId || '');
        setActiveTemplateName(target.activeTemplateName);
        setLoadedPlanId(target.loadedPlanId);
        setLoadedPlanIsLocked(target.loadedPlanIsLocked);
        setSavedBaselineSnapshot(target.savedBaselineSnapshot);
      }
      setStep(target.step);
      return;
    }

    if (step === 'plot' && selectedPlotType !== null) {
      setStep('crop');
    } else if (step === 'crop' && selectedCrop !== null) {
      setStep('problem');
    } else if (
      step === 'problem' &&
      selectedProblem !== null &&
      (selectedProblem !== ProblemType.Integrated || integratedPlan !== null)
    ) {
      setStep('results');
    }
  };

  const handleForward = () => {
    if (!canGoForward) return;
    executeForward();
  };

  const executeNewCalculation = () => {
    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsLoading(false);
    setForwardStack([]);
    setEnteredViaDirectSection(false);
    setPlanningLevel('base');
    setStep('plot');
    setSelectedCrop(null);
    setSelectedProblem(null);
    setSelectedPlotType(null);
    setIntegratedPlanFresh(null);
    setComparedPlanFresh(null);
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
    setGrowingPeriod(90);
    setIsPreCare(false);
    setIsAdamaOnly(false);
    setIsUaLawOnly(false);
    setIsEuLawOnly(false);
    setAreaState('');
    setSowingDateState('');
    setFieldNameState('');
    setHybridNameState('');
    setHarvestDateOverrideState('');
    setSelectedFieldId('');
    setSelectedSeasonId('');
    setActiveTemplateName(null);
    setLoadedPlanId(null);
    setLoadedPlanIsLocked(false);
    setSavedBaselineSnapshot('');
    setError(null);
  };

  const executeDiscardDraft = () => {
    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsLoading(false);
    setForwardStack([]);
    setSelectedCrop(null);
    setSelectedProblem(null);
    setSelectedPlotType(null);
    setIntegratedPlanFresh(null);
    setComparedPlanFresh(null);
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
    setGrowingPeriod(90);
    setIsPreCare(false);
    setIsAdamaOnly(false);
    setIsUaLawOnly(false);
    setIsEuLawOnly(false);
    setAreaState('');
    setSowingDateState('');
    setFieldNameState('');
    setHybridNameState('');
    setHarvestDateOverrideState('');
    setSelectedFieldId('');
    setSelectedSeasonId('');
    setActiveTemplateName(null);
    setLoadedPlanId(null);
    setLoadedPlanIsLocked(false);
    setSavedBaselineSnapshot('');
    setError(null);
    setSecondaryReturnStep('plot');
    setPriceDbReturnStep('plot');
    setStockDbReturnStep('plot');
    setSavedSystemsReturnStep('plot');
    setStateRegistryReturnStep('plot');
    setEuRegistryReturnStep('plot');

    // Only reset builder step to 'plot' if currently on a builder wizard step,
    // so discarding from another section (e.g., Saved Systems or Schedules) keeps the user there.
    setStep((prevStep) =>
      prevStep === 'results' || prevStep === 'problem' || prevStep === 'crop'
        ? 'plot'
        : prevStep
    );
  };

  const handleNewCalculation = () => {
    runWithUnsavedGuard(executeNewCalculation);
  };

  useEffect(() => {
    onNavHistoryChange?.({
      canGoBack: true,
      canGoForward,
    });
  }, [canGoForward, onNavHistoryChange]);

  const navActionsRef = useRef({
    back: handleBack,
    forward: handleForward,
    newCalculation: handleNewCalculation,
    discardDraft: executeDiscardDraft,
    startNewSystem: executeNewCalculation,
  });
  navActionsRef.current = {
    back: handleBack,
    forward: handleForward,
    newCalculation: handleNewCalculation,
    discardDraft: executeDiscardDraft,
    startNewSystem: executeNewCalculation,
  };

  useEffect(() => {
    if (!navControlsRef) return;
    navControlsRef.current = {
      back: () => navActionsRef.current.back(),
      forward: () => navActionsRef.current.forward(),
      newCalculation: () => navActionsRef.current.newCalculation(),
      discardDraft: () => navActionsRef.current.discardDraft(),
      startNewSystem: () => navActionsRef.current.startNewSystem(),
    };
    return () => {
      if (navControlsRef) {
        navControlsRef.current = null;
      }
    };
  }, [navControlsRef]);

  const handleImportPlanFromFile = (file: File) => {
    setError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        const planToLoad = Array.isArray(importedData) ? importedData[0] : importedData;
        
        if (planToLoad && planToLoad.plan && planToLoad.cropType) {
           // If we are at the 'problem' step, we already have a selected crop, so we check for mismatch
           if (step === 'problem' && selectedCrop && planToLoad.cropType !== selectedCrop) {
               setError(t('importCropMismatch', { 
                   fileCrop: t(planToLoad.cropType), 
                   selectedCrop: t(selectedCrop) 
               }));
               return;
           }

           const nextArea = planToLoad.area ? planToLoad.area.toString() : '';
           const nextSowing = planToLoad.sowingDate || '';
           const nextField = planToLoad.fieldName || '';
           const nextHybrid = planToLoad.hybridName || '';
           const nextHarvestOverride = planToLoad.harvestDateOverride || '';

           const applyImportedPlan = () => {
             setSelectedCrop(planToLoad.cropType);
             setSelectedPlotType(planToLoad.plotType);
             setSelectedProblem(ProblemType.Integrated);
             setIntegratedPlanFresh(planToLoad.plan);
             setComparedPlanFresh(null);
             setGrowingPeriod(planToLoad.period || estimatePeriodFromPlan(planToLoad.plan));
             setIsPreCare(!!planToLoad.isPreCare);
             setIsAdamaOnly(!!planToLoad.isAdamaOnly);
             setIsUaLawOnly(!!planToLoad.isUaLawOnly);
             setIsEuLawOnly(!!planToLoad.isEuLawOnly);
             setAreaState(nextArea);
             setSowingDateState(nextSowing);
             setFieldNameState(nextField);
             setHybridNameState(nextHybrid);
             setHarvestDateOverrideState(nextHarvestOverride);
             setLoadedPlanId(null);
             setLoadedPlanIsLocked(false);
             setSavedBaselineSnapshot(
               buildSystemSnapshot(planToLoad.plan, {
                 area: nextArea,
                 sowingDate: nextSowing,
                 fieldName: nextField,
                 hybridName: nextHybrid,
                 harvestDateOverride: nextHarvestOverride,
               })
             );
             setEnteredViaDirectSection(false);
             setPlanningLevel('base');
             setForwardStack([]);
             setStep('results');
           };

           runWithUnsavedGuard(applyImportedPlan);
        } else {
            setError(t('importError'));
        }
      } catch (err) {
        setError(t('importError'));
      }
    };
    reader.readAsText(file);
  };

  const renderStep = () => {
    switch (step) {
      case 'plot':
        return (
          <div className="animate-fade-in flex flex-col items-center">
            <PlotTypeSelector onSelectPlotType={handleSelectPlotType} />
          </div>
        );
      case 'systemsAnalytics':
        return (
          <SystemsAnalyticsView
            savedPlans={savedPlans}
            operationalPlans={operationalPlans}
            productPrices={productPrices}
            stockEntries={productStock}
            firebaseUser={firebaseUser}
            isDbLoading={isDbLoading}
            onLoadPlan={onLoadPlan}
            onOpenPriceDb={(highlightProducts) =>
              handleOpenPriceDbView(highlightProducts || [], 'systemsAnalytics')
            }
            onOpenStockDb={(highlightProducts) =>
              handleOpenStockDbView(highlightProducts || [], 'systemsAnalytics')
            }
            onCreateNewPlan={() => {
              setEnteredViaDirectSection(false);
              setStep('plot');
            }}
          />
        );
      case 'savedSystems':
        return (
          <SavedSystemsPage
            savedPlans={savedPlans}
            fields={fields}
            fieldSeasons={fieldSeasons}
            productPrices={productPrices}
            productStock={productStock}
            onDeletePlan={onDeletePlan}
            onTogglePlanLock={onTogglePlanLock}
            onLinkPlanToFieldSeason={onLinkBasePlanToFieldSeason}
            onPromoteBasePlanToFieldPassport={onPromoteBasePlanToFieldPassport}
            onOpenFieldsPage={onOpenFieldsPage}
            onLoadPlan={onLoadPlan}
            onImportProfile={onImportMultiplePlans}
            onOpenAnalytics={() => {
              setForwardStack([]);
              setStep('systemsAnalytics');
            }}
            onCreateNewPlan={() => {
              setEnteredViaDirectSection(false);
              setStep('plot');
            }}
          />
        );
      case 'weeklySchedules':
        return (
          <WeeklySchedulesView
            savedPlans={savedPlans}
            firebaseUser={firebaseUser}
            isDbLoading={isDbLoading}
            dbError={dbError}
            onSignInGoogle={onSignInGoogle}
            onLoadPlan={onLoadPlan}
            onDeletePlan={onDeletePlan}
            onTogglePlanLock={onTogglePlanLock}
            onCreateNewPlan={() => {
              setEnteredViaDirectSection(false);
              setStep('plot');
            }}
            onOpenOperationalLevel={() => handleSwitchPlanningLevel('operational')}
          />
        );
      case 'compatibilityDb':
        return (
          <CompatibilityDatabaseView
            compatibilityDb={compatibilityDb}
            customProducts={customProducts}
            firebaseUser={firebaseUser}
            isLoading={isCompatLoading}
            dbError={compatError}
            onSignInGoogle={onSignInGoogle}
            onSaveRule={onSaveCompatibilityRule}
            onSeedFormulationMatrix={onSeedFormulationMatrix}
            onSeedActiveIngredientRules={onSeedActiveIngredientRules}
            onImportActiveIngredientCsv={onImportActiveIngredientCsv}
            onDeleteRule={onDeleteCompatibilityRule}
            onSaveProductFormulation={onSaveProductFormulation}
            onDeleteProductFormulation={onDeleteProductFormulation}
            onSaveProductRotationLimit={onSaveProductRotationLimit}
            onDeleteProductRotationLimit={onDeleteProductRotationLimit}
          />
        );
      case 'templates':
        return (
          <TemplatesView
            templates={savedTemplates}
            firebaseUser={firebaseUser}
            currentUserId={firebaseUser?.uid || null}
            isLoading={isTemplatesLoading}
            dbError={templatesError}
            initialCropFilter={templateCropFilter}
            onSignInGoogle={onSignInGoogle}
            onApplyTemplate={handleApplyTemplate}
            onUpdateTemplate={onUpdateTemplate}
            onDeleteTemplate={onDeleteTemplate}
            onCreateNewPlan={() => {
              setEnteredViaDirectSection(false);
              setStep('plot');
            }}
            compatibilityDb={compatibilityDb}
          />
        );
      case 'priceDb':
        return (
          <PriceDatabaseView
            productPrices={productPrices}
            customProducts={customProducts}
            firebaseUser={firebaseUser}
            isLoading={isPricesLoading}
            dbError={pricesError}
            onSignInGoogle={onSignInGoogle}
            onSaveProductPrice={onSaveProductPrice}
            onSaveProductPricesBatch={onSaveProductPricesBatch}
            onDeleteProductPrice={onDeleteProductPrice}
            highlightProducts={priceDbHighlightProducts}
            onBackToPlan={
              priceDbReturnStep === 'results' && integratedPlan
                ? () => setStep('results')
                : priceDbReturnStep === 'systemsAnalytics'
                ? () => setStep('systemsAnalytics')
                : undefined
            }
          />
        );
      case 'stockDb':
        return (
          <StockDatabaseView
            productStock={productStock}
            customProducts={customProducts}
            savedPlans={savedPlans}
            firebaseUser={firebaseUser}
            isLoading={isStockLoading}
            dbError={stockError}
            onSignInGoogle={onSignInGoogle}
            onSaveProductStock={onSaveProductStock}
            onDeleteProductStock={onDeleteProductStock}
            highlightProducts={stockDbHighlightProducts}
            onBackToAnalytics={
              stockDbReturnStep === 'results' && integratedPlan
                ? () => setStep('results')
                : stockDbReturnStep === 'systemsAnalytics'
                ? () => setStep('systemsAnalytics')
                : undefined
            }
          />
        );
      case 'productDb':
        return (
          <ProductDatabaseView
            customProducts={customProducts}
            compatibilityDb={compatibilityDb}
            productPrices={productPrices}
            productStock={productStock}
            firebaseUser={firebaseUser}
            isLoading={isCustomProductsLoading}
            dbError={customProductsError}
            onSignInGoogle={onSignInGoogle}
            onSaveCustomProduct={onSaveCustomProduct}
            onSaveCustomProductsBatch={onSaveCustomProductsBatch}
            onDeleteCustomProduct={onDeleteCustomProduct}
            onSaveProductFormulation={onSaveProductFormulation}
            onDeleteProductFormulation={onDeleteProductFormulation}
            onSaveProductRotationLimit={onSaveProductRotationLimit}
            onOpenEuRegistryDb={(initialQuery) =>
              handleOpenEuRegistryDbView(initialQuery || '', 'productDb')
            }
          />
        );
      case 'pestsDb':
      case 'diseasesDb':
      case 'weedsDb':
      case 'threatsDb': {
        const threatMode =
          step === 'pestsDb'
            ? 'pests'
            : step === 'diseasesDb'
            ? 'diseases'
            : step === 'weedsDb'
            ? 'weeds'
            : 'all';
        return (
          <ThreatDatabaseView
            mode={threatMode}
            onSwitchMode={(nextMode) =>
              setStep(
                nextMode === 'pests'
                  ? 'pestsDb'
                  : nextMode === 'diseases'
                  ? 'diseasesDb'
                  : nextMode === 'weeds'
                  ? 'weedsDb'
                  : 'threatsDb'
              )
            }
            customProducts={customProducts}
            isAdmin={isAdmin}
            cloudUserUid={cloudUserUid}
            onQuotaExceeded={onQuotaExceeded}
            onOpenProductDb={() => setStep('productDb')}
          />
        );
      }
      case 'stateRegistryDb':
        return (
          <StateRegistryDatabaseView
            customProducts={customProducts}
            onSaveCustomProduct={onSaveCustomProduct}
            initialSearchQuery={stateRegistrySearchQuery}
            initialCropFilter={stateRegistryCropFilter}
            onBackToPlan={
              stateRegistryReturnStep === 'results' && integratedPlan
                ? () => setStep('results')
                : undefined
            }
          />
        );
      case 'euRegistryDb':
        return (
          <EuPesticidesDatabaseView
            initialSearchQuery={euRegistrySearchQuery}
            onBackToPlan={
              euRegistryReturnStep === 'results' && integratedPlan
                ? () => setStep('results')
                : euRegistryReturnStep === 'productDb'
                  ? () => setStep('productDb')
                  : undefined
            }
          />
        );
      case 'crop': {
        const activeDraftField = selectedFieldId
          ? fields.find((f) => f.id === selectedFieldId) || null
          : null;
        return (
          <div className="space-y-4">
            {activeDraftField && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                <div>
                  <span className="font-semibold text-emerald-700">
                    {language === 'uk' ? 'Створення системи для поля:' : 'Creating system for field:'}
                  </span>{' '}
                  <span className="font-bold text-slate-900">{activeDraftField.fieldName}</span>{' '}
                  <span className="text-slate-600">({activeDraftField.areaHa} {language === 'uk' ? 'га' : 'ha'})</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFieldId('');
                    setSelectedSeasonId('');
                    setFieldNameState('');
                    setAreaState('');
                  }}
                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white hover:bg-emerald-100/70 font-semibold text-emerald-800"
                >
                  {language === 'uk' ? 'Скинути вибір поля' : 'Clear field'}
                </button>
              </div>
            )}
            <CropSelector
              selectedCrop={selectedCrop}
              onSelectCrop={handleSelectCrop}
              onShowAllProducts={handleShowAllProducts}
              onImportFromFile={handleImportPlanFromFile}
              onOpenTemplates={() => handleOpenTemplatesView('ALL')}
              templatesCount={savedTemplates.length}
            />
          </div>
        );
      }
      case 'problem': {
        const activeDraftField = selectedFieldId
          ? fields.find((f) => f.id === selectedFieldId) || null
          : null;
        const activeDraftSeason = selectedSeasonId
          ? fieldSeasons.find((s) => s.seasonId === selectedSeasonId) || null
          : null;
        return selectedCrop && (
          <div className="space-y-4">
            {activeDraftField && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                <div>
                  <span className="font-semibold text-emerald-700">
                    {language === 'uk' ? 'Паспорт поля:' : 'Field passport:'}
                  </span>{' '}
                  <span className="font-bold text-slate-900">{activeDraftField.fieldName}</span>{' '}
                  <span className="text-slate-600">
                    ({activeDraftField.areaHa} {language === 'uk' ? 'га' : 'ha'}
                    {activeDraftSeason ? ` · ${activeDraftSeason.year}` : ''}
                    {activeDraftSeason?.hybridName ? ` · ${activeDraftSeason.hybridName}` : ''})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFieldId('');
                    setSelectedSeasonId('');
                  }}
                  className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white hover:bg-emerald-100/70 font-semibold text-emerald-800"
                >
                  {language === 'uk' ? 'Відв’язати поле' : 'Unlink field'}
                </button>
              </div>
            )}
            <ProblemSelector
              selectedCrop={selectedCrop}
              onSelectProblem={handleSelectProblem}
              onShowCropProducts={handleShowCropProducts}
              onImportFromFile={handleImportPlanFromFile}
              onOpenTemplates={() => handleOpenTemplatesView(selectedCrop)}
              cropTemplatesCount={savedTemplates.filter(tpl => tpl.cropType === selectedCrop).length}
              customCropData={effectiveCropData}
            />
          </div>
        );
      }
      case 'results':
        if (isLoading) {
          return (
            <IntegratedPlanLoader
              cropType={selectedCrop}
              period={growingPeriod}
              isPreCare={isPreCare}
              isAdamaOnly={isAdamaOnly}
              isUaLawOnly={isUaLawOnly}
              isEuLawOnly={isEuLawOnly}
            />
          );
        }
        if (error) {
          return <p className="text-center text-red-500 p-4 text-lg">{error}</p>;
        }
        if (selectedCrop && selectedProblem && selectedPlotType) {
          return (
            <ResultsDisplay 
              cropType={selectedCrop} 
              problemType={selectedProblem}
              plotType={selectedPlotType}
              integratedSystemPlan={integratedPlan}
              onSavePlan={onSavePlan}
              editingPlanId={loadedPlanId}
              editingPlanIsLocked={loadedPlanIsLocked}
              onUpdatePlan={onUpdatePlan}
              allSavedPlans={savedPlans}
              onSaveTemplate={onSaveTemplate}
              savedTemplatesCount={savedTemplates.length}
              onOpenTemplates={() => handleOpenTemplatesView(selectedCrop)}
              activeTemplateName={activeTemplateName}
              onShowConsolidated={onShowConsolidated}
              onOpenWeeklySchedules={() => {
                handleSwitchPlanningLevel('operational');
              }}
              compatibilityDb={compatibilityDb}
              onOpenCompatibilityDb={() => {
                setSecondaryReturnStep('results');
                setForwardStack([]);
                setStep('compatibilityDb');
              }}
              productPrices={productPrices}
              onOpenPriceDb={(planProducts) =>
                handleOpenPriceDbView(planProducts || [], 'results')
              }
              freeStockMap={freeStockMapForCurrentPlan}
              onOpenStockDb={(planProducts) =>
                handleOpenStockDbView(planProducts || [], 'results')
              }
              onOpenStateRegistryDb={(initialQuery, cropFilter) =>
                handleOpenStateRegistryDbView(initialQuery || '', cropFilter || 'ALL', 'results')
              }
              onOpenEuRegistryDb={(initialQuery) =>
                handleOpenEuRegistryDbView(initialQuery || '', 'results')
              }
              customCropData={effectiveCropData}
              analogAutoSavedNotice={analogAutoSavedNotice}
              onOpenProductDb={() => {
                setSecondaryReturnStep('results');
                setForwardStack([]);
                setStep('productDb');
              }}
              onOpenAnalogModal={handleOpenAnalogModal}
              onOpenStateRegistryReplaceModal={handleOpenStateRegistryReplaceModal}
              onOpenReplacementModal={handleOpenReplacementModal}
              onDeleteProduct={handleDeleteProduct}
              onAddTreatment={handleAddTreatment}
              onDeleteTreatment={handleDeleteTreatment}
              onUpdateProductRate={handleUpdateProductRate}
              onUpdateTreatmentInterval={handleUpdateTreatmentInterval}
              onUpdateAllTreatmentIntervals={handleUpdateAllTreatmentIntervals}
              growingPeriod={growingPeriod}
              isPreCare={isPreCare}
              isAdamaOnly={isAdamaOnly}
              isUaLawOnly={isUaLawOnly}
              isEuLawOnly={isEuLawOnly}
              initialArea={area}
              initialSowingDate={sowingDate}
              initialFieldName={fieldName}
              initialHybridName={hybridName}
              initialHarvestDateOverride={harvestDateOverride}
              initialFieldId={selectedFieldId}
              initialSeasonId={selectedSeasonId}
              fields={fields}
              fieldSeasons={fieldSeasons}
              onAreaChange={setAreaState}
              onSowingDateChange={setSowingDateState}
              onFieldNameChange={setFieldNameState}
              onHybridNameChange={setHybridNameState}
              onHarvestDateOverrideChange={setHarvestDateOverrideState}
              onFieldIdChange={setSelectedFieldId}
              onSeasonIdChange={setSelectedSeasonId}
              onOpenFieldsPage={onOpenFieldsPage}
              onPlanSaved={handlePlanSaved}
              hasUnsavedChanges={hasUnsavedIntegratedChanges}
              comparedSystemPlan={comparedPlan}
              onStartComparison={handleStartComparison}
              onResetComparisonClone={handleResetComparisonClone}
              onPromoteCloneToBase={handlePromoteCloneToBase}
              onExitComparison={handleExitComparison}
              canUndo={canUndoPlan}
              canRedo={canRedoPlan}
              undoCount={undoStepsCount}
              redoCount={redoStepsCount}
              onUndo={handleUndoPlan}
              onRedo={handleRedoPlan}
              onNewCalculation={handleNewCalculation}
            />
          );
        }
        return null;
      default:
        return null;
    }
  };

  useEffect(() => {
    if (farmSwitchRevision === lastFarmSwitchRevisionRef.current) return;
    lastFarmSwitchRevisionRef.current = farmSwitchRevision;

    if (generationTimerRef.current !== null) {
      window.clearTimeout(generationTimerRef.current);
      generationTimerRef.current = null;
    }
    setIsLoading(false);
    setError(null);
    setIntegratedPlanFresh(null);
    setComparedPlanFresh(null);
    setLoadedPlanId(null);
    setLoadedPlanIsLocked(false);
    setActiveTemplateName(null);
    setSavedBaselineSnapshot('');
    setForwardStack([]);
    setSelectedCrop(null);
    setSelectedProblem(null);
    setSelectedPlotType(null);
    setAreaState('');
    setSowingDateState('');
    setFieldNameState('');
    setHybridNameState('');
    setHarvestDateOverrideState('');
    setSelectedFieldId('');
    setSelectedSeasonId('');
    setAnalogContext(null);
    setStateRegistryReplaceContext(null);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
    setIsIntegratedModalOpen(false);
    setStep((prev) =>
      prev === 'crop' || prev === 'problem' || prev === 'results' ? 'plot' : prev
    );
  }, [farmSwitchRevision]);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-5">
      {activeFarmProfile && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs text-emerald-950">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
            <span className="font-medium text-emerald-700">{t('farmContextBannerLabel')}:</span>
            <span className="font-bold text-slate-900 truncate">{activeFarmProfile.farmName}</span>
            {(activeFarmProfile.region || typeof activeFarmProfile.totalAreaHa === 'number') && (
              <span className="text-slate-600">
                (
                {[
                  activeFarmProfile.region,
                  typeof activeFarmProfile.totalAreaHa === 'number'
                    ? `${activeFarmProfile.totalAreaHa} га`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                )
              </span>
            )}
          </div>
          {onOpenFarmManager && (
            <button
              type="button"
              onClick={onOpenFarmManager}
              className="px-2.5 py-1 rounded-lg border border-emerald-200 bg-white hover:bg-emerald-100/70 font-semibold text-emerald-800 transition-colors shrink-0"
            >
              {t('farmContextChangeBtn')}
            </button>
          )}
        </div>
      )}
      {error && step !== 'results' && (
        <div
          role="alert"
          className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 rounded-md whitespace-nowrap shrink-0"
          >
            {t('close')}
          </button>
        </div>
      )}
      {planningLevel === 'operational' ? (
        <OperationalLevelView
          savedPlans={savedPlans}
          operationalPlans={operationalPlans}
          fields={fields}
          fieldSeasons={fieldSeasons}
          isOperationalLoading={isOperationalLoading}
          operationalError={operationalError}
          firebaseUser={firebaseUser}
          compatibilityDb={compatibilityDb}
          effectiveCropData={effectiveCropData}
          unifiedCatalogProducts={unifiedCatalogProducts}
          productStock={productStock}
          productPrices={productPrices}
          procurementRequests={procurementRequests}
          isProcurementLoading={isProcurementLoading}
          procurementError={procurementError}
          onSignInGoogle={onSignInGoogle}
          onCreateOperationalPlan={onCreateOperationalPlan}
          onUpdateOperationalPlan={onUpdateOperationalPlan}
          onDeleteOperationalPlan={onDeleteOperationalPlan}
          onLinkOperationalPlanToFieldSeason={onLinkOperationalPlanToFieldSeason}
          onPromoteOpPlanToFieldPassport={onPromoteOpPlanToFieldPassport}
          onOpenFieldsPage={onOpenFieldsPage}
          onSaveBasePlan={onSavePlan}
          onSaveProductStock={onSaveProductStock}
          onSaveProductStockBatch={onSaveProductStockBatch}
          onCreateProcurementRequest={onCreateProcurementRequest}
          onUpdateProcurementRequestStatus={onUpdateProcurementRequestStatus}
          onDeleteProcurementRequest={onDeleteProcurementRequest}
          onOpenBasePlan={(basePlan) => {
            setPlanningLevel('base');
            onLoadPlan(basePlan);
          }}
          onSwitchToBaseLevel={() => handleSwitchPlanningLevel('base')}
          activeFarmId={activeFarmProfile?.id}
          forecastAdjustments={forecastAdjustments}
          onSaveForecastAdjustment={onSaveForecastAdjustment}
        />
      ) : (
        renderStep()
      )}
      <IntegratedSystemModal
        isOpen={isIntegratedModalOpen}
        onClose={() => setIsIntegratedModalOpen(false)}
        onSubmit={handleGenerateIntegratedPlan}
        cropType={selectedCrop}
        plotType={selectedPlotType}
        initialArea={area}
        freeStockItems={modalFreeStockItems}
      />
      {replacementContext && editablePlan && (
        <ProductReplacementModal
          isOpen={isReplacementModalOpen}
          onClose={() => setIsReplacementModalOpen(false)}
          onSave={handleUpdatePlan}
          allAvailableProducts={availableProducts}
          allCatalogProducts={allCatalogProductsForModal}
          productCropsMap={productCropsMapForModal}
          selectedCrop={selectedCrop}
          currentProductsInMix={(editablePlan[replacementContext.treatmentIndex]?.products || []).filter(
            (_, idx) => idx !== replacementContext.productIndexToReplace
          )}
          adjacentProducts={[
            ...(editablePlan[replacementContext.treatmentIndex - 1]?.products || []),
            ...(editablePlan[replacementContext.treatmentIndex + 1]?.products || []),
          ]}
          compatibilityDb={compatibilityDb}
          isAdding={replacementContext.productIndexToReplace === null}
          isPreCare={isPreCare}
          isSeedlingTreatment={isSeedlingTreatment}
          isFertigationTreatment={isFertigationTreatment}
          planProductUsageCounts={planProductUsageCountsForModal}
          customCropData={effectiveCropData}
          freeStockMap={freeStockMapForCurrentPlan}
          plotType={selectedPlotType || 'field'}
          customProducts={customProducts}
          onSaveCustomProduct={onSaveCustomProduct}
          onOpenStateRegistryReplacement={
            replacementContext.productIndexToReplace !== null &&
            editablePlan[replacementContext.treatmentIndex]?.products?.[
              replacementContext.productIndexToReplace
            ]
              ? () => {
                  const tIdx = replacementContext.treatmentIndex;
                  const pIdx = replacementContext.productIndexToReplace!;
                  const targetProd = editablePlan[tIdx]?.products?.[pIdx];
                  if (!targetProd) return;
                  setIsReplacementModalOpen(false);
                  setReplacementContext(null);
                  handleOpenStateRegistryReplaceModal(tIdx, pIdx, targetProd);
                }
              : undefined
          }
        />
      )}
      {analogContext && editablePlan && selectedCrop && (
        <AnalogFinderModal
          isOpen={!!analogContext}
          onClose={() => setAnalogContext(null)}
          targetProduct={analogContext.product}
          cropType={selectedCrop}
          allAvailableProducts={availableProducts}
          effectiveCropData={effectiveCropData}
          customProducts={customProducts}
          catalogProductNames={catalogProductNames}
          readOnly={analogContext.readOnly}
          isPreCare={isPreCare}
          canAddToMix={
            (editablePlan[analogContext.treatmentIndex]?.products?.length || 0) < 4
          }
          onReplaceProduct={(newProduct, analog) =>
            void handleApplyAnalogProduct(newProduct, analog, 'replace')
          }
          onAddProductToMix={(newProduct, analog) =>
            void handleApplyAnalogProduct(newProduct, analog, 'add')
          }
          onSaveCustomProduct={onSaveCustomProduct}
        />
      )}
      {stateRegistryReplaceContext && editablePlan && selectedCrop && (
        <StateRegistryReplacementModal
          isOpen={!!stateRegistryReplaceContext}
          onClose={() => setStateRegistryReplaceContext(null)}
          targetProduct={stateRegistryReplaceContext.product}
          targetCheckResult={stateRegistryReplaceContext.checkResult || null}
          cropType={selectedCrop}
          plotType={selectedPlotType || 'field'}
          currentProductsInMix={(
            editablePlan[stateRegistryReplaceContext.treatmentIndex]?.products || []
          ).filter((_, idx) => idx !== stateRegistryReplaceContext.productIndex)}
          adjacentProducts={[
            ...(editablePlan[stateRegistryReplaceContext.treatmentIndex - 1]?.products || []),
            ...(editablePlan[stateRegistryReplaceContext.treatmentIndex + 1]?.products || []),
          ]}
          cropCatalogProducts={availableProducts}
          allCatalogProducts={allCatalogProductsForModal}
          compatibilityDb={compatibilityDb}
          planProductUsageCounts={planProductUsageCountsForModal}
          freeStockMap={freeStockMapForCurrentPlan}
          customProducts={customProducts}
          isPreCare={isPreCare}
          onReplaceProduct={(newProduct) => handleApplyRegistryReplacementProduct(newProduct)}
          onSaveCustomProduct={onSaveCustomProduct}
        />
      )}
      <ProductListModal 
        isOpen={isProductListModalOpen}
        onClose={() => setIsProductListModalOpen(false)}
        title={productListModalTitle}
        data={productListModalData}
        compatibilityDb={compatibilityDb}
      />
      <UnsavedChangesModal
        isOpen={isUnsavedModalOpen}
        cropLabel={selectedCrop ? t(selectedCrop) : ''}
        fieldName={fieldName}
        areaValue={area}
        areaUnit={selectedPlotType === 'home' ? 'соток' : 'га'}
        isUpdatingExisting={Boolean(loadedPlanId)}
        isSaving={isSavingBeforeLeave}
        error={unsavedSaveError}
        onAreaChange={(val) => {
          setAreaState(val);
          if (unsavedSaveError) setUnsavedSaveError(null);
        }}
        onSaveAndLeave={handleSaveBeforeLeave}
        onDiscardAndLeave={handleDiscardAndLeave}
        onCancel={handleCancelUnsavedModal}
      />
    </div>
  );
};

export default CollectiveAgronomistPage;
