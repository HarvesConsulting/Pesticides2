import {
  InterimStockDeduction,
  OperationalPlan,
  PlotType,
  PriceCurrency,
  PricePackUnit,
  ProcurementRequest,
  ProcurementRequestItem,
  Product,
  ProductPriceEntry,
  ProductStockEntry,
  SavedPlan,
} from '../types';
import { getNumericAmountForArea } from './calculationService';
import { getManufacturer } from '../data/manufacturers';
import {
  findProductPriceEntry,
  normalizeProductNameKey,
} from './priceCalculationService';
import {
  computeFreeStockRemainders,
  findProductStockEntry,
  toBaseDimensionAmount,
} from './systemsAnalyticsService';
import { SaveProductStockInput } from './stockDbService';

export interface InterimProductDemandEvaluation {
  product: Product;
  rate: string;
  dimension: 'volume' | 'mass' | null;
  requiredAmount: number;
  requiredUnit: PricePackUnit;
  requiredBaseAmount: number;
  stockEntry?: ProductStockEntry;
  warehouseAmount: number;
  warehouseUnit?: PricePackUnit;
  warehouseBaseAmount: number;
  freeBaseAmount: number;
  freeAmount: number;
  stockUnitMismatch: boolean;
  maxTakeFromStockInReqUnit: number;
  defaultTakeFromStockInReqUnit: number;
  priceEntry?: ProductPriceEntry;
}

export function rawUnitToPackUnit(unit: string): PricePackUnit {
  const u = unit.trim().toLowerCase();
  if (u === 'l' || u === 'л') return 'л';
  if (u === 'ml' || u === 'мл') return 'мл';
  if (u === 'kg' || u === 'кг') return 'кг';
  return 'г';
}

export function fromBaseDimensionAmount(
  baseAmount: number,
  dimension: 'volume' | 'mass',
  preferredUnit?: PricePackUnit
): { value: number; unit: PricePackUnit } {
  const safeBase = Math.max(0, baseAmount);
  if (preferredUnit === 'л' || preferredUnit === 'кг') {
    return {
      value: Math.round((safeBase / 1000) * 1000) / 1000,
      unit: preferredUnit,
    };
  }
  if (preferredUnit === 'мл' || preferredUnit === 'г') {
    return {
      value: Math.round(safeBase * 1000) / 1000,
      unit: preferredUnit,
    };
  }
  if (dimension === 'volume') {
    if (safeBase >= 1000) {
      return { value: Math.round((safeBase / 1000) * 1000) / 1000, unit: 'л' };
    }
    return { value: Math.round(safeBase * 1000) / 1000, unit: 'мл' };
  }
  if (safeBase >= 1000) {
    return { value: Math.round((safeBase / 1000) * 1000) / 1000, unit: 'кг' };
  }
  return { value: Math.round(safeBase * 1000) / 1000, unit: 'г' };
}

