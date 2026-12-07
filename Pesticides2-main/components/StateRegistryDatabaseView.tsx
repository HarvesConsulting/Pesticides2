import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { CropType, CustomProductEntry } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { ALL_CROP_TYPES, CORE_VEGETABLE_CROPS, getUnifiedCatalogProducts } from '../services/productCatalogService';
import { SaveCustomProductInput } from '../services/productDbService';
import {
  exportStateRegistryToCsv,
  isCompatibleProductCategory,
  loadStateRegistry,
  RegistryCategory,
  RegistryPeriod,
  RegistryStatus,
  StateRegistryEntry,
  toSaveCustomProductInput,
  TOTAL_STATE_REGISTRY_COUNT,
} from '../services/stateRegistryService';
import CollapsibleInfo from './CollapsibleInfo';

interface StateRegistryDatabaseViewProps {
  customProducts: CustomProductEntry[];
  onSaveCustomProduct: (input: SaveCustomProductInput, existingId?: string) => Promise<void>;
  initialSearchQuery?: string;
  initialCropFilter?: 'ALL' | CropType;
  onBackToPlan?: () => void;
}

const PAGE_SIZE = 50;

const QUICK_VEGETABLE_CROPS: CropType[] = [
  CropType.Tomato,
  CropType.Pepper,
  CropType.Cabbage,
  CropType.Onion,
  CropType.Carrot,
  CropType.Pumpkin,
  CropType.Potato,
  CropType.Beet,
  CropType.Corn,
];

