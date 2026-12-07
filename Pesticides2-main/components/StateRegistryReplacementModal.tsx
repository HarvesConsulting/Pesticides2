import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  CropType,
  CustomProductEntry,
  CustomProductType,
  PlotType,
  Product,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { SearchIcon } from './icons/SearchIcon';
import ResistanceClassBadge from './ResistanceClassBadge';
import { getProductResistanceSummary } from '../services/resistanceService';
import {
  checkCandidateAgainstMix,
  getFormulationLabel,
  getProductFormulation,
  getProductMaxApplications,
} from '../services/compatibilityService';
import { normalizeProductNameKey } from '../services/priceCalculationService';
import {
  formatAggregatedProductQuantity,
  FreeStockRemainder,
} from '../services/systemsAnalyticsService';
import { SaveCustomProductInput } from '../services/productDbService';
import {
  buildProductFromRegistryReplacement,
  findRegistryReplacementsForProduct,
  loadStateRegistry,
  ProductRegistryCheckResult,
  StateRegistryEntry,
  StateRegistryReplacementCandidate,
  toSaveCustomProductInput,
} from '../services/stateRegistryService';
import CollapsibleInfo from './CollapsibleInfo';

interface StateRegistryReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetProduct: Product | null;
  targetCheckResult?: ProductRegistryCheckResult | null;
  cropType: CropType;
  plotType?: PlotType;
  currentProductsInMix: Product[];
  adjacentProducts?: Product[];
  cropCatalogProducts: Product[];
  allCatalogProducts?: Product[];
  compatibilityDb?: TankMixCompatibilityDatabase;
  planProductUsageCounts?: Record<string, number>;
  freeStockMap?: Map<string, FreeStockRemainder>;
  customProducts?: CustomProductEntry[];
  isPreCare?: boolean;
  onReplaceProduct: (newProduct: Product, candidate: StateRegistryReplacementCandidate) => void;
  onSaveCustomProduct?: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
}

type MatchMode = 'all' | 'same_ai' | 'different_resistance';

const INITIAL_VISIBLE_LIMIT = 35;

