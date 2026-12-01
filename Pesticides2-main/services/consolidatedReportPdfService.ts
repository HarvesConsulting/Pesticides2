import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CropType,
  PriceCurrency,
  Product,
  ProductPriceEntry,
  ProductStockEntry,
  SavedPlan,
} from '../types';
import {
  calculateAmountForArea,
  formatAmount,
  getNumericAmountForArea,
  localizeRate,
} from './calculationService';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from './resistanceService';
import {
  getCumulativeTreatmentDate,
  getSeedlingOffsetDays,
} from './weeklyScheduleService';
import {
  findProductPriceEntry,
  formatMoney,
  normalizeProductNameKey,
} from './priceCalculationService';
import {
  findProductStockEntry,
  toBaseDimensionAmount,
} from './systemsAnalyticsService';
import { addCyrillicFont } from './pdfFontService';
import { Language } from '../contexts/LanguageContext';

export interface ConsolidatedPurchaseItem {
  key: string;
  product: Product;
  productName: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  manufacturer: string;
  dimension: 'mass' | 'volume';
  baseUnit: 'g' | 'ml';
  grossBase: number;
  stockRawBase: number;
  usableStockBase: number;
  toPurchaseBase: number;
  stockEntry?: ProductStockEntry;
  stockUnitMismatch: boolean;
  priceEntry?: ProductPriceEntry;
  estimatedPacksExact: number | null;
  estimatedPacksCeil: number | null;
  estimatedCost: number | null;
  currency: PriceCurrency | null;
}

export interface ConsolidatedCoveredItem {
  key: string;
  product: Product;
  productName: string;
  manufacturer: string;
  baseUnit: 'g' | 'ml';
  grossBase: number;
  stockRawBase: number;
}

export interface ConsolidatedMonthlyPurchaseRow {
  key: string;
  product: Product;
  productName: string;
  manufacturer: string;
  baseUnit: 'g' | 'ml';
  byMonthToBuy: Record<string, number>;
  totalDatedToBuy: number;
}

export interface ConsolidatedMonthlyPurchaseData {
  months: string[]; // sorted YYYY-MM keys with > 0 purchase
  rows: ConsolidatedMonthlyPurchaseRow[];
}

export interface ConsolidatedProcurementSummary {
  plansCount: number;
  totalGrossProductsCount: number;
  itemsToPurchase: ConsolidatedPurchaseItem[];
  coveredByStockItems: ConsolidatedCoveredItem[];
  estimatedTotalsByCurrency: Record<PriceCurrency, number>;
  monthlySchedule: ConsolidatedMonthlyPurchaseData;
  hasUndatedPlans: boolean;
}

type DocWithAutoTable = jsPDF & {
  lastAutoTable?: {
    finalY?: number;
  };
};

function sanitizePdfText(value: string): string {
  return value
    .replace(/\u2194/g, '<->')
    .replace(/\u2248/g, '~')
    .replace(/[\u202f\u00a0]/g, ' ')
    .trim();
}