export function evaluateInterimProductDemands(params: {
  products: Product[];
  area: number;
  plotType: PlotType;
  productStock: ProductStockEntry[];
  productPrices: ProductPriceEntry[];
  savedPlans: SavedPlan[];
  operationalPlans?: OperationalPlan[];
  useFreeStockOnly: boolean;
}): InterimProductDemandEvaluation[] {
  const {
    products,
    area,
    plotType,
    productStock,
    productPrices,
    savedPlans,
    operationalPlans = [],
    useFreeStockOnly,
  } = params;

  const freeRemainders = computeFreeStockRemainders(productStock, savedPlans, undefined, operationalPlans);

  return (products || []).map((product) => {
    const rate = (plotType === 'home' ? product.rateHome : product.rateField) || '';
    const numericAmount =
      area > 0 ? getNumericAmountForArea(rate, area, plotType) : null;
    const priceEntry = findProductPriceEntry(product.productName, productPrices);
    const stockEntry = findProductStockEntry(product.productName, productStock);
    const freeRec = freeRemainders.get(normalizeProductNameKey(product.productName));

    if (!numericAmount) {
      return {
        product,
        rate,
        dimension: null,
        requiredAmount: 0,
        requiredUnit: 'л',
        requiredBaseAmount: 0,
        stockEntry,
        warehouseAmount: stockEntry?.quantity || 0,
        warehouseUnit: stockEntry?.unit,
        warehouseBaseAmount: 0,
        freeBaseAmount: 0,
        freeAmount: 0,
        stockUnitMismatch: false,
        maxTakeFromStockInReqUnit: 0,
        defaultTakeFromStockInReqUnit: 0,
        priceEntry,
      };
    }

    const reqUnit = rawUnitToPackUnit(numericAmount.unit);
    const reqBase = toBaseDimensionAmount(numericAmount.value, reqUnit);
    if (!reqBase) {
      return {
        product,
        rate,
        dimension: null,
        requiredAmount: Math.round(numericAmount.value * 1000) / 1000,
        requiredUnit: reqUnit,
        requiredBaseAmount: 0,
        stockEntry,
        warehouseAmount: stockEntry?.quantity || 0,
        warehouseUnit: stockEntry?.unit,
        warehouseBaseAmount: 0,
        freeBaseAmount: 0,
        freeAmount: 0,
        stockUnitMismatch: false,
        maxTakeFromStockInReqUnit: 0,
        defaultTakeFromStockInReqUnit: 0,
        priceEntry,
      };
    }

    let warehouseBaseAmount = 0;
    let freeBaseAmount = 0;
    let stockUnitMismatch = false;

    if (stockEntry && stockEntry.quantity > 0) {
      const stockBase = toBaseDimensionAmount(stockEntry.quantity, stockEntry.unit);
      if (stockBase) {
        if (stockBase.dimension === reqBase.dimension) {
          warehouseBaseAmount = stockBase.baseAmount;
          if (freeRec) {
            freeBaseAmount =
              reqBase.dimension === 'volume' ? freeRec.freeVolumeMl : freeRec.freeMassG;
          } else {
            freeBaseAmount = stockBase.baseAmount;
          }
        } else {
          stockUnitMismatch = true;
        }
      }
    }

    const warehouseDisplay = fromBaseDimensionAmount(
      warehouseBaseAmount,
      reqBase.dimension,
      reqUnit
    );
    const freeDisplay = fromBaseDimensionAmount(freeBaseAmount, reqBase.dimension, reqUnit);

    const reqDisplay = fromBaseDimensionAmount(reqBase.baseAmount, reqBase.dimension, reqUnit);
    const maxTakeBase = stockUnitMismatch
      ? 0
      : Math.min(reqBase.baseAmount, warehouseBaseAmount);
    const defaultTakeBase = stockUnitMismatch
      ? 0
      : Math.min(
          reqBase.baseAmount,
          useFreeStockOnly ? freeBaseAmount : warehouseBaseAmount
        );

    const maxTakeDisplay = fromBaseDimensionAmount(maxTakeBase, reqBase.dimension, reqUnit);
    const defaultTakeDisplay = fromBaseDimensionAmount(
      defaultTakeBase,
      reqBase.dimension,
      reqUnit
    );

    return {
      product,
      rate,
      dimension: reqBase.dimension,
      requiredAmount: reqDisplay.value,
      requiredUnit: reqUnit,
      requiredBaseAmount: reqBase.baseAmount,
      stockEntry,
      warehouseAmount: warehouseDisplay.value,
      warehouseUnit: stockEntry?.unit,
      warehouseBaseAmount,
      freeBaseAmount,
      freeAmount: freeDisplay.value,
      stockUnitMismatch,
      maxTakeFromStockInReqUnit: maxTakeDisplay.value,
      defaultTakeFromStockInReqUnit: defaultTakeDisplay.value,
      priceEntry,
    };
  });
}

