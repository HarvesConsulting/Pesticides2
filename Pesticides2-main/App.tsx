
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Header from './components/Header';
import AdminActivityModal from './components/AdminActivityModal';
import { recordCropActivity } from './services/cropActivityService';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import AuthGateScreen from './components/AuthGateScreen';
import AboutProgramPage from './components/AboutProgramPage';
import CommunityChatPage from './components/CommunityChatPage';
import CropsReferencePage from './components/CropsReferencePage';
import FieldPassportsPage from './components/FieldPassportsPage';
import CollectiveAgronomistPage, {
  ActiveBuilderDraftInfo,
  BuilderNavControls,
  UnsavedChangesGuard,
} from './components/CollectiveAgronomistPage';
import Footer from './components/Footer';
import TopProductsTicker from './components/TopProductsTicker';
import AboutModal from './components/AboutModal';
import AskModal from './components/AskModal';
import SupportModal from './components/SupportModal';
import UserProfileModal from './components/UserProfileModal';
import FarmProfileModal from './components/FarmProfileModal';
import FirstVisitHintModal from './components/FirstVisitHintModal';
import OnboardingGuideOverlay, {
  OnboardingBuilderStage,
  OnboardingGuideMode,
} from './components/OnboardingGuideOverlay';
import {
  AppSection,
  CompatibilityRule,
  CustomProductEntry,
  FarmProfile,
  FieldCultivationType,
  FieldPassport,
  FieldSeason,
  ForecastAdjustmentRecord,
  OperationalPlan,
  PlanningLevel,
  ProcurementRequest,
  ProcurementRequestStatus,
  ProductFormulationMapping,
  ProductPriceEntry,
  ProductRotationLimitMapping,
  ProductStockEntry,
  ProtectionTemplate,
  SaveFarmProfileInput,
  SaveFieldPassportInput,
  SaveFieldSeasonInput,
  SaveForecastAdjustmentInput,
  SavedPlan,
  TankMixCompatibilityDatabase,
  UpdateUserProfileInput,
  UserProfile,
} from './types';
import { useTranslation } from './contexts/LanguageContext';
import {
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  auth,
  createGoogleAuthProvider,
  createGoogleIdTokenCredential,
  ensureBrowserAuthPersistence,
  FIREBASE_OAUTH_CLIENT_ID,
  FIRESTORE_DATABASE_CONSOLE_URL,
  formatFirestoreUiError,
  isFirestoreQuotaError,
} from './firebase';
import {
  createProtectionPlan,
  deleteProtectionPlan,
  linkProtectionPlanToFieldSeason,
  subscribeProtectionPlans,
  updateProtectionPlan,
  updateProtectionPlanLock,
} from './services/planDbService';
import {
  saveForecastAdjustmentRecord,
  subscribeForecastAdjustments,
} from './services/forecastAdjustmentDbService';
import {
  createProtectionTemplate,
  CreateProtectionTemplateInput,
  deleteProtectionTemplate,
  fetchProtectionTemplates,
  updateProtectionTemplateMetadata,
} from './services/templateDbService';
import {
  deleteCompatibilityRule,
  deleteProductFormulation,
  deleteProductRotationLimit,
  fetchCompatibilityRules,
  fetchProductFormulations,
  fetchProductRotationLimits,
  importActiveIngredientRulesBatch,
  saveCompatibilityRule,
  SaveCompatibilityRuleInput,
  saveProductFormulation,
  saveProductRotationLimit,
  seedActiveIngredientRules,
  seedFormulationMatrixRules,
} from './services/compatibilityDbService';
import {
  DEFAULT_MAX_APPLICATIONS_PER_ROTATION,
  getActiveIngredientPairKey,
  getEffectiveCompatibilityRules,
  getFormulationPairKey,
  MAX_ALLOWED_APPLICATIONS_LIMIT,
} from './services/compatibilityService';
import { getUnifiedCatalogProducts } from './services/productCatalogService';
import {
  DEFAULT_ACTIVE_INGREDIENT_ENTRIES,
  isBuiltInCompatibilityRuleId,
  ParsedCompatibilityCsvRule,
} from './data/activeIngredientRules';
import { DEFAULT_FORMULATION_MATRIX_ENTRIES } from './data/formulationMatrix';
import {
  deleteProductPrice,
  fetchProductPrices,
  saveProductPrice,
  saveProductPricesBatch,
  SaveProductPriceInput,
} from './services/priceDbService';
import {
  deleteProductStock,
  fetchProductStock,
  sanitizeProductStockInput,
  saveProductStock,
  saveProductStockBatch,
  SaveProductStockInput,
} from './services/stockDbService';
import {
  deleteCustomProduct,
  fetchCustomProducts,
  sanitizeCustomProductInput,
  saveCustomProduct,
  saveCustomProductsBatch,
  SaveCustomProductInput,
} from './services/productDbService';
import {
  createOperationalPlan,
  deleteOperationalPlan,
  getBasePlanSyncSignature,
  isOperationalBaseOutOfSync,
  linkOperationalPlanToFieldSeason,
  subscribeOperationalPlans,
  syncOperationalPlanWithBase,
  updateOperationalPlan,
} from './services/operationalPlanDbService';
import {
  createProcurementRequest,
  CreateProcurementRequestInput,
  deleteProcurementRequest,
  subscribeProcurementRequests,
  updateProcurementRequestStatus,
} from './services/procurementDbService';
import {
  AdminUniqueUsersStats,
  ensureUserProfile,
  fetchAdminUniqueUsersStats,
  isAdminFirebaseUser,
  updateUserProfile,
} from './services/userProfileDbService';
import {
  clearExplicitLogoutInSession,
  detectInAppBrowser,
  markExplicitLogoutInSession,
  wasExplicitLogoutInSession,
} from './utils/inAppBrowser';
import {
  DEMO_LOCAL_PROFILE_ID,
  createDemoUserProfile,
  ensureDemoWorkspaceSeeded,
  resetDemoWorkspaceStorage,
} from './data/demoWorkspaceSeed';
import {
  BrowserSavedAccount,
  buildBindableLocalProfileAccounts,
  detectBrowserFederatedAccount,
  hasLocalProfileBeenBoundToUid,
  markLocalProfileBoundToUid,
  readRememberedGoogleAccounts,
  removeRememberedGoogleAccount,
  resolveBrowserProfileSeed,
  storeBrowserFederatedAccount,
  upsertRememberedGoogleAccount,
} from './utils/browserAccountProfiles';
import {
  buildLocalProfileExportBundle,
  clearLocalWorkspaceData,
  countLocalWorkspaceRecords,
  createLocalProfile,
  deleteLocalProfile,
  getActiveLocalProfileId,
  getLocalProfiles,
  loadLocalWorkspaceData,
  migrateLocalWorkspaceToCloud,
  parseLocalProfileImportBundle,
  saveLocalWorkspaceData,
  setActiveLocalProfileId,
  updateLocalProfile,
} from './services/localProfileService';
import {
  createFarmProfile,
  createLocalFarmProfile,
  deleteFarmProfile,
  deleteLocalFarmProfile,
  doesRecordBelongToFarm,
  ensureDefaultFarmProfile,
  getLocalFarmProfiles,
  getStoredActiveFarmId,
  setStoredActiveFarmId,
  subscribeFarmProfiles,
  updateFarmProfile,
  updateLocalFarmProfile,
} from './services/farmProfileDbService';
import {
  convertHaToPlanArea,
  convertPlanAreaToHa,
  createFieldPassport,
  createFieldSeason,
  createLocalFieldPassport,
  createLocalFieldSeason,
  deleteFieldPassport,
  deleteFieldSeason,
  deleteLocalFieldPassport,
  deleteLocalFieldSeason,
  deriveSeasonYearFromDate,
  detectDefaultTimezone,
  getLocalFieldPassports,
  getLocalFieldSeasons,
  getStoredActiveFieldId,
  setStoredActiveFieldId,
  subscribeFieldPassports,
  subscribeFieldSeasons,
  updateFieldPassport,
  updateFieldSeason,
  updateLocalFieldPassport,
  updateLocalFieldSeason,
} from './services/fieldPassportDbService';
import { TOTAL_STATE_REGISTRY_COUNT } from './services/stateRegistryService';
import { TOTAL_EU_SUBSTANCES_COUNT } from './services/euPesticidesService';
import { DEFAULT_DISEASES_COUNT, DEFAULT_PESTS_COUNT } from './data/cropsReferenceData';
import { DEFAULT_COMPILED_WEEDS_COUNT } from './data/programThreatsDatabase';

type Page = 'landing' | 'builder' | 'crops' | 'fields' | 'about' | 'chat';

interface Message {
  role: 'user' | 'model';
  text: string;
}

const FIRST_VISIT_HINT_DISMISSED_KEY = 'agro_first_visit_hint_dismissed_v1';
const CHAT_VISITED_STORAGE_KEY = 'agro_chat_visited_v1';
const ONBOARDING_GUIDE_DONE_KEYS: Record<OnboardingGuideMode, string> = {
  creation: 'agro_onboarding_guide_done_v1',
  schedules: 'agro_onboarding_schedules_done_v1',
  templates: 'agro_onboarding_templates_done_v1',
};

