
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import LandingPage from './components/LandingPage';
import CollectiveAgronomistPage, { BuilderNavControls, UnsavedChangesGuard } from './components/CollectiveAgronomistPage';
import Footer from './components/Footer';
import AboutModal from './components/AboutModal';
import AskModal from './components/AskModal';
import SupportModal from './components/SupportModal';
import ConsolidatedResultsModal from './components/ConsolidatedResultsModal';
import UserProfileModal from './components/UserProfileModal';
import {
  AppSection,
  CompatibilityRule,
  CustomProductEntry,
  OperationalPlan,
  PlanningLevel,
  ProcurementRequest,
  ProcurementRequestStatus,
  ProductFormulationMapping,
  ProductPriceEntry,
  ProductRotationLimitMapping,
  ProductStockEntry,
  ProtectionTemplate,
  SavedPlan,
  TankMixCompatibilityDatabase,
  UpdateUserProfileInput,
  UserProfile,
} from './types';
import { useTranslation } from './contexts/LanguageContext';
import { GoogleGenAI, Chat } from '@google/genai';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import {
  createProtectionPlan,
  deleteProtectionPlan,
  subscribeProtectionPlans,
  updateProtectionPlan,
  updateProtectionPlanLock,
} from './services/planDbService';
import {
  createProtectionTemplate,
  CreateProtectionTemplateInput,
  deleteProtectionTemplate,
  subscribeProtectionTemplates,
  updateProtectionTemplateMetadata,
} from './services/templateDbService';
import {
  deleteCompatibilityRule,
  deleteProductFormulation,
  deleteProductRotationLimit,
  importActiveIngredientRulesBatch,
  saveCompatibilityRule,
  SaveCompatibilityRuleInput,
  saveProductFormulation,
  saveProductRotationLimit,
  seedActiveIngredientRules,
  seedFormulationMatrixRules,
  subscribeCompatibilityRules,
  subscribeProductFormulations,
  subscribeProductRotationLimits,
} from './services/compatibilityDbService';
import {
  getActiveIngredientPairKey,
  getEffectiveCompatibilityRules,
  getFormulationPairKey,
} from './services/compatibilityService';
import { getUnifiedCatalogProducts } from './services/productCatalogService';
import {
  isBuiltInCompatibilityRuleId,
  ParsedCompatibilityCsvRule,
} from './data/activeIngredientRules';
import {
  deleteProductPrice,
  saveProductPrice,
  saveProductPricesBatch,
  SaveProductPriceInput,
  subscribeProductPrices,
} from './services/priceDbService';
import {
  deleteProductStock,
  sanitizeProductStockInput,
  saveProductStock,
  SaveProductStockInput,
  subscribeProductStock,
} from './services/stockDbService';
import {
  deleteCustomProduct,
  sanitizeCustomProductInput,
  saveCustomProduct,
  saveCustomProductsBatch,
  SaveCustomProductInput,
  subscribeCustomProducts,
} from './services/productDbService';
import {
  createOperationalPlan,
  deleteOperationalPlan,
  getBasePlanSyncSignature,
  isOperationalBaseOutOfSync,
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
  ensureUserProfile,
  subscribeUserProfile,
  updateUserProfile,
} from './services/userProfileDbService';

type Page = 'landing' | 'builder';

interface Message {
  role: 'user' | 'model';
  text: string;
}