export function buildProcurementLineItems(params: {
  evaluations: InterimProductDemandEvaluation[];
  takeFromStockByProduct: Record<string, number>;
}): {
  items: ProcurementRequestItem[];
  deductions: InterimStockDeduction[];
  hasItemsToPurchase: boolean;
  totalEstimatedCost: number;
  primaryCurrency?: PriceCurrency;
} {
  const { evaluations, takeFromStockByProduct } = params;

  const items: ProcurementRequestItem[] = [];
  const deductions: InterimStockDeduction[] = [];
  const costByCurrency: Record<PriceCurrency, number> = { UAH: 0, USD: 0, EUR: 0 };

  evaluations.forEach((ev) => {
    if (!ev.dimension || ev.requiredBaseAmount <= 0) {
      return;
    }

    const key = normalizeProductNameKey(ev.product.productName);
    const requestedTake = takeFromStockByProduct[key];
    const clampedTakeInReqUnit = Math.min(
      ev.maxTakeFromStockInReqUnit,
      Math.max(
        0,
        typeof requestedTake === 'number' && Number.isFinite(requestedTake)
          ? requestedTake
          : ev.defaultTakeFromStockInReqUnit
      )
    );

    const takeBaseObj = toBaseDimensionAmount(clampedTakeInReqUnit, ev.requiredUnit);
    const takeBase = takeBaseObj
      ? Math.min(ev.requiredBaseAmount, ev.warehouseBaseAmount, takeBaseObj.baseAmount)
      : 0;
    const toPurchaseBase = Math.max(0, ev.requiredBaseAmount - takeBase);

    const takeDisplay = fromBaseDimensionAmount(takeBase, ev.dimension, ev.requiredUnit);
    const toPurchaseDisplay = fromBaseDimensionAmount(
      toPurchaseBase,
      ev.dimension,
      ev.requiredUnit
    );

    if (takeBase > 0.0001 && ev.stockEntry) {
      const inStockUnit = fromBaseDimensionAmount(
        takeBase,
        ev.dimension,
        ev.stockEntry.unit
      );
      if (inStockUnit.value > 0) {
        deductions.push({
          productName: ev.stockEntry.productName,
          quantity: inStockUnit.value,
          unit: inStockUnit.unit,
        });
      }
    }

    let estimatedPacksExact: number | undefined;
    let estimatedPacksCeil: number | undefined;
    let estimatedCost: number | undefined;
    let currency: PriceCurrency | undefined;
    let packAmount: number | undefined;
    let packUnit: PricePackUnit | undefined;

    if (
      toPurchaseBase > 0.0001 &&
      ev.priceEntry &&
      ev.priceEntry.price > 0 &&
      ev.priceEntry.packAmount > 0
    ) {
      const packBase = toBaseDimensionAmount(ev.priceEntry.packAmount, ev.priceEntry.packUnit);
      if (packBase && packBase.dimension === ev.dimension && packBase.baseAmount > 0) {
        packAmount = ev.priceEntry.packAmount;
        packUnit = ev.priceEntry.packUnit;
        estimatedPacksExact =
          Math.round((toPurchaseBase / packBase.baseAmount) * 100) / 100;
        estimatedPacksCeil = Math.ceil(toPurchaseBase / packBase.baseAmount);
        estimatedCost =
          Math.round(
            (toPurchaseBase / packBase.baseAmount) * ev.priceEntry.price * 100
          ) / 100;
        currency = ev.priceEntry.currency;
        costByCurrency[currency] += estimatedCost;
      }
    }

    items.push({
      productName: ev.product.productName,
      productType: ev.product.type,
      activeIngredient: ev.product.activeIngredient || '',
      manufacturer: ev.product.manufacturer || getManufacturer(ev.product.productName) || undefined,
      rate: ev.rate,
      requiredAmount: ev.requiredAmount,
      requiredUnit: ev.requiredUnit,
      takenFromStockAmount: takeDisplay.value,
      takenFromStockUnit: takeDisplay.value > 0 ? takeDisplay.unit : undefined,
      toPurchaseAmount: toPurchaseDisplay.value,
      toPurchaseUnit: toPurchaseDisplay.unit,
      estimatedPacksExact,
      estimatedPacksCeil,
      packAmount,
      packUnit,
      estimatedCost,
      currency,
    });
  });

  const hasItemsToPurchase = items.some((it) => it.toPurchaseAmount > 0.0001);
  const usedCurrency = (['UAH', 'USD', 'EUR'] as PriceCurrency[]).find(
    (c) => costByCurrency[c] > 0
  );
  const totalEstimatedCost = usedCurrency
    ? Math.round(costByCurrency[usedCurrency] * 100) / 100
    : 0;

  return {
    items,
    deductions,
    hasItemsToPurchase,
    totalEstimatedCost,
    primaryCurrency: usedCurrency,
  };
}