const App: React.FC = () => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [rememberedGoogleAccounts, setRememberedGoogleAccounts] = useState<BrowserSavedAccount[]>(
    () => readRememberedGoogleAccounts()
  );
  const rememberedGoogleAccount = rememberedGoogleAccounts[0] || null;
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const userProfileRef = useRef<UserProfile | null>(null);
  const pendingBindLocalProfileIdRef = useRef<string | undefined>(undefined);
  const [localProfiles, setLocalProfiles] = useState<UserProfile[]>(() => getLocalProfiles());
  const [activeLocalProfileId, setActiveLocalProfileIdState] = useState<string>(() =>
    getActiveLocalProfileId()
  );
  const [localMigrationRevision, setLocalMigrationRevision] = useState(0);
  const bindableLocalAccounts = useMemo(
    () => buildBindableLocalProfileAccounts(localProfiles),
    [localProfiles, localMigrationRevision]
  );
  const [isFirstVisitHintDismissed, setIsFirstVisitHintDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(FIRST_VISIT_HINT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [hasVisitedChat, setHasVisitedChat] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CHAT_VISITED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [onboardingDone, setOnboardingDone] = useState<Record<OnboardingGuideMode, boolean>>(() => {
    const readDone = (key: string): boolean => {
      try {
        return localStorage.getItem(key) === '1';
      } catch {
        return true;
      }
    };
    return {
      creation: readDone(ONBOARDING_GUIDE_DONE_KEYS.creation),
      schedules: readDone(ONBOARDING_GUIDE_DONE_KEYS.schedules),
      templates: readDone(ONBOARDING_GUIDE_DONE_KEYS.templates),
    };
  });
  const [manualActiveGuide, setManualActiveGuide] = useState<OnboardingGuideMode | null>(null);
  const [builderOnboardingStage, setBuilderOnboardingStage] =
    useState<OnboardingBuilderStage>('plot');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isFarmModalOpen, setIsFarmModalOpen] = useState(false);
  const [isDbLoading, setIsDbLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [showAuthGate, setShowAuthGate] = useState<boolean>(() => {
    if (wasExplicitLogoutInSession()) return true;
    try {
      return new URLSearchParams(window.location.search).get('auto_auth') === '1';
    } catch {
      return false;
    }
  });
  const [demoResetTick, setDemoResetTick] = useState(0);
  const [demoResetNotice, setDemoResetNotice] = useState(false);

  const cloudUserUid = firebaseUser && firebaseUser.emailVerified ? firebaseUser.uid : null;
  const isCloudAuthenticated = Boolean(cloudUserUid);
  const isUnverifiedCloudAccount = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const isDemoMode =
    isAuthReady && !isCloudAuthenticated && !isUnverifiedCloudAccount && !showAuthGate;
  const effectiveLocalProfileId = isCloudAuthenticated
    ? activeLocalProfileId
    : DEMO_LOCAL_PROFILE_ID;
  const isFirstVisitHintOpen = false;
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(false);
  const [isQuotaBannerDismissed, setIsQuotaBannerDismissed] = useState(false);
  const [localStorageQuotaWarning, setLocalStorageQuotaWarning] = useState<string | null>(null);

  const handleDismissFirstVisitHint = useCallback(() => {
    setIsFirstVisitHintDismissed(true);
    try {
      localStorage.setItem(FIRST_VISIT_HINT_DISMISSED_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const markOnboardingGuideDone = useCallback((mode: OnboardingGuideMode) => {
    setManualActiveGuide((prev) => (prev === mode ? null : prev));
    setOnboardingDone((prev) => (prev[mode] ? prev : { ...prev, [mode]: true }));
    try {
      localStorage.setItem(ONBOARDING_GUIDE_DONE_KEYS[mode], '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isAskModalOpen, setIsAskModalOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [allSavedPlans, setAllSavedPlans] = useState<SavedPlan[]>([]);
  const [sharedCloudTemplates, setSharedCloudTemplates] = useState<ProtectionTemplate[]>([]);
  const [localTemplates, setLocalTemplates] = useState<ProtectionTemplate[]>([]);
  const [isTemplatesLoading, setIsTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [loadPlanRequest, setLoadPlanRequest] = useState<SavedPlan | null>(null);
  const [compatibilityRules, setCompatibilityRules] = useState<CompatibilityRule[]>([]);
  const [productFormulations, setProductFormulations] = useState<ProductFormulationMapping[]>([]);
  const [productRotationLimits, setProductRotationLimits] = useState<ProductRotationLimitMapping[]>([]);
  const [allProductPrices, setAllProductPrices] = useState<ProductPriceEntry[]>([]);
  const [isPricesLoading, setIsPricesLoading] = useState(false);
  const [pricesError, setPricesError] = useState<string | null>(null);
  const [allProductStock, setAllProductStock] = useState<ProductStockEntry[]>([]);
  const [isStockLoading, setIsStockLoading] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [customProducts, setCustomProducts] = useState<CustomProductEntry[]>([]);
  const [isCustomProductsLoading, setIsCustomProductsLoading] = useState(false);
  const [customProductsError, setCustomProductsError] = useState<string | null>(null);
  const [allOperationalPlans, setAllOperationalPlans] = useState<OperationalPlan[]>([]);
  const [isOperationalLoading, setIsOperationalLoading] = useState(false);
  const [operationalError, setOperationalError] = useState<string | null>(null);
  const [allProcurementRequests, setAllProcurementRequests] = useState<ProcurementRequest[]>([]);
  const [isProcurementLoading, setIsProcurementLoading] = useState(false);
  const [procurementError, setProcurementError] = useState<string | null>(null);
  const [cloudFarmProfiles, setCloudFarmProfiles] = useState<FarmProfile[]>([]);
  const [localFarmProfiles, setLocalFarmProfiles] = useState<FarmProfile[]>(() =>
    getLocalFarmProfiles(getActiveLocalProfileId())
  );
  const [activeFarmId, setActiveFarmId] = useState<string | null>(() =>
    getStoredActiveFarmId(getActiveLocalProfileId())
  );
  const [allFields, setAllFields] = useState<FieldPassport[]>([]);
  const [allFieldSeasons, setAllFieldSeasons] = useState<FieldSeason[]>([]);
  const [isFieldsLoading, setIsFieldsLoading] = useState(false);
  const [fieldsError, setFieldsError] = useState<string | null>(null);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [allForecastAdjustments, setAllForecastAdjustments] = useState<ForecastAdjustmentRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem('agro_forecast_adjustments_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {
        // ignore storage errors
      }
      return [];
    }
  );
  const [initialFieldDraftRequest, setInitialFieldDraftRequest] = useState<{
    field: FieldPassport;
    season?: FieldSeason;
  } | null>(null);
  const [farmSwitchRevision, setFarmSwitchRevision] = useState(0);
  const [hasLoadedBasePlans, setHasLoadedBasePlans] = useState(false);
  const [hasLoadedOperationalPlans, setHasLoadedOperationalPlans] = useState(false);
  const [isCompatLoading, setIsCompatLoading] = useState(false);
  const [compatError, setCompatError] = useState<string | null>(null);
  const [requestedBuilderSection, setRequestedBuilderSection] = useState<
    'builder' | 'compatibilityDb' | 'weeklySchedules' | 'templates' | 'priceDb' | 'stockDb' | 'productDb' | 'pestsDb' | 'diseasesDb' | 'weedsDb' | 'threatsDb' | 'stateRegistryDb' | 'euRegistryDb' | 'systemsAnalytics' | 'savedSystems' | null
  >(null);
  const [requestedPlanningLevel, setRequestedPlanningLevel] = useState<PlanningLevel | null>(null);
  const [builderActiveSection, setBuilderActiveSection] = useState<AppSection>('builder');
  const [navHistoryState, setNavHistoryState] = useState<{ canGoBack: boolean; canGoForward: boolean }>({
    canGoBack: false,
    canGoForward: false,
  });
  const [landingForwardSection, setLandingForwardSection] = useState<AppSection | null>(null);
  const [pageBeforeAbout, setPageBeforeAbout] = useState<'landing' | 'builder'>('landing');
  const [isAdminActivityOpen, setIsAdminActivityOpen] = useState(false);
  const [adminUsersStats, setAdminUsersStats] = useState<AdminUniqueUsersStats | null>(null);
  const [isLoadingAdminStats, setIsLoadingAdminStats] = useState(false);
  const [adminStatsError, setAdminStatsError] = useState<string | null>(null);
  const hasLoadedAdminStatsRef = useRef(false);
  const [hasMountedBuilder, setHasMountedBuilder] = useState(false);
  const [activeBuilderDraft, setActiveBuilderDraft] = useState<ActiveBuilderDraftInfo | null>(null);
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);
  const [isStartNewPromptOpen, setIsStartNewPromptOpen] = useState(false);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('agro_theme_mode') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const isDark = themeMode === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('agro_theme_mode', themeMode);
    } catch {
      // ignore storage errors
    }
  }, [themeMode]);

  const handleToggleThemeMode = useCallback(() => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    if (currentPage === 'builder' && !hasMountedBuilder) {
      setHasMountedBuilder(true);
    }
  }, [currentPage, hasMountedBuilder]);

  useEffect(() => {
    setConfirmDiscardDraft(false);
    if (!activeBuilderDraft) {
      setIsStartNewPromptOpen(false);
    }
  }, [currentPage, activeBuilderDraft]);

  useEffect(() => {
    if (!isStartNewPromptOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsStartNewPromptOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isStartNewPromptOpen]);

  useEffect(() => {
    if (currentPage === 'chat' && !hasVisitedChat) {
      setHasVisitedChat(true);
      try {
        localStorage.setItem(CHAT_VISITED_STORAGE_KEY, '1');
      } catch {
        // ignore storage errors
      }
    }
  }, [currentPage, hasVisitedChat]);
  const [cloudDataRefreshTick, setCloudDataRefreshTick] = useState(0);
  const hasFetchedTemplatesRef = useRef(false);
  const loadedBuilderDbUidRef = useRef<string | null>(null);
  const ensuredProfileUidRef = useRef<string | null>(null);
  const ensuredDefaultFarmUidRef = useRef<string | null>(null);
  const hydratedLocalProfileIdRef = useRef<string | null>(null);
  const cleanedOrphanOpIdsRef = useRef<Set<string>>(new Set());
  const inFlightOpDeletesRef = useRef<Set<string>>(new Set());
  const syncedBaseOpSignaturesRef = useRef<Set<string>>(new Set());
  const unsavedGuardRef = useRef<UnsavedChangesGuard | null>(null);
  const builderNavControlsRef = useRef<BuilderNavControls | null>(null);

  const { language, t } = useTranslation();

  const activeLocalProfile = useMemo(
    () => localProfiles.find((p) => p.uid === activeLocalProfileId) || localProfiles[0] || null,
    [localProfiles, activeLocalProfileId]
  );

  const demoUserProfile = useMemo(() => createDemoUserProfile(language), [language]);

  const activeUserProfile = isCloudAuthenticated ? userProfile : demoUserProfile;

  const farmStorageScopeKey =
    isCloudAuthenticated && cloudUserUid ? cloudUserUid : effectiveLocalProfileId;

  useEffect(() => {
    setActiveFarmId(getStoredActiveFarmId(farmStorageScopeKey));
  }, [farmStorageScopeKey]);

  const farmProfiles = useMemo<FarmProfile[]>(() => {
    if (isCloudAuthenticated) {
      if (cloudFarmProfiles.length > 0) {
        return cloudFarmProfiles;
      }
      return [
        {
          id: `farm_default_${cloudUserUid}`,
          farmName: userProfile?.farmName?.trim() || 'Основне господарство',
          region: userProfile?.region,
          defaultPlotType: userProfile?.defaultPlotType === 'home' ? 'home' : 'field',
          defaultAreaUnit: userProfile?.defaultAreaUnit === 'соток' ? 'соток' : 'га',
          isDefault: true,
        },
      ];
    }
    return localFarmProfiles;
  }, [isCloudAuthenticated, cloudFarmProfiles, cloudUserUid, userProfile, localFarmProfiles]);

  const activeFarmProfile = useMemo<FarmProfile | null>(() => {
    if (activeFarmId) {
      const matched = farmProfiles.find((f) => f.id === activeFarmId);
      if (matched) return matched;
    }
    return farmProfiles.find((f) => f.isDefault) || farmProfiles[0] || null;
  }, [farmProfiles, activeFarmId]);

  const activeFarmScopeId = activeFarmProfile?.id;

  const activeFieldStorageScopeKey = `${farmStorageScopeKey}:${activeFarmScopeId || 'default'}`;

  useEffect(() => {
    setActiveFieldId(getStoredActiveFieldId(activeFieldStorageScopeKey));
  }, [activeFieldStorageScopeKey]);

  const activeFarmFields = useMemo(
    () =>
      activeFarmProfile
        ? allFields.filter((f) => f.farmId === activeFarmProfile.id)
        : allFields,
    [allFields, activeFarmProfile]
  );

  const activeForecastAdjustments = useMemo(
    () =>
      activeFarmProfile
        ? allForecastAdjustments.filter(
            (r) => !r.farmId || r.farmId === activeFarmProfile.id
          )
        : allForecastAdjustments,
    [allForecastAdjustments, activeFarmProfile]
  );

  const handleSaveForecastAdjustment = useCallback(
    async (input: SaveForecastAdjustmentInput): Promise<ForecastAdjustmentRecord> => {
      if (isCloudAuthenticated && cloudUserUid) {
        return saveForecastAdjustmentRecord(cloudUserUid, input);
      }
      const nowMs = Date.now();
      const localRecord: ForecastAdjustmentRecord = {
        ...input,
        id: `fadj_local_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
        ownerId: effectiveLocalProfileId || 'local',
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };
      const storageKey =
        effectiveLocalProfileId === DEMO_LOCAL_PROFILE_ID
          ? 'agro_forecast_adjustments_demo_v1'
          : 'agro_forecast_adjustments_v1';
      setAllForecastAdjustments((prev) => {
        const next = [localRecord, ...prev].slice(0, 100);
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
      return localRecord;
    },
    [isCloudAuthenticated, cloudUserUid, effectiveLocalProfileId]
  );

  const activeFarmFieldSeasons = useMemo(() => {
    const allowedFieldIds = new Set(activeFarmFields.map((f) => f.id));
    return allFieldSeasons.filter((s) => allowedFieldIds.has(s.fieldId));
  }, [allFieldSeasons, activeFarmFields]);

  const savedPlans = useMemo(
    () => allSavedPlans.filter((plan) => doesRecordBelongToFarm(plan.farmId, activeFarmProfile)),
    [allSavedPlans, activeFarmProfile]
  );

  const operationalPlans = useMemo(
    () => allOperationalPlans.filter((op) => doesRecordBelongToFarm(op.farmId, activeFarmProfile)),
    [allOperationalPlans, activeFarmProfile]
  );

  const procurementRequests = useMemo(
    () =>
      allProcurementRequests.filter((req) =>
        doesRecordBelongToFarm(req.farmId, activeFarmProfile)
      ),
    [allProcurementRequests, activeFarmProfile]
  );

  const productStock = useMemo(
    () =>
      allProductStock.filter((stock) =>
        doesRecordBelongToFarm(stock.farmId, activeFarmProfile)
      ),
    [allProductStock, activeFarmProfile]
  );

  const productPrices = useMemo(
    () =>
      allProductPrices.filter((price) =>
        doesRecordBelongToFarm(price.farmId, activeFarmProfile)
      ),
    [allProductPrices, activeFarmProfile]
  );

  const savedTemplates = useMemo(() => {
    const map = new Map<string, ProtectionTemplate>();
    if (!isCloudAuthenticated) {
      localTemplates.forEach((tpl) => {
        if (tpl?.id) map.set(tpl.id, tpl);
      });
    }
    sharedCloudTemplates.forEach((tpl) => {
      if (tpl?.id) map.set(tpl.id, tpl);
    });
    return Array.from(map.values()).sort(
      (a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0)
    );
  }, [isCloudAuthenticated, localTemplates, sharedCloudTemplates]);

  const localMigrationCount = useMemo(() => {
    void localMigrationRevision;
    void isProfileModalOpen;
    return countLocalWorkspaceRecords(loadLocalWorkspaceData(activeLocalProfileId));
  }, [activeLocalProfileId, localMigrationRevision, isProfileModalOpen, isCloudAuthenticated]);

  const runWithUnsavedGuard = useCallback((action: () => void) => {
    if (unsavedGuardRef.current?.isDirty()) {
      unsavedGuardRef.current.requestLeave(action);
      return;
    }
    action();
  }, []);

  // Smartphone horizontal (landscape) viewing state
  const [isLandscapeMode, setIsLandscapeMode] = useState(false);
  const [viewportDims, setViewportDims] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1024,
    height: typeof window !== 'undefined' ? window.innerHeight : 768,
  }));

  useEffect(() => {
    const updateDims = () => {
      setViewportDims({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    window.addEventListener('resize', updateDims);
    window.addEventListener('orientationchange', updateDims);
    return () => {
      window.removeEventListener('resize', updateDims);
      window.removeEventListener('orientationchange', updateDims);
    };
  }, []);

  const isPortraitViewport = viewportDims.height > viewportDims.width;
  const isVirtualLandscape = isLandscapeMode && isPortraitViewport && viewportDims.width < 1024;

  useEffect(() => {
    if (isVirtualLandscape) {
      document.documentElement.classList.add('overflow-hidden');
    } else {
      document.documentElement.classList.remove('overflow-hidden');
    }
    return () => {
      document.documentElement.classList.remove('overflow-hidden');
    };
  }, [isVirtualLandscape]);

  const handleToggleLandscapeMode = useCallback(async () => {
    const next = !isLandscapeMode;
    setIsLandscapeMode(next);

    try {
      const orientationApi = screen?.orientation as
        | (ScreenOrientation & {
            lock?: (orientation: string) => Promise<void>;
            unlock?: () => void;
          })
        | undefined;
      if (next) {
        if (
          typeof document !== 'undefined' &&
          !document.fullscreenElement &&
          typeof document.documentElement.requestFullscreen === 'function'
        ) {
          await document.documentElement.requestFullscreen().catch(() => {});
        }
        if (orientationApi && typeof orientationApi.lock === 'function') {
          await orientationApi.lock('landscape').catch(() => {});
        }
      } else {
        if (orientationApi && typeof orientationApi.unlock === 'function') {
          try {
            orientationApi.unlock();
          } catch {
            // ignore
          }
        }
        if (
          typeof document !== 'undefined' &&
          document.fullscreenElement &&
          typeof document.exitFullscreen === 'function'
        ) {
          await document.exitFullscreen().catch(() => {});
        }
      }
    } catch {
      // Fallback to CSS virtual landscape stage automatically when portrait < 1024px
    }
  }, [isLandscapeMode]);

  // AI Chat State (proxied via server-side /api/ai/chat)
  const [conversation, setConversation] = useState<Message[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = language;
    setConversation([{ role: 'model', text: t('aiWelcome') }]);
    setAiError(null);
  }, [language, t]);

  useEffect(() => {
    userProfileRef.current = userProfile;
  }, [userProfile]);

  const syncRememberedBrowserAccount = useCallback(
    (user: User, profile?: UserProfile | null) => {
      const email = user.email?.trim() || '';
      if (!email) return;
      const displayName = profile?.displayName?.trim() || user.displayName?.trim() || undefined;
      const photoURL = profile?.photoURL?.trim() || user.photoURL?.trim() || undefined;
      const updatedList = upsertRememberedGoogleAccount({
        email,
        displayName,
        photoURL,
        farmName: profile?.farmName,
        roleTitle: profile?.roleTitle,
        region: profile?.region,
        phone: profile?.phone,
        defaultAreaUnit: profile?.defaultAreaUnit,
        defaultPlotType: profile?.defaultPlotType,
      });
      setRememberedGoogleAccounts(updatedList);
      void storeBrowserFederatedAccount({
        email,
        displayName,
        photoURL,
      });
    },
    []
  );

  useEffect(() => {
    localStorage.removeItem('is_auth');
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        clearExplicitLogoutInSession();
        setShowAuthGate(false);
        syncRememberedBrowserAccount(user, userProfileRef.current);
      }
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, [syncRememberedBrowserAccount]);

  // Silently detect a Google account saved in the browser's Credential Manager on first visit
  useEffect(() => {
    if (!isAuthReady || firebaseUser) return;
    let cancelled = false;
    void detectBrowserFederatedAccount().then((detected) => {
      if (cancelled || !detected?.email) return;
      const updated = upsertRememberedGoogleAccount({
        email: detected.email,
        displayName: detected.displayName,
        photoURL: detected.photoURL,
      });
      setRememberedGoogleAccounts(updated);
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthReady, firebaseUser]);

  const isAdminUser = useMemo(() => isAdminFirebaseUser(firebaseUser), [firebaseUser]);

  const loadAdminUsersStats = useCallback(async () => {
    if (!isAdminUser) return;
    setIsLoadingAdminStats(true);
    setAdminStatsError(null);
    try {
      const stats = await fetchAdminUniqueUsersStats();
      setAdminUsersStats(stats);
      hasLoadedAdminStatsRef.current = true;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        setFirestoreQuotaExceeded(true);
      }
      setAdminStatsError(
        formatFirestoreUiError(
          error,
          language === 'uk'
            ? 'Не вдалося завантажити лічильник користувачів.'
            : 'Failed to load user counter.'
        )
      );
    } finally {
      setIsLoadingAdminStats(false);
    }
  }, [isAdminUser, language]);

  useEffect(() => {
    if (!isAuthReady || !isAdminUser) {
      hasLoadedAdminStatsRef.current = false;
      setIsAdminActivityOpen(false);
      setAdminUsersStats(null);
      setAdminStatsError(null);
      return;
    }
    if (currentPage === 'landing' && !hasLoadedAdminStatsRef.current) {
      void loadAdminUsersStats();
    }
  }, [isAuthReady, isAdminUser, currentPage, loadAdminUsersStats]);

  // Hydrate workspace from isolated Demo profile (or local profile) whenever not signed in with Google
  useEffect(() => {
    if (!isAuthReady || isCloudAuthenticated) {
      hydratedLocalProfileIdRef.current = null;
      return;
    }
    const hydrationKey = `${effectiveLocalProfileId}:${demoResetTick}`;
    if (hydratedLocalProfileIdRef.current === hydrationKey) {
      return;
    }
    if (effectiveLocalProfileId === DEMO_LOCAL_PROFILE_ID) {
      ensureDemoWorkspaceSeeded();
    }
    const localData = loadLocalWorkspaceData(effectiveLocalProfileId);
    hydratedLocalProfileIdRef.current = hydrationKey;
    setLocalFarmProfiles(
      getLocalFarmProfiles(effectiveLocalProfileId, {
        farmName: activeUserProfile?.farmName,
        region: activeUserProfile?.region,
        defaultPlotType: activeUserProfile?.defaultPlotType,
        defaultAreaUnit: activeUserProfile?.defaultAreaUnit,
      })
    );
    setActiveFarmId(getStoredActiveFarmId(effectiveLocalProfileId));
    setAllSavedPlans(localData.savedPlans);
    setLocalTemplates(
      localData.savedTemplates.map((tpl) => ({
        ...tpl,
        isLocal: true,
      }))
    );
    setCompatibilityRules(localData.compatibilityRules);
    setProductFormulations(localData.productFormulations);
    setProductRotationLimits(localData.productRotationLimits);
    setAllProductPrices(localData.productPrices);
    setAllProductStock(localData.productStock);
    setCustomProducts(localData.customProducts);
    setAllOperationalPlans(localData.operationalPlans);
    setAllProcurementRequests(localData.procurementRequests);
    setAllFields(getLocalFieldPassports(effectiveLocalProfileId));
    setAllFieldSeasons(getLocalFieldSeasons(effectiveLocalProfileId));
    try {
      const fadjKey =
        effectiveLocalProfileId === DEMO_LOCAL_PROFILE_ID
          ? 'agro_forecast_adjustments_demo_v1'
          : 'agro_forecast_adjustments_v1';
      const rawFadj = localStorage.getItem(fadjKey);
      const parsedFadj = rawFadj ? JSON.parse(rawFadj) : [];
      setAllForecastAdjustments(Array.isArray(parsedFadj) ? parsedFadj : []);
    } catch {
      setAllForecastAdjustments([]);
    }
    setIsFieldsLoading(false);
    setFieldsError(null);
    setIsDbLoading(false);
    setDbError(null);
    setIsCompatLoading(false);
    setCompatError(null);
    setIsPricesLoading(false);
    setPricesError(null);
    setIsStockLoading(false);
    setStockError(null);
    setIsCustomProductsLoading(false);
    setCustomProductsError(null);
    setIsOperationalLoading(false);
    setOperationalError(null);
    setIsProcurementLoading(false);
    setProcurementError(null);
    setHasLoadedBasePlans(true);
    setHasLoadedOperationalPlans(true);
  }, [isAuthReady, isCloudAuthenticated, effectiveLocalProfileId, demoResetTick, activeUserProfile]);

  // Persist workspace mutations to isolated Demo / local profile when not signed in with Google
  useEffect(() => {
    if (!isAuthReady || isCloudAuthenticated) {
      setLocalStorageQuotaWarning(null);
      return;
    }
    const hydrationKey = `${effectiveLocalProfileId}:${demoResetTick}`;
    if (hydratedLocalProfileIdRef.current !== hydrationKey) return;
    const result = saveLocalWorkspaceData(effectiveLocalProfileId, {
      savedPlans: allSavedPlans,
      savedTemplates: localTemplates,
      compatibilityRules,
      productFormulations,
      productRotationLimits,
      productPrices: allProductPrices,
      productStock: allProductStock,
      customProducts,
      operationalPlans: allOperationalPlans,
      procurementRequests: allProcurementRequests,
    });
    if (!result.ok) {
      setLocalStorageQuotaWarning(
        result.quotaExceeded
          ? 'Перевищено ліміт локального сховища браузера (localStorage). Останні зміни можуть не зберегтися — експортуйте резервну копію профілю або увійдіть через Google для хмарного збереження.'
          : 'Не вдалося зберегти локальні дані у сховище браузера. Перевірте налаштування браузера або увійдіть через Google.'
      );
    } else {
      setLocalStorageQuotaWarning(null);
    }
  }, [
    isAuthReady,
    isCloudAuthenticated,
    effectiveLocalProfileId,
    demoResetTick,
    allSavedPlans,
    localTemplates,
    compatibilityRules,
    productFormulations,
    productRotationLimits,
    allProductPrices,
    allProductStock,
    customProducts,
    allOperationalPlans,
    allProcurementRequests,
  ]);

  const handleCloudReadError = useCallback(
    (
      err: unknown,
      setter: React.Dispatch<React.SetStateAction<string | null>>,
      fallbackMessage: string
    ) => {
      if (isFirestoreQuotaError(err)) {
        setFirestoreQuotaExceeded(true);
      }
      setter(formatFirestoreUiError(err, fallbackMessage));
    },
    []
  );

  // Fetch shared templates once when entering builder (requires verified auth; avoids eager reads on landing page)
  useEffect(() => {
    if (!isAuthReady || !isCloudAuthenticated) {
      hasFetchedTemplatesRef.current = false;
      setSharedCloudTemplates([]);
      return;
    }
    if (currentPage !== 'builder' || hasFetchedTemplatesRef.current || firestoreQuotaExceeded) {
      return;
    }
    hasFetchedTemplatesRef.current = true;
    let cancelled = false;
    setIsTemplatesLoading(true);
    setTemplatesError(null);
    void fetchProtectionTemplates()
      .then((templates) => {
        if (cancelled) return;
        setSharedCloudTemplates(templates);
        setIsTemplatesLoading(false);
        setTemplatesError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setIsTemplatesLoading(false);
        handleCloudReadError(
          err,
          setTemplatesError,
          'Помилка завантаження спільних шаблонів із бази даних.'
        );
      });
    return () => {
      cancelled = true;
    };
  }, [
    isAuthReady,
    isCloudAuthenticated,
    currentPage,
    firestoreQuotaExceeded,
    cloudDataRefreshTick,
    handleCloudReadError,
  ]);

  // Core active cloud subscriptions (only when authenticated with verified email, keyed by primitive UID)
  useEffect(() => {
    if (!isAuthReady) return;
    if (!cloudUserUid) {
      setUserProfile(null);
      setCloudFarmProfiles([]);
      setIsFieldsLoading(false);
      setFieldsError(null);
      ensuredProfileUidRef.current = null;
      ensuredDefaultFarmUidRef.current = null;
      loadedBuilderDbUidRef.current = null;
      cleanedOrphanOpIdsRef.current.clear();
      inFlightOpDeletesRef.current.clear();
      syncedBaseOpSignaturesRef.current.clear();
      return;
    }
    if (firestoreQuotaExceeded) {
      return;
    }

    hydratedLocalProfileIdRef.current = null;

    setIsDbLoading(true);
    setDbError(null);
    setHasLoadedBasePlans(false);
    setIsOperationalLoading(true);
    setOperationalError(null);
    setIsProcurementLoading(true);
    setProcurementError(null);
    setIsFieldsLoading(true);
    setFieldsError(null);
    setHasLoadedOperationalPlans(false);
    cleanedOrphanOpIdsRef.current.clear();
    inFlightOpDeletesRef.current.clear();
    syncedBaseOpSignaturesRef.current.clear();

    const currentUser = auth.currentUser;
    const browserSeedForSession = resolveBrowserProfileSeed({
      email: currentUser?.email,
      preferredLocalProfileId: pendingBindLocalProfileIdRef.current,
      localProfiles,
    });

    if (currentUser && currentUser.uid === cloudUserUid && ensuredProfileUidRef.current !== cloudUserUid) {
      ensuredProfileUidRef.current = cloudUserUid;
      void ensureUserProfile(currentUser, browserSeedForSession)
        .then((profile) => {
          userProfileRef.current = profile;
          setUserProfile((prev) => prev || profile);
          syncRememberedBrowserAccount(currentUser, profile);
        })
        .catch((err) => {
          if (isFirestoreQuotaError(err)) {
            setFirestoreQuotaExceeded(true);
          } else {
            console.error('Failed to initialize user profile:', err);
          }
        });
    }

    const unsubscribeFarms = subscribeFarmProfiles(
      cloudUserUid,
      (farms) => {
        setCloudFarmProfiles(farms);
        if (farms.length === 0 && ensuredDefaultFarmUidRef.current !== cloudUserUid) {
          ensuredDefaultFarmUidRef.current = cloudUserUid;
          const resolvedProfile = userProfileRef.current || browserSeedForSession;
          void ensureDefaultFarmProfile(cloudUserUid, {
            farmName: resolvedProfile?.farmName,
            region: resolvedProfile?.region,
            defaultPlotType: resolvedProfile?.defaultPlotType,
            defaultAreaUnit: resolvedProfile?.defaultAreaUnit,
          }).catch((err) => {
            if (isFirestoreQuotaError(err)) {
              setFirestoreQuotaExceeded(true);
            } else {
              console.error('Failed to initialize default farm profile:', err);
            }
          });
        }
      },
      (err) => {
        if (isFirestoreQuotaError(err)) {
          setFirestoreQuotaExceeded(true);
        } else {
          console.error('Failed to load farm profiles:', err);
        }
      }
    );

    const unsubscribeFields = subscribeFieldPassports(
      cloudUserUid,
      (fieldsList) => {
        setAllFields(fieldsList);
        setIsFieldsLoading(false);
        setFieldsError(null);
      },
      (err) => {
        setIsFieldsLoading(false);
        handleCloudReadError(
          err,
          setFieldsError,
          'Помилка завантаження паспортів полів із бази даних.'
        );
      }
    );

    const unsubscribeFieldSeasons = subscribeFieldSeasons(
      cloudUserUid,
      (seasonsList) => {
        setAllFieldSeasons(seasonsList);
      },
      (err) => {
        handleCloudReadError(
          err,
          setFieldsError,
          'Помилка завантаження сезонів вирощування із бази даних.'
        );
      }
    );

    const unsubscribePlans = subscribeProtectionPlans(
      cloudUserUid,
      (plans) => {
        setAllSavedPlans(plans);
        setIsDbLoading(false);
        setDbError(null);
        setHasLoadedBasePlans(true);
      },
      (err) => {
        setIsDbLoading(false);
        handleCloudReadError(
          err,
          setDbError,
          'Помилка завантаження систем захисту з бази даних.'
        );
      }
    );

    const unsubscribeOperationalPlans = subscribeOperationalPlans(
      cloudUserUid,
      (plans) => {
        setAllOperationalPlans(plans);
        setIsOperationalLoading(false);
        setOperationalError(null);
        setHasLoadedOperationalPlans(true);
      },
      (err) => {
        setIsOperationalLoading(false);
        handleCloudReadError(
          err,
          setOperationalError,
          'Помилка завантаження оперативних систем захисту з бази даних.'
        );
      }
    );

    const unsubscribeProcurementRequests = subscribeProcurementRequests(
      cloudUserUid,
      (reqs) => {
        setAllProcurementRequests(reqs);
        setIsProcurementLoading(false);
        setProcurementError(null);
      },
      (err) => {
        setIsProcurementLoading(false);
        handleCloudReadError(
          err,
          setProcurementError,
          'Помилка завантаження заявок на закупку із бази даних.'
        );
      }
    );

    const unsubscribeForecastAdjustments = subscribeForecastAdjustments(
      cloudUserUid,
      (records) => {
        setAllForecastAdjustments(records);
      },
      (err) => {
        console.warn('Failed to load forecast adjustments:', err);
      }
    );

    return () => {
      unsubscribeFarms();
      unsubscribeFields();
      unsubscribeFieldSeasons();
      unsubscribePlans();
      unsubscribeOperationalPlans();
      unsubscribeProcurementRequests();
      unsubscribeForecastAdjustments();
    };
  }, [isAuthReady, cloudUserUid, firestoreQuotaExceeded, handleCloudReadError]);

  // Lazy one-time bounded getDocs load for reference databases when entering Builder
  useEffect(() => {
    if (
      !isAuthReady ||
      !cloudUserUid ||
      currentPage !== 'builder' ||
      firestoreQuotaExceeded ||
      loadedBuilderDbUidRef.current === cloudUserUid
    ) {
      return;
    }

    loadedBuilderDbUidRef.current = cloudUserUid;
    let cancelled = false;

    setIsCompatLoading(true);
    setCompatError(null);
    setIsPricesLoading(true);
    setPricesError(null);
    setIsStockLoading(true);
    setStockError(null);
    setIsCustomProductsLoading(true);
    setCustomProductsError(null);

    void Promise.allSettled([
      fetchCompatibilityRules(cloudUserUid),
      fetchProductFormulations(cloudUserUid),
      fetchProductRotationLimits(cloudUserUid),
      fetchProductPrices(cloudUserUid),
      fetchProductStock(cloudUserUid),
      fetchCustomProducts(cloudUserUid),
    ]).then((results) => {
      if (cancelled) return;

      const [rulesRes, formulationsRes, limitsRes, pricesRes, stockRes, customRes] = results;

      if (rulesRes.status === 'fulfilled') {
        setCompatibilityRules(rulesRes.value);
      } else {
        handleCloudReadError(
          rulesRes.reason,
          setCompatError,
          'Помилка завантаження правил сумісності з бази даних.'
        );
      }

      if (formulationsRes.status === 'fulfilled') {
        setProductFormulations(formulationsRes.value);
      } else {
        handleCloudReadError(
          formulationsRes.reason,
          setCompatError,
          'Помилка завантаження формуляцій препаратів з бази даних.'
        );
      }

      if (limitsRes.status === 'fulfilled') {
        setProductRotationLimits(limitsRes.value);
      } else {
        handleCloudReadError(
          limitsRes.reason,
          setCompatError,
          'Помилка завантаження лімітів ротації препаратів з бази даних.'
        );
      }
      setIsCompatLoading(false);

      if (pricesRes.status === 'fulfilled') {
        setAllProductPrices(pricesRes.value);
        setPricesError(null);
      } else {
        handleCloudReadError(
          pricesRes.reason,
          setPricesError,
          'Помилка завантаження бази цін із бази даних.'
        );
      }
      setIsPricesLoading(false);

      if (stockRes.status === 'fulfilled') {
        setAllProductStock(stockRes.value);
        setStockError(null);
      } else {
        handleCloudReadError(
          stockRes.reason,
          setStockError,
          'Помилка завантаження бази залишків із бази даних.'
        );
      }
      setIsStockLoading(false);

      if (customRes.status === 'fulfilled') {
        setCustomProducts(customRes.value);
        setCustomProductsError(null);
      } else {
        handleCloudReadError(
          customRes.reason,
          setCustomProductsError,
          'Помилка завантаження бази препаратів із бази даних.'
        );
      }
      setIsCustomProductsLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [
    isAuthReady,
    cloudUserUid,
    currentPage,
    firestoreQuotaExceeded,
    cloudDataRefreshTick,
    handleCloudReadError,
  ]);

  const savedPlanById = useMemo(() => {
    const map = new Map<string, SavedPlan>();
    savedPlans.forEach((plan) => map.set(plan.id, plan));
    return map;
  }, [savedPlans]);

  const allSavedPlanById = useMemo(() => {
    const map = new Map<string, SavedPlan>();
    allSavedPlans.forEach((plan) => map.set(plan.id, plan));
    return map;
  }, [allSavedPlans]);

  // Never expose operational schedules whose base protection system no longer exists
  const activeOperationalPlans = useMemo(() => {
    if (isDbLoading) return [];
    if (dbError) return operationalPlans;
    return operationalPlans.filter((op) => savedPlanById.has(op.basePlanId));
  }, [isDbLoading, dbError, operationalPlans, savedPlanById]);

  // Reconcile orphaned or out-of-sync Firestore operational plans once both snapshots have loaded
  useEffect(() => {
    if (
      !cloudUserUid ||
      firestoreQuotaExceeded ||
      !hasLoadedBasePlans ||
      !hasLoadedOperationalPlans ||
      isDbLoading ||
      isOperationalLoading ||
      dbError ||
      operationalError
    ) {
      return;
    }

    allOperationalPlans.forEach((op) => {
      const basePlan = allSavedPlanById.get(op.basePlanId);
      if (!basePlan) {
        if (
          !op.id.startsWith('local_op_') &&
          !cleanedOrphanOpIdsRef.current.has(op.id) &&
          !inFlightOpDeletesRef.current.has(op.id)
        ) {
          cleanedOrphanOpIdsRef.current.add(op.id);
          inFlightOpDeletesRef.current.add(op.id);
          void deleteOperationalPlan(op.id)
            .catch((err) => {
              if (isFirestoreQuotaError(err)) {
                setFirestoreQuotaExceeded(true);
              } else {
                console.error('Failed to clean up orphaned operational plan:', err);
              }
            })
            .finally(() => {
              inFlightOpDeletesRef.current.delete(op.id);
            });
        }
        return;
      }

      if (isOperationalBaseOutOfSync(op, basePlan)) {
        const syncKey = `${op.id}::${getBasePlanSyncSignature(basePlan)}`;
        if (syncedBaseOpSignaturesRef.current.has(syncKey)) {
          return;
        }
        syncedBaseOpSignaturesRef.current.add(syncKey);
        const syncedPayload = syncOperationalPlanWithBase(op, basePlan);
        if (!op.id.startsWith('local_op_')) {
          void updateOperationalPlan(cloudUserUid, op.id, syncedPayload).catch((err) => {
            if (isFirestoreQuotaError(err)) {
              setFirestoreQuotaExceeded(true);
            } else {
              console.error('Failed to sync operational plan with updated base plan:', err);
            }
          });
        }
      }
    });
  }, [
    cloudUserUid,
    firestoreQuotaExceeded,
    hasLoadedBasePlans,
    hasLoadedOperationalPlans,
    isDbLoading,
    isOperationalLoading,
    dbError,
    operationalError,
    allOperationalPlans,
    allSavedPlanById,
  ]);

  const completeCloudSignInBinding = useCallback(
    async (user: User, preferredLocalProfileId?: string): Promise<void> => {
      clearExplicitLogoutInSession();
      setShowAuthGate(false);
      setFirebaseUser(user);
      if (!user.emailVerified) return;

      const resolvedLocalId = preferredLocalProfileId || pendingBindLocalProfileIdRef.current;
      const browserSeed = resolveBrowserProfileSeed({
        email: user.email,
        preferredLocalProfileId: resolvedLocalId,
        localProfiles,
      });

      ensuredProfileUidRef.current = user.uid;
      let resolvedProfile: UserProfile | null = null;
      try {
        resolvedProfile = await ensureUserProfile(user, browserSeed);
        userProfileRef.current = resolvedProfile;
        setUserProfile(resolvedProfile);
      } catch (profileErr) {
        if (isFirestoreQuotaError(profileErr)) {
          setFirestoreQuotaExceeded(true);
        } else {
          console.error('Failed to ensure user profile on sign-in:', profileErr);
        }
      }

      syncRememberedBrowserAccount(user, resolvedProfile);

      // On first binding with a browser-saved local profile that has unsynced records,
      // automatically migrate them once so the user does not re-enter anything manually.
      const sourceLocalId = browserSeed?.sourceLocalProfileId;
      if (sourceLocalId && !hasLocalProfileBeenBoundToUid(user.uid, sourceLocalId)) {
        const localData = loadLocalWorkspaceData(sourceLocalId);
        const recordsCount = countLocalWorkspaceRecords(localData);
        if (recordsCount > 0) {
          try {
            const rawAuthorName =
              resolvedProfile?.displayName || user.displayName || undefined;
            const safeAuthorName =
              rawAuthorName && !rawAuthorName.includes('@')
                ? rawAuthorName.trim().slice(0, 120)
                : undefined;
            await migrateLocalWorkspaceToCloud(
              user.uid,
              localData,
              [],
              [],
              safeAuthorName,
              sourceLocalId
            );
            clearLocalWorkspaceData(sourceLocalId);
            setLocalFarmProfiles(getLocalFarmProfiles(sourceLocalId));
            setLocalTemplates([]);
            setLocalMigrationRevision((prev) => prev + 1);
            loadedBuilderDbUidRef.current = null;
            hasFetchedTemplatesRef.current = false;
            setCloudDataRefreshTick((prev) => prev + 1);
          } catch (bindErr) {
            console.warn('Could not auto-bind local browser workspace on sign-in:', bindErr);
          }
        }
        markLocalProfileBoundToUid(user.uid, sourceLocalId);
      }

      pendingBindLocalProfileIdRef.current = undefined;
    },
    [localProfiles, syncRememberedBrowserAccount]
  );

  const handleSignInWithGoogle = useCallback(
    async (options?: {
      forceAccountPicker?: boolean;
      loginHint?: string;
      silentIfBlocked?: boolean;
      bindLocalProfileId?: string;
    }): Promise<User | null> => {
      setIsGoogleSigningIn(true);
      setGoogleAuthError(null);
      pendingBindLocalProfileIdRef.current = options?.bindLocalProfileId;
      try {
        await ensureBrowserAuthPersistence();
        const provider = createGoogleAuthProvider({
          forceAccountPicker: Boolean(options?.forceAccountPicker),
          loginHint: options?.forceAccountPicker
            ? undefined
            : options?.loginHint || rememberedGoogleAccount?.email,
        });
        const result = await signInWithPopup(auth, provider);
        await completeCloudSignInBinding(result.user, options?.bindLocalProfileId);
        return result.user;
      } catch (err: unknown) {
        pendingBindLocalProfileIdRef.current = undefined;
        const authCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (
          authCode === 'auth/popup-closed-by-user' ||
          authCode === 'auth/cancelled-popup-request' ||
          (options?.silentIfBlocked && authCode === 'auth/popup-blocked')
        ) {
          setGoogleAuthError(null);
          return null;
        }
        const inApp = detectInAppBrowser();
        const message =
          authCode === 'auth/popup-blocked'
            ? inApp.isInAppBrowser
              ? `Вбудований браузер ${inApp.appNameUk} блокує вікно входу Google. Відкрийте посилання у Chrome або Safari (кнопка вище або меню «•••» → «Відкрити у браузері»).`
              : 'Браузер заблокував вікно входу Google. Дозвольте спливаючі вікна для цього сайту або відкрийте посилання у Chrome / Safari.'
            : authCode === 'auth/operation-not-supported-in-this-environment' ||
              authCode === 'auth/web-storage-unsupported'
            ? 'Цей вбудований браузер не підтримує вхід через Google. Відкрийте посилання у звичайному браузері Chrome або Safari.'
            : inApp.isInAppBrowser
            ? `Вбудований браузер ${inApp.appNameUk} не дозволяє авторизацію Google. Відкрийте сайт у Chrome або Safari — там вхід спрацює без пароля.`
            : err instanceof Error
            ? err.message
            : 'Не вдалося увійти через Google.';
        setGoogleAuthError(message);
        return null;
      } finally {
        setIsGoogleSigningIn(false);
      }
    },
    [rememberedGoogleAccount, completeCloudSignInBinding]
  );

  const handleSignInWithGoogleIdToken = useCallback(
    async (idToken: string, bindLocalProfileId?: string): Promise<User | null> => {
      if (!idToken) return null;
      setIsGoogleSigningIn(true);
      setGoogleAuthError(null);
      pendingBindLocalProfileIdRef.current = bindLocalProfileId;
      try {
        await ensureBrowserAuthPersistence();
        const credential = createGoogleIdTokenCredential(idToken);
        const result = await signInWithCredential(auth, credential);
        await completeCloudSignInBinding(result.user, bindLocalProfileId);
        return result.user;
      } catch (err: unknown) {
        pendingBindLocalProfileIdRef.current = undefined;
        const message =
          err instanceof Error
            ? err.message
            : 'Не вдалося завершити вхід через акаунт браузера.';
        setGoogleAuthError(message);
        return null;
      } finally {
        setIsGoogleSigningIn(false);
      }
    },
    [completeCloudSignInBinding]
  );

  const handleRemoveRememberedAccount = useCallback((email: string) => {
    setRememberedGoogleAccounts(removeRememberedGoogleAccount(email));
  }, []);

  const handleEnterDemoMode = useCallback(() => {
    clearExplicitLogoutInSession();
    setGoogleAuthError(null);
    setShowAuthGate(false);
  }, []);

  const handleResetDemoWorkspace = useCallback(() => {
    runWithUnsavedGuard(() => {
      resetDemoWorkspaceStorage();
      try {
        localStorage.removeItem('agro_forecast_adjustments_demo_v1');
      } catch {
        // ignore storage errors
      }
      hydratedLocalProfileIdRef.current = null;
      setAllForecastAdjustments([]);
      setLoadPlanRequest(null);
      setFarmSwitchRevision((prev) => prev + 1);
      setDemoResetTick((prev) => prev + 1);
      setDemoResetNotice(true);
      window.setTimeout(() => {
        setDemoResetNotice(false);
      }, 2600);
    });
  }, [runWithUnsavedGuard]);

  const handleRequestGoogleSignIn = useCallback(
    async (options?: {
      forceAccountPicker?: boolean;
      loginHint?: string;
      silentIfBlocked?: boolean;
      bindLocalProfileId?: string;
    }): Promise<User | null> => {
      if (!isCloudAuthenticated && detectInAppBrowser().isInAppBrowser) {
        setShowAuthGate(true);
        return null;
      }
      return handleSignInWithGoogle(options);
    },
    [isCloudAuthenticated, handleSignInWithGoogle]
  );

  const handleSaveUserProfile = useCallback(
    async (input: UpdateUserProfileInput): Promise<void> => {
      const trimmedFarmName = input.farmName?.trim().slice(0, 140) || '';
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const previousProfileFarmName = userProfile?.farmName?.trim() || '';
        await updateUserProfile(activeUser.uid, input);
        const nextProfile: UserProfile | null = userProfile
          ? {
              ...userProfile,
              displayName: input.displayName.trim().slice(0, 120),
              farmName: trimmedFarmName || undefined,
              roleTitle: input.roleTitle?.trim().slice(0, 100) || undefined,
              region: input.region?.trim().slice(0, 100) || undefined,
              phone: input.phone?.trim().slice(0, 40) || undefined,
              defaultAreaUnit: input.defaultAreaUnit,
              defaultPlotType: input.defaultPlotType,
              updatedAtMs: Date.now(),
            }
          : null;
        if (nextProfile) {
          userProfileRef.current = nextProfile;
          setUserProfile(nextProfile);
          syncRememberedBrowserAccount(activeUser, nextProfile);
        }

        // Keep default farm name in sync when user updates farm name in profile settings
        if (trimmedFarmName) {
          const defaultFarm = cloudFarmProfiles.find((f) => f.isDefault) || cloudFarmProfiles[0];
          const defaultFarmId = defaultFarm?.id || `farm_default_${activeUser.uid}`;
          const currentDefaultName = defaultFarm?.farmName?.trim() || 'Основне господарство';
          const shouldSyncDefaultFarm =
            currentDefaultName === 'Основне господарство' ||
            (previousProfileFarmName && currentDefaultName === previousProfileFarmName);

          if (shouldSyncDefaultFarm && currentDefaultName !== trimmedFarmName) {
            try {
              if (!defaultFarm) {
                await ensureDefaultFarmProfile(activeUser.uid, {
                  farmName: trimmedFarmName,
                  region: input.region?.trim() || undefined,
                  defaultPlotType: input.defaultPlotType === 'home' ? 'home' : 'field',
                  defaultAreaUnit: input.defaultAreaUnit === 'соток' ? 'соток' : 'га',
                });
              } else {
                await updateFarmProfile(defaultFarmId, {
                  farmName: trimmedFarmName,
                  region: defaultFarm.region,
                  totalAreaHa: defaultFarm.totalAreaHa,
                  defaultPlotType: defaultFarm.defaultPlotType === 'home' ? 'home' : 'field',
                  defaultAreaUnit: defaultFarm.defaultAreaUnit === 'соток' ? 'соток' : 'га',
                  notes: defaultFarm.notes,
                  isDefault: true,
                });
              }
            } catch (syncErr) {
              console.warn('Could not sync default farm name from profile:', syncErr);
            }
          }
        }
        return;
      }

      if (effectiveLocalProfileId === DEMO_LOCAL_PROFILE_ID) {
        return;
      }

      const previousLocalFarmName = activeLocalProfile?.farmName?.trim() || '';
      const updated = updateLocalProfile(activeLocalProfileId, input);
      setLocalProfiles(getLocalProfiles());
      if (updated.uid !== activeLocalProfileId) {
        setActiveLocalProfileIdState(updated.uid);
      }

      if (trimmedFarmName) {
        const localFarms = getLocalFarmProfiles(updated.uid);
        const defaultLocalFarm = localFarms.find((f) => f.isDefault) || localFarms[0];
        if (defaultLocalFarm) {
          const currentDefaultName = defaultLocalFarm.farmName.trim();
          const shouldSyncLocalDefault =
            currentDefaultName === 'Основне господарство' ||
            (previousLocalFarmName && currentDefaultName === previousLocalFarmName);
          if (shouldSyncLocalDefault && currentDefaultName !== trimmedFarmName) {
            updateLocalFarmProfile(updated.uid, defaultLocalFarm.id, {
              farmName: trimmedFarmName,
              region: defaultLocalFarm.region,
              totalAreaHa: defaultLocalFarm.totalAreaHa,
              defaultPlotType: defaultLocalFarm.defaultPlotType === 'home' ? 'home' : 'field',
              defaultAreaUnit: defaultLocalFarm.defaultAreaUnit === 'соток' ? 'соток' : 'га',
              notes: defaultLocalFarm.notes,
              isDefault: true,
            });
            setLocalFarmProfiles(getLocalFarmProfiles(updated.uid));
          }
        }
      }
    },
    [
      firebaseUser,
      activeLocalProfileId,
      effectiveLocalProfileId,
      userProfile,
      cloudFarmProfiles,
      activeLocalProfile,
      syncRememberedBrowserAccount,
    ]
  );

  const handleSelectLocalProfile = useCallback((uid: string) => {
    setActiveLocalProfileId(uid);
    hydratedLocalProfileIdRef.current = null;
    setActiveLocalProfileIdState(uid);
  }, []);

  const handleCreateLocalProfile = useCallback((displayName: string) => {
    const created = createLocalProfile({ displayName });
    setLocalProfiles(getLocalProfiles());
    hydratedLocalProfileIdRef.current = null;
    setActiveLocalProfileIdState(created.uid);
  }, []);

  const handleDeleteLocalProfile = useCallback((uid: string) => {
    const nextProfile = deleteLocalProfile(uid);
    setLocalProfiles(getLocalProfiles());
    hydratedLocalProfileIdRef.current = null;
    setActiveLocalProfileIdState(nextProfile.uid);
  }, []);

  const handleExportLocalBackup = useCallback(() => {
    const profileToExport =
      effectiveLocalProfileId === DEMO_LOCAL_PROFILE_ID
        ? demoUserProfile
        : activeLocalProfile || getLocalProfiles()[0];
    const workspace = loadLocalWorkspaceData(effectiveLocalProfileId);
    const bundle = buildLocalProfileExportBundle(profileToExport, workspace);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `harvest-pesticides-profile-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [activeLocalProfile, demoUserProfile, effectiveLocalProfileId]);

  const handleImportLocalBackup = useCallback(async (file: File) => {
    const rawJson = await file.text();
    const bundle = parseLocalProfileImportBundle(rawJson);
    const createdProfile = createLocalProfile({
      displayName: bundle.profile.displayName,
      farmName: bundle.profile.farmName,
      roleTitle: bundle.profile.roleTitle,
      region: bundle.profile.region,
      phone: bundle.profile.phone,
      defaultAreaUnit: bundle.profile.defaultAreaUnit,
      defaultPlotType: bundle.profile.defaultPlotType,
    });
    const saveResult = saveLocalWorkspaceData(createdProfile.uid, bundle.workspace);
    if (!saveResult.ok) {
      setLocalStorageQuotaWarning(
        saveResult.quotaExceeded
          ? 'Резервна копія завелика для локального сховища браузера. Увійдіть через Google для хмарного збереження.'
          : 'Не вдалося зберегти імпортований профіль у локальне сховище браузера.'
      );
    }
    setLocalProfiles(getLocalProfiles());
    hydratedLocalProfileIdRef.current = null;
    setActiveLocalProfileIdState(createdProfile.uid);
    setLocalMigrationRevision((prev) => prev + 1);
  }, []);

  const handleMigrateLocalToCloud = useCallback(async (): Promise<number> => {
    const activeUser = firebaseUser || auth.currentUser;
    if (!activeUser || !activeUser.emailVerified) {
      throw new Error('Для перенесення даних у хмару спочатку увійдіть через Google.');
    }
    const localData = loadLocalWorkspaceData(activeLocalProfileId);
    const rawAuthorName =
      userProfile?.displayName || activeUser.displayName || undefined;
    const safeAuthorName =
      rawAuthorName && !rawAuthorName.includes('@')
        ? rawAuthorName.trim().slice(0, 120)
        : undefined;
    const migrated = await migrateLocalWorkspaceToCloud(
      activeUser.uid,
      localData,
      allProductPrices,
      customProducts,
      safeAuthorName,
      activeLocalProfileId
    );
    clearLocalWorkspaceData(activeLocalProfileId);
    setLocalFarmProfiles(getLocalFarmProfiles(activeLocalProfileId));
    setLocalTemplates([]);
    setLocalMigrationRevision((prev) => prev + 1);
    loadedBuilderDbUidRef.current = null;
    hasFetchedTemplatesRef.current = false;
    setCloudDataRefreshTick((prev) => prev + 1);
    return migrated;
  }, [firebaseUser, activeLocalProfileId, allProductPrices, customProducts, userProfile]);

  const handleSelectFarmProfile = useCallback(
    (farmId: string) => {
      if (farmId === activeFarmProfile?.id) return;
      runWithUnsavedGuard(() => {
        setActiveFarmId(farmId);
        setStoredActiveFarmId(farmStorageScopeKey, farmId);
        setLoadPlanRequest(null);
        setFarmSwitchRevision((prev) => prev + 1);
      });
    },
    [activeFarmProfile?.id, farmStorageScopeKey, runWithUnsavedGuard]
  );

  const handleCreateFarmProfile = useCallback(
    async (input: SaveFarmProfileInput): Promise<FarmProfile> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        if (cloudFarmProfiles.length === 0) {
          await ensureDefaultFarmProfile(activeUser.uid, {
            farmName: userProfile?.farmName,
            region: userProfile?.region,
            defaultPlotType: userProfile?.defaultPlotType,
            defaultAreaUnit: userProfile?.defaultAreaUnit,
          });
        }
        const created = await createFarmProfile(activeUser.uid, {
          ...input,
          isDefault: false,
        });
        setActiveFarmId(created.id);
        setStoredActiveFarmId(activeUser.uid, created.id);
        setLoadPlanRequest(null);
        setFarmSwitchRevision((prev) => prev + 1);
        return created;
      }

      const created = createLocalFarmProfile(effectiveLocalProfileId, input);
      setLocalFarmProfiles(getLocalFarmProfiles(effectiveLocalProfileId));
      setActiveFarmId(created.id);
      setStoredActiveFarmId(effectiveLocalProfileId, created.id);
      setLoadPlanRequest(null);
      setFarmSwitchRevision((prev) => prev + 1);
      return created;
    },
    [firebaseUser, cloudFarmProfiles.length, userProfile, effectiveLocalProfileId]
  );

  const handleUpdateFarmProfile = useCallback(
    async (farmId: string, input: SaveFarmProfileInput): Promise<void> => {
      const trimmedName = input.farmName.trim().slice(0, 140);
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !farmId.startsWith('local_')) {
        const existing = cloudFarmProfiles.find((f) => f.id === farmId);
        const isDefaultFarm =
          Boolean(existing?.isDefault) || farmId === `farm_default_${activeUser.uid}`;

        // Ensure the Firestore default farm document exists before updating it
        if (!existing && farmId === `farm_default_${activeUser.uid}`) {
          await ensureDefaultFarmProfile(activeUser.uid, {
            farmName: trimmedName,
            region: input.region,
            defaultPlotType: input.defaultPlotType,
            defaultAreaUnit: input.defaultAreaUnit,
          });
        }

        const updatedFarm = await updateFarmProfile(farmId, {
          ...input,
          farmName: trimmedName,
          isDefault: existing ? existing.isDefault : isDefaultFarm ? true : undefined,
        });

        setCloudFarmProfiles((prev) => {
          const existsInList = prev.some((f) => f.id === farmId);
          if (existsInList) {
            return prev.map((f) => (f.id === farmId ? { ...f, ...updatedFarm } : f));
          }
          return [updatedFarm, ...prev];
        });

        if (isDefaultFarm && userProfile && userProfile.farmName !== trimmedName) {
          setUserProfile((prev) =>
            prev ? { ...prev, farmName: trimmedName, updatedAtMs: Date.now() } : prev
          );
          try {
            await updateUserProfile(activeUser.uid, {
              displayName: userProfile.displayName,
              farmName: trimmedName,
              roleTitle: userProfile.roleTitle,
              region: userProfile.region,
              phone: userProfile.phone,
              defaultAreaUnit: userProfile.defaultAreaUnit,
              defaultPlotType: userProfile.defaultPlotType,
            });
          } catch (syncErr) {
            console.warn('Could not sync userProfile.farmName after renaming default farm:', syncErr);
          }
        }
        return;
      }

      const existingLocal = localFarmProfiles.find((f) => f.id === farmId);
      const isDefaultLocal = Boolean(existingLocal?.isDefault) || farmId === 'local_farm_default';
      updateLocalFarmProfile(effectiveLocalProfileId, farmId, {
        ...input,
        farmName: trimmedName,
      });
      setLocalFarmProfiles(getLocalFarmProfiles(effectiveLocalProfileId));

      if (
        effectiveLocalProfileId !== DEMO_LOCAL_PROFILE_ID &&
        isDefaultLocal &&
        activeLocalProfile &&
        activeLocalProfile.farmName !== trimmedName
      ) {
        updateLocalProfile(activeLocalProfileId, {
          displayName: activeLocalProfile.displayName,
          farmName: trimmedName,
          roleTitle: activeLocalProfile.roleTitle,
          region: activeLocalProfile.region,
          phone: activeLocalProfile.phone,
          defaultAreaUnit: activeLocalProfile.defaultAreaUnit,
          defaultPlotType: activeLocalProfile.defaultPlotType,
        });
        setLocalProfiles(getLocalProfiles());
      }
    },
    [
      firebaseUser,
      cloudFarmProfiles,
      userProfile,
      localFarmProfiles,
      activeLocalProfileId,
      effectiveLocalProfileId,
      activeLocalProfile,
    ]
  );

  const handleRenameFarmProfile = useCallback(
    async (farm: FarmProfile, newName: string): Promise<void> => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      await handleUpdateFarmProfile(farm.id, {
        farmName: trimmed,
        region: farm.region,
        totalAreaHa: farm.totalAreaHa,
        defaultPlotType: farm.defaultPlotType === 'home' ? 'home' : 'field',
        defaultAreaUnit: farm.defaultAreaUnit === 'соток' ? 'соток' : 'га',
        notes: farm.notes,
        isDefault: farm.isDefault,
      });
    },
    [handleUpdateFarmProfile]
  );

  const handleDeleteFarmProfile = useCallback(
    async (farmId: string): Promise<void> => {
      const targetFarm = farmProfiles.find((f) => f.id === farmId);
      if (!targetFarm) return;
      if (farmProfiles.length <= 1) {
        throw new Error(t('farmDeleteLastError'));
      }

      const farmPlans = allSavedPlans.filter((p) => doesRecordBelongToFarm(p.farmId, targetFarm));
      if (farmPlans.some((p) => p.isLocked)) {
        throw new Error(t('farmDeleteLockedError', { name: targetFarm.farmName }));
      }

      const remainingFarms = farmProfiles.filter((f) => f.id !== farmId);
      const nextActiveFarm = remainingFarms.find((f) => f.isDefault) || remainingFarms[0] || null;
      const wasActive = activeFarmProfile?.id === farmId;

      const farmPlanIds = new Set(farmPlans.map((p) => p.id));
      const farmOps = allOperationalPlans.filter(
        (op) => doesRecordBelongToFarm(op.farmId, targetFarm) || farmPlanIds.has(op.basePlanId)
      );
      const farmReqs = allProcurementRequests.filter((r) =>
        doesRecordBelongToFarm(r.farmId, targetFarm)
      );
      const farmStock = allProductStock.filter((s) =>
        doesRecordBelongToFarm(s.farmId, targetFarm)
      );
      const farmPrices = allProductPrices.filter((p) =>
        doesRecordBelongToFarm(p.farmId, targetFarm)
      );

      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !farmId.startsWith('local_')) {
        if (targetFarm.isDefault && nextActiveFarm && !nextActiveFarm.id.startsWith('local_')) {
          await updateFarmProfile(nextActiveFarm.id, {
            farmName: nextActiveFarm.farmName,
            region: nextActiveFarm.region,
            totalAreaHa: nextActiveFarm.totalAreaHa,
            defaultPlotType: nextActiveFarm.defaultPlotType,
            defaultAreaUnit: nextActiveFarm.defaultAreaUnit,
            notes: nextActiveFarm.notes,
            isDefault: true,
          });
        }

        const cloudOps = farmOps.filter((op) => !op.id.startsWith('local_op_'));
        cloudOps.forEach((op) => cleanedOrphanOpIdsRef.current.add(op.id));

        await Promise.allSettled([
          ...cloudOps.map((op) => deleteOperationalPlan(op.id)),
          ...farmPlans
            .filter((p) => !p.id.startsWith('local_'))
            .map((p) => deleteProtectionPlan(p.id)),
          ...farmReqs
            .filter((r) => !r.id.startsWith('local_'))
            .map((r) => deleteProcurementRequest(r.id)),
          ...farmStock
            .filter((s) => !s.id.startsWith('local_'))
            .map((s) => deleteProductStock(s.id)),
          ...farmPrices
            .filter((p) => !p.id.startsWith('local_'))
            .map((p) => deleteProductPrice(p.id)),
        ]);

        await deleteFarmProfile(farmId);

        setAllProductPrices((prev) =>
          prev.filter((p) => !doesRecordBelongToFarm(p.farmId, targetFarm))
        );
        setAllProductStock((prev) =>
          prev.filter((s) => !doesRecordBelongToFarm(s.farmId, targetFarm))
        );
      } else {
        const updatedLocalFarms = deleteLocalFarmProfile(effectiveLocalProfileId, farmId);
        setLocalFarmProfiles(updatedLocalFarms);
        setAllOperationalPlans((prev) =>
          prev.filter(
            (op) => !doesRecordBelongToFarm(op.farmId, targetFarm) && !farmPlanIds.has(op.basePlanId)
          )
        );
        setAllSavedPlans((prev) =>
          prev.filter((p) => !doesRecordBelongToFarm(p.farmId, targetFarm))
        );
        setAllProcurementRequests((prev) =>
          prev.filter((r) => !doesRecordBelongToFarm(r.farmId, targetFarm))
        );
        setAllProductStock((prev) =>
          prev.filter((s) => !doesRecordBelongToFarm(s.farmId, targetFarm))
        );
        setAllProductPrices((prev) =>
          prev.filter((p) => !doesRecordBelongToFarm(p.farmId, targetFarm))
        );
      }

      if (wasActive && nextActiveFarm) {
        setActiveFarmId(nextActiveFarm.id);
        setStoredActiveFarmId(farmStorageScopeKey, nextActiveFarm.id);
        setLoadPlanRequest(null);
        setFarmSwitchRevision((prev) => prev + 1);
      }
    },
    [
      farmProfiles,
      allSavedPlans,
      allOperationalPlans,
      allProcurementRequests,
      allProductStock,
      allProductPrices,
      activeFarmProfile,
      firebaseUser,
      effectiveLocalProfileId,
      farmStorageScopeKey,
      t,
    ]
  );

  const handleLogout = useCallback(() => {
    runWithUnsavedGuard(() => {
      void (async () => {
        try {
          if (auth.currentUser) {
            await signOut(auth);
          }
        } catch (e) {
          console.error('Sign out error:', e);
        }
        markExplicitLogoutInSession();
        setShowAuthGate(true);
        setFirebaseUser(null);
        setUserProfile(null);
        setCloudFarmProfiles([]);
        ensuredProfileUidRef.current = null;
        ensuredDefaultFarmUidRef.current = null;
        loadedBuilderDbUidRef.current = null;
        hydratedLocalProfileIdRef.current = null;
        setIsProfileModalOpen(false);
        setIsFarmModalOpen(false);
        setLoadPlanRequest(null);
        setCurrentPage('landing');
        localStorage.removeItem('is_auth');
      })();
    });
  }, [runWithUnsavedGuard]);

  const handleAskAi = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed || isAiLoading) return;

    const historySnapshot = conversation.slice(-20);
    setConversation((prev) => [...prev, { role: 'user', text: trimmed }]);
    setIsAiLoading(true);
    setAiError(null);

    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          question: trimmed,
          history: historySnapshot,
          language,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        reply?: string;
        text?: string;
        error?: string;
      };
      const replyText =
        typeof payload.reply === 'string' && payload.reply.trim()
          ? payload.reply.trim()
          : typeof payload.text === 'string' && payload.text.trim()
            ? payload.text.trim()
            : '';
      if (!response.ok || !replyText) {
        throw new Error(payload.error || t('aiErrorResponse'));
      }
      setConversation((prev) => [...prev, { role: 'model', text: replyText }]);
    } catch (e) {
      console.error('AI Response Error:', e);
      setAiError(e instanceof Error && e.message ? e.message : t('aiErrorResponse'));
    } finally {
      setIsAiLoading(false);
    }
  };

  const handleNavigation = useCallback(
    (page: Page) => {
      if (page === 'builder') {
        setLandingForwardSection(null);
        if (currentPage === 'builder' && builderActiveSection === 'builder') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        setRequestedPlanningLevel('base');
        setRequestedBuilderSection('builder');
        setCurrentPage('builder');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (page === currentPage) return;
      if (
        (page === 'about' || page === 'chat' || page === 'crops' || page === 'fields') &&
        (currentPage === 'landing' || currentPage === 'builder')
      ) {
        setPageBeforeAbout(currentPage);
      }
      if (page === 'landing' && currentPage === 'builder') {
        setLandingForwardSection(builderActiveSection);
      } else {
        setLandingForwardSection(null);
      }
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [currentPage, builderActiveSection]
  );

  const handleHeaderBack = useCallback(() => {
    if (
      currentPage === 'about' ||
      currentPage === 'chat' ||
      currentPage === 'crops' ||
      currentPage === 'fields'
    ) {
      setCurrentPage(pageBeforeAbout);
      return;
    }
    if (currentPage === 'builder') {
      builderNavControlsRef.current?.back();
    }
  }, [currentPage, pageBeforeAbout]);

  const handleHeaderForward = useCallback(() => {
    if (currentPage === 'builder') {
      builderNavControlsRef.current?.forward();
      return;
    }
    if (!landingForwardSection) return;
    const target = landingForwardSection;
    setLandingForwardSection(null);
    if (target === 'operational') {
      setRequestedBuilderSection(null);
      setRequestedPlanningLevel('operational');
    } else if (target === 'builder') {
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('builder');
    } else if (target === 'crops') {
      setCurrentPage('crops');
      return;
    } else if (target === 'fields') {
      setCurrentPage('fields');
      return;
    } else if (target === 'about') {
      setCurrentPage('about');
      return;
    } else if (target === 'chat') {
      setCurrentPage('chat');
      return;
    } else if (target !== 'landing') {
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection(target);
    }
    setCurrentPage('builder');
  }, [currentPage, landingForwardSection]);

  const handleSelectActiveField = useCallback(
    (fieldId: string | null) => {
      setActiveFieldId(fieldId);
      setStoredActiveFieldId(activeFieldStorageScopeKey, fieldId);
    },
    [activeFieldStorageScopeKey]
  );

  const handleCreateField = useCallback(
    async (input: SaveFieldPassportInput): Promise<FieldPassport> => {
      const targetFarmId = input.farmId || activeFarmScopeId;
      if (!targetFarmId) {
        throw new Error('Оберіть активне господарство перед створенням паспорта поля.');
      }
      const scopedInput: SaveFieldPassportInput = { ...input, farmId: targetFarmId };
      const targetScopeKey = `${farmStorageScopeKey}:${targetFarmId}`;
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        if (
          cloudFarmProfiles.length === 0 &&
          targetFarmId === `farm_default_${activeUser.uid}`
        ) {
          await ensureDefaultFarmProfile(activeUser.uid, {
            farmName: activeFarmProfile?.farmName || userProfile?.farmName,
            region: activeFarmProfile?.region || userProfile?.region,
            defaultPlotType: activeFarmProfile?.defaultPlotType || userProfile?.defaultPlotType,
            defaultAreaUnit: activeFarmProfile?.defaultAreaUnit || userProfile?.defaultAreaUnit,
          });
        }
        const created = await createFieldPassport(activeUser.uid, scopedInput);
        setStoredActiveFieldId(targetScopeKey, created.id);
        setActiveFieldId(created.id);
        return created;
      }
      const created = createLocalFieldPassport(effectiveLocalProfileId, scopedInput);
      setAllFields((prev) => [...prev, created]);
      setStoredActiveFieldId(targetScopeKey, created.id);
      setActiveFieldId(created.id);
      return created;
    },
    [
      firebaseUser,
      activeFarmScopeId,
      effectiveLocalProfileId,
      farmStorageScopeKey,
      cloudFarmProfiles.length,
      activeFarmProfile,
      userProfile,
    ]
  );

  const handleUpdateField = useCallback(
    async (
      fieldId: string,
      input: SaveFieldPassportInput,
      syncOptions?: { skipPlanSync?: boolean; excludePlanId?: string }
    ): Promise<FieldPassport> => {
      const targetFarmId = input.farmId || activeFarmScopeId;
      if (!targetFarmId) {
        throw new Error('Не вказано господарство для оновлення паспорта поля.');
      }
      const scopedInput: SaveFieldPassportInput = { ...input, farmId: targetFarmId };
      const activeUser = firebaseUser || auth.currentUser;
      let updated: FieldPassport;
      if (activeUser && activeUser.emailVerified && !fieldId.startsWith('local_field_')) {
        updated = await updateFieldPassport(activeUser.uid, fieldId, scopedInput);
      } else {
        updated = updateLocalFieldPassport(effectiveLocalProfileId, fieldId, scopedInput);
        setAllFields((prev) => prev.map((f) => (f.id === fieldId ? updated : f)));
      }

      if (!syncOptions?.skipPlanSync) {
        const linkedBasePlans = allSavedPlans.filter(
          (p) => p.fieldId === fieldId && p.id !== syncOptions?.excludePlanId
        );
        const linkedOpPlans = allOperationalPlans.filter((op) => op.fieldId === fieldId);

        const baseUpdates = linkedBasePlans
          .map((p) => {
            const nextArea = convertHaToPlanArea(updated.areaHa, p.plotType);
            const changed =
              (p.fieldName || '').trim() !== updated.fieldName ||
              Math.abs((Number(p.area) || 0) - nextArea) > 0.0001;
            if (!changed) return null;
            const { id: _id, ...rest } = p;
            return {
              planId: p.id,
              payload: {
                ...rest,
                fieldName: updated.fieldName,
                area: nextArea,
              } as Omit<SavedPlan, 'id'>,
            };
          })
          .filter((item): item is { planId: string; payload: Omit<SavedPlan, 'id'> } => Boolean(item));

        if (baseUpdates.length > 0) {
          const baseMap = new Map<string, Omit<SavedPlan, 'id'>>(
            baseUpdates.map((u) => [u.planId, u.payload])
          );
          if (activeUser && activeUser.emailVerified) {
            await Promise.allSettled(
              baseUpdates.map((u) =>
                u.planId.startsWith('local_')
                  ? Promise.resolve()
                  : updateProtectionPlan(activeUser.uid, u.planId, u.payload)
              )
            );
          }
          setAllSavedPlans((prev) =>
            prev.map((p) => {
              const nextPayload = baseMap.get(p.id);
              return nextPayload ? { ...nextPayload, id: p.id } : p;
            })
          );
        }

        const opUpdates = linkedOpPlans
          .map((op) => {
            const nextArea = convertHaToPlanArea(updated.areaHa, op.plotType);
            const prevFieldName = (op.fieldName || '').trim();
            const changed =
              prevFieldName !== updated.fieldName ||
              Math.abs((Number(op.area) || 0) - nextArea) > 0.0001;
            if (!changed) return null;
            const { id: _id, ...rest } = op;
            const shouldRenameOp =
              !op.operationalName?.trim() || op.operationalName.trim() === prevFieldName;
            return {
              opId: op.id,
              payload: {
                ...rest,
                fieldName: updated.fieldName,
                operationalName: shouldRenameOp
                  ? updated.fieldName.slice(0, 140)
                  : op.operationalName,
                area: nextArea,
              } as Omit<OperationalPlan, 'id'>,
            };
          })
          .filter(
            (item): item is { opId: string; payload: Omit<OperationalPlan, 'id'> } => Boolean(item)
          );

        if (opUpdates.length > 0) {
          const opMap = new Map<string, Omit<OperationalPlan, 'id'>>(
            opUpdates.map((u) => [u.opId, u.payload])
          );
          if (activeUser && activeUser.emailVerified) {
            await Promise.allSettled(
              opUpdates.map((u) =>
                u.opId.startsWith('local_op_')
                  ? Promise.resolve()
                  : updateOperationalPlan(activeUser.uid, u.opId, u.payload)
              )
            );
          }
          setAllOperationalPlans((prev) =>
            prev.map((op) => {
              const nextPayload = opMap.get(op.id);
              return nextPayload ? { ...nextPayload, id: op.id, updatedAtMs: Date.now() } : op;
            })
          );
        }
      }

      return updated;
    },
    [firebaseUser, activeFarmScopeId, effectiveLocalProfileId, allSavedPlans, allOperationalPlans]
  );

  const handleDeleteField = useCallback(
    async (fieldId: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      const childSeasons = allFieldSeasons.filter((s) => s.fieldId === fieldId);
      const linkedBasePlans = allSavedPlans.filter((p) => p.fieldId === fieldId);
      const linkedOpPlans = allOperationalPlans.filter((op) => op.fieldId === fieldId);

      if (activeUser && activeUser.emailVerified && !fieldId.startsWith('local_field_')) {
        await Promise.allSettled([
          ...childSeasons
            .filter((s) => !s.seasonId.startsWith('local_season_'))
            .map((s) => deleteFieldSeason(s.seasonId)),
          ...linkedBasePlans
            .filter((p) => !p.id.startsWith('local_'))
            .map((p) => linkProtectionPlanToFieldSeason(p.id, undefined, undefined)),
          ...linkedOpPlans
            .filter((op) => !op.id.startsWith('local_op_'))
            .map((op) => linkOperationalPlanToFieldSeason(op.id, undefined, undefined)),
        ]);
        await deleteFieldPassport(fieldId);
      } else {
        deleteLocalFieldPassport(effectiveLocalProfileId, fieldId);
        setAllFields((prev) => prev.filter((f) => f.id !== fieldId));
        setAllFieldSeasons((prev) => prev.filter((s) => s.fieldId !== fieldId));
      }

      if (linkedBasePlans.length > 0) {
        setAllSavedPlans((prev) =>
          prev.map((p) => {
            if (p.fieldId !== fieldId) return p;
            const next: SavedPlan = { ...p };
            delete next.fieldId;
            delete next.seasonId;
            return next;
          })
        );
      }
      if (linkedOpPlans.length > 0) {
        setAllOperationalPlans((prev) =>
          prev.map((op) => {
            if (op.fieldId !== fieldId) return op;
            const next: OperationalPlan = { ...op, updatedAtMs: Date.now() };
            delete next.fieldId;
            delete next.seasonId;
            return next;
          })
        );
      }
      if (activeFieldId === fieldId) {
        setActiveFieldId(null);
        setStoredActiveFieldId(activeFieldStorageScopeKey, null);
      }
    },
    [
      firebaseUser,
      effectiveLocalProfileId,
      activeFieldId,
      activeFieldStorageScopeKey,
      allFieldSeasons,
      allSavedPlans,
      allOperationalPlans,
    ]
  );

  const handleCreateSeason = useCallback(
    async (input: SaveFieldSeasonInput): Promise<FieldSeason> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !input.fieldId.startsWith('local_field_')) {
        return createFieldSeason(activeUser.uid, input);
      }
      const created = createLocalFieldSeason(effectiveLocalProfileId, input);
      setAllFieldSeasons((prev) => [created, ...prev]);
      return created;
    },
    [firebaseUser, effectiveLocalProfileId]
  );

  const handleUpdateSeason = useCallback(
    async (
      seasonId: string,
      input: SaveFieldSeasonInput,
      syncOptions?: { skipPlanSync?: boolean; excludePlanId?: string }
    ): Promise<FieldSeason> => {
      const activeUser = firebaseUser || auth.currentUser;
      let updated: FieldSeason;
      if (activeUser && activeUser.emailVerified && !seasonId.startsWith('local_season_')) {
        updated = await updateFieldSeason(activeUser.uid, seasonId, input);
      } else {
        updated = updateLocalFieldSeason(effectiveLocalProfileId, seasonId, input);
        setAllFieldSeasons((prev) => prev.map((s) => (s.seasonId === seasonId ? updated : s)));
      }

      if (!syncOptions?.skipPlanSync) {
        const linkedBasePlans = allSavedPlans.filter(
          (p) => p.seasonId === seasonId && p.id !== syncOptions?.excludePlanId
        );
        const linkedOpPlans = allOperationalPlans.filter((op) => op.seasonId === seasonId);

        const baseUpdates = linkedBasePlans
          .map((p) => {
            const nextHybrid = updated.hybridName || undefined;
            const nextSowing = updated.plantingDate || p.sowingDate;
            const nextHarvest = updated.harvestDate || undefined;
            const changed =
              (p.hybridName || undefined) !== nextHybrid ||
              (p.sowingDate || undefined) !== nextSowing ||
              (p.harvestDateOverride || undefined) !== nextHarvest;
            if (!changed) return null;
            const { id: _id, ...rest } = p;
            return {
              planId: p.id,
              payload: {
                ...rest,
                hybridName: nextHybrid,
                sowingDate: nextSowing,
                harvestDateOverride: nextHarvest,
              } as Omit<SavedPlan, 'id'>,
            };
          })
          .filter((item): item is { planId: string; payload: Omit<SavedPlan, 'id'> } => Boolean(item));

        if (baseUpdates.length > 0) {
          const baseMap = new Map<string, Omit<SavedPlan, 'id'>>(
            baseUpdates.map((u) => [u.planId, u.payload])
          );
          if (activeUser && activeUser.emailVerified) {
            await Promise.allSettled(
              baseUpdates.map((u) =>
                u.planId.startsWith('local_')
                  ? Promise.resolve()
                  : updateProtectionPlan(activeUser.uid, u.planId, u.payload)
              )
            );
          }
          setAllSavedPlans((prev) =>
            prev.map((p) => {
              const nextPayload = baseMap.get(p.id);
              return nextPayload ? { ...nextPayload, id: p.id } : p;
            })
          );
        }

        const opUpdates = linkedOpPlans
          .map((op) => {
            const nextHybrid = updated.hybridName || undefined;
            const nextSowing = updated.plantingDate || op.sowingDate;
            const nextHarvest = updated.harvestDate || undefined;
            const changed =
              (op.hybridName || undefined) !== nextHybrid ||
              (op.sowingDate || undefined) !== nextSowing ||
              (op.harvestDateOverride || undefined) !== nextHarvest;
            if (!changed) return null;
            const { id: _id, ...rest } = op;
            return {
              opId: op.id,
              payload: {
                ...rest,
                hybridName: nextHybrid,
                sowingDate: nextSowing,
                harvestDateOverride: nextHarvest,
              } as Omit<OperationalPlan, 'id'>,
            };
          })
          .filter(
            (item): item is { opId: string; payload: Omit<OperationalPlan, 'id'> } => Boolean(item)
          );

        if (opUpdates.length > 0) {
          const opMap = new Map<string, Omit<OperationalPlan, 'id'>>(
            opUpdates.map((u) => [u.opId, u.payload])
          );
          if (activeUser && activeUser.emailVerified) {
            await Promise.allSettled(
              opUpdates.map((u) =>
                u.opId.startsWith('local_op_')
                  ? Promise.resolve()
                  : updateOperationalPlan(activeUser.uid, u.opId, u.payload)
              )
            );
          }
          setAllOperationalPlans((prev) =>
            prev.map((op) => {
              const nextPayload = opMap.get(op.id);
              return nextPayload ? { ...nextPayload, id: op.id, updatedAtMs: Date.now() } : op;
            })
          );
        }
      }

      return updated;
    },
    [firebaseUser, effectiveLocalProfileId, allSavedPlans, allOperationalPlans]
  );

  const handleDeleteSeason = useCallback(
    async (seasonId: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      const linkedBasePlans = allSavedPlans.filter((p) => p.seasonId === seasonId);
      const linkedOpPlans = allOperationalPlans.filter((op) => op.seasonId === seasonId);

      if (activeUser && activeUser.emailVerified && !seasonId.startsWith('local_season_')) {
        await Promise.allSettled([
          ...linkedBasePlans
            .filter((p) => !p.id.startsWith('local_'))
            .map((p) => linkProtectionPlanToFieldSeason(p.id, p.fieldId, undefined)),
          ...linkedOpPlans
            .filter((op) => !op.id.startsWith('local_op_'))
            .map((op) => linkOperationalPlanToFieldSeason(op.id, op.fieldId, undefined)),
        ]);
        await deleteFieldSeason(seasonId);
      } else {
        deleteLocalFieldSeason(effectiveLocalProfileId, seasonId);
        setAllFieldSeasons((prev) => prev.filter((s) => s.seasonId !== seasonId));
      }

      if (linkedBasePlans.length > 0) {
        setAllSavedPlans((prev) =>
          prev.map((p) => {
            if (p.seasonId !== seasonId) return p;
            const next: SavedPlan = { ...p };
            delete next.seasonId;
            return next;
          })
        );
      }
      if (linkedOpPlans.length > 0) {
        setAllOperationalPlans((prev) =>
          prev.map((op) => {
            if (op.seasonId !== seasonId) return op;
            const next: OperationalPlan = { ...op, updatedAtMs: Date.now() };
            delete next.seasonId;
            return next;
          })
        );
      }
    },
    [firebaseUser, effectiveLocalProfileId, allSavedPlans, allOperationalPlans]
  );

  const handleLinkBasePlanToFieldSeason = useCallback(
    async (planId: string, fieldId?: string, seasonId?: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !planId.startsWith('local_')) {
        await linkProtectionPlanToFieldSeason(planId, fieldId, seasonId);
      }
      setAllSavedPlans((prev) =>
        prev.map((p) => {
          if (p.id !== planId) return p;
          const next: SavedPlan = { ...p };
          if (fieldId) {
            next.fieldId = fieldId;
          } else {
            delete next.fieldId;
          }
          if (fieldId && seasonId) {
            next.seasonId = seasonId;
          } else {
            delete next.seasonId;
          }
          return next;
        })
      );
    },
    [firebaseUser]
  );

  const handleLinkOperationalPlanToFieldSeason = useCallback(
    async (operationalPlanId: string, fieldId?: string, seasonId?: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !operationalPlanId.startsWith('local_op_')) {
        await linkOperationalPlanToFieldSeason(operationalPlanId, fieldId, seasonId);
      }
      setAllOperationalPlans((prev) =>
        prev.map((op) => {
          if (op.id !== operationalPlanId) return op;
          const next: OperationalPlan = { ...op, updatedAtMs: Date.now() };
          if (fieldId) {
            next.fieldId = fieldId;
          } else {
            delete next.fieldId;
          }
          if (fieldId && seasonId) {
            next.seasonId = seasonId;
          } else {
            delete next.seasonId;
          }
          return next;
        })
      );
    },
    [firebaseUser]
  );

  const ensureFieldAndSeasonForPlan = useCallback(
    async (
      plan: Omit<SavedPlan, 'id'>,
      options?: {
        cultivationType?: FieldCultivationType;
        syncExisting?: boolean;
        excludePlanId?: string;
      }
    ): Promise<{ fieldId: string; seasonId: string }> => {
      const targetFarmId = plan.farmId || activeFarmScopeId;
      if (!targetFarmId) {
        throw new Error('Оберіть активне господарство перед збереженням плану та поля.');
      }

      const normalizedFieldName = (plan.fieldName || '').trim() || t(plan.cropType);
      const areaHa = convertPlanAreaToHa(plan.area, plan.areaUnit);
      const seasonYear = deriveSeasonYearFromDate(plan.sowingDate);
      const nextHybrid = plan.hybridName?.trim() || undefined;
      const nextPlantingDate = plan.sowingDate?.trim() || undefined;
      const nextHarvestDate = plan.harvestDateOverride?.trim() || undefined;

      const existingField = plan.fieldId
        ? allFields.find((f) => f.id === plan.fieldId)
        : undefined;

      if (!existingField) {
        const createdField = await handleCreateField({
          farmId: targetFarmId,
          fieldName: normalizedFieldName,
          areaHa,
          country: 'Україна',
          region: activeFarmProfile?.region?.trim() || undefined,
          timezone: detectDefaultTimezone(),
          cultivationType: options?.cultivationType || 'open_field',
        });

        const createdSeason = await handleCreateSeason({
          fieldId: createdField.id,
          year: seasonYear,
          cropType: plan.cropType,
          hybridName: nextHybrid,
          plantingDate: nextPlantingDate,
          harvestDate: nextHarvestDate,
        });

        return { fieldId: createdField.id, seasonId: createdSeason.seasonId };
      }

      if (options?.syncExisting) {
        const nextCultivationType = options.cultivationType || existingField.cultivationType;
        const fieldChanged =
          existingField.fieldName.trim() !== normalizedFieldName ||
          Math.abs(existingField.areaHa - areaHa) > 0.0001 ||
          existingField.cultivationType !== nextCultivationType;

        if (fieldChanged) {
          await handleUpdateField(
            existingField.id,
            {
              farmId: existingField.farmId,
              fieldName: normalizedFieldName,
              areaHa,
              country: existingField.country,
              region: existingField.region,
              latitude: existingField.latitude,
              longitude: existingField.longitude,
              timezone: existingField.timezone,
              cultivationType: nextCultivationType,
              soilType: existingField.soilType,
              irrigationType: existingField.irrigationType,
            },
            { excludePlanId: options.excludePlanId }
          );
        }
      }

      const existingSeason = plan.seasonId
        ? allFieldSeasons.find(
            (s) => s.seasonId === plan.seasonId && s.fieldId === existingField.id
          )
        : undefined;

      if (existingSeason && existingSeason.cropType === plan.cropType) {
        if (options?.syncExisting) {
          const nextYear = nextPlantingDate ? seasonYear : existingSeason.year;
          const seasonChanged =
            existingSeason.year !== nextYear ||
            (existingSeason.hybridName || undefined) !== nextHybrid ||
            (existingSeason.plantingDate || undefined) !==
              (nextPlantingDate ?? existingSeason.plantingDate) ||
            (existingSeason.harvestDate || undefined) !==
              (nextHarvestDate ?? existingSeason.harvestDate);

          if (seasonChanged) {
            await handleUpdateSeason(
              existingSeason.seasonId,
              {
                fieldId: existingSeason.fieldId,
                year: nextYear,
                cropType: existingSeason.cropType,
                hybridName: nextHybrid,
                plantingDate: nextPlantingDate ?? existingSeason.plantingDate,
                harvestDate: nextHarvestDate ?? existingSeason.harvestDate,
                cropStage: existingSeason.cropStage,
                rowSpacingCm: existingSeason.rowSpacingCm,
                plantSpacingCm: existingSeason.plantSpacingCm,
                plantDensity: existingSeason.plantDensity,
              },
              { excludePlanId: options.excludePlanId }
            );
          }
        }
        return { fieldId: existingField.id, seasonId: existingSeason.seasonId };
      }

      const createdSeason = await handleCreateSeason({
        fieldId: existingField.id,
        year: seasonYear,
        cropType: plan.cropType,
        hybridName: nextHybrid,
        plantingDate: nextPlantingDate,
        harvestDate: nextHarvestDate,
      });

      return { fieldId: existingField.id, seasonId: createdSeason.seasonId };
    },
    [
      activeFarmScopeId,
      activeFarmProfile,
      allFields,
      allFieldSeasons,
      handleCreateField,
      handleCreateSeason,
      handleUpdateField,
      handleUpdateSeason,
      t,
    ]
  );

  const handlePromoteBasePlanToFieldPassport = useCallback(
    async (plan: SavedPlan): Promise<FieldPassport> => {
      const targetFarmId = plan.farmId || activeFarmScopeId;
      if (!targetFarmId) {
        throw new Error('Оберіть активне господарство перед створенням паспорта поля.');
      }

      const createdField = await handleCreateField({
        farmId: targetFarmId,
        fieldName: (plan.fieldName || '').trim() || t(plan.cropType),
        areaHa: convertPlanAreaToHa(plan.area, plan.areaUnit),
        country: 'Україна',
        region: activeFarmProfile?.region?.trim() || undefined,
        timezone: detectDefaultTimezone(),
        cultivationType: 'open_field',
      });

      const createdSeason = await handleCreateSeason({
        fieldId: createdField.id,
        year: deriveSeasonYearFromDate(plan.sowingDate),
        cropType: plan.cropType,
        hybridName: plan.hybridName?.trim() || undefined,
        plantingDate: plan.sowingDate?.trim() || undefined,
        harvestDate: plan.harvestDateOverride?.trim() || undefined,
      });

      await handleLinkBasePlanToFieldSeason(plan.id, createdField.id, createdSeason.seasonId);

      const childUnlinkedOps = allOperationalPlans.filter(
        (op) => op.basePlanId === plan.id && !op.fieldId
      );
      if (childUnlinkedOps.length > 0) {
        await Promise.allSettled(
          childUnlinkedOps.map((op) =>
            handleLinkOperationalPlanToFieldSeason(op.id, createdField.id, createdSeason.seasonId)
          )
        );
      }

      return createdField;
    },
    [
      activeFarmScopeId,
      activeFarmProfile,
      allOperationalPlans,
      handleCreateField,
      handleCreateSeason,
      handleLinkBasePlanToFieldSeason,
      handleLinkOperationalPlanToFieldSeason,
      t,
    ]
  );

  const handlePromoteOpPlanToFieldPassport = useCallback(
    async (opPlan: OperationalPlan): Promise<FieldPassport> => {
      const targetFarmId = opPlan.farmId || activeFarmScopeId;
      if (!targetFarmId) {
        throw new Error('Оберіть активне господарство перед створенням паспорта поля.');
      }

      const createdField = await handleCreateField({
        farmId: targetFarmId,
        fieldName:
          (opPlan.fieldName || '').trim() ||
          (opPlan.operationalName || '').trim() ||
          t(opPlan.cropType),
        areaHa: convertPlanAreaToHa(opPlan.area, opPlan.areaUnit),
        country: 'Україна',
        region: activeFarmProfile?.region?.trim() || undefined,
        timezone: detectDefaultTimezone(),
        cultivationType: 'open_field',
      });

      const createdSeason = await handleCreateSeason({
        fieldId: createdField.id,
        year: deriveSeasonYearFromDate(opPlan.sowingDate),
        cropType: opPlan.cropType,
        hybridName: opPlan.hybridName?.trim() || undefined,
        plantingDate: opPlan.sowingDate?.trim() || undefined,
        harvestDate: opPlan.harvestDateOverride?.trim() || undefined,
      });

      await handleLinkOperationalPlanToFieldSeason(
        opPlan.id,
        createdField.id,
        createdSeason.seasonId
      );

      if (opPlan.basePlanId) {
        const linkedBase = allSavedPlans.find(
          (p) => p.id === opPlan.basePlanId && !p.fieldId
        );
        if (linkedBase) {
          await handleLinkBasePlanToFieldSeason(
            linkedBase.id,
            createdField.id,
            createdSeason.seasonId
          );
        }
      }

      return createdField;
    },
    [
      activeFarmScopeId,
      activeFarmProfile,
      allSavedPlans,
      handleCreateField,
      handleCreateSeason,
      handleLinkBasePlanToFieldSeason,
      handleLinkOperationalPlanToFieldSeason,
      t,
    ]
  );

  const handleOpenBuilderForField = useCallback(
    (field: FieldPassport, season?: FieldSeason) => {
      runWithUnsavedGuard(() => {
        setInitialFieldDraftRequest({ field, season });
        setRequestedPlanningLevel('base');
        setRequestedBuilderSection('builder');
        setCurrentPage('builder');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    },
    [runWithUnsavedGuard]
  );

  const handleInitialFieldDraftHandled = useCallback(() => {
    setInitialFieldDraftRequest(null);
  }, []);
  
  const handleSavePlan = useCallback(
    async (
      plan: Omit<SavedPlan, 'id'>,
      saveOptions?: {
        cultivationType?: FieldCultivationType;
        syncExisting?: boolean;
        skipAutoCreatePassport?: boolean;
      }
    ): Promise<SavedPlan> => {
      const resolvedFarmId = plan.farmId || activeFarmScopeId;
      let resolvedFieldId = plan.fieldId;
      let resolvedSeasonId = plan.seasonId;

      if (!saveOptions?.skipAutoCreatePassport && resolvedFarmId) {
        const ensured = await ensureFieldAndSeasonForPlan(
          { ...plan, farmId: resolvedFarmId },
          {
            cultivationType: saveOptions?.cultivationType,
            syncExisting: saveOptions?.syncExisting ?? true,
          }
        );
        resolvedFieldId = ensured.fieldId;
        resolvedSeasonId = ensured.seasonId;
      }

      const scopedPlan: Omit<SavedPlan, 'id'> = {
        ...plan,
        farmId: resolvedFarmId,
        fieldId: resolvedFieldId,
        seasonId: resolvedFieldId ? resolvedSeasonId : undefined,
      };
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return createProtectionPlan(activeUser.uid, scopedPlan);
      }

      const localPlan: SavedPlan = {
        ...JSON.parse(JSON.stringify(scopedPlan)),
        id: `local_plan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      };
      setAllSavedPlans((prev) => [localPlan, ...prev]);
      return localPlan;
    },
    [firebaseUser, activeFarmScopeId, ensureFieldAndSeasonForPlan]
  );

  const handleUpdateSavedPlan = useCallback(
    async (
      planId: string,
      plan: Omit<SavedPlan, 'id'>,
      saveOptions?: {
        cultivationType?: FieldCultivationType;
        syncExisting?: boolean;
      }
    ): Promise<SavedPlan> => {
      const existingBasePlan = allSavedPlans.find((existing) => existing.id === planId);
      const resolvedFarmId = existingBasePlan?.farmId || plan.farmId || activeFarmScopeId;

      let resolvedFieldId = plan.fieldId;
      let resolvedSeasonId = plan.seasonId;
      if (resolvedFarmId) {
        const ensured = await ensureFieldAndSeasonForPlan(
          { ...plan, farmId: resolvedFarmId },
          {
            cultivationType: saveOptions?.cultivationType,
            syncExisting: saveOptions?.syncExisting ?? true,
            excludePlanId: planId,
          }
        );
        resolvedFieldId = ensured.fieldId;
        resolvedSeasonId = ensured.seasonId;
      }

      const scopedPlanInput: Omit<SavedPlan, 'id'> = {
        ...plan,
        farmId: resolvedFarmId,
        fieldId: resolvedFieldId,
        seasonId: resolvedFieldId ? resolvedSeasonId : undefined,
      };
      const updatedBasePlan: SavedPlan = { ...scopedPlanInput, id: planId };
      const linkedOperational = allOperationalPlans.filter((op) => op.basePlanId === planId);
      const activeUser = firebaseUser || auth.currentUser;

      if (planId.startsWith('local_') || !(activeUser && activeUser.emailVerified)) {
        setAllSavedPlans((prev) =>
          prev.map((existing) => (existing.id === planId ? updatedBasePlan : existing))
        );
        if (linkedOperational.length > 0) {
          setAllOperationalPlans((prev) =>
            prev.map((op) => {
              if (op.basePlanId !== planId) return op;
              const syncedPayload = syncOperationalPlanWithBase(op, updatedBasePlan);
              return {
                ...syncedPayload,
                id: op.id,
                createdAtMs: op.createdAtMs || Date.now(),
                updatedAtMs: Date.now(),
              };
            })
          );
        }
        return updatedBasePlan;
      }

      await updateProtectionPlan(activeUser.uid, planId, scopedPlanInput);

      if (linkedOperational.length > 0) {
        const baseSignature = getBasePlanSyncSignature(updatedBasePlan);
        await Promise.all(
          linkedOperational.map(async (op) => {
            const syncedPayload = syncOperationalPlanWithBase(op, updatedBasePlan);
            if (!op.id.startsWith('local_op_') && activeUser.emailVerified) {
              syncedBaseOpSignaturesRef.current.add(`${op.id}::${baseSignature}`);
              await updateOperationalPlan(activeUser.uid, op.id, syncedPayload);
            } else {
              setAllOperationalPlans((prev) =>
                prev.map((existing) =>
                  existing.id === op.id
                    ? {
                        ...syncedPayload,
                        id: op.id,
                        createdAtMs: existing.createdAtMs || Date.now(),
                        updatedAtMs: Date.now(),
                      }
                    : existing
                )
              );
            }
          })
        );
      }

      return updatedBasePlan;
    },
    [
      firebaseUser,
      allSavedPlans,
      allOperationalPlans,
      activeFarmScopeId,
      ensureFieldAndSeasonForPlan,
    ]
  );
  
  const handleDeletePlan = useCallback(async (planId: string) => {
    const targetPlan = allSavedPlans.find(plan => plan.id === planId);
    if (targetPlan?.isLocked) {
      return;
    }
    const linkedOperational = allOperationalPlans.filter((op) => op.basePlanId === planId);
    const activeUser = firebaseUser || auth.currentUser;

    if (activeUser && activeUser.emailVerified && !planId.startsWith('local_')) {
      const firestoreLinkedOps = linkedOperational.filter((op) => !op.id.startsWith('local_op_'));
      if (firestoreLinkedOps.length > 0) {
        firestoreLinkedOps.forEach((op) => cleanedOrphanOpIdsRef.current.add(op.id));
      }
      try {
        await deleteProtectionPlan(planId);
      } catch (err) {
        firestoreLinkedOps.forEach((op) => cleanedOrphanOpIdsRef.current.delete(op.id));
        throw err;
      }
      if (firestoreLinkedOps.length > 0) {
        const opsToDelete = firestoreLinkedOps.filter(
          (op) => !inFlightOpDeletesRef.current.has(op.id)
        );
        opsToDelete.forEach((op) => inFlightOpDeletesRef.current.add(op.id));
        try {
          await Promise.allSettled(opsToDelete.map((op) => deleteOperationalPlan(op.id)));
        } finally {
          opsToDelete.forEach((op) => inFlightOpDeletesRef.current.delete(op.id));
        }
      }
      setAllOperationalPlans((prev) => prev.filter((op) => op.basePlanId !== planId));
    } else {
      setAllSavedPlans(prev => prev.filter(plan => plan.id !== planId));
      setAllOperationalPlans((prev) => prev.filter((op) => op.basePlanId !== planId));
    }
  }, [firebaseUser, allSavedPlans, allOperationalPlans]);

  const handleTogglePlanLock = useCallback(async (planId: string, isLocked: boolean) => {
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser && activeUser.emailVerified && !planId.startsWith('local_')) {
      await updateProtectionPlanLock(planId, isLocked);
    } else {
      setAllSavedPlans(prev =>
        prev.map(plan => (plan.id === planId ? { ...plan, isLocked } : plan))
      );
    }
  }, [firebaseUser]);

  const handleSaveTemplate = useCallback(
    async (input: CreateProtectionTemplateInput) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const rawAuthorName =
          activeUserProfile?.displayName || activeUser.displayName || undefined;
        const safeAuthorName =
          rawAuthorName && !rawAuthorName.includes('@')
            ? rawAuthorName.trim().slice(0, 120)
            : undefined;
        const created = await createProtectionTemplate(activeUser.uid, {
          ...input,
          ...(safeAuthorName ? { authorName: safeAuthorName } : {}),
        });
        setSharedCloudTemplates((prev) => [created, ...prev]);
        return;
      }
      const now = Date.now();
      const localTemplate: ProtectionTemplate = {
        ...JSON.parse(JSON.stringify(input)),
        id: `local_tpl_${now}_${Math.random().toString(36).slice(2, 7)}`,
        isLocal: true,
        createdAtMs: now,
        updatedAtMs: now,
      };
      setLocalTemplates((prev) => [localTemplate, ...prev]);
    },
    [firebaseUser, activeUserProfile]
  );

  const handleUpdateTemplate = useCallback(
    async (templateId: string, templateName: string, description?: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !templateId.startsWith('local_')) {
        await updateProtectionTemplateMetadata(templateId, templateName, description);
        setSharedCloudTemplates((prev) =>
          prev.map((tpl) =>
            tpl.id === templateId
              ? {
                  ...tpl,
                  templateName: templateName.trim().slice(0, 120),
                  description: description?.trim() || undefined,
                  updatedAtMs: Date.now(),
                }
              : tpl
          )
        );
        return;
      }
      setLocalTemplates((prev) =>
        prev.map((tpl) =>
          tpl.id === templateId
            ? {
                ...tpl,
                templateName: templateName.trim().slice(0, 120),
                description: description?.trim() || undefined,
                updatedAtMs: Date.now(),
              }
            : tpl
        )
      );
    },
    [firebaseUser]
  );

  const handleDeleteTemplate = useCallback(
    async (templateId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !templateId.startsWith('local_')) {
        await deleteProtectionTemplate(templateId);
        setSharedCloudTemplates((prev) => prev.filter((tpl) => tpl.id !== templateId));
        return;
      }
      setLocalTemplates((prev) => prev.filter((tpl) => tpl.id !== templateId));
    },
    [firebaseUser]
  );

  const handleLoadPlan = useCallback((plan: SavedPlan) => {
    runWithUnsavedGuard(() => {
      setRequestedBuilderSection(null);
      setRequestedPlanningLevel('base');
      setLoadPlanRequest({ ...plan }); // New reference to trigger useEffect
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const onLoadPlanHandled = useCallback(() => {
    setLoadPlanRequest(null);
  }, []);

  const handleImportMultiplePlans = useCallback(async (plans: SavedPlan[]) => {
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser && activeUser.emailVerified) {
      await Promise.all(
        plans.map((p) => {
          const { id: _ignored, ...rest } = p;
          return createProtectionPlan(activeUser.uid, {
            ...rest,
            farmId: activeFarmScopeId,
          });
        })
      );
    } else {
      const newPlansWithUniqueIds = plans.map((p, idx) => ({
        ...JSON.parse(JSON.stringify(p)),
        farmId: activeFarmScopeId,
        id: `local_plan_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      }));
      setAllSavedPlans(prev => [...newPlansWithUniqueIds, ...prev]);
    }
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('savedSystems');
    setCurrentPage('builder');
  }, [firebaseUser, activeFarmScopeId]);

  const compatibilityDb = useMemo<TankMixCompatibilityDatabase>(
    () => ({
      rules: compatibilityRules,
      productFormulations,
      productRotationLimits,
    }),
    [compatibilityRules, productFormulations, productRotationLimits]
  );

  const effectiveCompatibilityRulesCount = useMemo(
    () => getEffectiveCompatibilityRules(compatibilityDb).length,
    [compatibilityDb]
  );

  const totalCatalogProductsCount = useMemo(
    () => getUnifiedCatalogProducts(customProducts).length,
    [customProducts]
  );

  const stockPositionsCount = useMemo(
    () => productStock.filter((s) => s.quantity > 0).length,
    [productStock]
  );

  const handleSaveCompatibilityRule = useCallback(
    async (input: SaveCompatibilityRuleInput) => {
      let targetId = input.id;
      if (targetId && isBuiltInCompatibilityRuleId(targetId)) {
        targetId = undefined;
      }

      if (!targetId && input.ruleType === 'formulation') {
        const pairKey = getFormulationPairKey(input.itemA, input.itemB);
        const existingInDb = compatibilityRules.find(
          (r) =>
            r.ruleType === 'formulation' &&
            getFormulationPairKey(r.itemA, r.itemB) === pairKey
        );
        if (existingInDb) {
          targetId = existingInDb.id;
        }
      } else if (!targetId && input.ruleType === 'active_ingredient') {
        const pairKey = getActiveIngredientPairKey(input.itemA, input.itemB);
        const existingInDb = compatibilityRules.find(
          (r) =>
            r.ruleType === 'active_ingredient' &&
            getActiveIngredientPairKey(r.itemA, r.itemB) === pairKey
        );
        if (existingInDb) {
          targetId = existingInDb.id;
        }
      }

      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const saved = await saveCompatibilityRule(activeUser.uid, { ...input, id: targetId });
        setCompatibilityRules((prev) => {
          const idx = prev.findIndex((r) => r.id === saved.id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = saved;
            return copy;
          }
          return [saved, ...prev];
        });
        return;
      }

      const cleanNote = input.note?.trim().slice(0, 400);
      const localRuleId =
        targetId || `local_rule_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const nextRule: CompatibilityRule = {
        id: localRuleId,
        ruleType: input.ruleType,
        itemA: input.itemA.trim().slice(0, 160),
        itemB: input.itemB.trim().slice(0, 160),
        status: input.status,
        note: cleanNote || undefined,
      };
      setCompatibilityRules((prev) => {
        const idx = prev.findIndex((r) => r.id === localRuleId);
        if (idx >= 0) {
          const copy = [...prev];
          copy[idx] = nextRule;
          return copy;
        }
        return [nextRule, ...prev];
      });
    },
    [firebaseUser, compatibilityRules]
  );

  const handleSeedFormulationMatrix = useCallback(
    async (overwriteExisting: boolean = false): Promise<number> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const count = await seedFormulationMatrixRules(
          activeUser.uid,
          compatibilityRules,
          overwriteExisting
        );
        if (count > 0) {
          void fetchCompatibilityRules(activeUser.uid)
            .then(setCompatibilityRules)
            .catch(() => {});
        }
        return count;
      }

      const existingFormulationPairs = new Set(
        compatibilityRules
          .filter((r) => r.ruleType === 'formulation')
          .map((r) => getFormulationPairKey(r.itemA, r.itemB))
      );
      let writtenCount = 0;
      const seededRules: CompatibilityRule[] = [];

      DEFAULT_FORMULATION_MATRIX_ENTRIES.forEach((entry) => {
        const pairKey = getFormulationPairKey(entry.rule.itemA, entry.rule.itemB);
        if (!overwriteExisting && existingFormulationPairs.has(pairKey)) {
          return;
        }
        writtenCount += 1;
        seededRules.push({
          id: `local_fm_${entry.asciiA}_${entry.asciiB}`,
          ruleType: 'formulation',
          itemA: entry.rule.itemA,
          itemB: entry.rule.itemB,
          status: entry.rule.status,
          note: entry.rule.note,
        });
      });

      if (seededRules.length > 0) {
        setCompatibilityRules((prev) => {
          const replacedPairs = new Set(
            seededRules.map((r) => getFormulationPairKey(r.itemA, r.itemB))
          );
          const kept = prev.filter(
            (r) =>
              r.ruleType !== 'formulation' ||
              !replacedPairs.has(getFormulationPairKey(r.itemA, r.itemB))
          );
          return [...kept, ...seededRules];
        });
      }
      return writtenCount;
    },
    [firebaseUser, compatibilityRules]
  );

  const handleSeedActiveIngredientRules = useCallback(
    async (overwriteExisting: boolean = false): Promise<number> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const count = await seedActiveIngredientRules(
          activeUser.uid,
          compatibilityRules,
          overwriteExisting
        );
        if (count > 0) {
          void fetchCompatibilityRules(activeUser.uid)
            .then(setCompatibilityRules)
            .catch(() => {});
        }
        return count;
      }

      const existingAiPairs = new Set(
        compatibilityRules
          .filter((r) => r.ruleType === 'active_ingredient')
          .map((r) => getActiveIngredientPairKey(r.itemA, r.itemB))
      );
      let writtenCount = 0;
      const seededRules: CompatibilityRule[] = [];

      DEFAULT_ACTIVE_INGREDIENT_ENTRIES.forEach((entry) => {
        const pairKey = getActiveIngredientPairKey(entry.rule.itemA, entry.rule.itemB);
        if (!overwriteExisting && existingAiPairs.has(pairKey)) {
          return;
        }
        writtenCount += 1;
        seededRules.push({
          id: `local_ai_${entry.pairHash}`,
          ruleType: 'active_ingredient',
          itemA: entry.rule.itemA,
          itemB: entry.rule.itemB,
          status: entry.rule.status,
          note: entry.rule.note,
        });
      });

      if (seededRules.length > 0) {
        setCompatibilityRules((prev) => {
          const replacedPairs = new Set(
            seededRules.map((r) => getActiveIngredientPairKey(r.itemA, r.itemB))
          );
          const kept = prev.filter(
            (r) =>
              r.ruleType !== 'active_ingredient' ||
              !replacedPairs.has(getActiveIngredientPairKey(r.itemA, r.itemB))
          );
          return [...kept, ...seededRules];
        });
      }
      return writtenCount;
    },
    [firebaseUser, compatibilityRules]
  );

  const handleImportActiveIngredientCsv = useCallback(
    async (parsedRules: ParsedCompatibilityCsvRule[]): Promise<number> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const count = await importActiveIngredientRulesBatch(
          activeUser.uid,
          compatibilityRules,
          parsedRules
        );
        if (count > 0) {
          void fetchCompatibilityRules(activeUser.uid)
            .then(setCompatibilityRules)
            .catch(() => {});
        }
        return count;
      }

      if (parsedRules.length === 0) return 0;
      let writtenCount = 0;
      setCompatibilityRules((prev) => {
        const byPair = new Map<string, CompatibilityRule>();
        const others: CompatibilityRule[] = [];
        prev.forEach((r) => {
          if (r.ruleType === 'active_ingredient') {
            byPair.set(getActiveIngredientPairKey(r.itemA, r.itemB), r);
          } else {
            others.push(r);
          }
        });
        parsedRules.forEach((row, idx) => {
          const itemA = row.itemA.trim().slice(0, 160);
          const itemB = row.itemB.trim().slice(0, 160);
          if (!itemA || !itemB) return;
          const pairKey = getActiveIngredientPairKey(itemA, itemB);
          const existing = byPair.get(pairKey);
          byPair.set(pairKey, {
            id: existing?.id || `local_ai_csv_${Date.now()}_${idx}`,
            ruleType: 'active_ingredient',
            itemA,
            itemB,
            status: row.status,
            note: row.note?.trim().slice(0, 400) || undefined,
          });
          writtenCount += 1;
        });
        return [...others, ...Array.from(byPair.values())];
      });
      return writtenCount || parsedRules.length;
    },
    [firebaseUser, compatibilityRules]
  );

  const handleDeleteCompatibilityRule = useCallback(
    async (ruleId: string) => {
      if (isBuiltInCompatibilityRuleId(ruleId)) return;
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !ruleId.startsWith('local_')) {
        await deleteCompatibilityRule(ruleId);
      }
      setCompatibilityRules((prev) => prev.filter((r) => r.id !== ruleId));
    },
    [firebaseUser]
  );

  const handleSaveProductFormulation = useCallback(
    async (productName: string, formulation: string) => {
      const existing = productFormulations.find(
        (m) => m.productName.trim().toLowerCase() === productName.trim().toLowerCase()
      );
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const saved = await saveProductFormulation(
          activeUser.uid,
          productName,
          formulation,
          existing?.id
        );
        setProductFormulations((prev) => {
          const filtered = prev.filter((m) => m.id !== saved.id);
          return [...filtered, saved].sort((a, b) =>
            a.productName.localeCompare(b.productName, 'uk')
          );
        });
        return;
      }

      const cleanName = productName.trim().slice(0, 160);
      const cleanFormulation = formulation.trim().slice(0, 40);
      if (!cleanName || !cleanFormulation) {
        throw new Error('Назва препарату та формуляція обов’язкові.');
      }
      const nextEntry: ProductFormulationMapping = {
        id: existing?.id || `local_pf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        productName: cleanName,
        formulation: cleanFormulation,
      };
      setProductFormulations((prev) => {
        const filtered = prev.filter((m) => m.id !== nextEntry.id);
        return [...filtered, nextEntry].sort((a, b) =>
          a.productName.localeCompare(b.productName, 'uk')
        );
      });
    },
    [firebaseUser, productFormulations]
  );

  const handleDeleteProductFormulation = useCallback(
    async (mappingId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !mappingId.startsWith('local_')) {
        await deleteProductFormulation(mappingId);
      }
      setProductFormulations((prev) => prev.filter((m) => m.id !== mappingId));
    },
    [firebaseUser]
  );

  const handleSaveProductRotationLimit = useCallback(
    async (productName: string, maxApplications: number) => {
      const existing = productRotationLimits.find(
        (m) => m.productName.trim().toLowerCase() === productName.trim().toLowerCase()
      );
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const saved = await saveProductRotationLimit(
          activeUser.uid,
          productName,
          maxApplications,
          existing?.id
        );
        setProductRotationLimits((prev) => {
          const filtered = prev.filter((m) => m.id !== saved.id);
          return [...filtered, saved].sort((a, b) =>
            a.productName.localeCompare(b.productName, 'uk')
          );
        });
        return;
      }

      const cleanName = productName.trim().slice(0, 160);
      if (!cleanName) {
        throw new Error('Назва препарату обов’язкова.');
      }
      const sanitizedMax = Number.isFinite(maxApplications)
        ? Math.max(1, Math.min(MAX_ALLOWED_APPLICATIONS_LIMIT, Math.round(maxApplications)))
        : DEFAULT_MAX_APPLICATIONS_PER_ROTATION;
      const nextEntry: ProductRotationLimitMapping = {
        id: existing?.id || `local_prl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        productName: cleanName,
        maxApplications: sanitizedMax,
      };
      setProductRotationLimits((prev) => {
        const filtered = prev.filter((m) => m.id !== nextEntry.id);
        return [...filtered, nextEntry].sort((a, b) =>
          a.productName.localeCompare(b.productName, 'uk')
        );
      });
    },
    [firebaseUser, productRotationLimits]
  );

  const handleDeleteProductRotationLimit = useCallback(
    async (limitId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !limitId.startsWith('local_')) {
        await deleteProductRotationLimit(limitId);
      }
      setProductRotationLimits((prev) => prev.filter((l) => l.id !== limitId));
    },
    [firebaseUser]
  );

  const handleSaveProductPrice = useCallback(
    async (input: SaveProductPriceInput, existingId?: string) => {
      const targetFarmId = input.farmId ?? activeFarmScopeId;
      const scopedInput: SaveProductPriceInput = {
        ...input,
        farmId: targetFarmId,
      };
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const match =
          existingId ||
          productPrices.find(
            (p) => p.productName.trim().toLowerCase() === input.productName.trim().toLowerCase()
          )?.id;
        const saved = await saveProductPrice(activeUser.uid, scopedInput, match);
        setAllProductPrices((prev) => {
          const filtered = prev.filter((p) => p.id !== saved.id);
          return [...filtered, saved].sort((a, b) =>
            a.productName.localeCompare(b.productName, 'uk')
          );
        });
        return;
      }

      // Session-local update scoped to active farm
      setAllProductPrices((prev) => {
        const key = input.productName.trim().toLowerCase();
        const existingIdx = prev.findIndex(
          (p) =>
            (existingId && p.id === existingId) ||
            (doesRecordBelongToFarm(p.farmId, activeFarmProfile) &&
              p.productName.trim().toLowerCase() === key)
        );
        const nextEntry: ProductPriceEntry = {
          id: existingIdx >= 0 ? prev[existingIdx].id : `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          farmId: targetFarmId,
          productName: input.productName.trim(),
          price: Math.round(input.price * 100) / 100,
          currency: input.currency || 'UAH',
          packAmount: input.packAmount,
          packUnit: input.packUnit,
          sourceType: input.sourceType,
          sourceName: input.sourceName,
          sourceUrl: input.sourceUrl,
          matchedTitle: input.matchedTitle,
          updatedAtMs: Date.now(),
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextEntry;
          return copy.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
        }
        return [...prev, nextEntry].sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
    },
    [firebaseUser, productPrices, activeFarmScopeId, activeFarmProfile]
  );

  const handleSaveProductPricesBatch = useCallback(
    async (items: SaveProductPriceInput[]): Promise<number> => {
      if (items.length === 0) return 0;
      const scopedItems = items.map((item) => ({
        ...item,
        farmId: item.farmId ?? activeFarmScopeId,
      }));
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const count = await saveProductPricesBatch(activeUser.uid, scopedItems, productPrices);
        if (count > 0) {
          void fetchProductPrices(activeUser.uid)
            .then(setAllProductPrices)
            .catch(() => {});
        }
        return count;
      }

      setAllProductPrices((prev) => {
        const otherFarms: ProductPriceEntry[] = [];
        const activeFarmMap = new Map<string, ProductPriceEntry>();
        prev.forEach((p) => {
          if (doesRecordBelongToFarm(p.farmId, activeFarmProfile)) {
            activeFarmMap.set(p.productName.trim().toLowerCase(), p);
          } else {
            otherFarms.push(p);
          }
        });
        scopedItems.forEach((item, idx) => {
          const key = item.productName.trim().toLowerCase();
          if (!key) return;
          const prevEntry = activeFarmMap.get(key);
          activeFarmMap.set(key, {
            id: prevEntry?.id || `local_${Date.now()}_${idx}`,
            farmId: item.farmId,
            productName: item.productName.trim(),
            price: Math.round(item.price * 100) / 100,
            currency: item.currency || 'UAH',
            packAmount: item.packAmount,
            packUnit: item.packUnit,
            sourceType: item.sourceType,
            sourceName: item.sourceName,
            sourceUrl: item.sourceUrl,
            matchedTitle: item.matchedTitle,
            updatedAtMs: Date.now(),
          });
        });
        return [...otherFarms, ...Array.from(activeFarmMap.values())].sort((a, b) =>
          a.productName.localeCompare(b.productName, 'uk')
        );
      });
      return items.length;
    },
    [firebaseUser, productPrices, activeFarmScopeId, activeFarmProfile]
  );

  const handleDeleteProductPrice = useCallback(
    async (priceId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !priceId.startsWith('local_')) {
        await deleteProductPrice(priceId);
      }
      setAllProductPrices((prev) => prev.filter((p) => p.id !== priceId));
    },
    [firebaseUser]
  );

  const handleSaveProductStock = useCallback(
    async (input: SaveProductStockInput, existingId?: string) => {
      const targetFarmId = input.farmId ?? activeFarmScopeId;
      const scopedInput: SaveProductStockInput = {
        ...input,
        farmId: targetFarmId,
      };
      const clean = sanitizeProductStockInput(scopedInput);
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const match =
          existingId ||
          productStock.find(
            (s) => s.productName.trim().toLowerCase() === clean.productName.trim().toLowerCase()
          )?.id;
        const saved = await saveProductStock(activeUser.uid, scopedInput, match);
        setAllProductStock((prev) => {
          const filtered = prev.filter((s) => s.id !== saved.id);
          return [...filtered, saved].sort((a, b) =>
            a.productName.localeCompare(b.productName, 'uk')
          );
        });
        return;
      }

      setAllProductStock((prev) => {
        const key = clean.productName.trim().toLowerCase();
        const existingIdx = prev.findIndex(
          (s) =>
            (existingId && s.id === existingId) ||
            (doesRecordBelongToFarm(s.farmId, activeFarmProfile) &&
              s.productName.trim().toLowerCase() === key)
        );
        const nextEntry: ProductStockEntry = {
          id:
            existingIdx >= 0
              ? prev[existingIdx].id
              : `local_ps_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          farmId: targetFarmId,
          productName: clean.productName,
          quantity: clean.quantity,
          unit: clean.unit,
          batchNote: clean.batchNote,
          updatedAtMs: Date.now(),
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextEntry;
          return copy.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
        }
        return [...prev, nextEntry].sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
    },
    [firebaseUser, productStock, activeFarmScopeId, activeFarmProfile]
  );

  const handleSaveProductStockBatch = useCallback(
    async (items: SaveProductStockInput[]): Promise<number> => {
      if (items.length === 0) return 0;
      const scopedItems = items.map((item) => ({
        ...item,
        farmId: item.farmId ?? activeFarmScopeId,
      }));
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const written = await saveProductStockBatch(activeUser.uid, scopedItems, productStock);
        const refreshed = await fetchProductStock(activeUser.uid);
        setAllProductStock(refreshed);
        return written;
      }

      let writtenCount = 0;
      setAllProductStock((prev) => {
        const nextList = [...prev];
        scopedItems.forEach((rawItem) => {
          const clean = sanitizeProductStockInput(rawItem);
          const key = clean.productName.trim().toLowerCase();
          const existingIdx = nextList.findIndex(
            (s) =>
              (rawItem.id && s.id === rawItem.id) ||
              (doesRecordBelongToFarm(s.farmId, activeFarmProfile) &&
                s.productName.trim().toLowerCase() === key)
          );
          const nextEntry: ProductStockEntry = {
            id:
              existingIdx >= 0
                ? nextList[existingIdx].id
                : `local_ps_${Date.now()}_${writtenCount}_${Math.random().toString(36).slice(2, 6)}`,
            farmId: clean.farmId,
            productName: clean.productName,
            quantity: clean.quantity,
            unit: clean.unit,
            batchNote: clean.batchNote,
            updatedAtMs: Date.now(),
          };
          if (existingIdx >= 0) {
            nextList[existingIdx] = nextEntry;
          } else {
            nextList.push(nextEntry);
          }
          writtenCount += 1;
        });
        return nextList.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
      return writtenCount;
    },
    [firebaseUser, productStock, activeFarmScopeId, activeFarmProfile]
  );

  const handleDeleteProductStock = useCallback(
    async (stockId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !stockId.startsWith('local_')) {
        await deleteProductStock(stockId);
      }
      setAllProductStock((prev) => prev.filter((s) => s.id !== stockId));
    },
    [firebaseUser]
  );

  const handleSaveCustomProduct = useCallback(
    async (input: SaveCustomProductInput, existingId?: string) => {
      const clean = sanitizeCustomProductInput(input);
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const match =
          existingId ||
          input.id ||
          customProducts.find(
            (p) =>
              p.productName.trim().toLowerCase() === clean.productName.trim().toLowerCase() &&
              p.productType === clean.productType
          )?.id;
        const saved = await saveCustomProduct(activeUser.uid, input, match);
        setCustomProducts((prev) => {
          const filtered = prev.filter((p) => p.id !== saved.id);
          return [...filtered, saved].sort((a, b) =>
            a.productName.localeCompare(b.productName, 'uk')
          );
        });
        return;
      }

      // Session-local update when signed in with local password only
      setCustomProducts((prev) => {
        const key = `${clean.productName.trim().toLowerCase()}::${clean.productType}`;
        const existingIdx = prev.findIndex(
          (p) =>
            (existingId && p.id === existingId) ||
            (input.id && p.id === input.id) ||
            `${p.productName.trim().toLowerCase()}::${p.productType}` === key
        );
        const nextEntry: CustomProductEntry = {
          id:
            existingIdx >= 0
              ? prev[existingIdx].id
              : `local_cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          ...clean,
          updatedAtMs: Date.now(),
        };
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = nextEntry;
          return copy.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
        }
        return [...prev, nextEntry].sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
    },
    [firebaseUser, customProducts]
  );

  const handleSaveCustomProductsBatch = useCallback(
    async (items: SaveCustomProductInput[]): Promise<number> => {
      if (items.length === 0) return 0;
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const count = await saveCustomProductsBatch(activeUser.uid, items, customProducts);
        if (count > 0) {
          void fetchCustomProducts(activeUser.uid)
            .then(setCustomProducts)
            .catch(() => {});
        }
        return count;
      }

      let savedCount = 0;
      setCustomProducts((prev) => {
        const map = new Map<string, CustomProductEntry>();
        prev.forEach((p) => {
          map.set(`${p.productName.trim().toLowerCase()}::${p.productType}`, p);
        });
        items.forEach((item, idx) => {
          const existing = map.get(`${item.productName.trim().toLowerCase()}::${item.productType}`);
          const mergedCrops = existing
            ? Array.from(new Set([...existing.crops, ...item.crops]))
            : item.crops;
          const clean = sanitizeCustomProductInput({ ...item, crops: mergedCrops });
          const key = `${clean.productName.trim().toLowerCase()}::${clean.productType}`;
          map.set(key, {
            id: existing?.id || `local_cp_${Date.now()}_${idx}`,
            ...clean,
            updatedAtMs: Date.now(),
          });
          savedCount += 1;
        });
        return Array.from(map.values()).sort((a, b) =>
          a.productName.localeCompare(b.productName, 'uk')
        );
      });
      return savedCount || items.length;
    },
    [firebaseUser, customProducts]
  );

  const handleDeleteCustomProduct = useCallback(
    async (productId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !productId.startsWith('local_')) {
        await deleteCustomProduct(productId);
      }
      setCustomProducts((prev) => prev.filter((p) => p.id !== productId));
    },
    [firebaseUser]
  );

  const handleCreateOperationalPlan = useCallback(
    async (planData: Omit<OperationalPlan, 'id'>): Promise<OperationalPlan> => {
      const basePlan = allSavedPlanById.get(planData.basePlanId);
      const scopedPlanData: Omit<OperationalPlan, 'id'> = {
        ...planData,
        farmId: planData.farmId || basePlan?.farmId || activeFarmScopeId,
      };
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return createOperationalPlan(activeUser.uid, scopedPlanData);
      }

      const localEntry: OperationalPlan = {
        ...JSON.parse(JSON.stringify(scopedPlanData)),
        id: `local_op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      setAllOperationalPlans((prev) => [localEntry, ...prev]);
      return localEntry;
    },
    [firebaseUser, allSavedPlanById, activeFarmScopeId]
  );

  const handleUpdateOperationalPlan = useCallback(
    async (operationalPlanId: string, planData: Omit<OperationalPlan, 'id'>): Promise<void> => {
      const existingOp = allOperationalPlans.find((op) => op.id === operationalPlanId);
      const scopedPlanData: Omit<OperationalPlan, 'id'> = {
        ...planData,
        farmId: existingOp?.farmId || planData.farmId || activeFarmScopeId,
      };
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !operationalPlanId.startsWith('local_')) {
        await updateOperationalPlan(activeUser.uid, operationalPlanId, scopedPlanData);
        return;
      }

      setAllOperationalPlans((prev) =>
        prev.map((existing) =>
          existing.id === operationalPlanId
            ? {
                ...JSON.parse(JSON.stringify(scopedPlanData)),
                id: operationalPlanId,
                createdAtMs: existing.createdAtMs || Date.now(),
                updatedAtMs: Date.now(),
              }
            : existing
        )
      );
    },
    [firebaseUser, allOperationalPlans, activeFarmScopeId]
  );

  const handleDeleteOperationalPlan = useCallback(
    async (operationalPlanId: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !operationalPlanId.startsWith('local_')) {
        if (inFlightOpDeletesRef.current.has(operationalPlanId)) {
          return;
        }
        inFlightOpDeletesRef.current.add(operationalPlanId);
        cleanedOrphanOpIdsRef.current.add(operationalPlanId);
        try {
          await deleteOperationalPlan(operationalPlanId);
        } catch (err) {
          cleanedOrphanOpIdsRef.current.delete(operationalPlanId);
          throw err;
        } finally {
          inFlightOpDeletesRef.current.delete(operationalPlanId);
        }
      } else {
        setAllOperationalPlans((prev) => prev.filter((p) => p.id !== operationalPlanId));
      }
    },
    [firebaseUser]
  );

  const handleCreateProcurementRequest = useCallback(
    async (input: CreateProcurementRequestInput): Promise<ProcurementRequest> => {
      const scopedInput: CreateProcurementRequestInput = {
        ...input,
        farmId: input.farmId || activeFarmScopeId,
      };
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return createProcurementRequest(activeUser.uid, scopedInput);
      }

      const localEntry: ProcurementRequest = {
        ...JSON.parse(JSON.stringify(scopedInput)),
        id: `local_pr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        status: 'pending',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      setAllProcurementRequests((prev) => [localEntry, ...prev]);
      return localEntry;
    },
    [firebaseUser, activeFarmScopeId]
  );

  const handleUpdateProcurementRequestStatus = useCallback(
    async (
      requestId: string,
      status: ProcurementRequestStatus,
      stockRestockedAtMs?: number
    ): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !requestId.startsWith('local_')) {
        await updateProcurementRequestStatus(requestId, status, stockRestockedAtMs);
        return;
      }

      setAllProcurementRequests((prev) =>
        prev.map((req) =>
          req.id === requestId
            ? {
                ...req,
                status,
                stockRestockedAtMs:
                  status === 'received' && typeof stockRestockedAtMs === 'number'
                    ? stockRestockedAtMs
                    : req.stockRestockedAtMs,
                updatedAtMs: Date.now(),
              }
            : req
        )
      );
    },
    [firebaseUser]
  );

  const handleDeleteProcurementRequest = useCallback(
    async (requestId: string): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !requestId.startsWith('local_')) {
        await deleteProcurementRequest(requestId);
      } else {
        setAllProcurementRequests((prev) => prev.filter((r) => r.id !== requestId));
      }
    },
    [firebaseUser]
  );

  const handleOpenBaseLevelFromSidebar = useCallback(() => {
    setConfirmDiscardDraft(false);
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('builder');
    setCurrentPage('builder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleDiscardBuilderDraft = useCallback(() => {
    setConfirmDiscardDraft(false);
    setIsStartNewPromptOpen(false);
    builderNavControlsRef.current?.discardDraft();
    setActiveBuilderDraft(null);
  }, []);

  const handleStartFreshBuilderSystem = useCallback(() => {
    setConfirmDiscardDraft(false);
    setIsStartNewPromptOpen(false);
    setLandingForwardSection(null);
    setRequestedPlanningLevel(null);
    setRequestedBuilderSection(null);
    if (builderNavControlsRef.current) {
      builderNavControlsRef.current.startNewSystem();
      setActiveBuilderDraft(null);
      setCurrentPage('builder');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('builder');
      setCurrentPage('builder');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleStartBuilderFromLanding = useCallback(() => {
    if (activeBuilderDraft?.isUnsaved) {
      setConfirmDiscardDraft(false);
      setIsStartNewPromptOpen(true);
      return;
    }
    if (activeBuilderDraft) {
      handleStartFreshBuilderSystem();
      return;
    }
    handleOpenBaseLevelFromSidebar();
  }, [activeBuilderDraft, handleStartFreshBuilderSystem, handleOpenBaseLevelFromSidebar]);

  const handleOpenOperationalLevelFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedBuilderSection(null);
    setRequestedPlanningLevel('operational');
    setCurrentPage('builder');
  }, []);

  const handleOpenTemplatesFromSidebarDirect = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('templates');
    setCurrentPage('builder');
  }, []);

  const handleRestartOnboardingGuide = useCallback(
    (mode: OnboardingGuideMode) => {
      setIsSidebarOpen(false);
      if (mode === 'schedules') {
        handleOpenOperationalLevelFromSidebar();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setManualActiveGuide('schedules');
        return;
      }
      if (mode === 'templates') {
        handleOpenTemplatesFromSidebarDirect();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setManualActiveGuide('templates');
        return;
      }
      if (currentPage === 'builder' && builderOnboardingStage === 'results') {
        setManualActiveGuide('creation');
        return;
      }
      setCurrentPage('landing');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      setManualActiveGuide('creation');
    },
    [
      currentPage,
      builderOnboardingStage,
      handleOpenOperationalLevelFromSidebar,
      handleOpenTemplatesFromSidebarDirect,
    ]
  );

  const handleOpenCompatibilityDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('compatibilityDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenPriceDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('priceDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenStockDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('stockDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenProductDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('productDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenPestsDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('pestsDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenDiseasesDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('diseasesDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenWeedsDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('weedsDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenThreatsDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('threatsDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenStateRegistryDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('stateRegistryDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenEuRegistryDbFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('euRegistryDb');
    setCurrentPage('builder');
  }, []);

  const handleOpenTemplatesFromSidebar = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('templates');
    setCurrentPage('builder');
  }, []);

  const handleOpenSystemsAnalytics = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('systemsAnalytics');
    setCurrentPage('builder');
  }, []);

  const handleOpenSavedPlans = useCallback(() => {
    setLandingForwardSection(null);
    setRequestedPlanningLevel('base');
    setRequestedBuilderSection('savedSystems');
    setCurrentPage('builder');
  }, []);

  const handleRequestedSectionHandled = useCallback(() => {
    setRequestedBuilderSection(null);
  }, []);

  const handleRequestedPlanningLevelHandled = useCallback(() => {
    setRequestedPlanningLevel(null);
  }, []);

  const renderCurrentPage = () => {
    const shouldMountBuilder = hasMountedBuilder || currentPage === 'builder';

    return (
      <>
        {shouldMountBuilder && (
          <div className={currentPage === 'builder' ? 'block' : 'hidden'}>
            <CollectiveAgronomistPage
              onBackToLanding={() => {
                setLandingForwardSection(builderActiveSection);
                setCurrentPage('landing');
              }}
              onSavePlan={handleSavePlan}
              onUpdatePlan={handleUpdateSavedPlan}
              savedPlans={savedPlans}
              savedTemplates={savedTemplates}
              isTemplatesLoading={isTemplatesLoading}
              templatesError={templatesError}
              onSaveTemplate={handleSaveTemplate}
              onUpdateTemplate={handleUpdateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onImportMultiplePlans={handleImportMultiplePlans}
              onShowConsolidated={handleOpenSavedPlans}
              loadPlanRequest={loadPlanRequest}
              onLoadPlanHandled={onLoadPlanHandled}
              onLoadPlan={handleLoadPlan}
              onDeletePlan={handleDeletePlan}
              onTogglePlanLock={handleTogglePlanLock}
              firebaseUser={firebaseUser}
              isDbLoading={isDbLoading}
              dbError={dbError}
              onSignInGoogle={handleRequestGoogleSignIn}
              compatibilityDb={compatibilityDb}
              isCompatLoading={isCompatLoading}
              compatError={compatError}
              onSaveCompatibilityRule={handleSaveCompatibilityRule}
              onSeedFormulationMatrix={handleSeedFormulationMatrix}
              onSeedActiveIngredientRules={handleSeedActiveIngredientRules}
              onImportActiveIngredientCsv={handleImportActiveIngredientCsv}
              onDeleteCompatibilityRule={handleDeleteCompatibilityRule}
              onSaveProductFormulation={handleSaveProductFormulation}
              onDeleteProductFormulation={handleDeleteProductFormulation}
              onSaveProductRotationLimit={handleSaveProductRotationLimit}
              onDeleteProductRotationLimit={handleDeleteProductRotationLimit}
              productPrices={productPrices}
              isPricesLoading={isPricesLoading}
              pricesError={pricesError}
              onSaveProductPrice={handleSaveProductPrice}
              onSaveProductPricesBatch={handleSaveProductPricesBatch}
              onDeleteProductPrice={handleDeleteProductPrice}
              productStock={productStock}
              isStockLoading={isStockLoading}
              stockError={stockError}
              onSaveProductStock={handleSaveProductStock}
              onSaveProductStockBatch={handleSaveProductStockBatch}
              onDeleteProductStock={handleDeleteProductStock}
              customProducts={customProducts}
              isCustomProductsLoading={isCustomProductsLoading}
              customProductsError={customProductsError}
              onSaveCustomProduct={handleSaveCustomProduct}
              onSaveCustomProductsBatch={handleSaveCustomProductsBatch}
              onDeleteCustomProduct={handleDeleteCustomProduct}
              requestedSection={requestedBuilderSection}
              onRequestedSectionHandled={handleRequestedSectionHandled}
              requestedPlanningLevel={requestedPlanningLevel}
              onRequestedPlanningLevelHandled={handleRequestedPlanningLevelHandled}
              onActiveSectionChange={setBuilderActiveSection}
              onNavHistoryChange={setNavHistoryState}
              navControlsRef={builderNavControlsRef}
              operationalPlans={activeOperationalPlans}
              isOperationalLoading={isOperationalLoading}
              operationalError={operationalError}
              onCreateOperationalPlan={handleCreateOperationalPlan}
              onUpdateOperationalPlan={handleUpdateOperationalPlan}
              onDeleteOperationalPlan={handleDeleteOperationalPlan}
              procurementRequests={procurementRequests}
              isProcurementLoading={isProcurementLoading}
              procurementError={procurementError}
              onCreateProcurementRequest={handleCreateProcurementRequest}
              onUpdateProcurementRequestStatus={handleUpdateProcurementRequestStatus}
              onDeleteProcurementRequest={handleDeleteProcurementRequest}
              unsavedGuardRef={unsavedGuardRef}
              activeFarmProfile={activeFarmProfile}
              farmSwitchRevision={farmSwitchRevision}
              onOpenFarmManager={() => setIsFarmModalOpen(true)}
              fields={activeFarmFields}
              fieldSeasons={activeFarmFieldSeasons}
              initialFieldDraftRequest={initialFieldDraftRequest}
              onInitialFieldDraftHandled={handleInitialFieldDraftHandled}
              onOpenFieldsPage={() => handleNavigation('fields')}
              onLinkBasePlanToFieldSeason={handleLinkBasePlanToFieldSeason}
              onLinkOperationalPlanToFieldSeason={handleLinkOperationalPlanToFieldSeason}
              onPromoteBasePlanToFieldPassport={handlePromoteBasePlanToFieldPassport}
              forecastAdjustments={activeForecastAdjustments}
              onSaveForecastAdjustment={handleSaveForecastAdjustment}
              onPromoteOpPlanToFieldPassport={handlePromoteOpPlanToFieldPassport}
              isVisible={currentPage === 'builder'}
              onActiveDraftChange={setActiveBuilderDraft}
              onOnboardingStageChange={setBuilderOnboardingStage}
              isAdmin={isAdminUser}
              cloudUserUid={cloudUserUid}
              onQuotaExceeded={() => setFirestoreQuotaExceeded(true)}
            />
          </div>
        )}
        {currentPage === 'fields' && (
          <FieldPassportsPage
            activeFarmProfile={activeFarmProfile}
            fields={activeFarmFields}
            seasons={activeFarmFieldSeasons}
            activeFieldId={activeFieldId}
            savedPlans={savedPlans}
            operationalPlans={activeOperationalPlans}
            isLoading={isFieldsLoading}
            error={fieldsError}
            onSelectActiveField={handleSelectActiveField}
            onCreateField={handleCreateField}
            onUpdateField={handleUpdateField}
            onDeleteField={handleDeleteField}
            onCreateSeason={handleCreateSeason}
            onUpdateSeason={handleUpdateSeason}
            onDeleteSeason={handleDeleteSeason}
            onLinkBasePlan={handleLinkBasePlanToFieldSeason}
            onLinkOperationalPlan={handleLinkOperationalPlanToFieldSeason}
            onPromoteBasePlanToFieldPassport={handlePromoteBasePlanToFieldPassport}
            onPromoteOpPlanToFieldPassport={handlePromoteOpPlanToFieldPassport}
            onOpenFarmManager={() => setIsFarmModalOpen(true)}
            onOpenBuilderForField={handleOpenBuilderForField}
          />
        )}
        {currentPage === 'crops' && (
          <CropsReferencePage
            onOpenBuilderForCrop={() => handleNavigation('builder')}
            customProducts={customProducts}
            isAdmin={isAdminUser}
            cloudUserUid={cloudUserUid}
            onQuotaExceeded={() => setFirestoreQuotaExceeded(true)}
          />
        )}
        {currentPage === 'about' && (
          <AboutProgramPage
            onOpenBuilder={handleOpenBaseLevelFromSidebar}
            onOpenSchedules={handleOpenOperationalLevelFromSidebar}
            onOpenAnalytics={handleOpenSystemsAnalytics}
            onOpenTemplates={handleOpenTemplatesFromSidebar}
            onOpenStockDb={handleOpenStockDbFromSidebar}
            onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
            onOpenStateRegistryDb={handleOpenStateRegistryDbFromSidebar}
            onOpenEuRegistryDb={handleOpenEuRegistryDbFromSidebar}
            onOpenFarmManager={() => setIsFarmModalOpen(true)}
          />
        )}
        {currentPage === 'chat' && (
          <CommunityChatPage
            firebaseUser={firebaseUser}
            userProfile={activeUserProfile}
            activeFarmProfile={activeFarmProfile}
            isCloudAuthenticated={isCloudAuthenticated}
            isGoogleSigningIn={isGoogleSigningIn}
            onSignInGoogle={handleRequestGoogleSignIn}
            onQuotaExceeded={() => setFirestoreQuotaExceeded(true)}
          />
        )}
        {currentPage === 'landing' && (
          <LandingPage
            onStartBuilder={handleStartBuilderFromLanding}
            onOpenSystemsAnalytics={handleOpenSystemsAnalytics}
            onOpenWeeklySchedules={handleOpenOperationalLevelFromSidebar}
            onOpenStockDb={handleOpenStockDbFromSidebar}
            onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
            onOpenPriceDb={handleOpenPriceDbFromSidebar}
            onOpenProductDb={handleOpenProductDbFromSidebar}
            onOpenPestsDb={handleOpenPestsDbFromSidebar}
            onOpenDiseasesDb={handleOpenDiseasesDbFromSidebar}
            onOpenWeedsDb={handleOpenWeedsDbFromSidebar}
            onOpenThreatsDb={handleOpenThreatsDbFromSidebar}
            onOpenStateRegistryDb={handleOpenStateRegistryDbFromSidebar}
            onOpenEuRegistryDb={handleOpenEuRegistryDbFromSidebar}
            savedPlansCount={savedPlans.length}
            operationalPlansCount={activeOperationalPlans.length}
            compatibilityRulesCount={effectiveCompatibilityRulesCount}
            pricedProductsCount={productPrices.length}
            stockPositionsCount={productStock.filter((s) => s.quantity > 0).length}
            totalCatalogProductsCount={totalCatalogProductsCount}
            customProductsCount={customProducts.length}
            pestsDbCount={DEFAULT_PESTS_COUNT}
            diseasesDbCount={DEFAULT_DISEASES_COUNT}
            weedsDbCount={DEFAULT_COMPILED_WEEDS_COUNT}
            threatsDbCount={DEFAULT_DISEASES_COUNT + DEFAULT_PESTS_COUNT + DEFAULT_COMPILED_WEEDS_COUNT}
            stateRegistryCount={TOTAL_STATE_REGISTRY_COUNT}
            euRegistryCount={TOTAL_EU_SUBSTANCES_COUNT}
          />
        )}
      </>
    );
  };

  const activeSection: AppSection =
    currentPage === 'landing'
      ? 'landing'
      : currentPage === 'fields'
        ? 'fields'
        : currentPage === 'crops'
          ? 'crops'
          : currentPage === 'about'
            ? 'about'
            : currentPage === 'chat'
              ? 'chat'
              : builderActiveSection;

  useEffect(() => {
    if (!isAuthReady || !isCloudAuthenticated || isAdminUser || !firebaseUser || firestoreQuotaExceeded) return;
    const record = () => {
      if (document.visibilityState === 'visible') {
        void recordCropActivity(firebaseUser, activeSection).catch(() => { /* Analytics must never block the app. */ });
      }
    };
    record();
    document.addEventListener('visibilitychange', record);
    window.addEventListener('focus', record);
    return () => {
      document.removeEventListener('visibilitychange', record);
      window.removeEventListener('focus', record);
    };
  }, [firebaseUser, isAdminUser, isAuthReady, isCloudAuthenticated, activeSection, firestoreQuotaExceeded]);

  const canShowOnboardingOverlay =
    isAuthReady &&
    !isFirstVisitHintOpen &&
    !isStartNewPromptOpen &&
    !isProfileModalOpen &&
    !isFarmModalOpen &&
    !isAboutModalOpen &&
    !isAskModalOpen &&
    !isSupportModalOpen;

  const effectiveActiveGuide: OnboardingGuideMode | null = useMemo(() => {
    if (!canShowOnboardingOverlay) return null;
    if (manualActiveGuide) return manualActiveGuide;
    if (isDemoMode) return null;
    if (currentPage === 'builder' && builderOnboardingStage === 'schedules') {
      return onboardingDone.schedules ? null : 'schedules';
    }
    if (currentPage === 'builder' && builderOnboardingStage === 'templates') {
      return onboardingDone.templates ? null : 'templates';
    }
    if (
      currentPage === 'landing' ||
      (currentPage === 'builder' &&
        (builderOnboardingStage === 'plot' ||
          builderOnboardingStage === 'crop' ||
          builderOnboardingStage === 'problem' ||
          builderOnboardingStage === 'modal' ||
          builderOnboardingStage === 'results'))
    ) {
      return onboardingDone.creation ? null : 'creation';
    }
    return null;
  }, [
    canShowOnboardingOverlay,
    manualActiveGuide,
    isDemoMode,
    currentPage,
    builderOnboardingStage,
    onboardingDone,
  ]);

  const isAnyGuideShowing = effectiveActiveGuide !== null;

  if (!isAuthReady || (!isCloudAuthenticated && (showAuthGate || isUnverifiedCloudAccount))) {
    return (
      <AuthGateScreen
        isAuthReady={isAuthReady}
        firebaseUser={firebaseUser}
        rememberedAccounts={rememberedGoogleAccounts}
        browserLocalProfiles={bindableLocalAccounts}
        oauthClientId={FIREBASE_OAUTH_CLIENT_ID}
        isGoogleSigningIn={isGoogleSigningIn}
        authError={googleAuthError}
        isDarkMode={themeMode === 'dark'}
        onToggleThemeMode={handleToggleThemeMode}
        onSignInGoogle={handleSignInWithGoogle}
        onSignInGoogleIdToken={handleSignInWithGoogleIdToken}
        onRemoveRememberedAccount={handleRemoveRememberedAccount}
        onLogout={handleLogout}
        onEnterDemoMode={!isUnverifiedCloudAccount ? handleEnterDemoMode : undefined}
      />
    );
  }

  return (
    <div
      id="agro-viewport-shell"
      className={`flex flex-col min-h-screen min-h-dvh bg-gray-50 dark:bg-[#080d1a] text-slate-900 dark:text-slate-100 transition-colors duration-150 ${
        isVirtualLandscape ? 'agro-virtual-landscape' : ''
      }`}
    >
      <Header 
        activeSection={activeSection}
        canGoBack={currentPage === 'builder' ? navHistoryState.canGoBack : currentPage === 'about' || currentPage === 'chat' || currentPage === 'crops' || currentPage === 'fields'}
        canGoForward={
          currentPage === 'builder'
            ? navHistoryState.canGoForward
            : landingForwardSection !== null
        }
        savedPlansCount={savedPlans.length}
        fieldsCount={activeFarmFields.length}
        stockPositionsCount={stockPositionsCount}
        compatibilityRulesCount={effectiveCompatibilityRulesCount}
        pricedProductsCount={productPrices.length}
        totalCatalogProductsCount={totalCatalogProductsCount}
        pestsDbCount={DEFAULT_PESTS_COUNT}
        diseasesDbCount={DEFAULT_DISEASES_COUNT}
        weedsDbCount={DEFAULT_COMPILED_WEEDS_COUNT}
        threatsDbCount={DEFAULT_DISEASES_COUNT + DEFAULT_PESTS_COUNT + DEFAULT_COMPILED_WEEDS_COUNT}
        stateRegistryCount={TOTAL_STATE_REGISTRY_COUNT}
        euRegistryCount={TOTAL_EU_SUBSTANCES_COUNT}
        farmProfiles={farmProfiles}
        activeFarmProfile={activeFarmProfile}
        onSelectFarmProfile={handleSelectFarmProfile}
        onRenameFarmProfile={handleRenameFarmProfile}
        onOpenFarmManager={() => setIsFarmModalOpen(true)}
        userProfile={activeUserProfile}
        firebaseUser={firebaseUser}
        isCloudAuthenticated={isCloudAuthenticated}
        isGoogleSigningIn={isGoogleSigningIn}
        onBackClick={handleHeaderBack}
        onForwardClick={handleHeaderForward}
        onHomeClick={() => handleNavigation('landing')}
        onOpenFields={() => handleNavigation('fields')}
        onOpenCrops={() => handleNavigation('crops')}
        onOpenBuilder={() => handleNavigation('builder')}
        onOpenSchedules={handleOpenOperationalLevelFromSidebar}
        onOpenAnalytics={handleOpenSystemsAnalytics}
        onOpenTemplates={handleOpenTemplatesFromSidebar}
        onOpenSavedPlans={handleOpenSavedPlans}
        onOpenStockDb={handleOpenStockDbFromSidebar}
        onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
        onOpenPriceDb={handleOpenPriceDbFromSidebar}
        onOpenProductDb={handleOpenProductDbFromSidebar}
        onOpenPestsDb={handleOpenPestsDbFromSidebar}
        onOpenDiseasesDb={handleOpenDiseasesDbFromSidebar}
        onOpenWeedsDb={handleOpenWeedsDbFromSidebar}
        onOpenThreatsDb={handleOpenThreatsDbFromSidebar}
        onOpenStateRegistryDb={handleOpenStateRegistryDbFromSidebar}
        onOpenEuRegistryDb={handleOpenEuRegistryDbFromSidebar}
        onOpenChat={() => handleNavigation('chat')}
        showChatIntroBeacon={
          !hasVisitedChat && activeSection !== 'chat' && !isAnyGuideShowing
        }
        onOpenAbout={() => handleNavigation('about')}
        onSignInGoogle={handleRequestGoogleSignIn}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onLogout={handleLogout}
        onMenuClick={() => setIsSidebarOpen(true)}
        isLandscapeMode={isLandscapeMode}
        onToggleLandscapeMode={handleToggleLandscapeMode}
        isDarkMode={themeMode === 'dark'}
        onToggleThemeMode={handleToggleThemeMode}
        activeBuilderDraft={activeBuilderDraft}
        onStartOnboardingGuide={handleRestartOnboardingGuide}
        isAdmin={isAdminUser}
        adminUniqueUsersCount={adminUsersStats?.totalUniqueUsers ?? null}
        adminActiveUsers30dCount={adminUsersStats?.activeLast30Days ?? null}
        isLoadingAdminStats={isLoadingAdminStats}
        adminStatsError={adminStatsError}
        onRefreshAdminStats={() => setIsAdminActivityOpen(true)}
      />
      <Sidebar 
        isOpen={isSidebarOpen}
        activeSection={activeSection}
        farmProfiles={farmProfiles}
        activeFarmProfile={activeFarmProfile}
        onSelectFarmProfile={handleSelectFarmProfile}
        onOpenFarmManager={() => setIsFarmModalOpen(true)}
        userProfile={activeUserProfile}
        firebaseUser={firebaseUser}
        isCloudAuthenticated={isCloudAuthenticated}
        onClose={() => setIsSidebarOpen(false)}
        onNavigate={handleNavigation}
        onOpenFields={() => handleNavigation('fields')}
        onOpenCrops={() => handleNavigation('crops')}
        onOpenSavedPlans={handleOpenSavedPlans}
        onOpenSystemsAnalytics={handleOpenSystemsAnalytics}
        fieldsCount={activeFarmFields.length}
        savedPlansCount={savedPlans.length}
        operationalPlansCount={activeOperationalPlans.length}
        templatesCount={savedTemplates.length}
        stockPositionsCount={stockPositionsCount}
        compatibilityRulesCount={effectiveCompatibilityRulesCount}
        pricedProductsCount={productPrices.length}
        totalCatalogProductsCount={totalCatalogProductsCount}
        pestsDbCount={DEFAULT_PESTS_COUNT}
        diseasesDbCount={DEFAULT_DISEASES_COUNT}
        weedsDbCount={DEFAULT_COMPILED_WEEDS_COUNT}
        threatsDbCount={DEFAULT_DISEASES_COUNT + DEFAULT_PESTS_COUNT + DEFAULT_COMPILED_WEEDS_COUNT}
        stateRegistryCount={TOTAL_STATE_REGISTRY_COUNT}
        euRegistryCount={TOTAL_EU_SUBSTANCES_COUNT}
        onOpenBaseLevel={handleOpenBaseLevelFromSidebar}
        onOpenOperationalLevel={handleOpenOperationalLevelFromSidebar}
        onOpenTemplates={handleOpenTemplatesFromSidebar}
        onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
        onOpenPriceDb={handleOpenPriceDbFromSidebar}
        onOpenStockDb={handleOpenStockDbFromSidebar}
        onOpenProductDb={handleOpenProductDbFromSidebar}
        onOpenPestsDb={handleOpenPestsDbFromSidebar}
        onOpenDiseasesDb={handleOpenDiseasesDbFromSidebar}
        onOpenWeedsDb={handleOpenWeedsDbFromSidebar}
        onOpenThreatsDb={handleOpenThreatsDbFromSidebar}
        onOpenStateRegistryDb={handleOpenStateRegistryDbFromSidebar}
        onOpenEuRegistryDb={handleOpenEuRegistryDbFromSidebar}
        onOpenChat={() => handleNavigation('chat')}
        showChatIntroBeacon={
          !hasVisitedChat && activeSection !== 'chat' && !isAnyGuideShowing
        }
        onShowAbout={() => handleNavigation('about')}
        onShowHelp={() => setIsAskModalOpen(true)}
        onShowSupport={() => setIsSupportModalOpen(true)}
        onSignInGoogle={handleRequestGoogleSignIn}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onLogout={handleLogout}
        isLandscapeMode={isLandscapeMode}
        onToggleLandscapeMode={handleToggleLandscapeMode}
        isDarkMode={themeMode === 'dark'}
        onToggleThemeMode={handleToggleThemeMode}
        activeBuilderDraft={activeBuilderDraft}
        onStartOnboardingGuide={handleRestartOnboardingGuide}
      />
      <main className="flex-grow">
        {isDemoMode && (
          <div className="bg-emerald-50/90 dark:bg-emerald-950/35 border-b border-emerald-200/80 dark:border-emerald-800/60 transition-colors">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm min-w-0">
                <span className="font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
                  {language === 'uk' ? 'Демо-версія' : 'Demo mode'}
                </span>
                <span className="text-emerald-400 dark:text-emerald-600" aria-hidden="true">
                  ·
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  {language === 'uk'
                    ? 'Перегляд без входу в Google — відкрито тестові поля, системи захисту, графіки та ціни.'
                    : 'Browsing without Google sign-in — sample fields, protection plans, schedules, and prices are loaded.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleResetDemoWorkspace}
                  className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-lg border border-emerald-300/90 dark:border-emerald-700/80 bg-white dark:bg-[#111b2e] hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-xs font-semibold text-emerald-900 dark:text-emerald-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                    />
                  </svg>
                  <span>
                    {demoResetNotice
                      ? language === 'uk'
                        ? 'Оновлено ✓'
                        : 'Reset ✓'
                      : language === 'uk'
                        ? 'Скинути демо'
                        : 'Reset demo'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRequestGoogleSignIn()}
                  disabled={isGoogleSigningIn}
                  className="inline-flex items-center gap-1.5 h-8 px-3 sm:px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap shrink-0"
                >
                  {isGoogleSigningIn ? (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center shrink-0">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 01-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0012 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.29 14.29A7.22 7.22 0 014.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 000 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 001.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                        />
                      </svg>
                    </span>
                  )}
                  <span>
                    {isGoogleSigningIn
                      ? language === 'uk'
                        ? 'Вхід…'
                        : 'Signing in…'
                      : language === 'uk'
                        ? 'Увійти через Google'
                        : 'Sign in with Google'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
        {activeBuilderDraft && activeSection !== 'builder' && (
          <div
            className={`border-b transition-colors ${
              activeBuilderDraft.isUnsaved
                ? 'bg-amber-50 border-amber-200 text-amber-950'
                : 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
            }`}
          >
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    activeBuilderDraft.isUnsaved ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="font-medium text-slate-700">
                  {activeBuilderDraft.isUnsaved
                    ? t('activeDraftBannerUnsaved')
                    : t('activeDraftBannerOpen')}
                </span>
                <span className="font-bold text-slate-900 truncate max-w-[260px] sm:max-w-none">
                  {t(activeBuilderDraft.cropType)}
                  {activeBuilderDraft.fieldName
                    ? ` · ${activeBuilderDraft.fieldName}`
                    : activeBuilderDraft.templateName
                      ? ` · ${t('activeDraftTemplatePrefix')}: ${activeBuilderDraft.templateName}`
                      : ''}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-slate-600 whitespace-nowrap">
                  {t('activeDraftTreatmentsShort', { count: activeBuilderDraft.treatmentsCount })}
                </span>
                <span className="hidden sm:inline text-slate-400" aria-hidden="true">·</span>
                <span
                  className={`hidden sm:inline font-semibold whitespace-nowrap ${
                    activeBuilderDraft.isUnsaved ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {activeBuilderDraft.isUnsaved
                    ? t('activeDraftNotSavedLabel')
                    : t('activeDraftSavedLabel')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {confirmDiscardDraft && activeBuilderDraft.isUnsaved ? (
                  <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs">
                    <span className="font-semibold text-rose-800 whitespace-nowrap">
                      {t('activeDraftDiscardConfirmPrompt')}
                    </span>
                    <button
                      type="button"
                      onClick={handleDiscardBuilderDraft}
                      className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-semibold transition-colors whitespace-nowrap shrink-0"
                    >
                      {t('activeDraftDiscardConfirmYes')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDiscardDraft(false)}
                      className="px-2 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-medium transition-colors whitespace-nowrap shrink-0"
                    >
                      {t('activeDraftDiscardConfirmCancel')}
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (activeBuilderDraft.isUnsaved) {
                          setConfirmDiscardDraft(true);
                        } else {
                          handleDiscardBuilderDraft();
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        activeBuilderDraft.isUnsaved
                          ? 'border-amber-300 bg-white hover:bg-rose-50 hover:border-rose-300 text-amber-900 hover:text-rose-800'
                          : 'border-emerald-300 bg-white hover:bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-3.5 h-3.5 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      <span>
                        {activeBuilderDraft.isUnsaved
                          ? t('activeDraftDiscardBtn')
                          : t('activeDraftCloseBtn')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenBaseLevelFromSidebar}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 shadow-xs ${
                        activeBuilderDraft.isUnsaved
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <span>{t('activeDraftReturnBtn')}</span>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-4 h-4 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2.2}
                        aria-hidden="true"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
        {firestoreQuotaExceeded && !isQuotaBannerDismissed && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-sm text-amber-950">
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-semibold">
                  Вичерпано денний ліміт безкоштовного читання хмарної бази даних Firestore.
                </p>
                <p className="text-xs text-amber-900">
                  Добова квота автоматично оновлюється опівночі за тихоокеанським часом (PT). Ви можете перейти на платний тариф Blaze або продовжити роботу в локальному профілі браузера.{' '}
                  <a
                    href={FIRESTORE_DATABASE_CONSOLE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold underline hover:text-amber-700"
                  >
                    Відкрити налаштування Firestore у Firebase Console →
                  </a>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuotaBannerDismissed(true)}
                className="self-start sm:self-center shrink-0 px-3 py-1 rounded-md border border-amber-300 bg-white text-xs font-medium text-amber-900 hover:bg-amber-100 transition-colors"
              >
                Закрити
              </button>
            </div>
          </div>
        )}
        {localStorageQuotaWarning && (
          <div
            role="alert"
            className="bg-red-50 border-b border-red-200 px-4 py-3 text-sm text-red-950"
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <p className="text-xs sm:text-sm font-medium">{localStorageQuotaWarning}</p>
              <button
                type="button"
                onClick={() => setLocalStorageQuotaWarning(null)}
                className="self-start sm:self-center shrink-0 px-3 py-1 rounded-md border border-red-300 bg-white text-xs font-medium text-red-900 hover:bg-red-100 transition-colors"
              >
                Закрити
              </button>
            </div>
          </div>
        )}
        {renderCurrentPage()}
      </main>
      <Footer isLandingPage={currentPage === 'landing'} />
      <TopProductsTicker />
      <AboutModal isOpen={isAboutModalOpen} onClose={() => setIsAboutModalOpen(false)} />
      <AskModal
        isOpen={isAskModalOpen}
        onClose={() => setIsAskModalOpen(false)}
        conversation={conversation}
        isLoading={isAiLoading}
        error={aiError}
        onAsk={handleAskAi}
      />
      <SupportModal isOpen={isSupportModalOpen} onClose={() => setIsSupportModalOpen(false)} />
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        firebaseUser={firebaseUser}
        userProfile={activeUserProfile}
        isCloudAuthenticated={isCloudAuthenticated}
        isGoogleSigningIn={isGoogleSigningIn}
        googleAuthError={googleAuthError}
        onSignInGoogle={handleRequestGoogleSignIn}
        onSaveProfile={handleSaveUserProfile}
        onLogout={handleLogout}
        localProfiles={localProfiles}
        activeLocalProfileId={activeLocalProfileId}
        onSelectLocalProfile={handleSelectLocalProfile}
        onCreateLocalProfile={handleCreateLocalProfile}
        onDeleteLocalProfile={handleDeleteLocalProfile}
        onExportLocalBackup={handleExportLocalBackup}
        onImportLocalBackup={handleImportLocalBackup}
        localMigrationCount={isDemoMode ? 0 : localMigrationCount}
        onMigrateLocalToCloud={handleMigrateLocalToCloud}
        farmCount={farmProfiles.length}
        onOpenFarmManager={() => setIsFarmModalOpen(true)}
        onOpenMoreTools={() => setIsSidebarOpen(true)}
        stats={{
          savedPlansCount: savedPlans.length,
          operationalPlansCount: activeOperationalPlans.length,
          templatesCount: savedTemplates.length,
          stockPositionsCount,
        }}
      />
      <FarmProfileModal
        isOpen={isFarmModalOpen}
        onClose={() => setIsFarmModalOpen(false)}
        farmProfiles={farmProfiles}
        activeFarmProfile={activeFarmProfile}
        isCloudAuthenticated={isCloudAuthenticated}
        allSavedPlans={allSavedPlans}
        allOperationalPlans={allOperationalPlans}
        allProductStock={allProductStock}
        allProductPrices={allProductPrices}
        allProcurementRequests={allProcurementRequests}
        onSelectFarm={handleSelectFarmProfile}
        onCreateFarm={handleCreateFarmProfile}
        onUpdateFarm={handleUpdateFarmProfile}
        onDeleteFarm={handleDeleteFarmProfile}
      />
      {isAdminUser && isAdminActivityOpen && <AdminActivityModal language={language} onClose={() => { setIsAdminActivityOpen(false); void loadAdminUsersStats(); }} />}
      <FirstVisitHintModal
        isOpen={isFirstVisitHintOpen}
        isGoogleSigningIn={isGoogleSigningIn}
        googleAuthError={googleAuthError}
        onSignInGoogle={handleRequestGoogleSignIn}
        onDismiss={handleDismissFirstVisitHint}
      />
      <OnboardingGuideOverlay
        activeGuide={effectiveActiveGuide}
        currentPage={currentPage}
        builderStage={builderOnboardingStage}
        onStartBuilderFromLanding={handleStartBuilderFromLanding}
        onDismiss={markOnboardingGuideDone}
        onComplete={markOnboardingGuideDone}
      />
      {isStartNewPromptOpen && activeBuilderDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="start-new-unsaved-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[1px] p-4"
          onClick={() => setIsStartNewPromptOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3 bg-amber-50/70">
              <div className="flex items-center gap-2.5">
                <span
                  className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                </span>
                <h2
                  id="start-new-unsaved-title"
                  className="text-base font-bold text-slate-900"
                >
                  {t('startNewUnsavedTitle')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsStartNewPromptOpen(false)}
                aria-label={t('activeDraftDiscardConfirmCancel')}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-amber-100/70 transition-colors"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="px-5 py-4 space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed">
                {t('startNewUnsavedDesc')}
              </p>
              <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                <span className="font-bold text-slate-900">
                  {t(activeBuilderDraft.cropType)}
                  {activeBuilderDraft.fieldName
                    ? ` · ${activeBuilderDraft.fieldName}`
                    : activeBuilderDraft.templateName
                      ? ` · ${t('activeDraftTemplatePrefix')}: ${activeBuilderDraft.templateName}`
                      : ''}
                </span>
                <span className="text-slate-400" aria-hidden="true">·</span>
                <span className="text-slate-600">
                  {t('activeDraftTreatmentsShort', { count: activeBuilderDraft.treatmentsCount })}
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsStartNewPromptOpen(false);
                  handleOpenBaseLevelFromSidebar();
                }}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-sm font-semibold text-slate-800 transition-colors whitespace-nowrap"
              >
                {t('startNewOpenExistingBtn')}
              </button>
              <button
                type="button"
                onClick={handleStartFreshBuilderSystem}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-sm font-semibold text-white transition-colors whitespace-nowrap shadow-xs"
              >
                {t('startNewConfirmDiscardBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
      <div id="agro-portal-root" />
    </div>
  );
};

export default App;
