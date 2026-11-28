import React, { useMemo, useState, useEffect } from 'react';
import {
  CropType,
  CustomProductType,
  PriceCurrency,
  ProductPriceEntry,
  ProductStockEntry,
  SavedPlan,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import {
  buildSystemsAnalytics,
  formatAggregatedProductQuantity,
  getActiveCurrencies,
  ProductAnalyticsRow,
} from '../services/systemsAnalyticsService';
import { formatMoney } from '../services/priceCalculationService';
import { User } from 'firebase/auth';
import CollapsibleInfo from './CollapsibleInfo';

interface SystemsAnalyticsViewProps {
  savedPlans: SavedPlan[];
  productPrices: ProductPriceEntry[];
  stockEntries?: ProductStockEntry[];
  firebaseUser?: User | null;
  isDbLoading?: boolean;
  onLoadPlan: (plan: SavedPlan) => void;
  onOpenPriceDb: (highlightProducts?: string[]) => void;
  onOpenStockDb?: (highlightProducts?: string[]) => void;
  onOpenSavedPlans: () => void;
  onCreateNewPlan: () => void;
}

type AnalyticsTab = 'products' | 'systems';
type SortField = 'cost' | 'applications' | 'systems' | 'quantity' | 'name';
type SortDir = 'asc' | 'desc';

const CATEGORY_LABELS: Record<CustomProductType, { uk: string; en: string; dot: string; tag: string }> = {
  fungicide: {
    uk: 'Фунгіцид',
    en: 'Fungicide',
    dot: 'bg-emerald-600',
    tag: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  insecticide: {
    uk: 'Інсектицид',
    en: 'Insecticide',
    dot: 'bg-sky-600',
    tag: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  herbicide: {
    uk: 'Гербіцид',
    en: 'Herbicide',
    dot: 'bg-amber-600',
    tag: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

const SystemsAnalyticsView: React.FC<SystemsAnalyticsViewProps> = ({
  savedPlans,
  productPrices,
  stockEntries = [],
  isDbLoading = false,
  onLoadPlan,
  onOpenPriceDb,
  onOpenStockDb,
  onOpenSavedPlans,
  onCreateNewPlan,
}) => {
  const { t, language } = useTranslation();
  const isUkrainian = language === 'uk';

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('products');
  const [accountForStock, setAccountForStock] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [cropFilter, setCropFilter] = useState<string>('ALL');
  const [plotFilter, setPlotFilter] = useState<'all' | 'field' | 'home'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | CustomProductType>('all');
  const [selectedPlanIds, setSelectedPlanIds] = useState<Set<string>>(
    () => new Set(savedPlans.map((p) => p.id))
  );
  const [isSystemPickerOpen, setIsSystemPickerOpen] = useState(false);
  const [expandedProductKeys, setExpandedProductKeys] = useState<Set<string>>(new Set());
  const [sortField, setSortField] = useState<SortField>('cost');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  // Keep selectedPlanIds synced with additions/deletions in savedPlans
  useEffect(() => {
    setSelectedPlanIds((prev) => {
      const currentIds = new Set(savedPlans.map((p) => p.id));
      if (prev.size === 0 && savedPlans.length > 0) {
        return currentIds;
      }
      const next = new Set<string>();
      savedPlans.forEach((p) => {
        if (prev.has(p.id) || !currentIds.has(p.id)) {
          next.add(p.id);
        }
      });
      // Automatically include newly saved plans that weren't previously known
      if (next.size === 0 && savedPlans.length > 0) {
        return currentIds;
      }
      return next;
    });
  }, [savedPlans]);

  const availableCrops = useMemo(() => {
    const set = new Set<CropType>();
    savedPlans.forEach((p) => set.add(p.cropType));
    return Array.from(set).sort((a, b) => t(a).localeCompare(t(b), language));
  }, [savedPlans, t, language]);

  const filteredPlans = useMemo(() => {
    return savedPlans.filter((plan) => {
      if (!selectedPlanIds.has(plan.id)) return false;
      if (cropFilter !== 'ALL' && plan.cropType !== cropFilter) return false;
      if (plotFilter !== 'all' && plan.plotType !== plotFilter) return false;
      return true;
    });
  }, [savedPlans, selectedPlanIds, cropFilter, plotFilter]);

  const analytics = useMemo(
    () => buildSystemsAnalytics(filteredPlans, productPrices, accountForStock ? stockEntries : []),
    [filteredPlans, productPrices, stockEntries, accountForStock]
  );

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = analytics.productRows.filter((row) => {
      if (categoryFilter !== 'all' && row.productType !== categoryFilter) return false;
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        row.activeIngredient.toLowerCase().includes(q) ||
        (row.activeIngredientEN || '').toLowerCase().includes(q) ||
        row.manufacturer.toLowerCase().includes(q)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'cost') {
        const costA = accountForStock ? a.netPrimaryTotalCost : a.primaryTotalCost;
        const costB = accountForStock ? b.netPrimaryTotalCost : b.primaryTotalCost;
        cmp = costA - costB;
        if (cmp === 0) cmp = a.primaryTotalCost - b.primaryTotalCost;
        if (cmp === 0) cmp = a.applicationsCount - b.applicationsCount;
      } else if (sortField === 'applications') {
        cmp = a.applicationsCount - b.applicationsCount;
      } else if (sortField === 'systems') {
        cmp = a.systemsCount - b.systemsCount;
      } else if (sortField === 'quantity') {
        const qtyA = accountForStock ? a.netVolumeMl + a.netMassG : a.totalVolumeMl + a.totalMassG;
        const qtyB = accountForStock ? b.netVolumeMl + b.netMassG : b.totalVolumeMl + b.totalMassG;
        cmp = qtyA - qtyB;
      } else {
        cmp = a.productName.localeCompare(b.productName, language);
      }
      return sortDir === 'desc' ? -cmp : cmp;
    });

    return sorted;
  }, [analytics.productRows, categoryFilter, searchQuery, sortField, sortDir, language, accountForStock]);

  const visibleSystems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analytics.systemSummaries
      .filter((s) => {
        if (!q) return true;
        return (
          t(s.plan.cropType).toLowerCase().includes(q) ||
          (s.plan.fieldName || '').toLowerCase().includes(q) ||
          (s.plan.hybridName || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.primaryTotalCost - a.primaryTotalCost);
  }, [analytics.systemSummaries, searchQuery, t]);

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const toggleProductExpanded = (productKey: string) => {
    setExpandedProductKeys((prev) => {
      const next = new Set(prev);
      if (next.has(productKey)) next.delete(productKey);
      else next.add(productKey);
      return next;
    });
  };

  const togglePlanChecked = (planId: string) => {
    setSelectedPlanIds((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) next.delete(planId);
      else next.add(planId);
      return next;
    });
  };

  const selectAllPlans = () => {
    setSelectedPlanIds(new Set(savedPlans.map((p) => p.id)));
  };

  const clearSelectedPlans = () => {
    setSelectedPlanIds(new Set());
  };

  const resetFilters = () => {
    setSearchQuery('');
    setCropFilter('ALL');
    setPlotFilter('all');
    setCategoryFilter('all');
    selectAllPlans();
  };

  const formatCurrencySummary = (totals: Record<PriceCurrency, number>) => {
    const active = getActiveCurrencies(totals);
    if (active.length === 0) return '—';
    return active.map((c) => formatMoney(totals[c], c, language)).join(' + ');
  };

  const formatStageBadge = (num: number): string => {
    if (num === -1) return isUkrainian ? 'Посів/розсада' : 'Seedling';
    if (num === 0) return isUkrainian ? 'Фертигація' : 'Fertigation';
    if (num === -2) return isUkrainian ? 'Ґрунт. герб.' : 'Soil herb.';
    if (num === -3) return isUkrainian ? 'Післясх. герб.' : 'Post herb.';
    if (num === -4) return isUkrainian ? 'Ґрунт. інсект.' : 'Soil insect.';
    return `№${num}`;
  };

  const handleExportCsv = () => {
    if (visibleProducts.length === 0) return;
    const header = [
      t('analyticsColProduct'),
      t('analyticsColType'),
      t('activeIngredientLabel'),
      t('manufacturerLabel'),
      t('analyticsColSystems'),
      t('analyticsColApplications'),
      t('analyticsColQuantity'),
      ...(accountForStock
        ? [
            t('analyticsColStock'),
            t('analyticsColNetQuantity'),
            t('analyticsColPacks'),
            t('analyticsColUnitPrice'),
            t('analyticsColNetCost'),
            t('analyticsColTotalCost'),
          ]
        : [
            t('analyticsColPacks'),
            t('analyticsColUnitPrice'),
            t('analyticsColTotalCost'),
          ]),
      'UAH',
      'USD',
      'EUR',
    ];

    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const rows = visibleProducts.map((row) => {
      const qty =
        formatAggregatedProductQuantity(row.totalMassG, row.totalVolumeMl, language) ||
        (row.nonAreaOccurrences > 0 ? t('manualReference') : '—');
      const stockStr =
        row.stockEntry && row.stockEntry.quantity > 0
          ? `${row.stockEntry.quantity} ${row.stockEntry.unit}`
          : '0';
      const netQty = row.isCoveredByStock
        ? t('stockCoveredLabel')
        : formatAggregatedProductQuantity(row.netMassG, row.netVolumeMl, language) ||
          (row.nonAreaOccurrences > 0 ? t('manualReference') : '—');
      const packsCeil = accountForStock ? row.netEstimatedPacksCeil : row.estimatedPacksCeil;
      const packsExact = accountForStock ? row.netEstimatedPacksExact : row.estimatedPacksExact;
      const packs =
        packsCeil !== null && row.priceEntry
          ? `${packsCeil} × ${row.priceEntry.packAmount} ${row.priceEntry.packUnit} (${packsExact})`
          : '—';
      const unitPrice =
        row.unitPricePerStandard !== null && row.standardUnit
          ? `${formatMoney(row.unitPricePerStandard, row.priceEntry?.currency || 'UAH', language)}/${row.standardUnit}`
          : '—';
      const activeTotals = accountForStock ? row.netCurrencyTotals : row.currencyTotals;
      return [
        row.productName,
        isUkrainian ? CATEGORY_LABELS[row.productType].uk : CATEGORY_LABELS[row.productType].en,
        row.activeIngredient,
        row.manufacturer,
        row.systemsCount,
        row.applicationsCount,
        qty,
        ...(accountForStock
          ? [
              stockStr,
              netQty,
              packs,
              unitPrice,
              row.isCoveredByStock ? '0' : formatCurrencySummary(row.netCurrencyTotals),
              formatCurrencySummary(row.currencyTotals),
            ]
          : [packs, unitPrice, formatCurrencySummary(row.currencyTotals)]),
        activeTotals.UAH,
        activeTotals.USD,
        activeTotals.EUR,
      ]
        .map(escapeCsv)
        .join(';');
    });

    const csv = '\uFEFF' + [header.map(escapeCsv).join(';'), ...rows].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `systems_analytics_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportHtmlExcel = () => {
    if (visibleProducts.length === 0 && visibleSystems.length === 0) return;

    const productRowsHtml = visibleProducts
      .map((row) => {
        const qty =
          formatAggregatedProductQuantity(row.totalMassG, row.totalVolumeMl, language) ||
          (row.nonAreaOccurrences > 0 ? t('manualReference') : '—');
        const stockStr =
          row.stockEntry && row.stockEntry.quantity > 0
            ? `${row.stockEntry.quantity} ${row.stockEntry.unit}`
            : '0';
        const netQty = row.isCoveredByStock
          ? t('stockCoveredLabel')
          : formatAggregatedProductQuantity(row.netMassG, row.netVolumeMl, language) ||
            (row.nonAreaOccurrences > 0 ? t('manualReference') : '—');
        const packsCeil = accountForStock ? row.netEstimatedPacksCeil : row.estimatedPacksCeil;
        const packs =
          packsCeil !== null && row.priceEntry
            ? `${packsCeil} шт. (${row.priceEntry.packAmount} ${row.priceEntry.packUnit})`
            : '—';
        const unitPrice =
          row.unitPricePerStandard !== null && row.standardUnit
            ? `${formatMoney(row.unitPricePerStandard, row.priceEntry?.currency || 'UAH', language)}/${row.standardUnit}`
            : '—';
        const costStr = accountForStock
          ? row.isCoveredByStock
            ? '0'
            : formatCurrencySummary(row.netCurrencyTotals)
          : formatCurrencySummary(row.currencyTotals);
        const typeLabel = isUkrainian
          ? CATEGORY_LABELS[row.productType].uk
          : CATEGORY_LABELS[row.productType].en;
        const fieldsDesc = row.perSystemUsages
          .map(
            (u) =>
              `${t(u.cropType as CropType)}${u.fieldName ? ` (${u.fieldName})` : ''}: ${
                formatAggregatedProductQuantity(u.massG, u.volumeMl, language) || t('manualReference')
              }`
          )
          .join('<br/>');

        return `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;"><b>${row.productName}</b><br/><span style="font-size:11px;color:#475569;">${row.activeIngredient} • ${row.manufacturer}</span></td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;">${typeLabel}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;">${row.systemsCount} / ${row.applicationsCount}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;">${qty}</td>
            ${
              accountForStock
                ? `<td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;">${stockStr}</td>
                   <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;font-weight:bold;color:#15803d;">${netQty}</td>`
                : ''
            }
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;">${packs}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;">${unitPrice}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;vertical-align:top;font-weight:bold;">${costStr}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;vertical-align:top;font-size:11px;">${fieldsDesc}</td>
          </tr>`;
      })
      .join('');

    const systemRowsHtml = visibleSystems
      .map((s) => {
        const costStr = formatCurrencySummary(s.currencyTotals);
        const perAreaStr =
          s.costPerAreaUnit !== null
            ? `${formatMoney(s.costPerAreaUnit, s.primaryCurrency, language)}/${s.plan.areaUnit}`
            : '—';
        return `
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px;"><b>${t(s.plan.cropType)}</b>${s.plan.hybridName ? ` (${s.plan.hybridName})` : ''}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;">${s.plan.fieldName || '—'}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${s.plan.area} ${s.plan.areaUnit}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${s.treatmentsCount} / ${s.uniqueProductsCount}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${formatCurrencySummary(s.categoryTotals.fungicide)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${formatCurrencySummary(s.categoryTotals.insecticide)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${formatCurrencySummary(s.categoryTotals.herbicide)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;font-weight:bold;">${costStr}</td>
            <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${perAreaStr}</td>
          </tr>`;
      })
      .join('');

    const areaSummary = [
      analytics.totalAreaHa > 0 ? `${analytics.totalAreaHa} га` : '',
      analytics.totalAreaSotka > 0 ? `${analytics.totalAreaSotka} соток` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    const html = `<!DOCTYPE html>
<html lang="${language}">
<head>
  <meta charset="UTF-8">
  <title>${t('analyticsTitle')}</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color:#0f172a; padding:24px;">
  <h1 style="color:#15803d; margin:0 0 6px 0;">${t('analyticsTitle')}</h1>
  <p style="margin:0 0 18px 0; font-size:13px; color:#475569;">
    ${t('analyticsKpiSystems')}: <b>${analytics.systemsCount}</b> • ${t('areaLabel')}: <b>${areaSummary || '—'}</b> • ${t('analyticsKpiProducts')}: <b>${analytics.uniqueProductsCount}</b> • ${t('analyticsKpiTotalCost')}: <b>${formatCurrencySummary(analytics.currencyTotals)}</b>${
      accountForStock
        ? ` • ${t('analyticsKpiNetCost')}: <b>${formatCurrencySummary(analytics.netCurrencyTotals)}</b>`
        : ''
    }
  </p>
  <h2 style="font-size:16px; margin:18px 0 8px 0;">${t('analyticsTabProducts')}</h2>
  <table style="border-collapse:collapse; width:100%; font-size:12px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="border:1px solid #334155;padding:8px;text-align:left;">${t('analyticsColProduct')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:left;">${t('analyticsColType')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColSystems')} / ${t('analyticsColApplications')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColQuantity')}</th>
        ${
          accountForStock
            ? `<th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColStock')}</th>
               <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColNetQuantity')}</th>`
            : ''
        }
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColPacks')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColUnitPrice')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${accountForStock ? t('analyticsColNetCost') : t('analyticsColTotalCost')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:left;">${t('analyticsColDistribution')}</th>
      </tr>
    </thead>
    <tbody>${productRowsHtml}</tbody>
  </table>
  <h2 style="font-size:16px; margin:24px 0 8px 0;">${t('analyticsTabSystems')}</h2>
  <table style="border-collapse:collapse; width:100%; font-size:12px;">
    <thead>
      <tr style="background:#f1f5f9;">
        <th style="border:1px solid #334155;padding:8px;text-align:left;">${t('crop')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:left;">${t('fieldLabel')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('areaLabel')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('confirmDeletePlanTreatments')} / ${t('analyticsColProduct')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsCatFungicides')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsCatInsecticides')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsCatHerbicides')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColTotalCost')}</th>
        <th style="border:1px solid #334155;padding:8px;text-align:right;">${t('analyticsColCostPerArea')}</th>
      </tr>
    </thead>
    <tbody>${systemRowsHtml}</tbody>
  </table>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `systems_analytics_${new Date().toISOString().split('T')[0]}.html`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (isDbLoading && savedPlans.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-slate-200 rounded w-1/3" />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="h-20 bg-slate-100 rounded-lg" />
            <div className="h-20 bg-slate-100 rounded-lg" />
            <div className="h-20 bg-slate-100 rounded-lg" />
            <div className="h-20 bg-slate-100 rounded-lg" />
          </div>
          <div className="h-56 bg-slate-100 rounded-lg" />
        </div>
      </div>
    );
  }

  if (savedPlans.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-10 text-center">
        <div className="mx-auto w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center mb-4">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6 text-slate-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.75"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
            />
          </svg>
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">{t('analyticsEmptyTitle')}</h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">{t('analyticsEmptyDesc')}</p>
        <button
          type="button"
          onClick={onCreateNewPlan}
          className="px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors"
        >
          {t('analyticsCreateFirstPlan')}
        </button>
      </div>
    );
  }

  const maxProductCost = visibleProducts.reduce((max, r) => {
    const val = accountForStock ? r.netPrimaryTotalCost : r.primaryTotalCost;
    return val > max ? val : max;
  }, 0);
  const totalPrimaryCost = analytics.currencyTotals[analytics.primaryCurrency] || 0;
  const issueProductsToFix = Array.from(
    new Set([...analytics.missingPriceProducts, ...analytics.unitMismatchProducts])
  );
  const activeStockPositions = stockEntries.filter((s) => s.quantity > 0).length;

  const areaParts: string[] = [];
  if (analytics.totalAreaHa > 0) {
    areaParts.push(`${analytics.totalAreaHa.toLocaleString(language, { maximumFractionDigits: 2 })} ${isUkrainian ? 'га' : 'ha'}`);
  }
  if (analytics.totalAreaSotka > 0) {
    areaParts.push(`${analytics.totalAreaSotka.toLocaleString(language, { maximumFractionDigits: 2 })} ${isUkrainian ? 'соток' : 'are'}`);
  }

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
              {t('analyticsTitle')}
            </h1>
            <CollapsibleInfo
              variant="inline"
              className="mt-1"
              title={
                <span className="tabular-nums text-slate-600">
                  {analytics.systemsCount} {t('analyticsSystemsShort')} · {analytics.cropsCount} {t('analyticsCropsShort')}
                  {areaParts.length > 0 ? ` · ${areaParts.join(' + ')}` : ''}
                </span>
              }
              contentClassName="text-sm text-slate-600"
            >
              <p>{t('analyticsSubtitle')}</p>
            </CollapsibleInfo>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={accountForStock}
                onChange={(e) => setAccountForStock(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{t('analyticsUseStockToggle')}</span>
            </label>
            {onOpenStockDb && (
              <button
                type="button"
                onClick={() => onOpenStockDb()}
                className="px-3.5 py-2 rounded-lg border border-cyan-300 bg-cyan-50 hover:bg-cyan-100 text-cyan-900 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 tabular-nums"
              >
                {t('analyticsOpenStockDbBtn')} ({activeStockPositions})
              </button>
            )}
            <button
              type="button"
              onClick={onOpenSavedPlans}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
            >
              {t('savedSystemsBlockTitle')}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={visibleProducts.length === 0}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs sm:text-sm transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {t('analyticsExportCsv')}
            </button>
            <button
              type="button"
              onClick={handleExportHtmlExcel}
              disabled={visibleProducts.length === 0 && visibleSystems.length === 0}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {t('analyticsExportReport')}
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="mt-5 pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('analyticsSearchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-4 w-4 text-slate-400 absolute left-3 top-2.5"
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

          <div className="md:col-span-3">
            <select
              value={cropFilter}
              onChange={(e) => setCropFilter(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              aria-label={t('crop')}
            >
              <option value="ALL">{t('analyticsAllCrops')}</option>
              {availableCrops.map((crop) => (
                <option key={crop} value={crop}>
                  {t(crop)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(['all', 'field', 'home'] as const).map((pt) => (
              <button
                key={pt}
                type="button"
                onClick={() => setPlotFilter(pt)}
                className={`flex-1 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  plotFilter === pt
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {pt === 'all'
                  ? t('analyticsPlotAll')
                  : pt === 'field'
                  ? t('plotFieldTitle')
                  : t('plotHomeTitle')}
              </button>
            ))}
          </div>

          <div className="md:col-span-2 flex justify-end">
            <button
              type="button"
              onClick={() => setIsSystemPickerOpen((prev) => !prev)}
              className={`w-full px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap tabular-nums ${
                selectedPlanIds.size < savedPlans.length
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {t('analyticsSelectedSystemsBtn', {
                selected: selectedPlanIds.size,
                total: savedPlans.length,
              })}
            </button>
          </div>
        </div>

        {/* Collapsible System Selection Drawer */}
        {isSystemPickerOpen && (
          <div className="mt-3 p-4 rounded-lg border border-slate-200 bg-slate-50">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                {t('analyticsSelectSystemsHeading')}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllPlans}
                  className="text-xs font-semibold text-emerald-700 hover:underline"
                >
                  {t('selectAll')}
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={clearSelectedPlans}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  {t('analyticsClearSelection')}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
              {savedPlans.map((plan) => {
                const checked = selectedPlanIds.has(plan.id);
                return (
                  <label
                    key={plan.id}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-white border-emerald-300 text-slate-900'
                        : 'bg-slate-100/70 border-slate-200 text-slate-500'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => togglePlanChecked(plan.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold truncate">
                        {t(plan.cropType)}
                        {plan.hybridName ? ` (${plan.hybridName})` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate tabular-nums">
                        {plan.fieldName ? `${plan.fieldName} · ` : ''}
                        {plan.area} {plan.areaUnit}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${accountForStock ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} bg-white rounded-xl border border-slate-200 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden`}>
        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('analyticsKpiSystems')}
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.systemsCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {areaParts.length > 0 ? areaParts.join(' + ') : t('analyticsNoAreaSet')}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('analyticsKpiProducts')}
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.uniqueProductsCount}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {t('analyticsApplicationsBreakdown', {
              apps: analytics.totalApplications,
              treatments: analytics.totalTreatments,
            })}
          </div>
        </div>

        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('analyticsKpiTotalCost')}
          </div>
          <div className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {analytics.usedCurrencies.length > 0
              ? formatMoney(
                  analytics.currencyTotals[analytics.primaryCurrency],
                  analytics.primaryCurrency,
                  language
                )
              : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {analytics.usedCurrencies.length > 1
              ? `+ ${analytics.usedCurrencies
                  .slice(1)
                  .map((c) => formatMoney(analytics.currencyTotals[c], c, language))
                  .join(' · ')}`
              : analytics.totalAreaHa > 0 && analytics.usedCurrencies.length > 0 && analytics.totalAreaSotka === 0
              ? `≈ ${formatMoney(
                  analytics.currencyTotals[analytics.primaryCurrency] / analytics.totalAreaHa,
                  analytics.primaryCurrency,
                  language
                )}/${isUkrainian ? 'га' : 'ha'}`
              : t('analyticsAcrossSelected')}
          </div>
        </div>

        {accountForStock && (
          <div className="p-4 bg-emerald-50/40">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              {t('analyticsKpiNetCost')}
            </div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
              {analytics.usedCurrencies.length > 0
                ? formatMoney(
                    analytics.netCurrencyTotals[analytics.primaryCurrency],
                    analytics.primaryCurrency,
                    language
                  )
                : '—'}
            </div>
            <div className="mt-1 text-xs text-emerald-800 tabular-nums">
              {analytics.stockSavedCurrencyTotals[analytics.primaryCurrency] > 0
                ? t('analyticsStockSavedHint', {
                    saved: formatMoney(
                      analytics.stockSavedCurrencyTotals[analytics.primaryCurrency],
                      analytics.primaryCurrency,
                      language
                    ),
                  })
                : t('analyticsStockPositionsHint', { count: activeStockPositions })}
            </div>
          </div>
        )}

        <div className="p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            {accountForStock ? t('analyticsKpiCoveredByStock') : t('analyticsKpiPriceCoverage')}
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            {accountForStock ? (
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.fullyCoveredProductsCount}/{analytics.uniqueProductsCount}
              </span>
            ) : (
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {analytics.pricedProductsCount}/{analytics.uniqueProductsCount}
              </span>
            )}
            {!accountForStock && analytics.uniqueProductsCount > 0 && (
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                ({Math.round((analytics.pricedProductsCount / analytics.uniqueProductsCount) * 100)}%)
              </span>
            )}
          </div>
          <div className="mt-1">
            {issueProductsToFix.length > 0 ? (
              <button
                type="button"
                onClick={() => onOpenPriceDb(issueProductsToFix)}
                className="text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline text-left"
              >
                {t('analyticsFixMissingPrices', { count: issueProductsToFix.length })}
              </button>
            ) : (
              <span className="text-xs font-semibold text-emerald-700">
                {t('analyticsAllPriced')}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Category Breakdown & Explanatory Notices */}
      <CollapsibleInfo
        variant="card"
        tone={
          (accountForStock && analytics.stockUnitMismatchProducts.length > 0) || issueProductsToFix.length > 0
            ? 'amber'
            : 'neutral'
        }
        title={t('additionalInfoLabel')}
        badge={
          issueProductsToFix.length > 0 || (accountForStock && analytics.stockUnitMismatchProducts.length > 0) ? (
            <span className="text-xs font-bold text-amber-800 tabular-nums">
              ({issueProductsToFix.length + (accountForStock ? analytics.stockUnitMismatchProducts.length : 0)})
            </span>
          ) : undefined
        }
        contentClassName="space-y-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {analytics.categoryBreakdown.map((cat) => {
            const meta = CATEGORY_LABELS[cat.type];
            const catPrimary = cat.currencyTotals[analytics.primaryCurrency] || 0;
            const sharePct =
              totalPrimaryCost > 0 ? Math.round((catPrimary / totalPrimaryCost) * 100) : 0;
            const isActiveFilter = categoryFilter === cat.type;

            return (
              <button
                key={cat.type}
                type="button"
                onClick={() =>
                  setCategoryFilter((prev) => (prev === cat.type ? 'all' : cat.type))
                }
                className={`text-left p-3 rounded-lg border transition-colors bg-white ${
                  isActiveFilter
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    {cat.type === 'fungicide'
                      ? t('analyticsCatFungicides')
                      : cat.type === 'insecticide'
                      ? t('analyticsCatInsecticides')
                      : t('analyticsCatHerbicides')}
                  </span>
                  <span className="text-xs font-semibold text-slate-500 tabular-nums">
                    {cat.uniqueProductsCount} {t('analyticsProdShort')} · {cat.applicationsCount}{' '}
                    {t('analyticsAppsShort')}
                  </span>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {formatCurrencySummary(cat.currencyTotals)}
                  </span>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {sharePct}%
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-sm overflow-hidden">
                  <div
                    className={`h-full ${meta.dot} transition-all`}
                    style={{ width: `${Math.min(100, sharePct)}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {issueProductsToFix.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900">
            <div className="text-xs sm:text-sm">
              <span className="font-bold">{t('analyticsIncompleteBannerTitle')}: </span>
              <span className="text-amber-800">
                {issueProductsToFix.slice(0, 5).join(', ')}
                {issueProductsToFix.length > 5
                  ? ` (+${issueProductsToFix.length - 5})`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenPriceDb(issueProductsToFix)}
              className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              {t('analyticsSetPricesBtn')}
            </button>
          </div>
        )}

        {accountForStock && analytics.stockUnitMismatchProducts.length > 0 && onOpenStockDb && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-red-900">
            <div className="text-xs sm:text-sm">
              <span className="font-bold">
                {t('analyticsStockMismatchBanner', {
                  count: analytics.stockUnitMismatchProducts.length,
                })}{' '}
              </span>
              <span className="text-red-800">
                {analytics.stockUnitMismatchProducts.slice(0, 5).join(', ')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenStockDb(analytics.stockUnitMismatchProducts)}
              className="px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              {t('analyticsFixStockUnitsBtn')}
            </button>
          </div>
        )}
      </CollapsibleInfo>

      {/* Main Data Workspace */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Sub-view Switch & Category Filter */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('products')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'products'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t('analyticsTabProducts')} ({visibleProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('systems')}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                activeTab === 'systems'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              {t('analyticsTabSystems')} ({visibleSystems.length})
            </button>
          </div>

          {activeTab === 'products' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'fungicide', 'insecticide', 'herbicide'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cat === 'all'
                    ? t('analyticsCatAll')
                    : cat === 'fungicide'
                    ? t('analyticsCatFungicides')
                    : cat === 'insecticide'
                    ? t('analyticsCatInsecticides')
                    : t('analyticsCatHerbicides')}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Tab 1: By-Product Breakdown */}
        {activeTab === 'products' && (
          <>
            {visibleProducts.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-600 mb-3">
                  {t('analyticsNoFilterMatches')}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  {t('analyticsResetFilters')}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                      <th className="px-4 py-3 text-left font-semibold">
                        <button
                          type="button"
                          onClick={() => handleSortClick('name')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>{t('analyticsColProduct')}</span>
                          {sortField === 'name' && (
                            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortClick('systems')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>{t('analyticsColSystems')}</span>
                          {sortField === 'systems' && (
                            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortClick('applications')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>{t('analyticsColApplications')}</span>
                          {sortField === 'applications' && (
                            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      </th>
                      <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortClick('quantity')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>{t('analyticsColQuantity')}</span>
                          {sortField === 'quantity' && (
                            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      </th>
                      {accountForStock && (
                        <>
                          <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                            {t('analyticsColStock')}
                          </th>
                          <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                            {t('analyticsColNetQuantity')}
                          </th>
                        </>
                      )}
                      <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                        {t('analyticsColPacks')}
                      </th>
                      <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">
                        {t('analyticsColUnitPrice')}
                      </th>
                      <th className="px-4 py-3 text-right font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleSortClick('cost')}
                          className="inline-flex items-center gap-1 hover:text-slate-900"
                        >
                          <span>
                            {accountForStock
                              ? t('analyticsColNetCost')
                              : t('analyticsColTotalCost')}
                          </span>
                          {sortField === 'cost' && (
                            <span>{sortDir === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleProducts.map((row: ProductAnalyticsRow) => {
                      const isExpanded = expandedProductKeys.has(row.productKey);
                      const typeMeta = CATEGORY_LABELS[row.productType];
                      const formattedQty = formatAggregatedProductQuantity(
                        row.totalMassG,
                        row.totalVolumeMl,
                        language
                      );
                      const formattedNetQty = formatAggregatedProductQuantity(
                        row.netMassG,
                        row.netVolumeMl,
                        language
                      );
                      const formattedSurplus = formatAggregatedProductQuantity(
                        row.surplusMassG,
                        row.surplusVolumeMl,
                        language
                      );
                      const displayedPacksCeil = accountForStock
                        ? row.netEstimatedPacksCeil
                        : row.estimatedPacksCeil;
                      const displayedPacksExact = accountForStock
                        ? row.netEstimatedPacksExact
                        : row.estimatedPacksExact;
                      const displayedCostValue = accountForStock
                        ? row.netPrimaryTotalCost
                        : row.primaryTotalCost;
                      const displayedCurrencyTotals = accountForStock
                        ? row.netCurrencyTotals
                        : row.currencyTotals;
                      const costBarPct =
                        maxProductCost > 0
                          ? Math.round((displayedCostValue / maxProductCost) * 100)
                          : 0;

                      return (
                        <React.Fragment key={row.productKey}>
                          <tr
                            onClick={() => toggleProductExpanded(row.productKey)}
                            className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-3 align-top">
                              <div className="flex items-start gap-2.5">
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  className={`h-4 w-4 text-slate-400 mt-1 shrink-0 transition-transform ${
                                    isExpanded ? 'rotate-90 text-slate-700' : ''
                                  }`}
                                  fill="none"
                                  viewBox="0 0 24 24"
                                  stroke="currentColor"
                                  strokeWidth="2.2"
                                >
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M9 5l7 7-7 7"
                                  />
                                </svg>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-slate-900">
                                      {row.productName}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 text-[11px] font-semibold rounded border ${typeMeta.tag}`}
                                    >
                                      {isUkrainian ? typeMeta.uk : typeMeta.en}
                                    </span>
                                  </div>
                                  <div className="text-xs text-slate-500 mt-0.5">
                                    {isUkrainian
                                      ? row.activeIngredient
                                      : row.activeIngredientEN || row.activeIngredient}
                                    {row.manufacturer ? ` · ${row.manufacturer}` : ''}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="px-3 py-3 text-right align-top font-semibold text-slate-800 tabular-nums">
                              {row.systemsCount}
                            </td>

                            <td className="px-3 py-3 text-right align-top font-semibold text-slate-800 tabular-nums">
                              {row.applicationsCount}
                            </td>

                            <td className="px-3 py-3 text-right align-top tabular-nums">
                              {formattedQty ? (
                                <span className={`font-bold whitespace-nowrap ${accountForStock ? 'text-slate-700' : 'text-emerald-700'}`}>
                                  {formattedQty}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-500">
                                  {t('manualReference')}
                                </span>
                              )}
                              {formattedQty && row.nonAreaOccurrences > 0 && (
                                <div className="text-[11px] text-amber-700">
                                  +{row.nonAreaOccurrences} {t('analyticsManualShort')}
                                </div>
                              )}
                            </td>

                            {accountForStock && (
                              <>
                                <td
                                  className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {row.stockEntry && row.stockEntry.quantity > 0 ? (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => onOpenStockDb?.([row.productName])}
                                        className="font-semibold text-cyan-800 hover:underline"
                                      >
                                        {row.stockEntry.quantity.toLocaleString(language, {
                                          maximumFractionDigits: 3,
                                        })}{' '}
                                        {row.stockEntry.unit}
                                      </button>
                                      {row.stockUnitMismatch && (
                                        <div className="text-[11px] font-semibold text-red-600">
                                          {t('analyticsCheckUnitsLink')}
                                        </div>
                                      )}
                                    </div>
                                  ) : onOpenStockDb ? (
                                    <button
                                      type="button"
                                      onClick={() => onOpenStockDb([row.productName])}
                                      className="text-xs font-medium text-slate-400 hover:text-cyan-700 hover:underline"
                                    >
                                      {t('stockSetRemainderBtn')}
                                    </button>
                                  ) : (
                                    <span className="text-slate-400">0</span>
                                  )}
                                </td>

                                <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap">
                                  {row.isCoveredByStock ? (
                                    <div>
                                      <span className="font-bold text-emerald-700">
                                        {t('stockCoveredLabel')}
                                      </span>
                                      {formattedSurplus && (
                                        <div className="text-[11px] text-slate-500">
                                          {t('stockSurplusShort', { qty: formattedSurplus })}
                                        </div>
                                      )}
                                    </div>
                                  ) : formattedNetQty ? (
                                    <span className="font-bold text-emerald-700">
                                      {formattedNetQty}
                                    </span>
                                  ) : (
                                    <span className="text-xs text-slate-500">
                                      {row.nonAreaOccurrences > 0 ? t('manualReference') : '—'}
                                    </span>
                                  )}
                                </td>
                              </>
                            )}

                            <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap">
                              {displayedPacksCeil !== null && row.priceEntry ? (
                                displayedPacksCeil === 0 ? (
                                  <span className="text-xs font-semibold text-emerald-700">0</span>
                                ) : (
                                  <div>
                                    <span className="font-semibold text-slate-900">
                                      {displayedPacksCeil} {t('analyticsUnitsShort')}
                                    </span>
                                    <div className="text-[11px] text-slate-500">
                                      ({displayedPacksExact} × {row.priceEntry.packAmount}{' '}
                                      {row.priceEntry.packUnit})
                                    </div>
                                  </div>
                                )
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td
                              className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {row.unitPricePerStandard !== null && row.standardUnit ? (
                                <div>
                                  <span className="font-medium text-slate-800">
                                    {formatMoney(
                                      row.unitPricePerStandard,
                                      row.priceEntry?.currency || 'UAH',
                                      language
                                    )}
                                    /{row.standardUnit}
                                  </span>
                                  {row.costStatus === 'unit_mismatch' && (
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => onOpenPriceDb([row.productName])}
                                        className="text-[11px] font-semibold text-red-600 hover:underline"
                                      >
                                        {t('analyticsCheckUnitsLink')}
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onOpenPriceDb([row.productName])}
                                  className="text-xs font-semibold text-amber-700 hover:text-amber-800 hover:underline"
                                >
                                  {t('analyticsAddPriceLink')}
                                </button>
                              )}
                            </td>

                            <td className="px-4 py-3 text-right align-top tabular-nums whitespace-nowrap">
                              {accountForStock && row.isCoveredByStock && row.primaryTotalCost > 0 ? (
                                <div className="inline-flex flex-col items-end min-w-[96px]">
                                  <span className="font-bold text-emerald-700">0</span>
                                  <span className="text-[11px] text-slate-400 line-through">
                                    {formatCurrencySummary(row.currencyTotals)}
                                  </span>
                                </div>
                              ) : displayedCostValue > 0 ? (
                                <div className="inline-flex flex-col items-end min-w-[96px]">
                                  <span className="font-bold text-slate-900">
                                    {formatCurrencySummary(displayedCurrencyTotals)}
                                  </span>
                                  {accountForStock &&
                                    row.primaryTotalCost > displayedCostValue + 0.01 && (
                                      <span className="text-[11px] text-slate-400 line-through">
                                        {formatCurrencySummary(row.currencyTotals)}
                                      </span>
                                    )}
                                  <div className="mt-1 w-24 h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-600"
                                      style={{ width: `${Math.min(100, costBarPct)}%` }}
                                    />
                                  </div>
                                </div>
                              ) : row.costStatus === 'unit_mismatch' ? (
                                <span className="text-xs font-semibold text-red-600">
                                  {t('analyticsCheckUnitsLink')}
                                </span>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>

                          {/* Expanded per-system usage detail */}
                          {isExpanded && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={accountForStock ? 9 : 7} className="px-6 py-3 border-t border-slate-200">
                                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                                  {t('analyticsUsageBySystemsHeading')}
                                </div>
                                <div className="overflow-x-auto bg-white rounded-lg border border-slate-200">
                                  <table className="min-w-full text-xs">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                        <th className="px-3 py-2 text-left font-semibold">
                                          {t('crop')} / {t('fieldLabel')}
                                        </th>
                                        <th className="px-3 py-2 text-left font-semibold">
                                          {t('analyticsColTreatments')}
                                        </th>
                                        <th className="px-3 py-2 text-left font-semibold">
                                          {t('rate')}
                                        </th>
                                        <th className="px-3 py-2 text-right font-semibold">
                                          {t('areaLabel')}
                                        </th>
                                        <th className="px-3 py-2 text-right font-semibold">
                                          {t('analyticsColQuantity')}
                                        </th>
                                        <th className="px-3 py-2 text-right font-semibold">
                                          {t('analyticsColTotalCost')}
                                        </th>
                                        <th className="px-3 py-2 text-right font-semibold"></th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {row.perSystemUsages.map((usage) => {
                                        const planObj = savedPlans.find(
                                          (p) => p.id === usage.planId
                                        );
                                        const uQty = formatAggregatedProductQuantity(
                                          usage.massG,
                                          usage.volumeMl,
                                          language
                                        );
                                        return (
                                          <tr key={usage.planId}>
                                            <td className="px-3 py-2 font-semibold text-slate-800">
                                              {t(usage.cropType as CropType)}
                                              {usage.hybridName ? ` (${usage.hybridName})` : ''}
                                              {usage.fieldName ? (
                                                <span className="font-normal text-slate-500">
                                                  {' '}
                                                  · {usage.fieldName}
                                                </span>
                                              ) : null}
                                            </td>
                                            <td className="px-3 py-2 text-slate-600 tabular-nums">
                                              {usage.treatmentNumbers
                                                .map((n) => formatStageBadge(n))
                                                .join(', ')}{' '}
                                              ({usage.applicationsCount}×)
                                            </td>
                                            <td className="px-3 py-2 text-slate-600 tabular-nums">
                                              {usage.rates.join(', ') || t('manualReference')}
                                            </td>
                                            <td className="px-3 py-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                                              {usage.area} {usage.areaUnit}
                                            </td>
                                            <td className="px-3 py-2 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                              {uQty || t('manualReference')}
                                            </td>
                                            <td className="px-3 py-2 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                              {formatCurrencySummary(usage.costByCurrency)}
                                            </td>
                                            <td className="px-3 py-2 text-right whitespace-nowrap">
                                              {planObj && (
                                                <button
                                                  type="button"
                                                  onClick={() => onLoadPlan(planObj)}
                                                  className="text-xs font-semibold text-blue-700 hover:text-blue-800 hover:underline"
                                                >
                                                  {t('openInBuilder')}
                                                </button>
                                              )}
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* Tab 2: By-System Cost Comparison */}
        {activeTab === 'systems' && (
          <div className="overflow-x-auto">
            {visibleSystems.length === 0 ? (
              <div className="p-10 text-center">
                <p className="text-sm font-medium text-slate-600 mb-3">
                  {t('analyticsNoFilterMatches')}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                >
                  {t('analyticsResetFilters')}
                </button>
              </div>
            ) : (
              <table className="min-w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3 text-left font-semibold">{t('crop')} / {t('fieldLabel')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('areaLabel')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsColTreatmentsProducts')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsCatFungicides')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsCatInsecticides')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsCatHerbicides')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsColTotalCost')}</th>
                    <th className="px-3 py-3 text-right font-semibold whitespace-nowrap">{t('analyticsColCostPerArea')}</th>
                    <th className="px-4 py-3 text-right font-semibold whitespace-nowrap"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleSystems.map((sys) => {
                    const missingCount =
                      sys.missingPriceProducts.length + sys.unitMismatchProducts.length;
                    return (
                      <tr key={sys.plan.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-3 align-top">
                          <div className="font-bold text-slate-900">
                            {t(sys.plan.cropType)}
                            {sys.plan.hybridName ? ` (${sys.plan.hybridName})` : ''}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {sys.plan.fieldName || (sys.plan.plotType === 'field' ? t('plotFieldTitle') : t('plotHomeTitle'))}
                            {missingCount > 0 && (
                              <>
                                {' '}
                                ·{' '}
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenPriceDb([
                                      ...sys.missingPriceProducts,
                                      ...sys.unitMismatchProducts,
                                    ])
                                  }
                                  className="text-amber-700 font-semibold hover:underline"
                                >
                                  {t('analyticsMissingCountShort', { count: missingCount })}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-800 font-semibold">
                          {sys.plan.area} {sys.plan.areaUnit}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-700">
                          {sys.treatmentsCount} / {sys.uniqueProductsCount}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-700">
                          {formatCurrencySummary(sys.categoryTotals.fungicide)}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-700">
                          {formatCurrencySummary(sys.categoryTotals.insecticide)}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-700">
                          {formatCurrencySummary(sys.categoryTotals.herbicide)}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap font-bold text-emerald-700">
                          {formatCurrencySummary(sys.currencyTotals)}
                        </td>
                        <td className="px-3 py-3 text-right align-top tabular-nums whitespace-nowrap text-slate-700">
                          {sys.costPerAreaUnit !== null
                            ? `${formatMoney(sys.costPerAreaUnit, sys.primaryCurrency, language)}/${sys.plan.areaUnit}`
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right align-top whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onLoadPlan(sys.plan)}
                            className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors"
                          >
                            {t('openInBuilder')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SystemsAnalyticsView;
