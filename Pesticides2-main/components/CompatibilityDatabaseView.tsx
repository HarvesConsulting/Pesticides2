import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CompatibilityRule,
  CompatibilityRuleType,
  CompatibilityStatus,
  CustomProductEntry,
  Product,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import CollapsibleInfo from './CollapsibleInfo';
import {
  activeIngredientMatchesRuleItem,
  CatalogActiveIngredientEntry,
  checkMultiProductMixCompatibility,
  DEFAULT_MAX_APPLICATIONS_PER_ROTATION,
  getCatalogCompatibilityMetadata,
  getEffectiveCompatibilityRules,
  getFormulationPairKey,
  getMixFormulationPairSummaries,
  getProductFormulation,
  getProductMaxApplications,
  isNotApplicableGranularRule,
  MAX_ALLOWED_APPLICATIONS_LIMIT,
  STANDARD_FORMULATIONS,
} from '../services/compatibilityService';
import {
  DEFAULT_FORMULATION_MATRIX_RULES,
  FORMULATION_MATRIX_ORDER,
} from '../data/formulationMatrix';
import {
  DEFAULT_ACTIVE_INGREDIENT_RULES,
  isBuiltInCompatibilityRuleId,
  isBuiltInAiRuleId,
  parseActiveIngredientCsv,
  ParsedCompatibilityCsvRule,
} from '../data/activeIngredientRules';
import { SaveCompatibilityRuleInput } from '../services/compatibilityDbService';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';

interface CompatibilityDatabaseViewProps {
  compatibilityDb: TankMixCompatibilityDatabase;
  customProducts?: CustomProductEntry[];
  firebaseUser: User | null;
  isLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onSaveRule: (input: SaveCompatibilityRuleInput) => Promise<void>;
  onSeedFormulationMatrix: (overwriteExisting?: boolean) => Promise<number>;
  onSeedActiveIngredientRules: (overwriteExisting?: boolean) => Promise<number>;
  onImportActiveIngredientCsv: (rules: ParsedCompatibilityCsvRule[]) => Promise<number>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onSaveProductFormulation: (productName: string, formulation: string) => Promise<void>;
  onDeleteProductFormulation: (mappingId: string) => Promise<void>;
  onSaveProductRotationLimit: (productName: string, maxApplications: number) => Promise<void>;
  onDeleteProductRotationLimit: (limitId: string) => Promise<void>;
}

type DbTab = 'active_ingredient' | 'all_ai' | 'formulation' | 'products' | 'checker';

const STATUS_BADGE_MAP: Record<
  CompatibilityStatus,
  { labelUK: string; labelEN: string; classes: string }
