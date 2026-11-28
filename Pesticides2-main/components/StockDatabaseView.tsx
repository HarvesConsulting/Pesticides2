import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CustomProductEntry,
  CustomProductType,
  PricePackUnit,
  ProductStockEntry,
  SavedPlan,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { getUnifiedCatalogProducts } from '../services/productCatalogService';
import {
  getExpectedStandardUnitForProduct,
  isPackUnitMismatched,
} from '../services/priceCalculationService';
import {
  buildSystemsAnalytics,
  findProductStockEntry,
  formatAggregatedProductQuantity,
} from '../services/systemsAnalyticsService';
import { SaveProductStockInput } from '../services/stockDbService';
import CollapsibleInfo from './CollapsibleInfo';

interface StockDatabaseViewProps {
  productStock: ProductStockEntry[];
  customProducts?: CustomProductEntry[];
  savedPlans?: SavedPlan[];
  firebaseUser: User | null;
  isLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  onSaveProductStock: (input: SaveProductStockInput, existingId?: string) => Promise<void>;
  onDeleteProductStock: (stockId: string) => Promise<void>;
  highlightProducts?: string[];
  onBackToAnalytics?: () => void;
}

const PACK_UNITS: PricePackUnit[] = ['л', 'кг', 'г', 'мл'];