export function computeWarehouseDeductionInputs(
  deductions: InterimStockDeduction[],
  productStock: ProductStockEntry[]
): Array<{ input: SaveProductStockInput; existingId: string }> {
  const updates: Array<{ input: SaveProductStockInput; existingId: string }> = [];
  const runningRemainingById = new Map<string, number>();

  deductions.forEach((ded) => {
    const entry = findProductStockEntry(ded.productName, productStock);
    if (!entry) return;

    const dedBase = toBaseDimensionAmount(ded.quantity, ded.unit);
    const entryBase = toBaseDimensionAmount(entry.quantity, entry.unit);
    if (!dedBase || !entryBase || dedBase.dimension !== entryBase.dimension) return;

    const currentBase = runningRemainingById.has(entry.id)
      ? runningRemainingById.get(entry.id)!
      : entryBase.baseAmount;
    const nextBase = Math.max(0, currentBase - dedBase.baseAmount);
    runningRemainingById.set(entry.id, nextBase);
  });

  runningRemainingById.forEach((nextBase, entryId) => {
    const entry = productStock.find((s) => s.id === entryId);
    if (!entry) return;
    const entryBase = toBaseDimensionAmount(entry.quantity, entry.unit);
    if (!entryBase) return;
    const nextDisplay = fromBaseDimensionAmount(nextBase, entryBase.dimension, entry.unit);
    updates.push({
      existingId: entry.id,
      input: {
        id: entry.id,
        productName: entry.productName,
        quantity: nextDisplay.value,
        unit: entry.unit,
        batchNote: entry.batchNote,
      },
    });
  });

  return updates;
}

export function computeWarehouseRestockInputs(
  request: ProcurementRequest,
  productStock: ProductStockEntry[]
): Array<{ input: SaveProductStockInput; existingId?: string }> {
  const updates: Array<{ input: SaveProductStockInput; existingId?: string }> = [];

  (request.items || []).forEach((item) => {
    if (item.toPurchaseAmount <= 0.0001) return;
    const addBase = toBaseDimensionAmount(item.toPurchaseAmount, item.toPurchaseUnit);
    if (!addBase) return;

    const existing = findProductStockEntry(item.productName, productStock);
    if (existing) {
      const existingBase = toBaseDimensionAmount(existing.quantity, existing.unit);
      if (existingBase && existingBase.dimension === addBase.dimension) {
        const totalBase = existingBase.baseAmount + addBase.baseAmount;
        const nextDisplay = fromBaseDimensionAmount(
          totalBase,
          existingBase.dimension,
          existing.unit
        );
        updates.push({
          existingId: existing.id,
          input: {
            id: existing.id,
            productName: existing.productName,
            quantity: nextDisplay.value,
            unit: existing.unit,
            batchNote: existing.batchNote,
          },
        });
        return;
      }
    }

    updates.push({
      input: {
        productName: item.productName,
        quantity: Math.round(item.toPurchaseAmount * 1000) / 1000,
        unit: item.toPurchaseUnit,
      },
    });
  });

  return updates;
}

export function computeWarehouseRestoreInputs(
  deductions: InterimStockDeduction[],
  productStock: ProductStockEntry[]
): Array<{ input: SaveProductStockInput; existingId?: string }> {
  const updates: Array<{ input: SaveProductStockInput; existingId?: string }> = [];
  const runningById = new Map<string, number>();

  (deductions || []).forEach((ded) => {
    if (!ded || ded.quantity <= 0.0001) return;
    const addBase = toBaseDimensionAmount(ded.quantity, ded.unit);
    if (!addBase) return;

    const existing = findProductStockEntry(ded.productName, productStock);
    if (existing) {
      const existingBase = toBaseDimensionAmount(existing.quantity, existing.unit);
      if (existingBase && existingBase.dimension === addBase.dimension) {
        const currentBase = runningById.has(existing.id)
          ? runningById.get(existing.id)!
          : existingBase.baseAmount;
        runningById.set(existing.id, currentBase + addBase.baseAmount);
        return;
      }
    }

    updates.push({
      input: {
        productName: ded.productName,
        quantity: Math.round(ded.quantity * 1000) / 1000,
        unit: ded.unit,
      },
    });
  });

  runningById.forEach((nextBase, entryId) => {
    const entry = productStock.find((s) => s.id === entryId);
    if (!entry) return;
    const entryBase = toBaseDimensionAmount(entry.quantity, entry.unit);
    if (!entryBase) return;
    const nextDisplay = fromBaseDimensionAmount(nextBase, entryBase.dimension, entry.unit);
    updates.push({
      existingId: entry.id,
      input: {
        id: entry.id,
        productName: entry.productName,
        quantity: nextDisplay.value,
        unit: entry.unit,
        batchNote: entry.batchNote,
      },
    });
  });

  return updates;
}