const StateRegistryReplacementModal: React.FC<StateRegistryReplacementModalProps> = ({
  isOpen,
  onClose,
  targetProduct,
  targetCheckResult = null,
  cropType,
  plotType = 'field',
  currentProductsInMix,
  adjacentProducts = [],
  cropCatalogProducts,
  allCatalogProducts = [],
  compatibilityDb,
  planProductUsageCounts = {},
  freeStockMap,
  customProducts = [],
  isPreCare = false,
  onReplaceProduct,
  onSaveCustomProduct,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [entries, setEntries] = useState<StateRegistryEntry[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | CustomProductType>('ALL');
  const [matchMode, setMatchMode] = useState<MatchMode>('all');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_LIMIT);
  const [expandedScopes, setExpandedScopes] = useState<Record<string, boolean>>({});
  const [rateOverrides, setRateOverrides] = useState<
    Record<string, { rateField: string; rateHome: string }>
  >({});
  const [savingIds, setSavingIds] = useState<Record<string, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setCategoryFilter(targetProduct?.type || 'ALL');
    setMatchMode('all');
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
    setExpandedScopes({});
    setRateOverrides({});
    setSaveFeedback(null);

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    loadStateRegistry()
      .then((data) => {
        if (!cancelled) {
          setEntries(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : t('stateRegistryCheckLoadError'));
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, targetProduct?.productName, targetProduct?.type, cropType, t]);

  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
  }, [deferredQuery, categoryFilter, matchMode]);

  const excludeNames = useMemo(() => {
    const names = currentProductsInMix.map((p) => p.productName);
    if (targetProduct?.productName) names.push(targetProduct.productName);
    return names;
  }, [currentProductsInMix, targetProduct?.productName]);

  const allCategoryCandidates = useMemo(() => {
    if (!entries) return [];
    return findRegistryReplacementsForProduct({
      cropType,
      entries,
      targetProduct,
      categoryFilter,
      query: deferredQuery,
      mode: 'all',
      cropCatalogProducts,
      allCatalogProducts,
      excludeProductNames: excludeNames,
    });
  }, [
    entries,
    cropType,
    targetProduct,
    categoryFilter,
    deferredQuery,
    cropCatalogProducts,
    allCatalogProducts,
    excludeNames,
  ]);

  const counts = useMemo(() => {
    let sameAi = 0;
    let diffRes = 0;
    for (const c of allCategoryCandidates) {
      if (c.aiMatch) sameAi += 1;
      if (!c.sameResistanceClass && c.resistanceCodes.length > 0) diffRes += 1;
    }
    return {
      all: allCategoryCandidates.length,
      sameAi,
      diffRes,
    };
  }, [allCategoryCandidates]);

  const displayedCandidates = useMemo(() => {
    if (matchMode === 'same_ai') {
      return allCategoryCandidates.filter((c) => c.aiMatch);
    }
    if (matchMode === 'different_resistance') {
      return allCategoryCandidates.filter(
        (c) => !c.sameResistanceClass && c.resistanceCodes.length > 0
      );
    }
    return allCategoryCandidates;
  }, [allCategoryCandidates, matchMode]);

  const visibleCandidates = useMemo(
    () => displayedCandidates.slice(0, visibleLimit),
    [displayedCandidates, visibleLimit]
  );

  const mixSingleSiteFrac = useMemo(() => {
    const s = new Set<string>();
    currentProductsInMix.forEach((p) => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'FRAC') res.singleSiteCodes.forEach((c) => s.add(c));
    });
    return s;
  }, [currentProductsInMix]);

  const mixIrac = useMemo(() => {
    const s = new Set<string>();
    currentProductsInMix.forEach((p) => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'IRAC') res.codeStrings.forEach((c) => s.add(c));
    });
    return s;
  }, [currentProductsInMix]);

  const adjacentSingleSiteFrac = useMemo(() => {
    const s = new Set<string>();
    adjacentProducts.forEach((p) => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'FRAC') res.singleSiteCodes.forEach((c) => s.add(c));
    });
    return s;
  }, [adjacentProducts]);

  const adjacentIrac = useMemo(() => {
    const s = new Set<string>();
    adjacentProducts.forEach((p) => {
      const res = getProductResistanceSummary(p);
      if (res.system === 'IRAC') res.codeStrings.forEach((c) => s.add(c));
    });
    return s;
  }, [adjacentProducts]);

  const customDbKeys = useMemo(() => {
    const set = new Set<string>();
    customProducts.forEach((cp) => {
      set.add(`${cp.productName.trim().toLowerCase()}::${cp.productType}`);
    });
    return set;
  }, [customProducts]);

  const handleApplyCandidate = (candidate: StateRegistryReplacementCandidate) => {
    const override = rateOverrides[candidate.entry.id];
    const newProduct = buildProductFromRegistryReplacement(candidate, targetProduct, override);
    onReplaceProduct(newProduct, candidate);
  };

  const handleSaveCandidateToDb = async (candidate: StateRegistryReplacementCandidate) => {
    if (!onSaveCustomProduct) return;
    const id = candidate.entry.id;
    const input = toSaveCustomProductInput(candidate.entry, [cropType]);
    if (!input) return;

    const override = rateOverrides[id];
    const effectiveField =
      override?.rateField?.trim() || candidate.extractedRates.fieldRate || input.rateField;
    const effectiveHome =
      override?.rateHome?.trim() || candidate.extractedRates.homeRate || input.rateHome;

    setSavingIds((prev) => ({ ...prev, [id]: true }));
    setSaveFeedback(null);
    try {
      await onSaveCustomProduct({
        ...input,
        productName: candidate.cleanTradeName,
        rateField: effectiveField,
        rateHome: effectiveHome,
      });
      setSavedIds((prev) => ({ ...prev, [id]: true }));
      setSaveFeedback(
        t('registryReplaceSavedToDbNotice', {
          name: candidate.cleanTradeName,
          crop: t(cropType),
        })
      );
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : t('productDbSaveError'));
    } finally {
      setSavingIds((prev) => ({ ...prev, [id]: false }));
    }
  };

  if (!isOpen) return null;

  const cropLabel = t(cropType);
  const statusLabel =
    targetCheckResult?.status === 'other_crops'
      ? t('stateRegistryStatusOtherCropsBadge', { crop: cropLabel })
      : targetCheckResult?.status === 'registered_expired'
        ? t('stateRegistryStatusExpiredBadge')
        : targetCheckResult?.status === 'registered_cancelled'
          ? t('stateRegistryStatusCancelledBadge')
          : targetCheckResult?.status === 'not_found'
            ? t('stateRegistryStatusNotFoundBadge')
            : '';

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="agro-modal-panel bg-white rounded-xl shadow-2xl w-full max-w-3xl flex flex-col h-[90dvh] max-h-[820px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-gray-200">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-gray-900">
                {t('registryReplaceModalTitle')}
              </h2>
              <p className="text-xs text-gray-600 mt-0.5">
                {t('registryReplaceModalSubtitle', { crop: cropLabel })}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold shrink-0">
              {cropLabel}
            </span>
          </div>

          {targetProduct && (
            <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-gray-900 text-sm">
                  {targetProduct.productName}
                  {targetProduct.activeIngredient && (
                    <span className="font-normal text-gray-600 ml-2">
                      ({targetProduct.activeIngredient})
                    </span>
                  )}
                </div>
                {statusLabel && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-bold text-[11px]">
                    {statusLabel}
                  </span>
                )}
              </div>
              {targetCheckResult && targetCheckResult.otherCropsList.length > 0 && (
                <p className="text-amber-900">
                  {t('registryReplaceRegisteredElsewhere', {
                    crops: targetCheckResult.otherCropsList.map((c) => t(c)).join(', '),
                  })}
                </p>
              )}
            </div>
          )}

          {isPreCare && (
            <CollapsibleInfo
              variant="subtle"
              tone="emerald"
              title={t('preCareTitle')}
              className="mt-2.5"
            >
              <p>{t('registryReplacePreCareHint')}</p>
            </CollapsibleInfo>
          )}
        </div>

        {/* Search & Filter Controls */}
        <div className="p-4 border-b border-gray-200 bg-gray-50/70 space-y-3">
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <SearchIcon className="h-4 w-4 text-gray-400" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('registryReplaceSearchPlaceholder')}
              className="w-full pl-9 pr-9 py-2 text-sm bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-700 text-xs font-bold"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Match Mode Tabs */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMatchMode('all')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  matchMode === 'all'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                }`}
              >
                {t('registryReplaceTabAll', { crop: cropLabel })} ({counts.all})
              </button>
              <button
                type="button"
                onClick={() => setMatchMode('same_ai')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  matchMode === 'same_ai'
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-blue-50'
                }`}
              >
                {t('registryReplaceTabSameAi')} ({counts.sameAi})
              </button>
              <button
                type="button"
                onClick={() => setMatchMode('different_resistance')}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                  matchMode === 'different_resistance'
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-gray-700 border-gray-300 hover:bg-indigo-50'
                }`}
              >
                {t('registryReplaceTabDiffResistance')} ({counts.diffRes})
              </button>
            </div>

            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | CustomProductType)}
              className="px-2.5 py-1 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="ALL">{t('registryReplaceAllCategories')}</option>
              <option value="fungicide">{t('fungicides')}</option>
              <option value="insecticide">{t('insecticides')}</option>
              <option value="herbicide">{t('herbicides')}</option>
            </select>
          </div>

          {saveFeedback && (
            <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
              {saveFeedback}
            </div>
          )}
        </div>

        {/* Results List */}
        <div className="flex-grow overflow-y-auto p-4 space-y-3 bg-gray-50">
          {isLoading ? (
            <div className="text-center py-12 text-sm text-gray-600 font-medium">
              {t('stateRegistryCheckLoading')}
            </div>
          ) : loadError ? (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {loadError}
            </div>
          ) : visibleCandidates.length === 0 ? (
            <div className="text-center py-10 space-y-3">
              <p className="text-sm text-gray-600 font-medium">
                {t('registryReplaceEmpty', { crop: cropLabel })}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {matchMode !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setMatchMode('all')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100"
                  >
                    {t('registryReplaceShowAllForCrop')}
                  </button>
                )}
                {categoryFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter('ALL')}
                    className="px-3 py-1.5 rounded-lg bg-white text-gray-700 border border-gray-300 text-xs font-bold hover:bg-gray-100"
                  >
                    {t('registryReplaceAllCategories')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {visibleCandidates.map((candidate) => {
                const { entry, productType, cleanTradeName, extractedRates, catalogMatch } = candidate;
                const syntheticProduct = buildProductFromRegistryReplacement(
                  candidate,
                  targetProduct,
                  rateOverrides[entry.id]
                );

                const res = getProductResistanceSummary(syntheticProduct);
                const hasMixConflict =
                  (res.system === 'FRAC' && res.singleSiteCodes.some((c) => mixSingleSiteFrac.has(c))) ||
                  (res.system === 'IRAC' && res.codeStrings.some((c) => mixIrac.has(c)));
                const hasAdjacentConflict =
                  (res.system === 'FRAC' && res.singleSiteCodes.some((c) => adjacentSingleSiteFrac.has(c))) ||
                  (res.system === 'IRAC' && res.codeStrings.some((c) => adjacentIrac.has(c)));

                const compatRes = checkCandidateAgainstMix(
                  syntheticProduct,
                  currentProductsInMix,
                  compatibilityDb
                );
                const isIncompatible = compatRes.status === 'incompatible';
                const isConditional = compatRes.status === 'conditional';
                const formulation = getProductFormulation(
                  cleanTradeName,
                  compatibilityDb,
                  entry.formulation
                );
                const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
                const usedInPlan = planProductUsageCounts[cleanTradeName.trim().toLowerCase()] || 0;
                const maxAllowed = getProductMaxApplications(cleanTradeName, compatibilityDb);
                const isRotationReached = usedInPlan >= maxAllowed;

                const freeStockRec = freeStockMap?.get(normalizeProductNameKey(cleanTradeName));
                const freeStockLabel =
                  freeStockRec &&
                  !freeStockRec.unitMismatch &&
                  (freeStockRec.freeMassG > 0.0001 || freeStockRec.freeVolumeMl > 0.0001)
                    ? formatAggregatedProductQuantity(
                        freeStockRec.freeMassG,
                        freeStockRec.freeVolumeMl,
                        language
                      )
                    : '';

                const currentFieldRate =
                  rateOverrides[entry.id]?.rateField ??
                  (catalogMatch?.rateField || extractedRates.fieldRate || '');
                const currentHomeRate =
                  rateOverrides[entry.id]?.rateHome ??
                  (catalogMatch?.rateHome || extractedRates.homeRate || '');

                const isPreCareMismatch =
                  isPreCare &&
                  syntheticProduct.type === 'insecticide' &&
                  !syntheticProduct.preCare;

                const dbKey = `${cleanTradeName.trim().toLowerCase()}::${productType}`;
                const isAlreadySavedInDb =
                  Boolean(savedIds[entry.id]) ||
                  candidate.inCropCatalog ||
                  customDbKeys.has(dbKey);
                const isScopeExpanded = Boolean(expandedScopes[entry.id]);

                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border bg-white p-3.5 shadow-sm transition-colors ${
                      isIncompatible
                        ? 'border-red-300 bg-red-50/30'
                        : candidate.aiMatch
                          ? 'border-blue-300 ring-1 ring-blue-100'
                          : 'border-gray-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-gray-900 text-base">
                            {cleanTradeName}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                            № {entry.regNumber || '—'} • {isUk ? 'до' : 'until'}{' '}
                            {entry.expirationDateDisplay || '—'}
                          </span>
                          {candidate.aiMatch && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-bold">
                              {t('registryReplaceExactAiBadge')}
                            </span>
                          )}
                          {candidate.inCropCatalog && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                              {t('registryReplaceInCatalogBadge')}
                            </span>
                          )}
                          {freeStockLabel && (
                            <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-900 border border-teal-200 text-[10px] font-bold tabular-nums">
                              {t('freeStockBadge', { qty: freeStockLabel })}
                            </span>
                          )}
                          {formulation && (
                            <span
                              className="px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-bold"
                              title={formulationFull || t('formulationLabel')}
                            >
                              {formulation}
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

                        <p className="text-xs text-gray-700">
                          <span className="font-semibold">
                            {entry.activeIngredient || t('registryReplaceAiNotSpecified')}
                          </span>
                          {(entry.producer || entry.applicant) && (
                            <span className="text-gray-500">
                              {' '}
                              • {(entry.producer || entry.applicant).split(';')[0].split(',')[0]}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        {isIncompatible && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                            {t('compatMixIncompatibleBadge')}
                          </span>
                        )}
                        {isConditional && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                            {t('compatMixConditionalBadge')}
                          </span>
                        )}
                        {hasMixConflict && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                            {t('resistanceMixConflict')}
                          </span>
                        )}
                        {!hasMixConflict && hasAdjacentConflict && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                            {t('resistanceAdjacentConflict')}
                          </span>
                        )}
                        {isRotationReached ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-100 text-red-700 border border-red-200">
                            {t('rotationModalLimitReachedBadge', { count: usedInPlan, max: maxAllowed })}
                          </span>
                        ) : usedInPlan > 0 ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                            {t('rotationModalUsageBadge', { count: usedInPlan, max: maxAllowed })}
                          </span>
                        ) : null}
                        {isPreCareMismatch && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            {t('registryReplaceVerifyPreCareBadge')}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Scope snippet for current crop */}
                    <div className="mt-2 rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {t('registryReplaceScopeLabel', { crop: cropLabel })}:{' '}
                      </span>
                      <span>
                        {isScopeExpanded
                          ? `${entry.scope}${entry.notes ? ` (${entry.notes})` : ''}`
                          : extractedRates.matchedSnippet || entry.scope}
                      </span>
                      {(entry.scope.length > 140 || entry.notes) && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedScopes((prev) => ({
                              ...prev,
                              [entry.id]: !isScopeExpanded,
                            }))
                          }
                          className="ml-2 text-emerald-700 font-semibold hover:underline"
                        >
                          {isScopeExpanded
                            ? t('registryReplaceHideFullScope')
                            : t('registryReplaceShowFullScope')}
                        </button>
                      )}
                    </div>

                    {compatRes.issues.length > 0 && (
                      <div className="mt-1.5 space-y-0.5">
                        {compatRes.issues.map((issue, iIdx) => (
                          <p
                            key={`${issue.ruleId}-${iIdx}`}
                            className={`text-[11px] font-medium ${
                              issue.status === 'incompatible' ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            • [{issue.direction === 'formulation' ? t('compatDirectionFormulation') : t('compatDirectionAi')}: {issue.matchedA} + {issue.matchedB}]
                            {issue.note ? ` — ${issue.note}` : ''}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Norm Inputs + Apply Actions */}
                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex flex-wrap items-end justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {plotType === 'field' ? (
                          <label className="text-[11px] text-gray-600 font-semibold flex flex-col gap-0.5">
                            <span>{t('rateField')}</span>
                            <input
                              type="text"
                              value={currentFieldRate}
                              onChange={(e) =>
                                setRateOverrides((prev) => ({
                                  ...prev,
                                  [entry.id]: {
                                    rateField: e.target.value,
                                    rateHome: currentHomeRate,
                                  },
                                }))
                              }
                              placeholder={isUk ? 'напр. 0,6 л/га' : 'e.g. 0.6 L/ha'}
                              className="w-36 px-2 py-1 text-xs font-semibold text-gray-800 bg-white border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </label>
                        ) : (
                          <label className="text-[11px] text-gray-600 font-semibold flex flex-col gap-0.5">
                            <span>{t('rateHome')}</span>
                            <input
                              type="text"
                              value={currentHomeRate}
                              onChange={(e) =>
                                setRateOverrides((prev) => ({
                                  ...prev,
                                  [entry.id]: {
                                    rateField: currentFieldRate,
                                    rateHome: e.target.value,
                                  },
                                }))
                              }
                              placeholder={isUk ? 'напр. 10 мл/10 л' : 'e.g. 10 ml/10 L'}
                              className="w-40 px-2 py-1 text-xs font-semibold text-gray-800 bg-white border border-gray-300 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          </label>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onSaveCustomProduct && (
                          <button
                            type="button"
                            disabled={Boolean(savingIds[entry.id]) || isAlreadySavedInDb}
                            onClick={() => void handleSaveCandidateToDb(candidate)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                              isAlreadySavedInDb
                                ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-default'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                            }`}
                          >
                            {savingIds[entry.id]
                              ? '...'
                              : isAlreadySavedInDb
                                ? t('registryReplaceInDbDone')
                                : t('registryReplaceSaveToDbBtn')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleApplyCandidate(candidate)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors"
                        >
                          {t('registryReplaceApplyBtn')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              {displayedCandidates.length > visibleLimit && (
                <div className="pt-2 text-center">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + INITIAL_VISIBLE_LIMIT)}
                    className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100 transition-colors"
                  >
                    {t('registryReplaceLoadMore', {
                      remaining: displayedCandidates.length - visibleLimit,
                    })}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-gray-200 bg-white flex items-center justify-between gap-3">
          <span className="text-xs text-gray-500">
            {!isLoading &&
              !loadError &&
              t('registryReplaceFoundCount', { count: displayedCandidates.length })}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gray-200 text-gray-800 text-sm font-semibold rounded-lg hover:bg-gray-300 transition-colors"
          >
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default StateRegistryReplacementModal;