export function buildConsolidatedProcurementSummary(
  plans: SavedPlan[],
  productStock: ProductStockEntry[] = [],
  productPrices: ProductPriceEntry[] = []
): ConsolidatedProcurementSummary {
  interface GrossBucket {
    key: string;
    product: Product;
    manufacturer: string;
    dimension: 'mass' | 'volume';
    baseUnit: 'g' | 'ml';
    grossBase: number;
    monthlyGross: Record<string, number>;
  }

  const buckets = new Map<string, GrossBucket>();
  let hasUndatedPlans = false;

  for (const plan of plans) {
    if (!plan) continue;
    if (!plan.sowingDate) {
      hasUndatedPlans = true;
    }

    for (let treatmentIdx = 0; treatmentIdx < (plan.plan || []).length; treatmentIdx += 1) {
      const treatment = plan.plan[treatmentIdx];
      if (!treatment) continue;

      let monthKey: string | null = null;
      if (plan.sowingDate) {
        const appDate = getCumulativeTreatmentDate(
          plan.sowingDate,
          plan.plan,
          treatmentIdx,
          plan.cropType
        );
        if (appDate) {
          monthKey = `${appDate.getFullYear()}-${String(appDate.getMonth() + 1).padStart(2, '0')}`;
        }
      }

      for (const product of treatment.products || []) {
        if (!product || !product.productName) continue;
        const rate = (plan.plotType === 'home' ? product.rateHome : product.rateField) || '';
        const numeric = getNumericAmountForArea(rate, plan.area, plan.plotType);
        if (!numeric || numeric.value <= 0) continue;

        const base = toBaseDimensionAmount(numeric.value, numeric.unit);
        if (!base || base.baseAmount <= 0) continue;

        const baseUnit: 'g' | 'ml' = base.dimension === 'mass' ? 'g' : 'ml';
        const normName = normalizeProductNameKey(product.productName);
        const key = `${normName}::${base.dimension}`;

        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            key,
            product,
            manufacturer: getManufacturer(product.productName),
            dimension: base.dimension,
            baseUnit,
            grossBase: 0,
            monthlyGross: {},
          };
          buckets.set(key, bucket);
        }

        bucket.grossBase += base.baseAmount;
        if (monthKey) {
          bucket.monthlyGross[monthKey] = (bucket.monthlyGross[monthKey] || 0) + base.baseAmount;
        }
      }
    }
  }

  const itemsToPurchase: ConsolidatedPurchaseItem[] = [];
  const coveredByStockItems: ConsolidatedCoveredItem[] = [];
  const estimatedTotalsByCurrency: Record<PriceCurrency, number> = {
    UAH: 0,
    USD: 0,
    EUR: 0,
  };

  // Track monthly FIFO results
  const allMonthKeysSet = new Set<string>();
  const provisionalMonthlyRows: Array<{
    bucket: GrossBucket;
    stockAvailable: number;
    toPurchaseBase: number;
  }> = [];

  buckets.forEach((bucket) => {
    Object.keys(bucket.monthlyGross).forEach((m) => allMonthKeysSet.add(m));

    const stockEntry = findProductStockEntry(bucket.product.productName, productStock);
    let stockRawBase = 0;
    let usableStockBase = 0;
    let stockUnitMismatch = false;

    if (stockEntry && stockEntry.quantity > 0) {
      const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
      if (stockBase) {
        if (stockBase.dimension === bucket.dimension) {
          stockRawBase = stockBase.baseAmount;
          usableStockBase = stockBase.baseAmount;
        } else {
          stockUnitMismatch = true;
        }
      }
    }

    const toPurchaseBase = Math.max(0, bucket.grossBase - usableStockBase);
    const isCovered = bucket.grossBase > 0.0001 && toPurchaseBase <= 0.0001;

    if (isCovered) {
      coveredByStockItems.push({
        key: bucket.key,
        product: bucket.product,
        productName: bucket.product.productName,
        manufacturer: bucket.manufacturer,
        baseUnit: bucket.baseUnit,
        grossBase: bucket.grossBase,
        stockRawBase,
      });
      return;
    }

    // Price & pack estimate on net purchase amount
    const priceEntry = findProductPriceEntry(bucket.product.productName, productPrices);
    let estimatedPacksExact: number | null = null;
    let estimatedPacksCeil: number | null = null;
    let estimatedCost: number | null = null;
    let currency: PriceCurrency | null = null;

    if (priceEntry && priceEntry.price > 0 && priceEntry.packAmount > 0) {
      const packBase = toBaseDimensionAmount(priceEntry.packAmount, priceEntry.packUnit);
      if (packBase && packBase.dimension === bucket.dimension && packBase.baseAmount > 0) {
        estimatedPacksExact = toPurchaseBase / packBase.baseAmount;
        estimatedPacksCeil = Math.ceil(estimatedPacksExact - 0.0001);
        estimatedCost = Math.round(estimatedPacksExact * priceEntry.price * 100) / 100;
        currency = priceEntry.currency;
        estimatedTotalsByCurrency[currency] =
          Math.round((estimatedTotalsByCurrency[currency] + estimatedCost) * 100) / 100;
      }
    }

    itemsToPurchase.push({
      key: bucket.key,
      product: bucket.product,
      productName: bucket.product.productName,
      activeIngredient: bucket.product.activeIngredient,
      activeIngredientEN: bucket.product.activeIngredientEN,
      manufacturer: bucket.manufacturer,
      dimension: bucket.dimension,
      baseUnit: bucket.baseUnit,
      grossBase: bucket.grossBase,
      stockRawBase,
      usableStockBase,
      toPurchaseBase,
      stockEntry,
      stockUnitMismatch,
      priceEntry,
      estimatedPacksExact,
      estimatedPacksCeil,
      estimatedCost,
      currency,
    });

    provisionalMonthlyRows.push({
      bucket,
      stockAvailable: usableStockBase,
      toPurchaseBase,
    });
  });

  // Sort items alphabetically by manufacturer, then product name
  itemsToPurchase.sort((a, b) => {
    const mCmp = a.manufacturer.localeCompare(b.manufacturer, 'uk');
    if (mCmp !== 0) return mCmp;
    return a.productName.localeCompare(b.productName, 'uk');
  });

  coveredByStockItems.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));

  // Chronological FIFO stock deduction per month
  const sortedAllMonths = Array.from(allMonthKeysSet).sort();
  const activeMonthsSet = new Set<string>();
  const monthlyRows: ConsolidatedMonthlyPurchaseRow[] = [];

  for (const item of provisionalMonthlyRows) {
    let remainingStock = item.stockAvailable;
    const byMonthToBuy: Record<string, number> = {};
    let totalDatedToBuy = 0;

    for (const m of sortedAllMonths) {
      const monthGross = item.bucket.monthlyGross[m] || 0;
      if (monthGross <= 0) continue;

      const usedFromStock = Math.min(remainingStock, monthGross);
      remainingStock -= usedFromStock;
      const monthToBuy = Math.max(0, monthGross - usedFromStock);

      if (monthToBuy > 0.0001) {
        byMonthToBuy[m] = monthToBuy;
        totalDatedToBuy += monthToBuy;
        activeMonthsSet.add(m);
      }
    }

    if (totalDatedToBuy > 0.0001) {
      monthlyRows.push({
        key: item.bucket.key,
        product: item.bucket.product,
        productName: item.bucket.product.productName,
        manufacturer: item.bucket.manufacturer,
        baseUnit: item.bucket.baseUnit,
        byMonthToBuy,
        totalDatedToBuy,
      });
    }
  }

  monthlyRows.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  const activeMonths = sortedAllMonths.filter((m) => activeMonthsSet.has(m));

  return {
    plansCount: plans.length,
    totalGrossProductsCount: buckets.size,
    itemsToPurchase,
    coveredByStockItems,
    estimatedTotalsByCurrency,
    monthlySchedule: {
      months: activeMonths,
      rows: monthlyRows,
    },
    hasUndatedPlans,
  };
}