const App: React.FC = () => {
  const [emailCopied, setEmailCopied] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isDbLoading, setIsDbLoading] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const isAuthenticated = Boolean(firebaseUser && firebaseUser.emailVerified);

  const [currentPage, setCurrentPage] = useState<Page>('landing');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isAskModalOpen, setIsAskModalOpen] = useState(false);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);
  const [isConsolidatedModalOpen, setIsConsolidatedModalOpen] = useState(false);
  const [savedPlans, setSavedPlans] = useState<SavedPlan[]>([]);
  const [savedTemplates, setSavedTemplates] = useState<ProtectionTemplate[]>([]);
  const [isTemplatesLoading, setIsTemplatesLoading] = useState(false);
  const [templatesError, setTemplatesError] = useState<string | null>(null);
  const [loadPlanRequest, setLoadPlanRequest] = useState<SavedPlan | null>(null);
  const [compatibilityRules, setCompatibilityRules] = useState<CompatibilityRule[]>([]);
  const [productFormulations, setProductFormulations] = useState<ProductFormulationMapping[]>([]);
  const [productRotationLimits, setProductRotationLimits] = useState<ProductRotationLimitMapping[]>([]);
  const [productPrices, setProductPrices] = useState<ProductPriceEntry[]>([]);
  const [isPricesLoading, setIsPricesLoading] = useState(false);
  const [pricesError, setPricesError] = useState<string | null>(null);
  const [productStock, setProductStock] = useState<ProductStockEntry[]>([]);
  const [isStockLoading, setIsStockLoading] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [customProducts, setCustomProducts] = useState<CustomProductEntry[]>([]);
  const [isCustomProductsLoading, setIsCustomProductsLoading] = useState(false);
  const [customProductsError, setCustomProductsError] = useState<string | null>(null);
  const [operationalPlans, setOperationalPlans] = useState<OperationalPlan[]>([]);
  const [isOperationalLoading, setIsOperationalLoading] = useState(false);
  const [operationalError, setOperationalError] = useState<string | null>(null);
  const [procurementRequests, setProcurementRequests] = useState<ProcurementRequest[]>([]);
  const [isProcurementLoading, setIsProcurementLoading] = useState(false);
  const [procurementError, setProcurementError] = useState<string | null>(null);
  const [hasLoadedBasePlans, setHasLoadedBasePlans] = useState(false);
  const [hasLoadedOperationalPlans, setHasLoadedOperationalPlans] = useState(false);
  const [isCompatLoading, setIsCompatLoading] = useState(false);
  const [compatError, setCompatError] = useState<string | null>(null);
  const [requestedBuilderSection, setRequestedBuilderSection] = useState<
    'builder' | 'compatibilityDb' | 'weeklySchedules' | 'templates' | 'priceDb' | 'stockDb' | 'productDb' | 'systemsAnalytics' | null
  >(null);
  const [requestedPlanningLevel, setRequestedPlanningLevel] = useState<PlanningLevel | null>(null);
  const [builderActiveSection, setBuilderActiveSection] = useState<AppSection>('builder');
  const [navHistoryState, setNavHistoryState] = useState<{ canGoBack: boolean; canGoForward: boolean }>({
    canGoBack: false,
    canGoForward: false,
  });
  const [landingForwardSection, setLandingForwardSection] = useState<AppSection | null>(null);
  const autoSeededMatrixUsersRef = useRef<Set<string>>(new Set());
  const autoSeededAiUsersRef = useRef<Set<string>>(new Set());
  const ensuredProfileUidRef = useRef<string | null>(null);
  const cleanedOrphanOpIdsRef = useRef<Set<string>>(new Set());
  const inFlightOpDeletesRef = useRef<Set<string>>(new Set());
  const syncedBaseOpSignaturesRef = useRef<Set<string>>(new Set());
  const unsavedGuardRef = useRef<UnsavedChangesGuard | null>(null);
  const builderNavControlsRef = useRef<BuilderNavControls | null>(null);

  const runWithUnsavedGuard = useCallback((action: () => void) => {
    if (unsavedGuardRef.current?.isDirty()) {
      unsavedGuardRef.current.requestLeave(action);
      return;
    }
    action();
  }, []);
  
  const { language, t } = useTranslation();

  // AI Chat State
  const [chatSession, setChatSession] = useState<Chat | null>(null);
  const [conversation, setConversation] = useState<Message[]>([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    document.documentElement.lang = language;
    
    try {
      const apiKey = process.env.API_KEY || '';
      if (!apiKey) {
        console.warn('Gemini API key is missing');
        setAiError(t('aiErrorInit'));
        return;
      }
      const ai = new GoogleGenAI({ apiKey });
      const chat = ai.chats.create({
        model: 'gemini-3-flash-preview',
        config: {
          systemInstruction: t('aiSystemInstruction'),
        },
      });
      setChatSession(chat);
      setConversation([{ role: 'model', text: t('aiWelcome') }]);
      setAiError(null);
    } catch (e) {
      console.error('AI Init Error:', e);
      setAiError(t('aiErrorInit'));
    }
  }, [language, t, isAuthenticated]);

  useEffect(() => {
    localStorage.removeItem('is_auth');
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) return;
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setUserProfile(null);
      ensuredProfileUidRef.current = null;
      setSavedPlans([]);
      setSavedTemplates([]);
      setCompatibilityRules([]);
      setProductFormulations([]);
      setProductRotationLimits([]);
      setProductPrices([]);
      setProductStock([]);
      setCustomProducts([]);
      setOperationalPlans([]);
      setProcurementRequests([]);
      setIsDbLoading(false);
      setIsTemplatesLoading(false);
      setIsCompatLoading(false);
      setIsPricesLoading(false);
      setIsStockLoading(false);
      setIsCustomProductsLoading(false);
      setIsOperationalLoading(false);
      setIsProcurementLoading(false);
      setHasLoadedBasePlans(false);
      setHasLoadedOperationalPlans(false);
      cleanedOrphanOpIdsRef.current.clear();
      inFlightOpDeletesRef.current.clear();
      syncedBaseOpSignaturesRef.current.clear();
      return;
    }

    setIsDbLoading(true);
    setDbError(null);
    setHasLoadedBasePlans(false);
    setIsTemplatesLoading(true);
    setTemplatesError(null);
    setIsCompatLoading(true);
    setCompatError(null);
    setIsPricesLoading(true);
    setPricesError(null);
    setIsStockLoading(true);
    setStockError(null);
    setIsCustomProductsLoading(true);
    setCustomProductsError(null);
    setIsOperationalLoading(true);
    setOperationalError(null);
    setIsProcurementLoading(true);
    setProcurementError(null);
    setHasLoadedOperationalPlans(false);
    cleanedOrphanOpIdsRef.current.clear();
    inFlightOpDeletesRef.current.clear();
    syncedBaseOpSignaturesRef.current.clear();

    if (ensuredProfileUidRef.current !== firebaseUser.uid) {
      ensuredProfileUidRef.current = firebaseUser.uid;
      void ensureUserProfile(firebaseUser)
        .then((profile) => {
          setUserProfile((prev) => prev || profile);
        })
        .catch((err) => {
          console.error('Failed to initialize user profile:', err);
        });
    }

    const unsubscribeUserProfile = subscribeUserProfile(
      firebaseUser.uid,
      (profile) => {
        if (profile) {
          setUserProfile(profile);
        }
      },
      (err) => {
        console.error('User profile subscription error:', err);
      }
    );

    let rulesReady = false;
    let formulationsReady = false;
    let rotationLimitsReady = false;
    const markCompatLoaded = () => {
      if (rulesReady && formulationsReady && rotationLimitsReady) {
        setIsCompatLoading(false);
      }
    };

    const unsubscribePlans = subscribeProtectionPlans(
      firebaseUser.uid,
      (plans) => {
        setSavedPlans(plans);
        setIsDbLoading(false);
        setDbError(null);
        setHasLoadedBasePlans(true);
      },
      (err) => {
        setIsDbLoading(false);
        setDbError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження систем захисту з бази даних.'
        );
      }
    );

    const unsubscribeRules = subscribeCompatibilityRules(
      firebaseUser.uid,
      (rules) => {
        setCompatibilityRules(rules);
        rulesReady = true;
        markCompatLoaded();
        setCompatError(null);

        const hasFormulationRules = rules.some((r) => r.ruleType === 'formulation');
        if (!hasFormulationRules && !autoSeededMatrixUsersRef.current.has(firebaseUser.uid)) {
          autoSeededMatrixUsersRef.current.add(firebaseUser.uid);
          void seedFormulationMatrixRules(firebaseUser.uid, rules, false).catch((err) => {
            console.error('Auto-seed formulation matrix error:', err);
          });
        }

        const hasAiRules = rules.some((r) => r.ruleType === 'active_ingredient');
        if (!hasAiRules && !autoSeededAiUsersRef.current.has(firebaseUser.uid)) {
          autoSeededAiUsersRef.current.add(firebaseUser.uid);
          void seedActiveIngredientRules(firebaseUser.uid, rules, false).catch((err) => {
            console.error('Auto-seed active ingredient rules error:', err);
          });
        }
      },
      (err) => {
        rulesReady = true;
        markCompatLoaded();
        setCompatError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження правил сумісності з бази даних.'
        );
      }
    );

    const unsubscribeFormulations = subscribeProductFormulations(
      firebaseUser.uid,
      (mappings) => {
        setProductFormulations(mappings);
        formulationsReady = true;
        markCompatLoaded();
      },
      (err) => {
        formulationsReady = true;
        markCompatLoaded();
        setCompatError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження формуляцій препаратів з бази даних.'
        );
      }
    );

    const unsubscribeRotationLimits = subscribeProductRotationLimits(
      firebaseUser.uid,
      (limits) => {
        setProductRotationLimits(limits);
        rotationLimitsReady = true;
        markCompatLoaded();
      },
      (err) => {
        rotationLimitsReady = true;
        markCompatLoaded();
        setCompatError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження лімітів ротації препаратів з бази даних.'
        );
      }
    );

    const unsubscribeTemplates = subscribeProtectionTemplates(
      firebaseUser.uid,
      (templates) => {
        setSavedTemplates(templates);
        setIsTemplatesLoading(false);
        setTemplatesError(null);
      },
      (err) => {
        setIsTemplatesLoading(false);
        setTemplatesError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження шаблонів із бази даних.'
        );
      }
    );

    const unsubscribePrices = subscribeProductPrices(
      firebaseUser.uid,
      (prices) => {
        setProductPrices(prices);
        setIsPricesLoading(false);
        setPricesError(null);
      },
      (err) => {
        setIsPricesLoading(false);
        setPricesError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження бази цін із бази даних.'
        );
      }
    );

    const unsubscribeStock = subscribeProductStock(
      firebaseUser.uid,
      (entries) => {
        setProductStock(entries);
        setIsStockLoading(false);
        setStockError(null);
      },
      (err) => {
        setIsStockLoading(false);
        setStockError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження бази залишків із бази даних.'
        );
      }
    );

    const unsubscribeCustomProducts = subscribeCustomProducts(
      firebaseUser.uid,
      (entries) => {
        setCustomProducts(entries);
        setIsCustomProductsLoading(false);
        setCustomProductsError(null);
      },
      (err) => {
        setIsCustomProductsLoading(false);
        setCustomProductsError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження бази препаратів із бази даних.'
        );
      }
    );

    const unsubscribeOperationalPlans = subscribeOperationalPlans(
      firebaseUser.uid,
      (plans) => {
        setOperationalPlans(plans);
        setIsOperationalLoading(false);
        setOperationalError(null);
        setHasLoadedOperationalPlans(true);
      },
      (err) => {
        setIsOperationalLoading(false);
        setOperationalError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження оперативних систем захисту з бази даних.'
        );
      }
    );

    const unsubscribeProcurementRequests = subscribeProcurementRequests(
      firebaseUser.uid,
      (reqs) => {
        setProcurementRequests(reqs);
        setIsProcurementLoading(false);
        setProcurementError(null);
      },
      (err) => {
        setIsProcurementLoading(false);
        setProcurementError(
          err instanceof Error
            ? err.message
            : 'Помилка завантаження заявок на закупку із бази даних.'
        );
      }
    );

    return () => {
      unsubscribeUserProfile();
      unsubscribePlans();
      unsubscribeTemplates();
      unsubscribeRules();
      unsubscribeFormulations();
      unsubscribeRotationLimits();
      unsubscribePrices();
      unsubscribeStock();
      unsubscribeCustomProducts();
      unsubscribeOperationalPlans();
      unsubscribeProcurementRequests();
    };
  }, [isAuthReady, firebaseUser]);

  const savedPlanById = useMemo(() => {
    const map = new Map<string, SavedPlan>();
    savedPlans.forEach((plan) => map.set(plan.id, plan));
    return map;
  }, [savedPlans]);

  // Never expose operational schedules whose base protection system no longer exists
  const activeOperationalPlans = useMemo(() => {
    if (isDbLoading) return [];
    if (dbError) return operationalPlans;
    return operationalPlans.filter((op) => savedPlanById.has(op.basePlanId));
  }, [isDbLoading, dbError, operationalPlans, savedPlanById]);

  // Reconcile orphaned or out-of-sync Firestore operational plans once both snapshots have loaded
  useEffect(() => {
    if (
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !hasLoadedBasePlans ||
      !hasLoadedOperationalPlans ||
      isDbLoading ||
      isOperationalLoading ||
      dbError ||
      operationalError
    ) {
      return;
    }

    operationalPlans.forEach((op) => {
      const basePlan = savedPlanById.get(op.basePlanId);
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
              console.error('Failed to clean up orphaned operational plan:', err);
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
          void updateOperationalPlan(firebaseUser.uid, op.id, syncedPayload).catch((err) => {
            console.error('Failed to sync operational plan with updated base plan:', err);
          });
        }
      }
    });
  }, [
    firebaseUser,
    hasLoadedBasePlans,
    hasLoadedOperationalPlans,
    isDbLoading,
    isOperationalLoading,
    dbError,
    operationalError,
    operationalPlans,
    savedPlanById,
  ]);

  const handleSignInWithGoogle = useCallback(async (): Promise<User | null> => {
    setIsGoogleSigningIn(true);
    setGoogleAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      setFirebaseUser(result.user);
      if (result.user.emailVerified) {
        ensuredProfileUidRef.current = result.user.uid;
        try {
          const profile = await ensureUserProfile(result.user);
          setUserProfile(profile);
        } catch (profileErr) {
          console.error('Failed to ensure user profile on sign-in:', profileErr);
        }
      }
      return result.user;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Не вдалося увійти через Google.';
      setGoogleAuthError(message);
      throw err;
    } finally {
      setIsGoogleSigningIn(false);
    }
  }, []);

  const handleSaveUserProfile = useCallback(
    async (input: UpdateUserProfileInput): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (!activeUser || !activeUser.emailVerified) {
        throw new Error('Для редагування профілю потрібна авторизація.');
      }
      await updateUserProfile(activeUser.uid, input);
    },
    [firebaseUser]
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
        setFirebaseUser(null);
        setUserProfile(null);
        ensuredProfileUidRef.current = null;
        autoSeededMatrixUsersRef.current.clear();
        autoSeededAiUsersRef.current.clear();
        setIsProfileModalOpen(false);
        setIsConsolidatedModalOpen(false);
        setLoadPlanRequest(null);
        setCurrentPage('landing');
        setSavedPlans([]);
        setSavedTemplates([]);
        setCompatibilityRules([]);
        setProductFormulations([]);
        setProductRotationLimits([]);
        setProductPrices([]);
        setProductStock([]);
        setCustomProducts([]);
        setOperationalPlans([]);
        setProcurementRequests([]);
        localStorage.removeItem('is_auth');
      })();
    });
  }, [runWithUnsavedGuard]);

  const handleAskAi = async (question: string) => {
    if (!chatSession || aiError) return;
    
    setConversation(prev => [...prev, { role: 'user', text: question }]);
    setIsAiLoading(true);

    try {
        const response = await chatSession.sendMessage({ message: question });
        setConversation(prev => [...prev, { role: 'model', text: response.text }]);
    } catch(e) {
        console.error('AI Response Error:', e);
        setAiError(t('aiErrorResponse'));
    } finally {
        setIsAiLoading(false);
    }
  };

  const handleNavigation = useCallback(
    (page: Page) => {
      if (page === 'builder') {
        setLandingForwardSection(null);
        if (currentPage === 'builder' && builderActiveSection === 'builder') {
          builderNavControlsRef.current?.newCalculation();
          return;
        }
        runWithUnsavedGuard(() => {
          setRequestedPlanningLevel('base');
          setRequestedBuilderSection('builder');
          setCurrentPage('builder');
        });
        return;
      }
      if (page === currentPage) return;
      runWithUnsavedGuard(() => {
        setLandingForwardSection(null);
        setCurrentPage(page);
      });
    },
    [currentPage, builderActiveSection, runWithUnsavedGuard]
  );

  const handleHeaderBack = useCallback(() => {
    if (currentPage === 'builder') {
      builderNavControlsRef.current?.back();
    }
  }, [currentPage]);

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
    } else if (target !== 'landing') {
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection(target);
    }
    setCurrentPage('builder');
  }, [currentPage, landingForwardSection]);
  
  const handleSavePlan = useCallback(async (plan: Omit<SavedPlan, 'id'>): Promise<SavedPlan> => {
    let activeUser = firebaseUser || auth.currentUser;
    if (!activeUser) {
      activeUser = await handleSignInWithGoogle();
    }
    if (!activeUser) {
      throw new Error('Для збереження системи в базу даних увійдіть через Google.');
    }
    return createProtectionPlan(activeUser.uid, plan);
  }, [firebaseUser, handleSignInWithGoogle]);

  const handleUpdateSavedPlan = useCallback(async (planId: string, plan: Omit<SavedPlan, 'id'>) => {
    const updatedBasePlan: SavedPlan = { ...plan, id: planId };
    const linkedOperational = operationalPlans.filter((op) => op.basePlanId === planId);

    if (planId.startsWith('local_')) {
      setSavedPlans(prev =>
        prev.map(existing => (existing.id === planId ? updatedBasePlan : existing))
      );
      if (linkedOperational.length > 0) {
        setOperationalPlans((prev) =>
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
      return;
    }

    let activeUser = firebaseUser || auth.currentUser;
    if (!activeUser) {
      activeUser = await handleSignInWithGoogle();
    }
    if (!activeUser) {
      throw new Error('Для оновлення системи в базі даних увійдіть через Google.');
    }

    await updateProtectionPlan(activeUser.uid, planId, plan);

    if (linkedOperational.length > 0) {
      const baseSignature = getBasePlanSyncSignature(updatedBasePlan);
      await Promise.all(
        linkedOperational.map(async (op) => {
          const syncedPayload = syncOperationalPlanWithBase(op, updatedBasePlan);
          if (!op.id.startsWith('local_op_') && activeUser!.emailVerified) {
            syncedBaseOpSignaturesRef.current.add(`${op.id}::${baseSignature}`);
            await updateOperationalPlan(activeUser!.uid, op.id, syncedPayload);
          } else {
            setOperationalPlans((prev) =>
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
  }, [firebaseUser, handleSignInWithGoogle, operationalPlans]);
  
  const handleDeletePlan = useCallback(async (planId: string) => {
    const targetPlan = savedPlans.find(plan => plan.id === planId);
    if (targetPlan?.isLocked) {
      return;
    }
    const linkedOperational = operationalPlans.filter((op) => op.basePlanId === planId);
    const activeUser = firebaseUser || auth.currentUser;

    if (activeUser && !planId.startsWith('local_')) {
      const firestoreLinkedOps = linkedOperational.filter((op) => !op.id.startsWith('local_op_'));
      if (firestoreLinkedOps.length > 0 && activeUser.emailVerified) {
        firestoreLinkedOps.forEach((op) => cleanedOrphanOpIdsRef.current.add(op.id));
      }
      try {
        await deleteProtectionPlan(planId);
      } catch (err) {
        firestoreLinkedOps.forEach((op) => cleanedOrphanOpIdsRef.current.delete(op.id));
        throw err;
      }
      if (firestoreLinkedOps.length > 0 && activeUser.emailVerified) {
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
      setOperationalPlans((prev) => prev.filter((op) => op.basePlanId !== planId));
    } else {
      setSavedPlans(prev => prev.filter(plan => plan.id !== planId));
      setOperationalPlans((prev) => prev.filter((op) => op.basePlanId !== planId));
    }
  }, [firebaseUser, savedPlans, operationalPlans]);

  const handleTogglePlanLock = useCallback(async (planId: string, isLocked: boolean) => {
    if ((firebaseUser || auth.currentUser) && !planId.startsWith('local_')) {
      await updateProtectionPlanLock(planId, isLocked);
    } else {
      setSavedPlans(prev =>
        prev.map(plan => (plan.id === planId ? { ...plan, isLocked } : plan))
      );
    }
  }, [firebaseUser]);

  const handleSaveTemplate = useCallback(
    async (input: CreateProtectionTemplateInput) => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для збереження шаблону в базу даних увійдіть через Google.');
      }
      await createProtectionTemplate(activeUser.uid, input);
    },
    [firebaseUser, handleSignInWithGoogle]
  );

  const handleUpdateTemplate = useCallback(
    async (templateId: string, templateName: string, description?: string) => {
      await updateProtectionTemplateMetadata(templateId, templateName, description);
    },
    []
  );

  const handleDeleteTemplate = useCallback(async (templateId: string) => {
    await deleteProtectionTemplate(templateId);
  }, []);

  const handleLoadPlan = useCallback((plan: SavedPlan) => {
    runWithUnsavedGuard(() => {
      setRequestedBuilderSection(null);
      setRequestedPlanningLevel('base');
      setLoadPlanRequest({ ...plan }); // New reference to trigger useEffect
      setCurrentPage('builder');
      setIsConsolidatedModalOpen(false);
    });
  }, [runWithUnsavedGuard]);

  const onLoadPlanHandled = useCallback(() => {
    setLoadPlanRequest(null);
  }, []);

  const handleImportMultiplePlans = useCallback(async (plans: SavedPlan[]) => {
    let activeUser = firebaseUser || auth.currentUser;
    if (!activeUser) {
      activeUser = await handleSignInWithGoogle();
    }
    if (activeUser) {
      await Promise.all(
        plans.map((p) => {
          const { id: _ignored, ...rest } = p;
          return createProtectionPlan(activeUser!.uid, rest);
        })
      );
    } else {
      const newPlansWithUniqueIds = plans.map(p => ({
        ...p,
        id: (Date.now() + Math.random()).toString()
      }));
      setSavedPlans(prev => [...prev, ...newPlansWithUniqueIds]);
    }
    setIsConsolidatedModalOpen(true);
  }, [firebaseUser, handleSignInWithGoogle]);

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
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для збереження правил сумісності увійдіть через Google.');
      }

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

      await saveCompatibilityRule(activeUser.uid, { ...input, id: targetId });
    },
    [firebaseUser, handleSignInWithGoogle, compatibilityRules]
  );

  const handleSeedFormulationMatrix = useCallback(
    async (overwriteExisting: boolean = false): Promise<number> => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для запису матриці в базу даних увійдіть через Google.');
      }
      return seedFormulationMatrixRules(activeUser.uid, compatibilityRules, overwriteExisting);
    },
    [firebaseUser, handleSignInWithGoogle, compatibilityRules]
  );

  const handleSeedActiveIngredientRules = useCallback(
    async (overwriteExisting: boolean = false): Promise<number> => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для запису правил діючих речовин у базу даних увійдіть через Google.');
      }
      return seedActiveIngredientRules(activeUser.uid, compatibilityRules, overwriteExisting);
    },
    [firebaseUser, handleSignInWithGoogle, compatibilityRules]
  );

  const handleImportActiveIngredientCsv = useCallback(
    async (parsedRules: ParsedCompatibilityCsvRule[]): Promise<number> => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для імпорту правил у базу даних увійдіть через Google.');
      }
      return importActiveIngredientRulesBatch(activeUser.uid, compatibilityRules, parsedRules);
    },
    [firebaseUser, handleSignInWithGoogle, compatibilityRules]
  );

  const handleDeleteCompatibilityRule = useCallback(async (ruleId: string) => {
    if (isBuiltInCompatibilityRuleId(ruleId)) return;
    await deleteCompatibilityRule(ruleId);
  }, []);

  const handleSaveProductFormulation = useCallback(
    async (productName: string, formulation: string) => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для збереження формуляції увійдіть через Google.');
      }
      const existing = productFormulations.find(
        (m) => m.productName.trim().toLowerCase() === productName.trim().toLowerCase()
      );
      await saveProductFormulation(activeUser.uid, productName, formulation, existing?.id);
    },
    [firebaseUser, handleSignInWithGoogle, productFormulations]
  );

  const handleDeleteProductFormulation = useCallback(async (mappingId: string) => {
    await deleteProductFormulation(mappingId);
  }, []);

  const handleSaveProductRotationLimit = useCallback(
    async (productName: string, maxApplications: number) => {
      let activeUser = firebaseUser || auth.currentUser;
      if (!activeUser) {
        activeUser = await handleSignInWithGoogle();
      }
      if (!activeUser) {
        throw new Error('Для збереження ліміту ротації увійдіть через Google.');
      }
      const existing = productRotationLimits.find(
        (m) => m.productName.trim().toLowerCase() === productName.trim().toLowerCase()
      );
      await saveProductRotationLimit(activeUser.uid, productName, maxApplications, existing?.id);
    },
    [firebaseUser, handleSignInWithGoogle, productRotationLimits]
  );

  const handleDeleteProductRotationLimit = useCallback(async (limitId: string) => {
    await deleteProductRotationLimit(limitId);
  }, []);

  const handleSaveProductPrice = useCallback(
    async (input: SaveProductPriceInput, existingId?: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const match =
          existingId ||
          productPrices.find(
            (p) => p.productName.trim().toLowerCase() === input.productName.trim().toLowerCase()
          )?.id;
        await saveProductPrice(activeUser.uid, input, match);
        return;
      }

      // Session-local update when signed in with local password only
      setProductPrices((prev) => {
        const key = input.productName.trim().toLowerCase();
        const existingIdx = prev.findIndex(
          (p) => (existingId && p.id === existingId) || p.productName.trim().toLowerCase() === key
        );
        const nextEntry: ProductPriceEntry = {
          id: existingIdx >= 0 ? prev[existingIdx].id : `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
          return copy;
        }
        return [...prev, nextEntry].sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
    },
    [firebaseUser, productPrices]
  );

  const handleSaveProductPricesBatch = useCallback(
    async (items: SaveProductPriceInput[]): Promise<number> => {
      if (items.length === 0) return 0;
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return saveProductPricesBatch(activeUser.uid, items, productPrices);
      }

      setProductPrices((prev) => {
        const map = new Map<string, ProductPriceEntry>();
        prev.forEach((p) => map.set(p.productName.trim().toLowerCase(), p));
        items.forEach((item, idx) => {
          const key = item.productName.trim().toLowerCase();
          if (!key) return;
          const prevEntry = map.get(key);
          map.set(key, {
            id: prevEntry?.id || `local_${Date.now()}_${idx}`,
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
        return Array.from(map.values()).sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
      });
      return items.length;
    },
    [firebaseUser, productPrices]
  );

  const handleDeleteProductPrice = useCallback(
    async (priceId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !priceId.startsWith('local_')) {
        await deleteProductPrice(priceId);
      } else {
        setProductPrices((prev) => prev.filter((p) => p.id !== priceId));
      }
    },
    [firebaseUser]
  );

  const handleSaveProductStock = useCallback(
    async (input: SaveProductStockInput, existingId?: string) => {
      const clean = sanitizeProductStockInput(input);
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        const match =
          existingId ||
          productStock.find(
            (s) => s.productName.trim().toLowerCase() === clean.productName.trim().toLowerCase()
          )?.id;
        await saveProductStock(activeUser.uid, input, match);
        return;
      }

      setProductStock((prev) => {
        const key = clean.productName.trim().toLowerCase();
        const existingIdx = prev.findIndex(
          (s) => (existingId && s.id === existingId) || s.productName.trim().toLowerCase() === key
        );
        const nextEntry: ProductStockEntry = {
          id:
            existingIdx >= 0
              ? prev[existingIdx].id
              : `local_ps_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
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
    [firebaseUser, productStock]
  );

  const handleDeleteProductStock = useCallback(
    async (stockId: string) => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !stockId.startsWith('local_')) {
        await deleteProductStock(stockId);
      } else {
        setProductStock((prev) => prev.filter((s) => s.id !== stockId));
      }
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
        await saveCustomProduct(activeUser.uid, input, match);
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
        return saveCustomProductsBatch(activeUser.uid, items, customProducts);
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
      } else {
        setCustomProducts((prev) => prev.filter((p) => p.id !== productId));
      }
    },
    [firebaseUser]
  );

  const handleCreateOperationalPlan = useCallback(
    async (planData: Omit<OperationalPlan, 'id'>): Promise<OperationalPlan> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return createOperationalPlan(activeUser.uid, planData);
      }

      const localEntry: OperationalPlan = {
        ...JSON.parse(JSON.stringify(planData)),
        id: `local_op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      setOperationalPlans((prev) => [localEntry, ...prev]);
      return localEntry;
    },
    [firebaseUser]
  );

  const handleUpdateOperationalPlan = useCallback(
    async (operationalPlanId: string, planData: Omit<OperationalPlan, 'id'>): Promise<void> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified && !operationalPlanId.startsWith('local_')) {
        await updateOperationalPlan(activeUser.uid, operationalPlanId, planData);
        return;
      }

      setOperationalPlans((prev) =>
        prev.map((existing) =>
          existing.id === operationalPlanId
            ? {
                ...JSON.parse(JSON.stringify(planData)),
                id: operationalPlanId,
                createdAtMs: existing.createdAtMs || Date.now(),
                updatedAtMs: Date.now(),
              }
            : existing
        )
      );
    },
    [firebaseUser]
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
        setOperationalPlans((prev) => prev.filter((p) => p.id !== operationalPlanId));
      }
    },
    [firebaseUser]
  );

  const handleCreateProcurementRequest = useCallback(
    async (input: CreateProcurementRequestInput): Promise<ProcurementRequest> => {
      const activeUser = firebaseUser || auth.currentUser;
      if (activeUser && activeUser.emailVerified) {
        return createProcurementRequest(activeUser.uid, input);
      }

      const localEntry: ProcurementRequest = {
        ...JSON.parse(JSON.stringify(input)),
        id: `local_pr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        status: 'pending',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      };
      setProcurementRequests((prev) => [localEntry, ...prev]);
      return localEntry;
    },
    [firebaseUser]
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

      setProcurementRequests((prev) =>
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
        setProcurementRequests((prev) => prev.filter((r) => r.id !== requestId));
      }
    },
    [firebaseUser]
  );

  const handleOpenBaseLevelFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedBuilderSection(null);
      setRequestedPlanningLevel('base');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenOperationalLevelFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedBuilderSection(null);
      setRequestedPlanningLevel('operational');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenCompatibilityDbFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('compatibilityDb');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenPriceDbFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('priceDb');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenStockDbFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('stockDb');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenProductDbFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('productDb');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenTemplatesFromSidebar = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('templates');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleOpenSystemsAnalytics = useCallback(() => {
    runWithUnsavedGuard(() => {
      setLandingForwardSection(null);
      setRequestedPlanningLevel('base');
      setRequestedBuilderSection('systemsAnalytics');
      setCurrentPage('builder');
    });
  }, [runWithUnsavedGuard]);

  const handleRequestedSectionHandled = useCallback(() => {
    setRequestedBuilderSection(null);
  }, []);

  const handleRequestedPlanningLevelHandled = useCallback(() => {
    setRequestedPlanningLevel(null);
  }, []);

  const renderCurrentPage = () => {
    switch (currentPage) {
      case 'builder':
        return <CollectiveAgronomistPage 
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
                  onShowConsolidated={() => setIsConsolidatedModalOpen(true)}
                  loadPlanRequest={loadPlanRequest}
                  onLoadPlanHandled={onLoadPlanHandled}
                  onLoadPlan={handleLoadPlan}
                  onDeletePlan={handleDeletePlan}
                  onTogglePlanLock={handleTogglePlanLock}
                  firebaseUser={firebaseUser}
                  isDbLoading={isDbLoading}
                  dbError={dbError}
                  onSignInGoogle={handleSignInWithGoogle}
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
                />;
      case 'landing':
      default:
        return (
          <LandingPage
            onStartBuilder={handleOpenBaseLevelFromSidebar}
            onOpenSavedPlans={() => setIsConsolidatedModalOpen(true)}
            onOpenSystemsAnalytics={handleOpenSystemsAnalytics}
            onOpenTemplates={handleOpenTemplatesFromSidebar}
            onOpenWeeklySchedules={handleOpenOperationalLevelFromSidebar}
            onOpenStockDb={handleOpenStockDbFromSidebar}
            onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
            onOpenPriceDb={handleOpenPriceDbFromSidebar}
            onOpenProductDb={handleOpenProductDbFromSidebar}
            savedPlansCount={savedPlans.length}
            operationalPlansCount={activeOperationalPlans.length}
            templatesCount={savedTemplates.length}
            compatibilityRulesCount={effectiveCompatibilityRulesCount}
            pricedProductsCount={productPrices.length}
            stockPositionsCount={productStock.filter((s) => s.quantity > 0).length}
            totalCatalogProductsCount={totalCatalogProductsCount}
            customProductsCount={customProducts.length}
          />
        );
    }
  };

  if (!isAuthReady) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 font-sans p-4">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
            <svg className="w-6 h-6 animate-pulse" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
            </svg>
          </div>
          <span className="text-sm font-medium">{t('authCheckingSession')}</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);

    return (
      <div className="flex items-center justify-center min-h-screen bg-emerald-950 font-sans p-4">
        <div className="w-full max-w-md p-8 bg-white rounded-2xl shadow-2xl border border-emerald-100">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-14 h-14 bg-emerald-600 text-white rounded-2xl flex items-center justify-center shadow-sm mb-4">
              <svg className="w-8 h-8" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">Agro-Advisor AI</h1>
            <p className="text-slate-600 text-sm font-semibold mt-1">
              {needsEmailVerification ? t('authVerifyTitle') : t('authTitle')}
            </p>
            <p className="text-slate-500 text-xs mt-1.5 leading-relaxed">
              {needsEmailVerification ? t('authVerifyDescription') : t('authSubtitle')}
            </p>
          </div>

          {!needsEmailVerification && (
            <ul className="space-y-2.5 mb-6 text-xs text-slate-600 border-y border-slate-100 py-4">
              <li className="flex items-start gap-2.5">
                <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span>{t('authFeatureProfile')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span>{t('authFeatureIsolation')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <svg className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
                <span>{t('authFeatureSync')}</span>
              </li>
            </ul>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={() => void handleSignInWithGoogle().catch(() => {})}
              disabled={isGoogleSigningIn}
              className="w-full flex items-center justify-center gap-3 bg-white hover:bg-slate-50 text-slate-900 font-semibold py-3 px-4 rounded-xl border border-slate-300 shadow-sm transition-all active:scale-95 disabled:opacity-60"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
              </svg>
              <span>
                {isGoogleSigningIn
                  ? t('authSigningIn')
                  : needsEmailVerification
                  ? t('authSwitchAccount')
                  : t('authSignInGoogle')}
              </span>
            </button>

            {needsEmailVerification && (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                {t('authSignOut')}
              </button>
            )}

            {googleAuthError && (
              <p className="text-red-600 text-xs text-center pt-1">{googleAuthError}</p>
            )}
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                window.location.href = 'mailto:lashyn.aleksandr@gmail.com?subject=Запит на доступ до Agro-Advisor AI';
              }}
              className="text-emerald-700 hover:text-emerald-800 text-xs font-medium transition-colors cursor-pointer"
            >
              {t('authAccessHelp')}
            </button>
            <div className="mt-2.5 p-2 bg-slate-50 rounded-lg border border-slate-100">
              <div className="flex items-center justify-center gap-2">
                <span className="text-xs text-slate-600 font-mono">lashyn.aleksandr@gmail.com</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText('lashyn.aleksandr@gmail.com');
                    setEmailCopied(true);
                    setTimeout(() => setEmailCopied(false), 2000);
                  }}
                  className="p-1 hover:bg-emerald-50 rounded transition-colors"
                  title="Скопіювати"
                >
                  <svg className="w-3.5 h-3.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                </button>
                {emailCopied && <span className="text-[10px] text-emerald-600 font-semibold">Скопійовано</span>}
              </div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-400 uppercase tracking-widest font-medium">
              Система захисту овочів © 2026
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeSection: AppSection =
    currentPage === 'landing' ? 'landing' : builderActiveSection;

  return (
    <div className="flex flex-col min-h-screen bg-gray-50">
      <Header 
        activeSection={activeSection}
        canGoBack={currentPage === 'builder' ? navHistoryState.canGoBack : false}
        canGoForward={
          currentPage === 'builder'
            ? navHistoryState.canGoForward
            : landingForwardSection !== null
        }
        savedPlansCount={savedPlans.length}
        stockPositionsCount={stockPositionsCount}
        compatibilityRulesCount={effectiveCompatibilityRulesCount}
        pricedProductsCount={productPrices.length}
        totalCatalogProductsCount={totalCatalogProductsCount}
        userProfile={userProfile}
        firebaseUser={firebaseUser}
        onBackClick={handleHeaderBack}
        onForwardClick={handleHeaderForward}
        onHomeClick={() => handleNavigation('landing')}
        onOpenBuilder={() => handleNavigation('builder')}
        onOpenSchedules={handleOpenOperationalLevelFromSidebar}
        onOpenAnalytics={handleOpenSystemsAnalytics}
        onOpenTemplates={handleOpenTemplatesFromSidebar}
        onOpenSavedPlans={() => setIsConsolidatedModalOpen(true)}
        onOpenStockDb={handleOpenStockDbFromSidebar}
        onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
        onOpenPriceDb={handleOpenPriceDbFromSidebar}
        onOpenProductDb={handleOpenProductDbFromSidebar}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onLogout={handleLogout}
        onMenuClick={() => setIsSidebarOpen(true)} 
      />
      <Sidebar 
        isOpen={isSidebarOpen}
        activeSection={activeSection}
        userProfile={userProfile}
        firebaseUser={firebaseUser}
        onClose={() => setIsSidebarOpen(false)}
        onNavigate={handleNavigation}
        onOpenSavedPlans={() => setIsConsolidatedModalOpen(true)}
        onOpenSystemsAnalytics={handleOpenSystemsAnalytics}
        savedPlansCount={savedPlans.length}
        operationalPlansCount={activeOperationalPlans.length}
        templatesCount={savedTemplates.length}
        stockPositionsCount={stockPositionsCount}
        compatibilityRulesCount={effectiveCompatibilityRulesCount}
        pricedProductsCount={productPrices.length}
        totalCatalogProductsCount={totalCatalogProductsCount}
        onOpenBaseLevel={handleOpenBaseLevelFromSidebar}
        onOpenOperationalLevel={handleOpenOperationalLevelFromSidebar}
        onOpenTemplates={handleOpenTemplatesFromSidebar}
        onOpenCompatibilityDb={handleOpenCompatibilityDbFromSidebar}
        onOpenPriceDb={handleOpenPriceDbFromSidebar}
        onOpenStockDb={handleOpenStockDbFromSidebar}
        onOpenProductDb={handleOpenProductDbFromSidebar}
        onShowAbout={() => setIsAboutModalOpen(true)}
        onShowHelp={() => setIsAskModalOpen(true)}
        onShowSupport={() => setIsSupportModalOpen(true)}
        onOpenProfile={() => setIsProfileModalOpen(true)}
        onLogout={handleLogout}
      />
      <main className="flex-grow">
        {renderCurrentPage()}
      </main>
      <Footer />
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
        userProfile={userProfile}
        onSaveProfile={handleSaveUserProfile}
        onLogout={handleLogout}
        stats={{
          savedPlansCount: savedPlans.length,
          operationalPlansCount: activeOperationalPlans.length,
          templatesCount: savedTemplates.length,
          stockPositionsCount,
        }}
      />
      <ConsolidatedResultsModal 
        isOpen={isConsolidatedModalOpen} 
        onClose={() => setIsConsolidatedModalOpen(false)}
        savedPlans={savedPlans}
        productPrices={productPrices}
        productStock={productStock}
        onDeletePlan={handleDeletePlan}
        onTogglePlanLock={handleTogglePlanLock}
        onLoadPlan={handleLoadPlan}
        onImportProfile={handleImportMultiplePlans}
        onOpenAnalytics={handleOpenSystemsAnalytics}
      />
    </div>
  );
};

export default App;