const StateRegistryDatabaseView: React.FC<StateRegistryDatabaseViewProps> = ({
  customProducts,
  onSaveCustomProduct,
  initialSearchQuery = '',
  initialCropFilter = 'ALL',
  onBackToPlan,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const [entries, setEntries] = useState<StateRegistryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const deferredSearch = useDeferredValue(searchQuery);
  const [periodFilter, setPeriodFilter] = useState<'ALL' | RegistryPeriod>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | RegistryStatus>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | RegistryCategory>('ALL');
  const [cropFilter, setCropFilter] = useState<'ALL' | CropType>(initialCropFilter);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  useEffect(() => {
    setCropFilter(initialCropFilter);
  }, [initialCropFilter]);

  // Inline crop picker for adding compatible registry products to Pesticides DB
  const [addingEntry, setAddingEntry] = useState<StateRegistryEntry | null>(null);
  const [selectedCropsToAdd, setSelectedCropsToAdd] = useState<CropType[]>([]);
  const [isSavingToCatalog, setIsSavingToCatalog] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let isCancelled = false;
    setIsLoading(true);
    setLoadError(null);
    loadStateRegistry()
      .then((data) => {
        if (!isCancelled) {
          setEntries(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (!isCancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : isUk
                ? 'Не вдалося завантажити Державний реєстр пестицидів.'
                : 'Failed to load State Registry of Pesticides.'
          );
          setIsLoading(false);
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [isUk]);

  const catalogProductKeySet = useMemo(() => {
    const unified = getUnifiedCatalogProducts(customProducts);
    const set = new Set<string>();
    unified.forEach((p) => {
      set.add(`${p.productName.trim().toLowerCase()}::${p.productType}`);
    });
    return set;
  }, [customProducts]);

  const stats = useMemo(() => {
    let active = 0;
    let expired = 0;
    let cancelled = 0;
    let period2020 = 0;
    let period2008 = 0;
    for (const e of entries) {
      if (e.status === 'active') active += 1;
      else if (e.status === 'expired') expired += 1;
      else cancelled += 1;

      if (e.period === '2020-2024') period2020 += 1;
      else period2008 += 1;
    }
    return {
      total: entries.length || TOTAL_STATE_REGISTRY_COUNT,
      active,
      expired,
      cancelled,
      period2020,
      period2008,
    };
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    return entries.filter((e) => {
      if (periodFilter !== 'ALL' && e.period !== periodFilter) return false;
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (categoryFilter !== 'ALL' && e.category !== categoryFilter) return false;
      if (cropFilter !== 'ALL' && !e.matchedVegetableCrops.includes(cropFilter)) return false;

      if (tokens.length > 0) {
        for (const tok of tokens) {
          if (!e.searchText.includes(tok)) return false;
        }
      }
      return true;
    });
  }, [entries, deferredSearch, periodFilter, statusFilter, categoryFilter, cropFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [deferredSearch, periodFilter, statusFilter, categoryFilter, cropFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const categoryLabel = (cat: RegistryCategory): string => {
    switch (cat) {
      case 'fungicide':
        return isUk ? 'Фунгіцид' : 'Fungicide';
      case 'insecticide':
        return isUk ? 'Інсектицид' : 'Insecticide';
      case 'herbicide':
        return isUk ? 'Гербіцид / десикант' : 'Herbicide / Desiccant';
      case 'growth_regulator':
        return isUk ? 'Регулятор росту' : 'Growth regulator';
      case 'fertilizer':
        return isUk ? 'Агрохімікат / добриво' : 'Fertilizer / Agrochemical';
      default:
        return isUk ? 'Інше' : 'Other';
    }
  };

  const categoryBadgeCls = (cat: RegistryCategory): string => {
    switch (cat) {
      case 'fungicide':
        return 'bg-blue-50 text-blue-800 border-blue-200';
      case 'insecticide':
        return 'bg-rose-50 text-rose-800 border-rose-200';
      case 'herbicide':
        return 'bg-amber-50 text-amber-800 border-amber-200';
      case 'growth_regulator':
        return 'bg-violet-50 text-violet-800 border-violet-200';
      case 'fertilizer':
        return 'bg-teal-50 text-teal-800 border-teal-200';
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const statusLabel = (st: RegistryStatus): string => {
    if (st === 'active') return isUk ? 'Діюча' : 'Active';
    if (st === 'cancelled') return isUk ? 'Анульовано' : 'Cancelled';
    return isUk ? 'Термін дії минув' : 'Expired';
  };

  const statusBadgeCls = (st: RegistryStatus): string => {
    if (st === 'active') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (st === 'cancelled') return 'bg-red-100 text-red-800 border-red-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setPeriodFilter('ALL');
    setStatusFilter('ALL');
    setCategoryFilter('ALL');
    setCropFilter('ALL');
  };

  const openAddToCatalogModal = (entry: StateRegistryEntry) => {
    setAddingEntry(entry);
    setSelectedCropsToAdd(
      entry.matchedVegetableCrops.length > 0
        ? entry.matchedVegetableCrops
        : [CropType.Tomato]
    );
    setSaveError(null);
  };

  const toggleCropSelection = (crop: CropType) => {
    setSelectedCropsToAdd((prev) =>
      prev.includes(crop) ? prev.filter((c) => c !== crop) : [...prev, crop]
    );
  };

  const handleConfirmAddToCatalog = async () => {
    if (!addingEntry || selectedCropsToAdd.length === 0) return;
    const input = toSaveCustomProductInput(addingEntry, selectedCropsToAdd);
    if (!input) return;

    setIsSavingToCatalog(true);
    setSaveError(null);
    try {
      await onSaveCustomProduct(input);
      setSaveNotice(
        isUk
          ? `Препарат «${input.productName}» додано до бази препаратів (${selectedCropsToAdd.length} культур).`
          : `Product "${input.productName}" added to Pesticides Database (${selectedCropsToAdd.length} crop(s)).`
      );
      setAddingEntry(null);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : isUk
            ? 'Помилка збереження препарату.'
            : 'Failed to save product.'
      );
    } finally {
      setIsSavingToCatalog(false);
    }
  };

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    periodFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    cropFilter !== 'ALL';

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex-shrink-0">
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
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </span>
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-gray-800">
                {t('stateRegistryDbBlockTitle')}
              </h2>
              <CollapsibleInfo variant="inline" className="mt-1">
                <p className="text-sm text-gray-500">{t('stateRegistryDbBlockDesc')}</p>
              </CollapsibleInfo>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onBackToPlan && (
              <button
                type="button"
                onClick={onBackToPlan}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                <span>← {t('stateRegistryCheckBackToPlanBtn')}</span>
              </button>
            )}
            <button
              type="button"
              disabled={isLoading || filteredEntries.length === 0}
              onClick={() => exportStateRegistryToCsv(filteredEntries)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-800 text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 text-emerald-700"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                />
              </svg>
              <span>
                {isUk ? 'Експорт CSV' : 'Export CSV'} ({filteredEntries.length.toLocaleString()})
              </span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="mt-5 pt-4 border-t border-gray-100 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/70">
            <div className="text-xs text-slate-600 font-medium">
              {isUk ? 'Усього записів у реєстрі' : 'Total registry records'}
            </div>
            <div className="text-xl font-bold text-slate-900 mt-0.5 tabular-nums">
              {stats.total.toLocaleString()}
            </div>
          </div>
          <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
            <div className="text-xs text-emerald-700 font-medium">
              {isUk ? 'Діючі реєстрації' : 'Active registrations'}
            </div>
            <div className="text-xl font-bold text-emerald-800 mt-0.5 tabular-nums">
              {isLoading ? '—' : stats.active.toLocaleString()}
            </div>
          </div>
          <div className="bg-blue-50/70 rounded-xl p-3 border border-blue-100">
            <div className="text-xs text-blue-700 font-medium">
              {isUk ? 'Розділ 2020–2024' : 'Section 2020–2024'}
            </div>
            <div className="text-xl font-bold text-blue-800 mt-0.5 tabular-nums">
              {isLoading ? '—' : stats.period2020.toLocaleString()}
            </div>
          </div>
          <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
            <div className="text-xs text-amber-700 font-medium">
              {isUk ? 'Завершені / анульовані' : 'Expired / cancelled'}
            </div>
            <div className="text-xl font-bold text-amber-800 mt-0.5 tabular-nums">
              {isLoading ? '—' : (stats.expired + stats.cancelled).toLocaleString()}
            </div>
          </div>
        </div>

        {saveNotice && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center justify-between gap-3">
            <span>{saveNotice}</span>
            <button
              type="button"
              onClick={() => setSaveNotice(null)}
              className="text-xs font-semibold text-emerald-700 hover:underline shrink-0"
            >
              {t('close')}
            </button>
          </div>
        )}

        {loadError && (
          <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
            {loadError}
          </div>
        )}
      </div>

      {/* Search & Filters Bar */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isUk
                ? 'Пошук: назва, діюча речовина, № реєстрації, культура, заявник...'
                : 'Search: product, active ingredient, reg. #, crop, applicant...'
            }
            className="sm:col-span-2 px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />

          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as 'ALL' | RegistryPeriod)}
            aria-label={isUk ? 'Період реєстру' : 'Registry period'}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">
              {isUk ? 'Усі періоди (2008–2024)' : 'All periods (2008–2024)'}
            </option>
            <option value="2020-2024">2020–2024</option>
            <option value="2008-2019">2008–2019</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | RegistryStatus)}
            aria-label={isUk ? 'Статус реєстрації' : 'Registration status'}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">{isUk ? 'Усі статуси' : 'All statuses'}</option>
            <option value="active">{isUk ? 'Діючі' : 'Active'}</option>
            <option value="expired">{isUk ? 'Термін дії минув' : 'Expired'}</option>
            <option value="cancelled">{isUk ? 'Анульовано' : 'Cancelled'}</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | RegistryCategory)}
            aria-label={isUk ? 'Категорія препарату' : 'Category'}
            className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">{isUk ? 'Усі категорії' : 'All categories'}</option>
            <option value="fungicide">{isUk ? 'Фунгіциди / протруйники' : 'Fungicides'}</option>
            <option value="insecticide">{isUk ? 'Інсектициди / акарициди' : 'Insecticides'}</option>
            <option value="herbicide">{isUk ? 'Гербіциди / десиканти' : 'Herbicides'}</option>
            <option value="growth_regulator">{isUk ? 'Регулятори росту' : 'Growth regulators'}</option>
            <option value="fertilizer">{isUk ? 'Агрохімікати / добрива' : 'Fertilizers'}</option>
            <option value="other">{isUk ? 'Інше' : 'Other'}</option>
          </select>
        </div>

        {/* Quick Vegetable Crop Filter */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-xs font-semibold text-gray-500 mr-1">
            {isUk ? 'Овочеві культури:' : 'Vegetable crops:'}
          </span>
          <button
            type="button"
            onClick={() => setCropFilter('ALL')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
              cropFilter === 'ALL'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
            }`}
          >
            {isUk ? 'Усі' : 'All'}
          </button>
          {QUICK_VEGETABLE_CROPS.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => setCropFilter((prev) => (prev === crop ? 'ALL' : crop))}
              className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors ${
                cropFilter === crop
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              {t(crop)}
            </button>
          ))}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="ml-auto px-2.5 py-1 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200"
            >
              {isUk ? 'Скинути фільтри' : 'Reset filters'}
            </button>
          )}
        </div>
      </div>

      {/* Results Count + Top Pagination */}
      {!isLoading && !loadError && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-gray-600 px-1">
          <div className="font-medium tabular-nums">
            {isUk
              ? `Знайдено ${filteredEntries.length.toLocaleString()} записів • Сторінка ${safePage} з ${totalPages}`
              : `Found ${filteredEntries.length.toLocaleString()} records • Page ${safePage} of ${totalPages}`}
          </div>
          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage(1)}
                className="px-2.5 py-1 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
              >
                «
              </button>
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
              >
                {isUk ? 'Попередня' : 'Prev'}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
              >
                {isUk ? 'Наступна' : 'Next'}
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage(totalPages)}
                className="px-2.5 py-1 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
              >
                »
              </button>
            </div>
          )}
        </div>
      )}

      {/* Registry List */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-600 mx-auto mb-3"></div>
          <p className="text-gray-600 text-sm font-medium">
            {isUk
              ? 'Завантаження Державного реєстру пестицидів...'
              : 'Loading State Registry of Pesticides...'}
          </p>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-10 text-center space-y-2">
          <p className="text-gray-700 font-semibold text-sm">
            {isUk
              ? 'За заданими фільтрами записів у реєстрі не знайдено.'
              : 'No registry records match the selected filters.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {isUk ? 'Скинути фільтри' : 'Reset filters'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {pageEntries.map((entry) => {
            const isExpanded = Boolean(expandedIds[entry.id]);
            const canAddToCatalog = isCompatibleProductCategory(entry.category);
            const alreadyInCatalog =
              canAddToCatalog &&
              catalogProductKeySet.has(
                `${entry.tradeName.trim().toLowerCase()}::${entry.category}`
              );

            return (
              <div
                key={entry.id}
                className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden hover:border-emerald-200 transition-colors"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base sm:text-lg font-bold text-gray-900">
                          {entry.tradeName}
                        </h3>
                        {entry.formulation && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold">
                            {entry.formulation}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 rounded border text-xs font-semibold ${statusBadgeCls(
                            entry.status
                          )}`}
                        >
                          {statusLabel(entry.status)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded border text-xs font-semibold ${categoryBadgeCls(
                            entry.category
                          )}`}
                        >
                          {categoryLabel(entry.category)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-xs font-medium tabular-nums">
                          {entry.period}
                        </span>
                        {alreadyInCatalog && (
                          <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                            {isUk ? 'Є в базі препаратів' : 'In catalog'}
                          </span>
                        )}
                      </div>

                      {entry.activeIngredient && (
                        <div className="text-sm text-gray-700 font-medium">
                          <span className="text-gray-500">
                            {isUk ? 'Діюча речовина:' : 'Active ingredient:'}{' '}
                          </span>
                          <span>{entry.activeIngredient}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                        {entry.regNumber && (
                          <span className="tabular-nums">
                            № {entry.regNumber}
                            {entry.certificate ? ` (${entry.certificate})` : ''}
                          </span>
                        )}
                        {(entry.issueDateDisplay || entry.expirationDateDisplay) && (
                          <span className="tabular-nums">
                            {isUk ? 'Дія:' : 'Validity:'}{' '}
                            {entry.issueDateDisplay || '—'} → {entry.expirationDateDisplay || '—'}
                          </span>
                        )}
                        {entry.toxicityClass && entry.toxicityClass !== '—' && (
                          <span>
                            {isUk ? 'Клас небезпечності:' : 'Hazard class:'} {entry.toxicityClass}
                          </span>
                        )}
                      </div>

                      {entry.scope && (
                        <p className="text-xs text-gray-600 line-clamp-2 pt-0.5">
                          <span className="font-semibold text-gray-700">
                            {isUk ? 'Застосування: ' : 'Scope: '}
                          </span>
                          {entry.scope}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleExpanded(entry.id)}
                        className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold transition-colors"
                      >
                        {isExpanded
                          ? isUk
                            ? 'Згорнути деталі'
                            : 'Hide details'
                          : isUk
                            ? 'Детальніше'
                            : 'Details'}
                      </button>

                      {canAddToCatalog && !alreadyInCatalog && (
                        <button
                          type="button"
                          onClick={() => openAddToCatalogModal(entry)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition-colors"
                        >
                          {isUk ? '+ У базу препаратів' : '+ Add to catalog'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-gray-200 bg-gray-50/70 p-4 sm:p-5 text-xs space-y-2.5 text-gray-700">
                    <div>
                      <span className="font-semibold text-gray-900">
                        {isUk ? 'Повне найменування в реєстрі: ' : 'Full registry name: '}
                      </span>
                      <span>{entry.rawName}</span>
                    </div>
                    {entry.scope && (
                      <div>
                        <span className="font-semibold text-gray-900">
                          {isUk
                            ? 'Сфера застосування та норми витрати: '
                            : 'Approved crops & rates: '}
                        </span>
                        <span className="whitespace-pre-line">{entry.scope}</span>
                      </div>
                    )}
                    {entry.applicant && (
                      <div>
                        <span className="font-semibold text-gray-900">
                          {isUk ? 'Заявник: ' : 'Applicant: '}
                        </span>
                        <span>{entry.applicant}</span>
                      </div>
                    )}
                    {entry.producer && (
                      <div>
                        <span className="font-semibold text-gray-900">
                          {isUk ? 'Виробник препарату: ' : 'Formulation producer: '}
                        </span>
                        <span>{entry.producer}</span>
                      </div>
                    )}
                    {entry.aiProducer && (
                      <div>
                        <span className="font-semibold text-gray-900">
                          {isUk ? 'Виробник діючої речовини: ' : 'AI producer: '}
                        </span>
                        <span>{entry.aiProducer}</span>
                      </div>
                    )}
                    {entry.cancellationDate && (
                      <div className="text-red-700 font-medium">
                        {isUk ? 'Дата скасування / призупинення: ' : 'Cancellation date: '}
                        {entry.cancellationDate}
                      </div>
                    )}
                    {entry.notes && (
                      <div>
                        <span className="font-semibold text-gray-900">
                          {isUk ? 'Примітки: ' : 'Notes: '}
                        </span>
                        <span className="whitespace-pre-line">{entry.notes}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination */}
      {!isLoading && !loadError && totalPages > 1 && (
        <div className="bg-white rounded-xl border border-gray-200 px-4 py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-600">
          <div className="tabular-nums font-medium">
            {isUk
              ? `Показано ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                  safePage * PAGE_SIZE,
                  filteredEntries.length
                )} із ${filteredEntries.length.toLocaleString()}`
              : `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(
                  safePage * PAGE_SIZE,
                  filteredEntries.length
                )} of ${filteredEntries.length.toLocaleString()}`}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              className="px-2.5 py-1.5 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
            >
              «
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
            >
              {isUk ? 'Попередня' : 'Prev'}
            </button>
            <span className="px-2.5 font-semibold tabular-nums text-gray-800">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
            >
              {isUk ? 'Наступна' : 'Next'}
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="px-2.5 py-1.5 rounded border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 font-semibold"
            >
              »
            </button>
          </div>
        </div>
      )}

      {/* Crop Selection Modal for Adding Registry Entry to Catalog */}
      {addingEntry && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-lg p-6 space-y-4 max-h-[90dvh] overflow-y-auto">
            <div>
              <h3 className="text-lg font-bold text-gray-900">
                {isUk ? 'Додати препарат у власну базу' : 'Add Product to Catalog'}
              </h3>
              <p className="text-sm text-gray-600 mt-1">
                <span className="font-semibold text-gray-900">{addingEntry.tradeName}</span>
                {addingEntry.activeIngredient ? ` (${addingEntry.activeIngredient})` : ''}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-gray-700">
                  {isUk ? 'Оберіть культури для призначення:' : 'Select crops:'}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCropsToAdd([...CORE_VEGETABLE_CROPS])}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {isUk ? 'Обрати основні овочеві' : 'Select main vegetables'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {ALL_CROP_TYPES.map((crop) => {
                  const checked = selectedCropsToAdd.includes(crop);
                  return (
                    <label
                      key={crop}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                          : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleCropSelection(crop)}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="truncate">{t(crop)}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {saveError && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                {saveError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setAddingEntry(null)}
                disabled={isSavingToCatalog}
                className="px-4 py-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={isSavingToCatalog || selectedCropsToAdd.length === 0}
                onClick={() => void handleConfirmAddToCatalog()}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {isSavingToCatalog
                  ? isUk
                    ? 'Збереження...'
                    : 'Saving...'
                  : isUk
                    ? `Додати (${selectedCropsToAdd.length})`
                    : `Add (${selectedCropsToAdd.length})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StateRegistryDatabaseView;