> = {
  incompatible: {
    labelUK: 'Несумісні',
    labelEN: 'Incompatible',
    classes: 'bg-red-100 text-red-800 border-red-200',
  },
  conditional: {
    labelUK: 'Умовно сумісні',
    labelEN: 'Conditional',
    classes: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  compatible: {
    labelUK: 'Сумісні',
    labelEN: 'Compatible',
    classes: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
};

const CompatibilityDatabaseView: React.FC<CompatibilityDatabaseViewProps> = ({
  compatibilityDb,
  customProducts = [],
  firebaseUser,
  isLoading,
  dbError,
  onSignInGoogle,
  onSaveRule,
  onSeedFormulationMatrix,
  onSeedActiveIngredientRules,
  onImportActiveIngredientCsv,
  onDeleteRule,
  onSaveProductFormulation,
  onDeleteProductFormulation,
  onSaveProductRotationLimit,
  onDeleteProductRotationLimit,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [activeTab, setActiveTab] = useState<DbTab>('formulation');
  const [formulationViewMode, setFormulationViewMode] = useState<'matrix' | 'list'>('matrix');

  // Rule Form State (shared between AI and Formulation tabs)
  const [itemA, setItemA] = useState('');
  const [itemB, setItemB] = useState('');
  const [status, setStatus] = useState<CompatibilityStatus>('incompatible');
  const [note, setNote] = useState('');
  const [isSavingRule, setIsSavingRule] = useState(false);
  const [isSyncingMatrix, setIsSyncingMatrix] = useState(false);
  const [isSyncingAi, setIsSyncingAi] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Filters for Rules list
  const [ruleSearch, setRuleSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | CompatibilityStatus>('ALL');
  const [deletingRuleId, setDeletingRuleId] = useState<string | null>(null);

  // Product Formulations & Rotation Limits Tab State
  const [productSearch, setProductSearch] = useState('');
  const [productTypeFilter, setProductTypeFilter] = useState<'ALL' | 'fungicide' | 'insecticide' | 'herbicide'>('ALL');
  const [formulationFilter, setFormulationFilter] = useState<'ALL' | 'ASSIGNED' | 'UNASSIGNED' | 'CUSTOM_ROTATION'>('ALL');
  const [savingProductName, setSavingProductName] = useState<string | null>(null);
  const [savingRotationProductName, setSavingRotationProductName] = useState<string | null>(null);
  const [customFormulationDrafts, setCustomFormulationDrafts] = useState<Record<string, string>>({});

  // Tank-Mix Checker Tab State
  const [selectedMixProductNames, setSelectedMixProductNames] = useState<string[]>([]);
  const [checkerSearch, setCheckerSearch] = useState('');

  // All Active Ingredients Directory Tab State
  const [aiCatalogSearch, setAiCatalogSearch] = useState('');
  const [aiCatalogTypeFilter, setAiCatalogTypeFilter] = useState<'ALL' | 'fungicide' | 'insecticide' | 'herbicide'>('ALL');

  const [isSigningIn, setIsSigningIn] = useState(false);

  const { allProducts, allActiveIngredients, allActiveIngredientEntries } = useMemo(
    () => getCatalogCompatibilityMetadata(customProducts),
    [customProducts]
  );

  const effectiveRules = useMemo(
    () => getEffectiveCompatibilityRules(compatibilityDb),
    [compatibilityDb]
  );

  const firestoreFormulationRuleByPair = useMemo(() => {
    const map = new Map<string, CompatibilityRule>();
    compatibilityDb.rules
      .filter((r) => r.ruleType === 'formulation')
      .forEach((r) => {
        map.set(getFormulationPairKey(r.itemA, r.itemB), r);
      });
    return map;
  }, [compatibilityDb.rules]);

  const effectiveFormulationRuleByPair = useMemo(() => {
    const map = new Map<string, CompatibilityRule>();
    effectiveRules
      .filter((r) => r.ruleType === 'formulation')
      .forEach((r) => {
        map.set(getFormulationPairKey(r.itemA, r.itemB), r);
      });
    return map;
  }, [effectiveRules]);

  const syncedMatrixPairsCount = useMemo(() => {
    let count = 0;
    DEFAULT_FORMULATION_MATRIX_RULES.forEach((rule) => {
      if (firestoreFormulationRuleByPair.has(getFormulationPairKey(rule.itemA, rule.itemB))) {
        count += 1;
      }
    });
    return count;
  }, [firestoreFormulationRuleByPair]);

  const firestoreAiRulePairs = useMemo(() => {
    const set = new Set<string>();
    compatibilityDb.rules
      .filter((r) => r.ruleType === 'active_ingredient')
      .forEach((r) => {
        const normA = r.itemA.trim().toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
        const normB = r.itemB.trim().toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
        set.add(normA <= normB ? `${normA}::${normB}` : `${normB}::${normA}`);
      });
    return set;
  }, [compatibilityDb.rules]);

  const syncedAiPairsCount = useMemo(() => {
    let count = 0;
    DEFAULT_ACTIVE_INGREDIENT_RULES.forEach((rule) => {
      const normA = rule.itemA.trim().toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const normB = rule.itemB.trim().toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      const key = normA <= normB ? `${normA}::${normB}` : `${normB}::${normA}`;
      if (firestoreAiRulePairs.has(key)) {
        count += 1;
      }
    });
    return count;
  }, [firestoreAiRulePairs]);

  const aiRulesCount = useMemo(
    () => effectiveRules.filter((r) => r.ruleType === 'active_ingredient').length,
    [effectiveRules]
  );

  const formulationRulesCount = useMemo(
    () => effectiveRules.filter((r) => r.ruleType === 'formulation').length,
    [effectiveRules]
  );

  const formulationMappingByProduct = useMemo(() => {
    const map = new Map<string, { id: string; formulation: string }>();
    compatibilityDb.productFormulations.forEach((m) => {
      map.set(m.productName.trim().toLowerCase(), { id: m.id, formulation: m.formulation });
    });
    return map;
  }, [compatibilityDb.productFormulations]);

  const assignedFormulationsCount = useMemo(() => {
    return allProducts.filter((entry) => {
      const override = formulationMappingByProduct.get(entry.productName.trim().toLowerCase());
      return Boolean(override?.formulation || entry.formulation);
    }).length;
  }, [allProducts, formulationMappingByProduct]);

  const rotationLimitByProduct = useMemo(() => {
    const map = new Map<string, { id: string; maxApplications: number }>();
    (compatibilityDb.productRotationLimits || []).forEach((m) => {
      map.set(m.productName.trim().toLowerCase(), {
        id: m.id,
        maxApplications: m.maxApplications,
      });
    });
    return map;
  }, [compatibilityDb.productRotationLimits]);

  const customRotationLimitsCount = useMemo(() => {
    return (compatibilityDb.productRotationLimits || []).filter(
      (m) => m.maxApplications !== DEFAULT_MAX_APPLICATIONS_PER_ROTATION
    ).length;
  }, [compatibilityDb.productRotationLimits]);

  const handleTabChange = (tab: DbTab) => {
    const isAiPairNav =
      (activeTab === 'active_ingredient' && tab === 'all_ai') ||
      (activeTab === 'all_ai' && tab === 'active_ingredient');
    setActiveTab(tab);
    if (!isAiPairNav) {
      setItemA('');
      setItemB('');
      setNote('');
    }
    setFormError(null);
    setFormSuccess(null);
    setRuleSearch('');
    setStatusFilter('ALL');
  };

  const handlePrefillAiRule = (aiName: string, slot: 'itemA' | 'itemB') => {
    if (slot === 'itemA') {
      setItemA(aiName);
    } else {
      setItemB(aiName);
    }
    setActiveTab('active_ingredient');
    setFormError(null);
    setFormSuccess(null);
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setFormError(null);
    try {
      await onSignInGoogle();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : t('dbAuthRequiredDesc')
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAddRule = async (e: React.FormEvent, ruleType: CompatibilityRuleType) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const cleanA = itemA.trim();
    const cleanB = itemB.trim();
    if (!cleanA || !cleanB) {
      setFormError(
        isUk
          ? 'Вкажіть обидва значення для перевірки сумісності.'
          : 'Please enter both items to define a compatibility rule.'
      );
      return;
    }

    setIsSavingRule(true);
    try {
      await onSaveRule({
        ruleType,
        itemA: cleanA,
        itemB: cleanB,
        status,
        note: note.trim() || undefined,
      });
      setItemA('');
      setItemB('');
      setNote('');
      setFormSuccess(t('compatRuleSaved'));
      setTimeout(() => setFormSuccess(null), 2500);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Помилка збереження правила сумісності.'
      );
    } finally {
      setIsSavingRule(false);
    }
  };

  const handleToggleRuleStatus = async (rule: CompatibilityRule, nextStatus: CompatibilityStatus) => {
    setFormError(null);
    try {
      const isBuiltIn = isBuiltInCompatibilityRuleId(rule.id);
      await onSaveRule({
        id: isBuiltIn ? undefined : rule.id,
        ruleType: rule.ruleType,
        itemA: rule.itemA,
        itemB: rule.itemB,
        status: nextStatus,
        note: rule.note,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error updating rule.');
    }
  };

  const handleSeedOrResetMatrix = async (overwriteExisting: boolean) => {
    setFormError(null);
    setFormSuccess(null);
    setIsSyncingMatrix(true);
    try {
      const writtenCount = await onSeedFormulationMatrix(overwriteExisting);
      setFormSuccess(
        overwriteExisting
          ? t('compatMatrixResetSuccess')
          : t('compatMatrixSyncedSuccess', { count: writtenCount })
      );
      setTimeout(() => setFormSuccess(null), 3500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Помилка запису матриці в БД.');
    } finally {
      setIsSyncingMatrix(false);
    }
  };

  const handleSeedOrResetAiRules = async (overwriteExisting: boolean) => {
    setFormError(null);
    setFormSuccess(null);
    setIsSyncingAi(true);
    try {
      const writtenCount = await onSeedActiveIngredientRules(overwriteExisting);
      setFormSuccess(
        overwriteExisting
          ? t('compatAiResetSuccess')
          : t('compatAiSyncedSuccess', { count: writtenCount })
      );
      setTimeout(() => setFormSuccess(null), 3500);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Помилка запису правил у БД.');
    } finally {
      setIsSyncingAi(false);
    }
  };

  const handleCsvFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFormError(null);
    setFormSuccess(null);
    setIsSyncingAi(true);
    try {
      const text = await file.text();
      const parsed = parseActiveIngredientCsv(text);
      if (parsed.length === 0) {
        setFormError(t('compatCsvImportEmpty'));
        return;
      }
      const writtenCount = await onImportActiveIngredientCsv(parsed);
      setFormSuccess(t('compatCsvImportedSuccess', { count: writtenCount }));
      setTimeout(() => setFormSuccess(null), 4000);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Помилка імпорту CSV у БД.');
    } finally {
      setIsSyncingAi(false);
    }
  };

  const handleSelectMatrixCell = (codeA: string, codeB: string) => {
    const existingRule = effectiveFormulationRuleByPair.get(getFormulationPairKey(codeA, codeB));
    setItemA(codeA);
    setItemB(codeB);
    setStatus(existingRule ? existingRule.status : 'compatible');
    setNote(existingRule?.note || '');
    setFormError(null);
    setFormSuccess(null);
  };

  const handleDeleteRuleClick = async (ruleId: string) => {
    if (isBuiltInCompatibilityRuleId(ruleId)) return;
    setDeletingRuleId(ruleId);
    try {
      await onDeleteRule(ruleId);
    } finally {
      setDeletingRuleId(null);
    }
  };

  const handleSelectProductFormulation = async (productName: string, value: string) => {
    const existing = formulationMappingByProduct.get(productName.trim().toLowerCase());
    setFormError(null);

    if (value === '__CLEAR__') {
      if (!existing) return;
      setSavingProductName(productName);
      try {
        await onDeleteProductFormulation(existing.id);
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Error clearing formulation.');
      } finally {
        setSavingProductName(null);
      }
      return;
    }

    if (value === '__CUSTOM__') {
      setCustomFormulationDrafts((prev) => ({
        ...prev,
        [productName]: existing?.formulation || '',
      }));
      return;
    }

    setSavingProductName(productName);
    try {
      await onSaveProductFormulation(productName, value);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error saving formulation.');
    } finally {
      setSavingProductName(null);
    }
  };

  const handleSaveCustomFormulation = async (productName: string) => {
    const draft = (customFormulationDrafts[productName] || '').trim();
    if (!draft) return;
    setSavingProductName(productName);
    setFormError(null);
    try {
      await onSaveProductFormulation(productName, draft);
      setCustomFormulationDrafts((prev) => {
        const next = { ...prev };
        delete next[productName];
        return next;
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error saving custom formulation.');
    } finally {
      setSavingProductName(null);
    }
  };

  const handleChangeProductRotationLimit = async (productName: string, nextValue: number) => {
    const clamped = Math.max(
      1,
      Math.min(MAX_ALLOWED_APPLICATIONS_LIMIT, Math.round(nextValue))
    );
    const existing = rotationLimitByProduct.get(productName.trim().toLowerCase());
    setFormError(null);
    setSavingRotationProductName(productName);
    try {
      if (clamped === DEFAULT_MAX_APPLICATIONS_PER_ROTATION && existing) {
        await onDeleteProductRotationLimit(existing.id);
      } else {
        await onSaveProductRotationLimit(productName, clamped);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Error saving rotation limit.'
      );
    } finally {
      setSavingRotationProductName(null);
    }
  };

  const handleResetProductRotationLimit = async (productName: string) => {
    const existing = rotationLimitByProduct.get(productName.trim().toLowerCase());
    if (!existing) return;
    setFormError(null);
    setSavingRotationProductName(productName);
    try {
      await onDeleteProductRotationLimit(existing.id);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Error resetting rotation limit.'
      );
    } finally {
      setSavingRotationProductName(null);
    }
  };

  const visibleRules = useMemo(() => {
    if (activeTab !== 'active_ingredient' && activeTab !== 'formulation') return [];
    const q = ruleSearch.trim().toLowerCase();
    return effectiveRules.filter((rule) => {
      if (rule.ruleType !== activeTab) return false;
      if (statusFilter !== 'ALL' && rule.status !== statusFilter) return false;
      if (!q) return true;
      return (
        rule.itemA.toLowerCase().includes(q) ||
        rule.itemB.toLowerCase().includes(q) ||
        (rule.note || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveRules, activeTab, ruleSearch, statusFilter]);

  const filteredCatalogProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return allProducts.filter((entry) => {
      if (productTypeFilter !== 'ALL' && entry.type !== productTypeFilter) return false;
      const override = formulationMappingByProduct.get(entry.productName.trim().toLowerCase());
      const effectiveFormulation = override?.formulation || entry.formulation || '';
      const rotationOverride = rotationLimitByProduct.get(entry.productName.trim().toLowerCase());
      if (formulationFilter === 'ASSIGNED' && !effectiveFormulation) return false;
      if (formulationFilter === 'UNASSIGNED' && effectiveFormulation) return false;
      if (
        formulationFilter === 'CUSTOM_ROTATION' &&
        (!rotationOverride || rotationOverride.maxApplications === DEFAULT_MAX_APPLICATIONS_PER_ROTATION)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.productName.toLowerCase().includes(q) ||
        entry.activeIngredient.toLowerCase().includes(q) ||
        entry.manufacturer.toLowerCase().includes(q) ||
        effectiveFormulation.toLowerCase().includes(q)
      );
    });
  }, [allProducts, productSearch, productTypeFilter, formulationFilter, formulationMappingByProduct, rotationLimitByProduct]);

  const aiRulesList = useMemo(
    () => effectiveRules.filter((r) => r.ruleType === 'active_ingredient'),
    [effectiveRules]
  );

  const aiRuleCountByNormalized = useMemo(() => {
    const counts = new Map<string, number>();
    if (aiRulesList.length === 0) return counts;
    allActiveIngredientEntries.forEach((entry: CatalogActiveIngredientEntry) => {
      let count = 0;
      aiRulesList.forEach((rule) => {
        const matchesName =
          activeIngredientMatchesRuleItem(entry.name, rule.itemA) ||
          activeIngredientMatchesRuleItem(entry.name, rule.itemB);
        const matchesNameEn = entry.nameEN
          ? activeIngredientMatchesRuleItem(entry.nameEN, rule.itemA) ||
            activeIngredientMatchesRuleItem(entry.nameEN, rule.itemB)
          : false;
        if (matchesName || matchesNameEn) {
          count += 1;
        }
      });
      if (count > 0) {
        counts.set(entry.normalized, count);
      }
    });
    return counts;
  }, [allActiveIngredientEntries, aiRulesList]);

  const filteredCatalogActiveIngredients = useMemo(() => {
    const q = aiCatalogSearch.trim().toLowerCase();
    return allActiveIngredientEntries.filter((entry) => {
      if (aiCatalogTypeFilter !== 'ALL' && !entry.types.includes(aiCatalogTypeFilter)) {
        return false;
      }
      if (!q) return true;
      if (
        entry.name.toLowerCase().includes(q) ||
        entry.normalized.includes(q) ||
        (entry.nameEN && entry.nameEN.toLowerCase().includes(q))
      ) {
        return true;
      }
      if (
        entry.fracCodes.some(
          (c) =>
            c.code.toLowerCase().includes(q) ||
            c.groupNameUK.toLowerCase().includes(q) ||
            c.groupNameEN.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      if (
        entry.iracCodes.some(
          (c) =>
            c.code.toLowerCase().includes(q) ||
            c.groupNameUK.toLowerCase().includes(q) ||
            c.groupNameEN.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return entry.products.some((p) => p.productName.toLowerCase().includes(q));
    });
  }, [allActiveIngredientEntries, aiCatalogSearch, aiCatalogTypeFilter]);

  const checkerAvailableProducts = useMemo(() => {
    const q = checkerSearch.trim().toLowerCase();
    return allProducts.filter((p) => {
      if (selectedMixProductNames.includes(p.productName)) return false;
      if (!q) return true;
      const form = getProductFormulation(p.productName, compatibilityDb);
      return (
        p.productName.toLowerCase().includes(q) ||
        p.activeIngredient.toLowerCase().includes(q) ||
        form.toLowerCase().includes(q)
      );
    });
  }, [allProducts, checkerSearch, selectedMixProductNames, compatibilityDb]);

  const selectedMixProducts: Product[] = useMemo(() => {
    return selectedMixProductNames
      .map((name) => allProducts.find((p) => p.productName === name)?.product)
      .filter((p): p is Product => Boolean(p));
  }, [selectedMixProductNames, allProducts]);

  const checkerResult = useMemo(
    () => checkMultiProductMixCompatibility(selectedMixProducts, compatibilityDb),
    [selectedMixProducts, compatibilityDb]
  );

  const checkerFormulationPairs = useMemo(
    () => getMixFormulationPairSummaries(selectedMixProducts, compatibilityDb),
    [selectedMixProducts, compatibilityDb]
  );

  const toggleProductInChecker = (productName: string) => {
    setSelectedMixProductNames((prev) => {
      if (prev.includes(productName)) {
        return prev.filter((n) => n !== productName);
      }
      if (prev.length >= 4) return prev;
      return [...prev, productName];
    });
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-indigo-100 text-indigo-700 flex-shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
                />
              </svg>
            </span>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-gray-800">
                {t('compatDbTitle')}
              </h2>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-sm text-gray-500">{t('compatDbDesc')}</p>
              </CollapsibleInfo>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {firebaseUser ? (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                <span>
                  {t('dbConnectedAs')}: {firebaseUser.email}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
              >
                {isSigningIn ? t('signingIn') : t('connectGoogleDb')}
              </button>
            )}
          </div>
        </div>

        {/* Summary Metrics */}
        <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-indigo-50/70 rounded-xl p-3 border border-indigo-100">
            <div className="text-xs text-indigo-700 font-medium">{t('compatStatAiRules')}</div>
            <div className="text-xl font-bold text-indigo-900 mt-0.5">{aiRulesCount}</div>
          </div>
          <div className="bg-sky-50/70 rounded-xl p-3 border border-sky-100">
            <div className="text-xs text-sky-700 font-medium">{t('compatStatCatalogAi')}</div>
            <div className="text-xl font-bold text-sky-900 mt-0.5">
              {allActiveIngredientEntries.length}
            </div>
          </div>
          <div className="bg-violet-50/70 rounded-xl p-3 border border-violet-100">
            <div className="text-xs text-violet-700 font-medium">
              {t('compatStatFormulationRules')}
            </div>
            <div className="text-xl font-bold text-violet-900 mt-0.5">{formulationRulesCount}</div>
          </div>
          <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
            <div className="text-xs text-emerald-700 font-medium">
              {t('compatStatProductFormulations')}
            </div>
            <div className="text-xl font-bold text-emerald-900 mt-0.5">
              {assignedFormulationsCount} / {allProducts.length}
            </div>
          </div>
          <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
            <div className="text-xs text-amber-800 font-medium">
              {t('compatStatRotationLimits')}
            </div>
            <div className="text-xl font-bold text-amber-950 mt-0.5">
              {customRotationLimitsCount}
              <span className="ml-2 text-xs font-semibold text-amber-700">
                ({t('rotationDefaultBadge')})
              </span>
            </div>
          </div>
        </div>

        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="amber"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
              >
                {isSigningIn ? t('signingIn') : t('signInWithGoogle')}
              </button>
            }
          >
            <span className="text-xs sm:text-sm text-amber-900">{t('compatDbAuthDesc')}</span>
          </CollapsibleInfo>
        )}

        {dbError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {dbError}
          </div>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="flex overflow-x-auto border-b border-gray-200 bg-gray-50">
          <button
            type="button"
            onClick={() => handleTabChange('active_ingredient')}
            className={`px-5 py-3.5 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${
              activeTab === 'active_ingredient'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('compatTabAi')} ({aiRulesCount})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('all_ai')}
            className={`px-5 py-3.5 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${
              activeTab === 'all_ai'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('compatTabAllAi')} ({allActiveIngredientEntries.length})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('formulation')}
            className={`px-5 py-3.5 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${
              activeTab === 'formulation'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('compatTabFormulations')} ({formulationRulesCount})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('products')}
            className={`px-5 py-3.5 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${
              activeTab === 'products'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('compatTabProductsTitle')} ({allProducts.length})
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('checker')}
            className={`px-5 py-3.5 text-sm font-bold whitespace-nowrap transition-colors border-b-2 ${
              activeTab === 'checker'
                ? 'border-indigo-600 text-indigo-700 bg-white'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t('compatTabMixChecker')}
          </button>
        </div>

        <div className="p-6">
          {formError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {formError}
            </div>
          )}
          {formSuccess && (
            <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
              {formSuccess}
            </div>
          )}

          {/* TAB 1 & TAB 2: Rule Management (Active Ingredients or Formulations) */}
          {(activeTab === 'active_ingredient' || activeTab === 'formulation') && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => handleAddRule(e, activeTab)}
                className="bg-gray-50 rounded-xl border border-gray-200 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="font-bold text-gray-800 text-base">
                    {activeTab === 'active_ingredient'
                      ? t('compatAddAiRuleTitle')
                      : t('compatAddFormulationRuleTitle')}
                  </h3>
                  <CollapsibleInfo variant="inline" title={t('expandNoteAndInfo')}>
                    <span className="text-xs text-gray-500">
                      {t('compatDefaultBehaviorHint')}
                    </span>
                  </CollapsibleInfo>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {activeTab === 'active_ingredient'
                        ? t('compatAi1Label')
                        : t('compatForm1Label')}
                    </label>
                    {activeTab === 'active_ingredient' ? (
                      <>
                        <input
                          type="text"
                          list="catalog-ai-options"
                          value={itemA}
                          onChange={(e) => setItemA(e.target.value)}
                          placeholder="напр., міді гідроксид"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          required
                        />
                      </>
                    ) : (
                      <>
                        <input
                          type="text"
                          list="standard-formulation-options"
                          value={itemA}
                          onChange={(e) => setItemA(e.target.value)}
                          placeholder="напр., КЕ"
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                          required
                        />
                      </>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {activeTab === 'active_ingredient'
                        ? t('compatAi2Label')
                        : t('compatForm2Label')}
                    </label>
                    {activeTab === 'active_ingredient' ? (
                      <input
                        type="text"
                        list="catalog-ai-options"
                        value={itemB}
                        onChange={(e) => setItemB(e.target.value)}
                        placeholder="напр., фосетил алюмінію"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        required
                      />
                    ) : (
                      <input
                        type="text"
                        list="standard-formulation-options"
                        value={itemB}
                        onChange={(e) => setItemB(e.target.value)}
                        placeholder="напр., ЗП"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        required
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {t('compatStatusLabel')}
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as CompatibilityStatus)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 font-semibold"
                    >
                      <option value="incompatible">{t('compatStatusIncompatible')}</option>
                      <option value="conditional">{t('compatStatusConditional')}</option>
                      <option value="compatible">{t('compatStatusCompatible')}</option>
                    </select>
                  </div>
                </div>

                <datalist id="catalog-ai-options">
                  {allActiveIngredients.map((ai) => (
                    <option key={ai} value={ai} />
                  ))}
                </datalist>

                <datalist id="standard-formulation-options">
                  {STANDARD_FORMULATIONS.map((f) => (
                    <option key={f.code} value={f.code}>
                      {isUk ? f.nameUK : f.nameEN}
                    </option>
                  ))}
                </datalist>

                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-grow">
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      {t('compatNoteLabel')}
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={400}
                      placeholder={t('compatNotePlaceholder')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isSavingRule}
                    className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition-colors disabled:opacity-60 whitespace-nowrap"
                  >
                    {isSavingRule ? t('savingToDb') : t('compatAddRuleButton')}
                  </button>
                </div>
              </form>

              {/* Active Ingredient PPDB Sync & CSV Import Controls */}
              {activeTab === 'active_ingredient' && (
                <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-gray-900 text-base">
                          {t('compatAiBaseTitle')}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-800 text-xs font-bold">
                          {t('compatFirestoreSyncedLabel', {
                            synced: syncedAiPairsCount,
                            total: DEFAULT_ACTIVE_INGREDIENT_RULES.length,
                          })}
                        </span>
                      </div>
                      <CollapsibleInfo variant="inline" className="mt-1">
                        <p className="text-xs text-gray-600">{t('compatAiBaseDesc')}</p>
                      </CollapsibleInfo>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {syncedAiPairsCount < DEFAULT_ACTIVE_INGREDIENT_RULES.length && (
                        <button
                          type="button"
                          onClick={() => void handleSeedOrResetAiRules(false)}
                          disabled={isSyncingAi}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                        >
                          {isSyncingAi
                            ? t('compatSyncingAi')
                            : `${t('compatSyncAiBtn')} (${DEFAULT_ACTIVE_INGREDIENT_RULES.length})`}
                        </button>
                      )}

                      {firebaseUser && syncedAiPairsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleSeedOrResetAiRules(true)}
                          disabled={isSyncingAi}
                          className="px-3 py-2 rounded-lg bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold transition-colors disabled:opacity-60"
                        >
                          {isSyncingAi ? t('compatSyncingAi') : t('compatResetAiBtn')}
                        </button>
                      )}

                      <label className="px-3 py-2 rounded-lg bg-white hover:bg-gray-50 border border-indigo-300 text-indigo-700 text-xs font-bold cursor-pointer transition-colors">
                        <span>{t('compatImportCsvBtn')}</span>
                        <input
                          type="file"
                          accept=".csv,text/csv"
                          onChange={(e) => void handleCsvFileSelected(e)}
                          disabled={isSyncingAi}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Formulation Matrix Sync Controls & View Toggle */}
              {activeTab === 'formulation' && (
                <div className="bg-violet-50/70 border border-violet-200 rounded-xl p-4 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-gray-900 text-base">
                          {t('compatMatrixTitle')}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-white border border-violet-200 text-violet-800 text-xs font-bold">
                          {t('compatFirestoreSyncedLabel', {
                            synced: syncedMatrixPairsCount,
                            total: DEFAULT_FORMULATION_MATRIX_RULES.length,
                          })}
                        </span>
                      </div>
                      <CollapsibleInfo variant="inline" className="mt-1">
                        <p className="text-xs text-gray-600">{t('compatMatrixDesc')}</p>
                      </CollapsibleInfo>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-gray-300 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setFormulationViewMode('matrix')}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                            formulationViewMode === 'matrix'
                              ? 'bg-indigo-600 text-white'
                              : 'text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {t('compatMatrixViewBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setFormulationViewMode('list')}
                          className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                            formulationViewMode === 'list'
                              ? 'bg-indigo-600 text-white'
                              : 'text-gray-700 hover:bg-gray-100'
                          }`}
                        >
                          {t('compatListViewBtn')} ({formulationRulesCount})
                        </button>
                      </div>

                      {syncedMatrixPairsCount < DEFAULT_FORMULATION_MATRIX_RULES.length && (
                        <button
                          type="button"
                          onClick={() => void handleSeedOrResetMatrix(false)}
                          disabled={isSyncingMatrix}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-60"
                        >
                          {isSyncingMatrix ? t('compatSyncingMatrix') : t('compatSyncMatrixBtn')}
                        </button>
                      )}

                      {firebaseUser && syncedMatrixPairsCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleSeedOrResetMatrix(true)}
                          disabled={isSyncingMatrix}
                          className="px-3 py-2 rounded-lg bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 text-xs font-semibold transition-colors disabled:opacity-60"
                        >
                          {isSyncingMatrix ? t('compatSyncingMatrix') : t('compatResetMatrixBtn')}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Legend */}
                  <CollapsibleInfo
                    variant="subtle"
                    tone="violet"
                    title={isUk ? 'Легенда матриці сумісності' : 'Compatibility matrix legend'}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-emerald-500 flex-shrink-0" />
                        <span className="text-gray-800 font-medium">{t('compatLegendCompatible')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-amber-400 flex-shrink-0" />
                        <span className="text-gray-800 font-medium">{t('compatLegendConditional')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-red-500 flex-shrink-0" />
                        <span className="text-gray-800 font-medium">{t('compatLegendIncompatible')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-bold flex-shrink-0">
                          —
                        </span>
                        <span className="text-gray-800 font-medium">{t('compatLegendNotApplicable')}</span>
                      </div>
                    </div>
                  </CollapsibleInfo>

                  {formulationViewMode === 'matrix' && (
                    <div className="overflow-x-auto rounded-xl border border-gray-300 bg-slate-900 text-slate-100 shadow-inner">
                      <table className="min-w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-950 border-b border-slate-700">
                            <th className="sticky left-0 z-10 bg-slate-950 px-3 py-2.5 text-left font-bold text-slate-200 border-r border-slate-700 whitespace-nowrap">
                              {t('formulationLabel')}
                            </th>
                            {FORMULATION_MATRIX_ORDER.map((col) => (
                              <th
                                key={col.code}
                                className="px-2 py-2.5 text-center font-bold text-slate-200 whitespace-nowrap min-w-[48px]"
                                title={isUk ? col.nameUK : col.nameEN}
                              >
                                {col.code}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {FORMULATION_MATRIX_ORDER.map((row) => (
                            <tr key={row.code} className="hover:bg-slate-800/50">
                              <th
                                scope="row"
                                className="sticky left-0 z-10 bg-slate-900 px-3 py-2 text-left font-bold text-slate-100 border-r border-slate-700 whitespace-nowrap"
                                title={isUk ? row.nameUK : row.nameEN}
                              >
                                {row.shortLabel}
                              </th>
                              {FORMULATION_MATRIX_ORDER.map((col) => {
                                const pairKey = getFormulationPairKey(row.code, col.code);
                                const rule = effectiveFormulationRuleByPair.get(pairKey);
                                const cellStatus: CompatibilityStatus = rule?.status || 'compatible';
                                const isNotApplicable = rule
                                  ? isNotApplicableGranularRule(rule)
                                  : false;
                                const isSelected =
                                  (itemA.trim().toUpperCase() === row.code &&
                                    itemB.trim().toUpperCase() === col.code) ||
                                  (itemA.trim().toUpperCase() === col.code &&
                                    itemB.trim().toUpperCase() === row.code);

                                const statusLabel = isNotApplicable
                                  ? t('compatNotApplicableBadge')
                                  : isUk
                                    ? STATUS_BADGE_MAP[cellStatus].labelUK
                                    : STATUS_BADGE_MAP[cellStatus].labelEN;

                                return (
                                  <td
                                    key={`${row.code}-${col.code}`}
                                    className={`p-1 text-center ${
                                      isSelected ? 'bg-indigo-600/40 ring-1 ring-inset ring-indigo-300' : ''
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleSelectMatrixCell(row.code, col.code)}
                                      title={`${row.code} + ${col.code}: ${statusLabel}${rule?.note ? ` — ${rule.note}` : ''}`}
                                      className="w-7 h-7 mx-auto rounded-md flex items-center justify-center hover:bg-slate-700/80 transition-colors"
                                    >
                                      {isNotApplicable ? (
                                        <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-black leading-none">
                                          —
                                        </span>
                                      ) : cellStatus === 'compatible' ? (
                                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-emerald-500 shadow-sm" />
                                      ) : cellStatus === 'conditional' ? (
                                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-amber-400 shadow-sm" />
                                      ) : (
                                        <span className="inline-block w-3.5 h-3.5 rounded-full bg-red-500 shadow-sm" />
                                      )}
                                    </button>
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Filter & List of Rules */}
              {(activeTab === 'active_ingredient' ||
                (activeTab === 'formulation' && formulationViewMode === 'list')) && (
                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3 justify-between">
                    <input
                      type="text"
                      value={ruleSearch}
                      onChange={(e) => setRuleSearch(e.target.value)}
                      placeholder={t('compatSearchRulesPlaceholder')}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-grow"
                    />
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'ALL' | CompatibilityStatus)}
                      className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="ALL">{t('compatAllStatuses')}</option>
                      <option value="incompatible">{t('compatStatusIncompatible')}</option>
                      <option value="conditional">{t('compatStatusConditional')}</option>
                      <option value="compatible">{t('compatStatusCompatible')}</option>
                    </select>
                  </div>

                  {isLoading ? (
                    <div className="py-10 text-center text-gray-500 text-sm">
                      {t('compatLoading')}
                    </div>
                  ) : visibleRules.length === 0 ? (
                    <div className="py-10 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 text-gray-500 text-sm px-4">
                      {t('compatNoRulesYet')}
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 border border-gray-200 rounded-xl overflow-hidden max-h-[540px] overflow-y-auto">
                      {visibleRules.map((rule) => {
                        const badge = STATUS_BADGE_MAP[rule.status];
                        const isBuiltIn = isBuiltInCompatibilityRuleId(rule.id);
                        const isBuiltInAi = isBuiltInAiRuleId(rule.id);
                        const isNotApplicable = isNotApplicableGranularRule(rule);
                        return (
                          <div
                            key={rule.id}
                            className="p-4 bg-white flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-gray-50/70"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-gray-900 text-sm">
                                  {rule.itemA}
                                </span>
                                <span className="text-gray-400 font-bold text-xs">+</span>
                                <span className="font-bold text-gray-900 text-sm">
                                  {rule.itemB}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-xs font-bold ${badge.classes}`}
                                >
                                  {isNotApplicable
                                    ? t('compatNotApplicableBadge')
                                    : isUk
                                      ? badge.labelUK
                                      : badge.labelEN}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                    isBuiltIn
                                      ? 'bg-gray-100 text-gray-600'
                                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  }`}
                                >
                                  {isBuiltIn
                                    ? isBuiltInAi
                                      ? t('compatSourceBase')
                                      : t('compatSourceBuiltIn')
                                    : t('compatSourceFirestore')}
                                </span>
                              </div>
                              {rule.note && (
                                <p className="text-xs text-gray-600">{rule.note}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-shrink-0">
                              <select
                                value={rule.status}
                                onChange={(e) =>
                                  void handleToggleRuleStatus(
                                    rule,
                                    e.target.value as CompatibilityStatus
                                  )
                                }
                                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white"
                                aria-label={t('compatStatusLabel')}
                              >
                                <option value="incompatible">
                                  {t('compatStatusIncompatible')}
                                </option>
                                <option value="conditional">
                                  {t('compatStatusConditional')}
                                </option>
                                <option value="compatible">
                                  {t('compatStatusCompatible')}
                                </option>
                              </select>
                              {!isBuiltIn && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteRuleClick(rule.id)}
                                  disabled={deletingRuleId === rule.id}
                                  className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition-colors disabled:opacity-50"
                                >
                                  {t('delete')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Product -> Formulation Mapping */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <CollapsibleInfo variant="banner" tone="indigo" title={t('expandNoteAndInfo')}>
                <span className="text-xs text-indigo-900">{t('compatProductMappingHelp')}</span>
              </CollapsibleInfo>

              <div className="flex flex-col md:flex-row gap-3">
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder={t('searchByNameOrAI')}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-grow"
                />
                <select
                  value={productTypeFilter}
                  onChange={(e) =>
                    setProductTypeFilter(
                      e.target.value as 'ALL' | 'fungicide' | 'insecticide' | 'herbicide'
                    )
                  }
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="ALL">{t('compatAllProductTypes')}</option>
                  <option value="fungicide">{t('fungicides')}</option>
                  <option value="insecticide">{t('insecticides')}</option>
                  <option value="herbicide">{t('herbicides')}</option>
                </select>
                <select
                  value={formulationFilter}
                  onChange={(e) =>
                    setFormulationFilter(
                      e.target.value as 'ALL' | 'ASSIGNED' | 'UNASSIGNED' | 'CUSTOM_ROTATION'
                    )
                  }
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="ALL">{t('compatAllMappings')}</option>
                  <option value="ASSIGNED">{t('compatOnlyAssigned')}</option>
                  <option value="UNASSIGNED">{t('compatOnlyUnassigned')}</option>
                  <option value="CUSTOM_ROTATION">{t('compatOnlyCustomRotation')}</option>
                </select>
              </div>

              <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 max-h-[540px] overflow-y-auto">
                {filteredCatalogProducts.map((entry) => {
                  const mapped = formulationMappingByProduct.get(
                    entry.productName.trim().toLowerCase()
                  );
                  const currentFormulation = mapped?.formulation || entry.formulation || '';
                  const isOverriddenInDb = Boolean(mapped?.formulation);
                  const isCustomEditing = entry.productName in customFormulationDrafts;
                  const isKnownStandard = STANDARD_FORMULATIONS.some(
                    (f) => f.code === currentFormulation
                  );
                  const res = getProductResistanceSummary(entry.product);
                  const isSavingThis = savingProductName === entry.productName;

                  const rotationOverride = rotationLimitByProduct.get(
                    entry.productName.trim().toLowerCase()
                  );
                  const maxApplications = getProductMaxApplications(entry.productName, compatibilityDb);
                  const isCustomRotation =
                    Boolean(rotationOverride) &&
                    maxApplications !== DEFAULT_MAX_APPLICATIONS_PER_ROTATION;
                  const isSavingRotationThis = savingRotationProductName === entry.productName;
                  const rotationOptions = Array.from(
                    new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, maxApplications])
                  ).sort((a, b) => a - b);

                  return (
                    <div
                      key={entry.productName}
                      className="p-3.5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-gray-50/70"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-gray-900 text-sm">
                            {entry.productName}
                          </span>
                          {res.displayBadge && res.system && (
                            <ResistanceClassBadge
                              system={res.system}
                              codes={res.codes}
                              label={res.displayBadge}
                            />
                          )}
                          {currentFormulation && (
                            <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold">
                              {currentFormulation}
                            </span>
                          )}
                          {currentFormulation && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                                isOverriddenInDb
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-gray-100 text-gray-600'
                              }`}
                            >
                              {isOverriddenInDb ? t('compatUserOverrideTag') : t('compatCatalogDefaultTag')}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                              isCustomRotation
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {isCustomRotation
                              ? t('rotationCustomBadge', { count: maxApplications })
                              : t('rotationDefaultBadge')}
                          </span>
                        </div>
                        <div className="text-xs text-gray-500 mt-0.5 truncate">
                          {entry.activeIngredient}
                          {entry.manufacturer ? ` • ${entry.manufacturer}` : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
                        <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1">
                          <span className="text-[11px] font-semibold text-gray-600 whitespace-nowrap">
                            {t('rotationMaxLabel')}:
                          </span>
                          <button
                            type="button"
                            disabled={isSavingRotationThis || maxApplications <= 1}
                            onClick={() =>
                              void handleChangeProductRotationLimit(
                                entry.productName,
                                maxApplications - 1
                              )
                            }
                            className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 font-bold text-xs hover:bg-gray-100 disabled:opacity-40 flex items-center justify-center"
                            aria-label={`Decrease max applications for ${entry.productName}`}
                          >
                            -
                          </button>
                          <select
                            value={maxApplications}
                            disabled={isSavingRotationThis}
                            onChange={(e) =>
                              void handleChangeProductRotationLimit(
                                entry.productName,
                                Number(e.target.value)
                              )
                            }
                            aria-label={`${t('rotationMaxLabel')} ${entry.productName}`}
                            className="px-1.5 py-0.5 border border-gray-300 rounded text-xs font-bold bg-white text-gray-900"
                          >
                            {rotationOptions.map((n) => (
                              <option key={n} value={n}>
                                {n}×
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={
                              isSavingRotationThis ||
                              maxApplications >= MAX_ALLOWED_APPLICATIONS_LIMIT
                            }
                            onClick={() =>
                              void handleChangeProductRotationLimit(
                                entry.productName,
                                maxApplications + 1
                              )
                            }
                            className="w-6 h-6 rounded bg-white border border-gray-300 text-gray-700 font-bold text-xs hover:bg-gray-100 disabled:opacity-40 flex items-center justify-center"
                            aria-label={`Increase max applications for ${entry.productName}`}
                          >
                            +
                          </button>
                          {rotationOverride && (
                            <button
                              type="button"
                              disabled={isSavingRotationThis}
                              onClick={() =>
                                void handleResetProductRotationLimit(entry.productName)
                              }
                              title={t('rotationResetToDefault')}
                              className="px-1.5 py-0.5 rounded text-[11px] font-semibold text-amber-700 hover:bg-amber-100 transition-colors disabled:opacity-40"
                            >
                              ↺ 2×
                            </button>
                          )}
                        </div>

                        {isCustomEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={customFormulationDrafts[entry.productName] || ''}
                              onChange={(e) =>
                                setCustomFormulationDrafts((prev) => ({
                                  ...prev,
                                  [entry.productName]: e.target.value,
                                }))
                              }
                              maxLength={40}
                              placeholder="напр., КС"
                              className="w-24 px-2 py-1 border border-indigo-300 rounded text-xs"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveCustomFormulation(entry.productName)}
                              disabled={isSavingThis}
                              className="px-2.5 py-1 bg-indigo-600 text-white rounded text-xs font-bold"
                            >
                              ✓
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCustomFormulationDrafts((prev) => {
                                  const next = { ...prev };
                                  delete next[entry.productName];
                                  return next;
                                })
                              }
                              className="px-2 py-1 bg-gray-200 text-gray-700 rounded text-xs font-bold"
                            >
                              ✕
                            </button>
                          </div>
                        ) : (
                          <select
                            value={
                              !currentFormulation
                                ? '__CLEAR__'
                                : isKnownStandard
                                  ? currentFormulation
                                  : '__CUSTOM_EXISTING__'
                            }
                            disabled={isSavingThis}
                            onChange={(e) =>
                              void handleSelectProductFormulation(
                                entry.productName,
                                e.target.value
                              )
                            }
                            className="px-3 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white min-w-[180px]"
                          >
                            {(mapped || !entry.formulation) && (
                              <option value="__CLEAR__">
                                {entry.formulation && mapped
                                  ? `${t('compatResetToDefault')} (${entry.formulation})`
                                  : t('compatUnassignedFormulation')}
                              </option>
                            )}
                            {!isKnownStandard && currentFormulation && (
                              <option value="__CUSTOM_EXISTING__" disabled>
                                {currentFormulation}
                              </option>
                            )}
                            {STANDARD_FORMULATIONS.map((f) => (
                              <option key={f.code} value={f.code}>
                                {isUk ? f.nameUK : f.nameEN}
                              </option>
                            ))}
                            <option value="__CUSTOM__">{t('compatCustomFormulationOption')}</option>
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2B: All Active Ingredients Directory */}
          {activeTab === 'all_ai' && (
            <div className="space-y-4">
              <CollapsibleInfo
                variant="banner"
                tone="indigo"
                title={t('expandNoteAndInfo')}
                badge={
                  <span className="px-2 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-800 text-xs font-bold whitespace-nowrap">
                    {filteredCatalogActiveIngredients.length} / {allActiveIngredientEntries.length}
                  </span>
                }
              >
                <span className="text-xs text-indigo-900">{t('compatAllAiHelp')}</span>
              </CollapsibleInfo>

              <div className="flex flex-col md:flex-row gap-3">
                <input
                  type="text"
                  value={aiCatalogSearch}
                  onChange={(e) => setAiCatalogSearch(e.target.value)}
                  placeholder={t('compatAllAiSearchPlaceholder')}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 flex-grow"
                />
                <select
                  value={aiCatalogTypeFilter}
                  onChange={(e) =>
                    setAiCatalogTypeFilter(
                      e.target.value as 'ALL' | 'fungicide' | 'insecticide' | 'herbicide'
                    )
                  }
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                >
                  <option value="ALL">{t('compatAllProductTypes')}</option>
                  <option value="fungicide">{t('fungicides')}</option>
                  <option value="insecticide">{t('insecticides')}</option>
                  <option value="herbicide">{t('herbicides')}</option>
                </select>
              </div>

              {filteredCatalogActiveIngredients.length === 0 ? (
                <div className="py-10 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300 text-gray-500 text-sm px-4">
                  {t('compatNoCatalogAiFound')}
                </div>
              ) : (
                <div className="border border-gray-200 rounded-xl overflow-hidden divide-y divide-gray-100 max-h-[540px] overflow-y-auto">
                  {filteredCatalogActiveIngredients.map((entry) => {
                    const displayName =
                      entry.name.charAt(0).toUpperCase() + entry.name.slice(1);
                    const ruleCount = aiRuleCountByNormalized.get(entry.normalized) || 0;

                    return (
                      <div
                        key={entry.normalized}
                        className="p-4 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-gray-50/70"
                      >
                        <div className="min-w-0 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-gray-900 text-sm">
                              {displayName}
                            </span>
                            {entry.nameEN && (
                              <span className="text-xs text-gray-500 font-medium">
                                ({entry.nameEN})
                              </span>
                            )}
                            {entry.types.map((type) => (
                              <span
                                key={type}
                                className={`px-2 py-0.5 rounded text-[11px] font-bold border ${
                                  type === 'fungicide'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : type === 'insecticide'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {type === 'fungicide'
                                  ? t('fungicides')
                                  : type === 'insecticide'
                                    ? t('insecticides')
                                    : t('herbicides')}
                              </span>
                            ))}
                            {entry.fracCodes.length > 0 && (
                              <ResistanceClassBadge
                                system="FRAC"
                                codes={entry.fracCodes.map((c) => c.code)}
                                label={`FRAC ${entry.fracCodes.map((c) => c.code).join(' + ')}`}
                              />
                            )}
                            {entry.iracCodes.length > 0 && (
                              <ResistanceClassBadge
                                system="IRAC"
                                codes={entry.iracCodes.map((c) => c.code)}
                                label={`IRAC ${entry.iracCodes.map((c) => c.code).join(' + ')}`}
                              />
                            )}
                            {ruleCount > 0 && (
                              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold">
                                {t('compatHasRulesBadge', { count: ruleCount })}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {entry.products.map((prod) => {
                              const effectiveForm = getProductFormulation(
                                prod.productName,
                                compatibilityDb,
                                prod.formulation
                              );
                              return (
                                <span
                                  key={`${entry.normalized}-${prod.productName}`}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-xs font-medium"
                                >
                                  <span>{prod.productName}</span>
                                  {effectiveForm && (
                                    <span className="text-[10px] font-bold text-violet-700">
                                      ({effectiveForm})
                                    </span>
                                  )}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePrefillAiRule(entry.name, 'itemA')}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            {t('compatUseAsAi1')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrefillAiRule(entry.name, 'itemB')}
                            className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-300 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            {t('compatUseAsAi2')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Tank-Mix Compatibility Checker */}
          {activeTab === 'checker' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="font-bold text-gray-800 text-sm">
                    {t('compatCheckerSelectProducts')}
                  </h3>
                  <input
                    type="text"
                    value={checkerSearch}
                    onChange={(e) => setCheckerSearch(e.target.value)}
                    placeholder={t('searchByNameOrAI')}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-80 overflow-y-auto">
                    {checkerAvailableProducts.slice(0, 60).map((entry) => {
                      const form = getProductFormulation(entry.productName, compatibilityDb);
                      return (
                        <button
                          key={entry.productName}
                          type="button"
                          onClick={() => toggleProductInChecker(entry.productName)}
                          disabled={selectedMixProductNames.length >= 4}
                          className="w-full p-3 text-left hover:bg-indigo-50 flex items-center justify-between gap-2 transition-colors disabled:opacity-50"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-gray-900 text-sm">
                              {entry.productName}
                              {form && (
                                <span className="ml-2 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[11px] font-bold">
                                  {form}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-gray-500 truncate">
                              {entry.activeIngredient}
                            </div>
                          </div>
                          <span className="text-xs font-bold text-indigo-600">+ {t('add')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-bold text-gray-800 text-sm">
                      {t('compatCheckerSelectedMix')} ({selectedMixProducts.length}/4)
                    </h3>
                    {selectedMixProducts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedMixProductNames([])}
                        className="text-xs font-semibold text-gray-500 hover:text-red-600"
                      >
                        {t('compatClearMix')}
                      </button>
                    )}
                  </div>

                  {selectedMixProducts.length === 0 ? (
                    <div className="p-8 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-center text-sm text-gray-500">
                      {t('compatCheckerEmpty')}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {selectedMixProducts.map((p) => {
                        const form = getProductFormulation(p.productName, compatibilityDb);
                        return (
                          <div
                            key={p.productName}
                            className="p-3 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="font-bold text-gray-900 text-sm">
                                {p.productName}
                                {form && (
                                  <span className="ml-2 px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 text-[11px] font-bold">
                                    {form}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-gray-500">{p.activeIngredient}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleProductInChecker(p.productName)}
                              className="px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 rounded"
                            >
                              ✕
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {selectedMixProducts.length >= 2 && (
                    <div
                      className={`p-4 rounded-xl border ${
                        checkerResult.status === 'incompatible'
                          ? 'bg-red-50 border-red-200 text-red-900'
                          : checkerResult.status === 'conditional'
                            ? 'bg-amber-50 border-amber-200 text-amber-900'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      <div className="font-bold text-sm mb-1">
                        {checkerResult.status === 'incompatible'
                          ? t('compatVerdictIncompatible')
                          : checkerResult.status === 'conditional'
                            ? t('compatVerdictConditional')
                            : t('compatVerdictCompatible')}
                      </div>
                      {checkerResult.issues.length === 0 ? (
                        <p className="text-xs opacity-90">{t('compatVerdictCompatibleDesc')}</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5 text-xs">
                          {checkerResult.issues.map((issue, idx) => (
                            <li key={`${issue.ruleId}-${idx}`} className="leading-relaxed">
                              <span className="font-bold">
                                [{issue.direction === 'formulation'
                                  ? t('compatDirectionFormulation')
                                  : t('compatDirectionAi')}
                                : {issue.matchedA} + {issue.matchedB}]
                              </span>{' '}
                              <span>
                                ({issue.productAName} + {issue.productBName})
                              </span>
                              {issue.note ? ` — ${issue.note}` : ''}
                            </li>
                          ))}
                        </ul>
                      )}

                      {checkerFormulationPairs.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-black/10 space-y-1 text-xs">
                          {checkerFormulationPairs.map((pair, idx) => (
                            <div key={`${pair.productAName}-${pair.productBName}-${idx}`} className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-block w-2.5 h-2.5 rounded-full flex-shrink-0 ${
                                  pair.status === 'incompatible'
                                    ? 'bg-red-500'
                                    : pair.status === 'conditional'
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-500'
                                }`}
                              />
                              <span className="font-bold">
                                {pair.productAName} ({pair.formA}) + {pair.productBName} ({pair.formB}):
                              </span>
                              <span>
                                {pair.isNotApplicable
                                  ? t('compatNotApplicableBadge')
                                  : pair.note ||
                                    (isUk
                                      ? STATUS_BADGE_MAP[pair.status].labelUK
                                      : STATUS_BADGE_MAP[pair.status].labelEN)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CompatibilityDatabaseView;