const TYPE_LABELS: Record<CustomProductType, { uk: string; en: string; cls: string }> = {
  fungicide: {
    uk: 'Фунгіцид',
    en: 'Fungicide',
    cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  insecticide: {
    uk: 'Інсектицид',
    en: 'Insecticide',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  herbicide: {
    uk: 'Гербіцид',
    en: 'Herbicide',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const StockDatabaseView: React.FC<StockDatabaseViewProps> = ({
  productStock,
  customProducts = [],
  savedPlans = [],
  firebaseUser,
  isLoading,
  dbError,
  onSignInGoogle,
  onSaveProductStock,
  onDeleteProductStock,
  highlightProducts = [],
  onBackToAnalytics,
}) => {
  const { t, language } = useTranslation();
  const isUk = language === 'uk';

  const unifiedCatalog = useMemo(
    () => getUnifiedCatalogProducts(customProducts),
    [customProducts]
  );

  const expectedUnitMap = useMemo(() => {
    const map = new Map<string, 'кг' | 'л'>();
    unifiedCatalog.forEach((item) => {
      const expected = getExpectedStandardUnitForProduct(
        item.productName,
        [item.rateField, item.rateHome],
        item.formulation
      );
      if (expected) {
        map.set(item.productName.trim().toLowerCase(), expected);
      }
    });
    return map;
  }, [unifiedCatalog]);

  const analyticsNeeds = useMemo(() => {
    const report = buildSystemsAnalytics(savedPlans, [], productStock);
    const map = new Map<
      string,
      {
        totalMassG: number;
        totalVolumeMl: number;
        netMassG: number;
        netVolumeMl: number;
        surplusMassG: number;
        surplusVolumeMl: number;
        isCovered: boolean;
        systemsCount: number;
        stockUnitMismatch: boolean;
      }
    >();
    report.productRows.forEach((row) => {
      map.set(row.productName.trim().toLowerCase(), {
        totalMassG: row.totalMassG,
        totalVolumeMl: row.totalVolumeMl,
        netMassG: row.netMassG,
        netVolumeMl: row.netVolumeMl,
        surplusMassG: row.surplusMassG,
        surplusVolumeMl: row.surplusVolumeMl,
        isCovered: row.isCoveredByStock,
        systemsCount: row.systemsCount,
        stockUnitMismatch: row.stockUnitMismatch,
      });
    });
    return map;
  }, [savedPlans, productStock]);

  const highlightSet = useMemo(
    () => new Set(highlightProducts.map((n) => n.trim().toLowerCase())),
    [highlightProducts]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'in_stock' | 'needed'>(
    highlightProducts.length > 0 ? 'needed' : 'all'
  );
  const [typeFilter, setTypeFilter] = useState<'all' | CustomProductType>('all');

  useEffect(() => {
    if (highlightProducts.length > 0) {
      setStockFilter('needed');
    }
  }, [highlightProducts]);

  // Add / Update form state
  const [formProductName, setFormProductName] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formUnit, setFormUnit] = useState<PricePackUnit>('л');
  const [formBatchNote, setFormBatchNote] = useState('');
  const [isSavingForm, setIsSavingForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Inline row editing state
  const [editingProductName, setEditingProductName] = useState<string | null>(null);
  const [editQuantity, setEditQuantity] = useState('');
  const [editUnit, setEditUnit] = useState<PricePackUnit>('л');
  const [editBatchNote, setEditBatchNote] = useState('');
  const [isSavingRow, setIsSavingRow] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const suggestUnitForProduct = (name: string): PricePackUnit => {
    const key = name.trim().toLowerCase();
    const existing = findProductStockEntry(name, productStock);
    if (existing) return existing.unit;
    const expected = expectedUnitMap.get(key);
    if (expected) return expected;
    const need = analyticsNeeds.get(key);
    if (need) {
      if (need.totalMassG > 0 && need.totalVolumeMl <= 0) return 'кг';
      if (need.totalVolumeMl > 0 && need.totalMassG <= 0) return 'л';
    }
    return 'л';
  };

  const handleFormProductChange = (val: string) => {
    setFormProductName(val);
    setFormError(null);
    setFormSuccess(null);
    const trimmed = val.trim();
    if (trimmed) {
      const existing = findProductStockEntry(trimmed, productStock);
      if (existing) {
        setFormUnit(existing.unit);
        if (!formQuantity) {
          setFormQuantity(String(existing.quantity));
        }
        if (!formBatchNote && existing.batchNote) {
          setFormBatchNote(existing.batchNote);
        }
      } else {
        setFormUnit(suggestUnitForProduct(trimmed));
      }
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formProductName.trim();
    const numericQty = parseFloat(formQuantity.replace(',', '.'));
    if (!cleanName) {
      setFormError(t('stockProductRequired'));
      return;
    }
    if (!Number.isFinite(numericQty) || numericQty < 0 || numericQty > 1000000) {
      setFormError(t('stockQuantityInvalid'));
      return;
    }

    const existing = findProductStockEntry(cleanName, productStock);
    setIsSavingForm(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      await onSaveProductStock(
        {
          productName: existing ? existing.productName : cleanName,
          quantity: numericQty,
          unit: formUnit,
          batchNote: formBatchNote.trim() || undefined,
        },
        existing?.id
      );
      setFormSuccess(
        t('stockSavedSuccess', {
          name: cleanName,
          qty: numericQty,
          unit: formUnit,
        })
      );
      setFormProductName('');
      setFormQuantity('');
      setFormBatchNote('');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('stockSaveError'));
    } finally {
      setIsSavingForm(false);
    }
  };

  const startInlineEdit = (productName: string, currentEntry?: ProductStockEntry) => {
    setEditingProductName(productName);
    setEditQuantity(currentEntry ? String(currentEntry.quantity) : '');
    setEditUnit(currentEntry?.unit || suggestUnitForProduct(productName));
    setEditBatchNote(currentEntry?.batchNote || '');
    setRowError(null);
  };

  const handleSaveInlineRow = async (productName: string, existingEntry?: ProductStockEntry) => {
    const numericQty = parseFloat(editQuantity.replace(',', '.'));
    if (!Number.isFinite(numericQty) || numericQty < 0 || numericQty > 1000000) {
      setRowError(t('stockQuantityInvalid'));
      return;
    }

    setIsSavingRow(true);
    setRowError(null);
    try {
      await onSaveProductStock(
        {
          productName,
          quantity: numericQty,
          unit: editUnit,
          batchNote: editBatchNote.trim() || undefined,
        },
        existingEntry?.id
      );
      setEditingProductName(null);
    } catch (err) {
      setRowError(err instanceof Error ? err.message : t('stockSaveError'));
    } finally {
      setIsSavingRow(false);
    }
  };

  const allRows = useMemo(() => {
    const map = new Map<
      string,
      {
        productName: string;
        activeIngredient: string;
        manufacturer: string;
        type: CustomProductType;
        stockEntry?: ProductStockEntry;
        expectedUnit: 'кг' | 'л' | null;
        hasUnitMismatch: boolean;
        highlighted: boolean;
        needInfo?: {
          totalMassG: number;
          totalVolumeMl: number;
          netMassG: number;
          netVolumeMl: number;
          surplusMassG: number;
          surplusVolumeMl: number;
          isCovered: boolean;
          systemsCount: number;
          stockUnitMismatch: boolean;
        };
      }
    >();

    unifiedCatalog.forEach((item) => {
      const key = item.productName.trim().toLowerCase();
      const stockEntry = findProductStockEntry(item.productName, productStock);
      const expectedUnit = expectedUnitMap.get(key) || null;
      const needInfo = analyticsNeeds.get(key);
      const hasUnitMismatch = Boolean(
        stockEntry &&
          stockEntry.quantity > 0 &&
          (needInfo?.stockUnitMismatch || isPackUnitMismatched(stockEntry.unit, expectedUnit))
      );
      map.set(key, {
        productName: item.productName,
        activeIngredient: isUk ? item.activeIngredient : item.activeIngredientEN || item.activeIngredient,
        manufacturer: item.manufacturer,
        type: item.productType,
        stockEntry,
        expectedUnit,
        hasUnitMismatch,
        highlighted: highlightSet.has(key),
        needInfo,
      });
    });

    productStock.forEach((entry) => {
      const key = entry.productName.trim().toLowerCase();
      if (!map.has(key)) {
        const needInfo = analyticsNeeds.get(key);
        map.set(key, {
          productName: entry.productName,
          activeIngredient: '',
          manufacturer: '',
          type: 'fungicide',
          stockEntry: entry,
          expectedUnit: expectedUnitMap.get(key) || null,
          hasUnitMismatch: Boolean(needInfo?.stockUnitMismatch && entry.quantity > 0),
          highlighted: highlightSet.has(key),
          needInfo,
        });
      }
    });

    return Array.from(map.values()).sort((a, b) => {
      if (a.highlighted !== b.highlighted) return a.highlighted ? -1 : 1;
      const aInStock = a.stockEntry && a.stockEntry.quantity > 0 ? 1 : 0;
      const bInStock = b.stockEntry && b.stockEntry.quantity > 0 ? 1 : 0;
      if (aInStock !== bInStock) return bInStock - aInStock;
      const aNeeded = a.needInfo ? 1 : 0;
      const bNeeded = b.needInfo ? 1 : 0;
      if (aNeeded !== bNeeded) return bNeeded - aNeeded;
      return a.productName.localeCompare(b.productName, language);
    });
  }, [unifiedCatalog, productStock, expectedUnitMap, analyticsNeeds, highlightSet, isUk, language]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allRows.filter((row) => {
      if (typeFilter !== 'all' && row.type !== typeFilter) return false;
      if (stockFilter === 'in_stock' && !(row.stockEntry && row.stockEntry.quantity > 0)) {
        return false;
      }
      if (stockFilter === 'needed' && !row.needInfo && !row.highlighted) {
        return false;
      }
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        row.activeIngredient.toLowerCase().includes(q) ||
        row.manufacturer.toLowerCase().includes(q) ||
        (row.stockEntry?.batchNote || '').toLowerCase().includes(q)
      );
    });
  }, [allRows, typeFilter, stockFilter, searchTerm]);

  const stats = useMemo(() => {
    const activeEntries = productStock.filter((e) => e.quantity > 0);
    let totalLiters = 0;
    let totalKg = 0;
    activeEntries.forEach((e) => {
      if (e.unit === 'л') totalLiters += e.quantity;
      else if (e.unit === 'мл') totalLiters += e.quantity / 1000;
      else if (e.unit === 'кг') totalKg += e.quantity;
      else if (e.unit === 'г') totalKg += e.quantity / 1000;
    });
    const neededCount = allRows.filter((r) => Boolean(r.needInfo)).length;
    const coveredCount = allRows.filter((r) => r.needInfo?.isCovered).length;
    return {
      positionsCount: activeEntries.length,
      totalLiters: Math.round(totalLiters * 100) / 100,
      totalKg: Math.round(totalKg * 100) / 100,
      neededCount,
      coveredCount,
    };
  }, [productStock, allRows]);

  const catalogDatalistOptions = useMemo(
    () =>
      Array.from(new Set<string>(unifiedCatalog.map((p) => p.productName))).sort((a, b) =>
        a.localeCompare(b, language)
      ),
    [unifiedCatalog, language]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              {t('stockDbTitle')}
            </h1>
            <CollapsibleInfo variant="inline" className="mt-1.5">
              <p className="text-sm text-slate-600">{t('stockDbSubtitle')}</p>
            </CollapsibleInfo>
          </div>
          {onBackToAnalytics && (
            <button
              type="button"
              onClick={onBackToAnalytics}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              ← {t('stockBackToAnalytics')}
            </button>
          )}
        </div>

        {/* Cloud Auth Notice */}
        {!firebaseUser && (
          <CollapsibleInfo
            variant="banner"
            tone="amber"
            className="mt-4"
            title={t('dbAuthRequiredTitle')}
            actionSlot={
              <button
                type="button"
                onClick={() => void onSignInGoogle().catch(() => {})}
                className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
              >
                {t('signInWithGoogle')}
              </button>
            }
          >
            <p className="text-xs sm:text-sm text-amber-900">{t('stockDbAuthNotice')}</p>
          </CollapsibleInfo>
        )}

        {dbError && (
          <div className="mt-3 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700 font-semibold">
            {dbError}
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="space-y-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white rounded-xl border border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
          <div className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('stockStatPositions')}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {stats.positionsCount}
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('stockStatLiquid')}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-sky-700 tabular-nums">
              {stats.totalLiters.toLocaleString(language, { maximumFractionDigits: 2 })}{' '}
              <span className="text-base font-semibold">{isUk ? 'л' : 'L'}</span>
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('stockStatSolid')}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
              {stats.totalKg.toLocaleString(language, { maximumFractionDigits: 2 })}{' '}
              <span className="text-base font-semibold">{isUk ? 'кг' : 'kg'}</span>
            </div>
          </div>

          <div className="p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('stockStatPlanCoverage')}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {stats.coveredCount}/{stats.neededCount}
            </div>
          </div>
        </div>

        <CollapsibleInfo variant="subtle" tone="neutral" title={t('expandNoteAndInfo')}>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs text-slate-600 tabular-nums">
            <div>
              <span className="font-semibold text-slate-700">{t('stockStatPositions')}:</span>{' '}
              {t('stockStatCatalogRef', { total: unifiedCatalog.length })}
            </div>
            <div>
              <span className="font-semibold text-slate-700">{t('stockStatLiquid')}:</span>{' '}
              {t('stockStatInWarehouse')}
            </div>
            <div>
              <span className="font-semibold text-slate-700">{t('stockStatSolid')}:</span>{' '}
              {t('stockStatInWarehouse')}
            </div>
            <div>
              <span className="font-semibold text-slate-700">{t('stockStatPlanCoverage')}:</span>{' '}
              {t('stockStatFullyCoveredHint')}
            </div>
          </div>
        </CollapsibleInfo>
      </div>

      {/* Add / Update Remainder Form */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700 mb-3">
          {t('stockAddFormTitle')}
        </h2>
        <form onSubmit={handleFormSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t('productName')}
            </label>
            <input
              type="text"
              list="stock-catalog-datalist"
              value={formProductName}
              onChange={(e) => handleFormProductChange(e.target.value)}
              placeholder={t('stockProductPlaceholder')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <datalist id="stock-catalog-datalist">
              {catalogDatalistOptions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t('stockColQty')}
            </label>
            <input
              type="number"
              min="0"
              step="any"
              value={formQuantity}
              onChange={(e) => setFormQuantity(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t('unitOfMeasure')}
            </label>
            <select
              value={formUnit}
              onChange={(e) => setFormUnit(e.target.value as PricePackUnit)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {PACK_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t('stockNoteLabel')}
            </label>
            <input
              type="text"
              value={formBatchNote}
              onChange={(e) => setFormBatchNote(e.target.value)}
              placeholder={t('stockNotePlaceholder')}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              disabled={isSavingForm}
              className="w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              {isSavingForm ? t('savingToDb') : t('stockSaveBtn')}
            </button>
          </div>
        </form>

        {formError && (
          <p className="mt-2.5 text-xs font-semibold text-red-600">{formError}</p>
        )}
        {formSuccess && (
          <p className="mt-2.5 text-xs font-semibold text-emerald-700">{formSuccess}</p>
        )}
      </div>

      {/* Inventory Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `${t('analyticsCatAll')} (${allRows.length})` },
                { id: 'in_stock', label: `${t('stockFilterInStock')} (${stats.positionsCount})` },
                { id: 'needed', label: `${t('stockFilterNeeded')} (${stats.neededCount})` },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStockFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                  stockFilter === f.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | CustomProductType)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              aria-label={t('productType')}
            >
              <option value="all">{t('analyticsCatAll')}</option>
              <option value="fungicide">{t('analyticsCatFungicides')}</option>
              <option value="insecticide">{t('analyticsCatInsecticides')}</option>
              <option value="herbicide">{t('analyticsCatHerbicides')}</option>
            </select>

            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={t('searchByNameOrAI')}
                className="pl-8 pr-3 py-1.5 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 w-56 sm:w-64"
              />
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="h-4 w-4 text-slate-400 absolute left-2.5 top-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>
        </div>

        {isLoading && productStock.length === 0 ? (
          <div className="p-8 animate-pulse space-y-3">
            <div className="h-10 bg-slate-100 rounded" />
            <div className="h-10 bg-slate-100 rounded" />
            <div className="h-10 bg-slate-100 rounded" />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            {t('analyticsNoFilterMatches')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 text-left font-semibold">{t('analyticsColProduct')}</th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                    {t('stockColRemainder')}
                  </th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                    {t('stockColGrossNeed')}
                  </th>
                  <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                    {t('stockColNetToBuy')}
                  </th>
                  <th className="px-3 py-3 text-left font-semibold">{t('stockNoteLabel')}</th>
                  <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                    {t('priceDbColActions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map((row) => {
                  const isEditing = editingProductName === row.productName;
                  const typeMeta = TYPE_LABELS[row.type];
                  const hasStock = Boolean(row.stockEntry && row.stockEntry.quantity > 0);
                  const grossNeedStr = row.needInfo
                    ? formatAggregatedProductQuantity(
                        row.needInfo.totalMassG,
                        row.needInfo.totalVolumeMl,
                        language
                      )
                    : '';
                  const netNeedStr = row.needInfo
                    ? formatAggregatedProductQuantity(
                        row.needInfo.netMassG,
                        row.needInfo.netVolumeMl,
                        language
                      )
                    : '';
                  const surplusStr = row.needInfo
                    ? formatAggregatedProductQuantity(
                        row.needInfo.surplusMassG,
                        row.needInfo.surplusVolumeMl,
                        language
                      )
                    : '';

                  return (
                    <tr
                      key={row.productName}
                      className={`transition-colors ${
                        row.highlighted ? 'bg-amber-50/40' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{row.productName}</span>
                          <span
                            className={`px-1.5 py-0.5 text-[11px] font-semibold rounded border ${typeMeta.cls}`}
                          >
                            {isUk ? typeMeta.uk : typeMeta.en}
                          </span>
                        </div>
                        {(row.activeIngredient || row.manufacturer) && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            {row.activeIngredient}
                            {row.activeIngredient && row.manufacturer ? ' · ' : ''}
                            {row.manufacturer}
                          </div>
                        )}
                        {row.hasUnitMismatch && (
                          <div className="text-[11px] font-semibold text-red-600 mt-1">
                            {t('stockUnitMismatchWarning')}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={editQuantity}
                              onChange={(e) => setEditQuantity(e.target.value)}
                              className="w-24 px-2 py-1 text-right text-sm border border-emerald-400 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              autoFocus
                            />
                            <select
                              value={editUnit}
                              onChange={(e) => setEditUnit(e.target.value as PricePackUnit)}
                              className="px-2 py-1 text-sm border border-slate-300 rounded-md bg-white"
                            >
                              {PACK_UNITS.map((u) => (
                                <option key={u} value={u}>
                                  {u}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : hasStock ? (
                          <span className="font-bold text-slate-900">
                            {row.stockEntry!.quantity.toLocaleString(language, {
                              maximumFractionDigits: 3,
                            })}{' '}
                            {row.stockEntry!.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                        {isEditing && rowError && (
                          <div className="text-[11px] font-semibold text-red-600 mt-1">
                            {rowError}
                          </div>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap">
                        {grossNeedStr ? (
                          <div>
                            <span className="font-medium text-slate-800">{grossNeedStr}</span>
                            <div className="text-[11px] text-slate-500">
                              {row.needInfo!.systemsCount} {t('analyticsSystemsShort')}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap">
                        {row.needInfo ? (
                          row.needInfo.isCovered ? (
                            <div>
                              <span className="font-bold text-emerald-700">
                                {t('stockCoveredLabel')}
                              </span>
                              {surplusStr && (
                                <div className="text-[11px] text-slate-500">
                                  {t('stockSurplusShort', { qty: surplusStr })}
                                </div>
                              )}
                            </div>
                          ) : row.needInfo.stockUnitMismatch ? (
                            <span className="text-xs font-semibold text-red-600">
                              {t('analyticsCheckUnitsLink')}
                            </span>
                          ) : (
                            <span className="font-bold text-amber-800">
                              {netNeedStr || grossNeedStr || '—'}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-3 align-top text-xs text-slate-600">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editBatchNote}
                            onChange={(e) => setEditBatchNote(e.target.value)}
                            placeholder={t('stockNotePlaceholder')}
                            className="w-full min-w-[140px] px-2 py-1 text-xs border border-slate-300 rounded-md"
                          />
                        ) : (
                          row.stockEntry?.batchNote || <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSaveInlineRow(row.productName, row.stockEntry)}
                              disabled={isSavingRow}
                              className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                            >
                              {t('templateSaveChangesBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingProductName(null)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600"
                            >
                              {t('cancelAction')}
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => startInlineEdit(row.productName, row.stockEntry)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                            >
                              {hasStock ? t('priceDbEditBtn') : t('stockSetRemainderBtn')}
                            </button>
                            {row.stockEntry && (
                              <button
                                type="button"
                                onClick={() => void onDeleteProductStock(row.stockEntry!.id)}
                                className="px-2 py-1 rounded-md border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700"
                              >
                                {t('delete')}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default StockDatabaseView;