export interface ConsolidatedReportPdfOptions {
  plans: SavedPlan[];
  summary: ConsolidatedProcurementSummary;
  language: Language;
  filename: string;
  t: (key: any, params?: Record<string, string | number>) => string;
}

export async function exportConsolidatedReportToPdf({
  plans,
  summary,
  language,
  filename,
  t,
}: ConsolidatedReportPdfOptions): Promise<void> {
  if (plans.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as DocWithAutoTable;

  const fontLoaded = await addCyrillicFont(doc);
  const fontName = fontLoaded ? 'Roboto' : 'helvetica';
  doc.setFont(fontName, 'normal');

  const margin = 12;
  const locale = language === 'uk' ? 'uk-UA' : 'en-US';
  const todayStr = new Date().toLocaleDateString(locale);
  const pageWidth = doc.internal.pageSize.getWidth();

  // Brand / Document Header
  doc.setFillColor(21, 128, 61); // green-700
  doc.rect(margin, 10, pageWidth - margin * 2, 16, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text('HarvestConsulting', margin + 4, 17);

  doc.setFontSize(8.5);
  doc.text(
    sanitizePdfText(
      language === 'uk'
        ? 'Системи захисту овочевих культур • Зведений звіт по потребі та закупівлі ЗЗР'
        : 'Vegetable Crop Protection Systems • Consolidated Procurement Report'
    ),
    margin + 4,
    22.5
  );

  doc.setFontSize(8.5);
  doc.text(
    sanitizePdfText(`${t('pdfGeneratedAtLabel')}: ${todayStr}`),
    pageWidth - margin - 4,
    17,
    { align: 'right' }
  );

  let cursorY = 32;

  // Report main title
  doc.setTextColor(30, 58, 138); // blue-900
  doc.setFontSize(13.5);
  doc.text(sanitizePdfText(t('xlsSummaryTitle')), margin, cursorY);
  cursorY += 3;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, cursorY, pageWidth - margin, cursorY);
  cursorY += 6;

  // 1. Fields & Areas
  doc.setTextColor(21, 128, 61);
  doc.setFontSize(11);
  doc.text(sanitizePdfText(t('consolidatedFieldsAreasSection')), margin, cursorY);
  cursorY += 2.5;

  const fieldsBody = plans.map((plan) => [
    sanitizePdfText(t(plan.cropType)),
    sanitizePdfText(plan.hybridName || '—'),
    sanitizePdfText(plan.fieldName || '—'),
    sanitizePdfText(`${plan.area} ${plan.areaUnit}`),
  ]);

  autoTable(doc, {
    startY: cursorY,
    margin: { left: margin, right: margin },
    head: [
      [
        sanitizePdfText(t('cropSelectorTitle')),
        sanitizePdfText(t('hybridNameLabel')),
        sanitizePdfText(t('fieldNameLabel')),
        sanitizePdfText(t('areaLabel')),
      ],
    ],
    body: fieldsBody,
    theme: 'grid',
    styles: {
      font: fontName,
      fontStyle: 'normal',
      fontSize: 8.5,
      cellPadding: 2.2,
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      font: fontName,
      fontStyle: 'normal',
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: 8.5,
    },
    columnStyles: {
      3: { halign: 'right' },
    },
  });

  cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 8;

  // 2. Products Requiring Purchase (Warehouse stock deducted)
  if (cursorY > 250) {
    doc.addPage('a4', 'portrait');
    cursorY = 16;
  }

  doc.setTextColor(21, 128, 61);
  doc.setFontSize(11);
  doc.text(sanitizePdfText(t('consolidatedPurchaseSection')), margin, cursorY);
  cursorY += 3;

  if (summary.itemsToPurchase.length === 0) {
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(167, 243, 208); // emerald-200
    doc.roundedRect(margin, cursorY, pageWidth - margin * 2, 12, 2, 2, 'FD');
    doc.setTextColor(6, 95, 70);
    doc.setFontSize(9.5);
    doc.text(
      sanitizePdfText(t('consolidatedAllCoveredTitle')),
      margin + 4,
      cursorY + 7.5
    );
    cursorY += 16;
  } else {
    // Group rows by manufacturer with clean manufacturer subheaders
    const grouped = new Map<string, ConsolidatedPurchaseItem[]>();
    summary.itemsToPurchase.forEach((item) => {
      if (!grouped.has(item.manufacturer)) grouped.set(item.manufacturer, []);
      grouped.get(item.manufacturer)!.push(item);
    });

    const purchaseBody: any[] = [];
    Array.from(grouped.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'uk'))
      .forEach(([manufacturer, items]) => {
        purchaseBody.push([
          {
            content: sanitizePdfText(manufacturer),
            colSpan: 5,
            styles: {
              fillColor: [241, 245, 249],
              textColor: [30, 58, 138],
              fontSize: 8.5,
            },
          },
        ]);

        items.forEach((item) => {
          const isUk = language === 'uk';
          const displayName = isUk
            ? item.productName
            : item.activeIngredientEN || item.productName;
          const aiText = isUk
            ? item.activeIngredient
            : item.activeIngredientEN || item.activeIngredient;
          const grossStr = formatAmount(item.grossBase, item.baseUnit, language);

          let stockStr = t('stockNoneInWarehouse');
          if (item.stockUnitMismatch && item.stockEntry) {
            stockStr = `${item.stockEntry.quantity} ${item.stockEntry.unit} (${t('stockUnitMismatchShort')})`;
          } else if (item.usableStockBase > 0.0001) {
            stockStr = formatAmount(item.usableStockBase, item.baseUnit, language);
          }

          const toBuyStr = formatAmount(item.toPurchaseBase, item.baseUnit, language);

          let packCostStr = '—';
          if (item.estimatedPacksCeil !== null && item.priceEntry) {
            const packText = `${item.estimatedPacksCeil} ${t('analyticsUnitsShort')} x ${item.priceEntry.packAmount} ${item.priceEntry.packUnit}`;
            const costText =
              item.estimatedCost !== null && item.currency
                ? `~ ${formatMoney(item.estimatedCost, item.currency, language)}`
                : '';
            packCostStr = costText ? `${packText}\n${costText}` : packText;
          }

          purchaseBody.push([
            sanitizePdfText(`${displayName}\n(${aiText})`),
            sanitizePdfText(grossStr),
            sanitizePdfText(stockStr),
            sanitizePdfText(toBuyStr),
            sanitizePdfText(packCostStr),
          ]);
        });
      });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [
        [
          sanitizePdfText(t('products')),
          sanitizePdfText(t('consolidatedColGrossNeed')),
          sanitizePdfText(t('consolidatedColInStock')),
          sanitizePdfText(t('consolidatedColToBuy')),
          sanitizePdfText(t('consolidatedColPacksCost')),
        ],
      ],
      body: purchaseBody,
      theme: 'grid',
      styles: {
        font: fontName,
        fontStyle: 'normal',
        fontSize: 8,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        font: fontName,
        fontStyle: 'normal',
        fillColor: [220, 252, 231],
        textColor: [20, 83, 45],
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 66 },
        1: { halign: 'right', cellWidth: 27 },
        2: { halign: 'right', cellWidth: 28 },
        3: { halign: 'right', cellWidth: 29, textColor: [21, 128, 61] },
        4: { halign: 'right', cellWidth: 36 },
      },
    });

    cursorY = (doc.lastAutoTable?.finalY ?? cursorY) + 5;

    // Estimated purchase cost totals line
    const activeCurrencies = (['UAH', 'USD', 'EUR'] as PriceCurrency[]).filter(
      (c) => summary.estimatedTotalsByCurrency[c] > 0.0001
    );
    if (activeCurrencies.length > 0) {
      const totalsStr = activeCurrencies
        .map((c) => formatMoney(summary.estimatedTotalsByCurrency[c], c, language))
        .join(' + ');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(
        sanitizePdfText(`${t('opProcurementEstimatedTotal')}: ~ ${totalsStr}`),
        pageWidth - margin,
        cursorY,
        { align: 'right' }
      );
      cursorY += 6;
    }
  }

  // Covered by warehouse stock summary note
  if (summary.coveredByStockItems.length > 0) {
    if (cursorY > 265) {
      doc.addPage('a4', 'portrait');
      cursorY = 16;
    }
    const coveredList = summary.coveredByStockItems
      .map(
        (item) =>
          `${item.productName} (${formatAmount(item.grossBase, item.baseUnit, language)})`
      )
      .join(', ');
    const coveredText = sanitizePdfText(
      `${t('consolidatedCoveredSectionLabel')}: ${coveredList}`
    );
    const wrapped = doc.splitTextToSize(coveredText, pageWidth - margin * 2);
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text(wrapped, margin, cursorY);
    cursorY += wrapped.length * 4 + 5;
  }

  // 3. Monthly Purchase Schedule (only products & months requiring purchase after stock deduction)
  if (
    summary.monthlySchedule.months.length > 0 &&
    summary.monthlySchedule.rows.length > 0
  ) {
    const useLandscape = summary.monthlySchedule.months.length > 5;
    if (useLandscape) {
      doc.addPage('a4', 'landscape');
      cursorY = 16;
    } else if (cursorY > 230) {
      doc.addPage('a4', 'portrait');
      cursorY = 16;
    }

    doc.setTextColor(21, 128, 61);
    doc.setFontSize(11);
    doc.text(sanitizePdfText(t('consolidatedMonthlySection')), margin, cursorY);
    cursorY += 2.5;

    const monthHeaders = summary.monthlySchedule.months.map((m) => {
      const [y, mm] = m.split('-');
      const monthLabel = new Date(parseInt(y, 10), parseInt(mm, 10) - 1).toLocaleString(
        locale,
        { month: 'short', year: '2-digit' }
      );
      return sanitizePdfText(monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1));
    });

    const monthlyBody = summary.monthlySchedule.rows.map((row) => [
      sanitizePdfText(row.productName),
      ...summary.monthlySchedule.months.map((m) => {
        const val = row.byMonthToBuy[m] || 0;
        return val > 0.0001
          ? sanitizePdfText(formatAmount(val, row.baseUnit, language))
          : '—';
      }),
    ]);

    const colStyles: Record<number, any> = { 0: { halign: 'left' } };
    summary.monthlySchedule.months.forEach((_, idx) => {
      colStyles[idx + 1] = { halign: 'right' };
    });

    autoTable(doc, {
      startY: cursorY,
      margin: { left: margin, right: margin },
      head: [[sanitizePdfText(t('products')), ...monthHeaders]],
      body: monthlyBody,
      theme: 'grid',
      styles: {
        font: fontName,
        fontStyle: 'normal',
        fontSize: 8,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        font: fontName,
        fontStyle: 'normal',
        fillColor: [254, 249, 195],
        textColor: [113, 63, 18],
        fontSize: 8,
      },
      columnStyles: colStyles,
    });
  }

  // 4. Detailed Technical Schedules per Plan
  plans.forEach((plan, pIdx) => {
    doc.addPage('a4', 'portrait');
    let y = 16;

    if (pIdx === 0) {
      doc.setTextColor(30, 58, 138);
      doc.setFontSize(11);
      doc.text(sanitizePdfText(t('consolidatedDetailedPlansSection')), margin, y);
      y += 6;
    }

    const planHeaderText = `${t(plan.cropType)}${
      plan.hybridName ? ` (${plan.hybridName})` : ''
    }${plan.fieldName ? ` — ${plan.fieldName}` : ''} (${plan.area} ${plan.areaUnit})`;

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10.5);
    doc.text(sanitizePdfText(planHeaderText), margin, y);
    y += 2.5;

    const showDates = Boolean(plan.sowingDate) && language === 'uk';
    const detailBody: any[] = [];

    (plan.plan || []).forEach((tr, trIdx) => {
      if (!tr) return;
      let trDateStr = '';
      if (showDates && plan.sowingDate) {
        const d = getCumulativeTreatmentDate(
          plan.sowingDate,
          plan.plan,
          trIdx,
          plan.cropType
        );
        trDateStr = d ? d.toLocaleDateString('uk-UA') : '';
      }

      let stageLabel = tr.treatmentNumber.toString();
      if (tr.treatmentNumber === -1) {
        if (
          plan.cropType === CropType.Beet ||
          plan.cropType === CropType.Carrot ||
          plan.cropType === CropType.Corn
        ) {
          stageLabel = t('stageSoilApplication');
        } else if (plan.cropType === CropType.Potato) {
          stageLabel = t('stageTuberTreatment');
        } else {
          stageLabel = `${t('stageSeedling')} (${t('seedlingDaysBeforePlanting', {
            days: getSeedlingOffsetDays(tr, plan.cropType),
          })})`;
        }
      } else if (tr.treatmentNumber === 0) {
        stageLabel = t('stageFertigation');
      } else if (tr.treatmentNumber === -2) {
        stageLabel = t('stageSoilHerbicide');
      } else if (tr.treatmentNumber === -3) {
        stageLabel = t('stagePostEmergenceHerbicide');
      } else if (tr.treatmentNumber === -4) {
        stageLabel = t('stageSoilInsecticide');
      }

      const products = tr.products || [];
      if (products.length === 0) {
        const emptyRow = showDates
          ? [sanitizePdfText(stageLabel), sanitizePdfText(trDateStr || '—'), '—', '—', '—']
          : [sanitizePdfText(stageLabel), '—', '—', '—'];
        detailBody.push(emptyRow);
        return;
      }

      products.forEach((p, productIndex) => {
        const res = getProductResistanceSummary(p);
        const resTag = res.displayBadge ? ` [${res.displayBadge}]` : '';
        const isUk = language === 'uk';
        const prodName = isUk
          ? p.productName
          : p.activeIngredientEN || p.productName;
        const aiText = isUk
          ? p.activeIngredient
          : p.activeIngredientEN || p.activeIngredient;
        const mfg = getManufacturer(p.productName);
        const rate = localizeRate(
          plan.plotType === 'home' ? p.rateHome : p.rateField,
          language
        );
        const amount = calculateAmountForArea(
          (plan.plotType === 'home' ? p.rateHome : p.rateField) || '',
          plan.area,
          plan.plotType,
          language
        );

        const productCell = sanitizePdfText(
          `${prodName}${resTag}\n(${aiText}) • ${mfg}`
        );

        const row: any[] = [];
        if (productIndex === 0) {
          row.push({
            content: sanitizePdfText(stageLabel),
            rowSpan: products.length,
            styles: { fillColor: [248, 250, 252], valign: 'top' },
          });
          if (showDates) {
            row.push({
              content: sanitizePdfText(trDateStr || '—'),
              rowSpan: products.length,
              styles: { valign: 'top', halign: 'center' },
            });
          }
        }
        row.push(productCell);
        row.push(sanitizePdfText(rate || t('manualReference')));
        row.push(sanitizePdfText(amount));
        detailBody.push(row);
      });
    });

    const headRow = showDates
      ? [
          '№',
          sanitizePdfText(t('applicationDate')),
          sanitizePdfText(t('products')),
          sanitizePdfText(t('rate')),
          sanitizePdfText(t('amountPerArea')),
        ]
      : [
          '№',
          sanitizePdfText(t('products')),
          sanitizePdfText(t('rate')),
          sanitizePdfText(t('amountPerArea')),
        ];

    const detailColStyles: Record<number, any> = showDates
      ? {
          0: { cellWidth: 22, halign: 'center' },
          1: { cellWidth: 24, halign: 'center' },
          2: { cellWidth: 84 },
          3: { cellWidth: 26, halign: 'center' },
          4: { cellWidth: 30, halign: 'right', textColor: [21, 128, 61] },
        }
      : {
          0: { cellWidth: 24, halign: 'center' },
          1: { cellWidth: 102 },
          2: { cellWidth: 28, halign: 'center' },
          3: { cellWidth: 32, halign: 'right', textColor: [21, 128, 61] },
        };

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [headRow],
      body: detailBody,
      theme: 'grid',
      styles: {
        font: fontName,
        fontStyle: 'normal',
        fontSize: 8,
        cellPadding: 2,
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        font: fontName,
        fontStyle: 'normal',
        fillColor: [239, 246, 255],
        textColor: [30, 58, 138],
        fontSize: 8,
      },
      columnStyles: detailColStyles,
    });
  });

  // Page Footers across all pages (respecting portrait or landscape width)
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    const currentWidth = doc.internal.pageSize.getWidth();
    const currentHeight = doc.internal.pageSize.getHeight();
    doc.setFont(fontName, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      sanitizePdfText(t('pdfPageFooter', { page: i, total: totalPages })),
      currentWidth - margin,
      currentHeight - 6,
      { align: 'right' }
    );
  }

  doc.save(filename);
}
