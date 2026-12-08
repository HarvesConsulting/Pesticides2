import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  CropType,
  PlotType,
  PriceCurrency,
  PricePackUnit,
  ProcurementRequest,
  ProcurementRequestItem,
  ProcurementRequestStatus,
} from '../types';

const COLLECTION_NAME = 'procurement_requests';

const ALLOWED_UNITS = new Set<PricePackUnit>(['л', 'кг', 'г', 'мл']);
const ALLOWED_CURRENCIES = new Set<PriceCurrency>(['UAH', 'USD', 'EUR']);
const ALLOWED_STATUSES = new Set<ProcurementRequestStatus>([
  'pending',
  'ordered',
  'received',
  'cancelled',
]);

function getTimestampMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function roundQty(val: number): number {
  return Math.round(val * 1000) / 1000;
}

function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

function sanitizeItems(items: ProcurementRequestItem[]): ProcurementRequestItem[] {
  return (items || [])
    .filter((item) => item && typeof item.productName === 'string' && item.productName.trim())
    .slice(0, 20)
    .map((item) => {
      const clean: ProcurementRequestItem = {
        productName: item.productName.trim().slice(0, 160),
        productType:
          item.productType === 'fungicide' ||
          item.productType === 'insecticide' ||
          item.productType === 'herbicide'
            ? item.productType
            : 'fungicide',
        activeIngredient: String(item.activeIngredient || '').trim().slice(0, 240),
        rate: String(item.rate || '').trim().slice(0, 120),
        requiredAmount: Math.max(0, roundQty(Number(item.requiredAmount) || 0)),
        requiredUnit: ALLOWED_UNITS.has(item.requiredUnit) ? item.requiredUnit : 'л',
        takenFromStockAmount: Math.max(0, roundQty(Number(item.takenFromStockAmount) || 0)),
        toPurchaseAmount: Math.max(0, roundQty(Number(item.toPurchaseAmount) || 0)),
        toPurchaseUnit: ALLOWED_UNITS.has(item.toPurchaseUnit) ? item.toPurchaseUnit : 'л',
      };

      if (item.manufacturer && item.manufacturer.trim()) {
        clean.manufacturer = item.manufacturer.trim().slice(0, 120);
      }
      if (item.takenFromStockUnit && ALLOWED_UNITS.has(item.takenFromStockUnit)) {
        clean.takenFromStockUnit = item.takenFromStockUnit;
      }
      if (typeof item.estimatedPacksExact === 'number' && Number.isFinite(item.estimatedPacksExact)) {
        clean.estimatedPacksExact = Math.max(0, roundMoney(item.estimatedPacksExact));
      }
      if (typeof item.estimatedPacksCeil === 'number' && Number.isFinite(item.estimatedPacksCeil)) {
        clean.estimatedPacksCeil = Math.max(0, Math.round(item.estimatedPacksCeil));
      }
      if (typeof item.packAmount === 'number' && Number.isFinite(item.packAmount) && item.packAmount > 0) {
        clean.packAmount = roundQty(item.packAmount);
      }
      if (item.packUnit && ALLOWED_UNITS.has(item.packUnit)) {
        clean.packUnit = item.packUnit;
      }
      if (typeof item.estimatedCost === 'number' && Number.isFinite(item.estimatedCost)) {
        clean.estimatedCost = Math.max(0, roundMoney(item.estimatedCost));
      }
      if (item.currency && ALLOWED_CURRENCIES.has(item.currency)) {
        clean.currency = item.currency;
      }

      return clean;
    });
}

export type CreateProcurementRequestInput = Omit<
  ProcurementRequest,
  'id' | 'status' | 'createdAtMs' | 'updatedAtMs' | 'stockRestockedAtMs'
>;

export function sanitizeProcurementRequestPayload(
  uid: string,
  input: CreateProcurementRequestInput
) {
  const fieldName = String(input.fieldName || '').trim().slice(0, 120);
  if (!fieldName) {
    throw new Error('Field name is required.');
  }
  const cropType = String(input.cropType || '').trim().slice(0, 80);
  if (!cropType) {
    throw new Error('Crop type is required.');
  }
  const plotType: PlotType = input.plotType === 'home' ? 'home' : 'field';
  const area = roundQty(Number(input.area));
  if (!Number.isFinite(area) || area <= 0 || area > 1000000) {
    throw new Error('Area must be greater than 0 and at most 1,000,000.');
  }
  const areaUnit: 'соток' | 'га' = input.areaUnit === 'соток' ? 'соток' : 'га';
  const scheduledDate = String(input.scheduledDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)) {
    throw new Error('Valid scheduled date (YYYY-MM-DD) is required.');
  }

  const items = sanitizeItems(input.items);
  if (items.length === 0) {
    throw new Error('Procurement request must include at least one item.');
  }

  const payload: Record<string, unknown> = {
    ownerId: uid,
    fieldName,
    cropType,
    plotType,
    area,
    areaUnit,
    scheduledDate,
    status: 'pending' as ProcurementRequestStatus,
    items,
  };

  if (
    input.operationalPlanId &&
    /^[a-zA-Z0-9_\-]{1,128}$/.test(input.operationalPlanId) &&
    !input.operationalPlanId.startsWith('local_')
  ) {
    payload.operationalPlanId = input.operationalPlanId;
  }

  if (input.treatmentOperationalId && input.treatmentOperationalId.trim()) {
    payload.treatmentOperationalId = input.treatmentOperationalId.trim().slice(0, 120);
  }

  if (input.note && input.note.trim()) {
    payload.note = input.note.trim().slice(0, 400);
  }

  if (
    typeof input.totalEstimatedCost === 'number' &&
    Number.isFinite(input.totalEstimatedCost) &&
    input.totalEstimatedCost >= 0
  ) {
    payload.totalEstimatedCost = Math.min(100000000, roundMoney(input.totalEstimatedCost));
  }

  if (input.primaryCurrency && ALLOWED_CURRENCIES.has(input.primaryCurrency)) {
    payload.primaryCurrency = input.primaryCurrency;
  }

  const trimmedFarmId = (input.farmId || '').trim();
  if (trimmedFarmId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedFarmId)) {
    payload.farmId = trimmedFarmId;
  }

  return payload;
}

export function subscribeProcurementRequests(
  uid: string,
  onData: (requests: ProcurementRequest[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const reqQuery = query(
    collection(db, COLLECTION_NAME),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    reqQuery,
    (snapshot) => {
      const items: ProcurementRequest[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const rawStatus = String(data.status || 'pending') as ProcurementRequestStatus;
        return {
          id: docSnap.id,
          farmId: typeof data.farmId === 'string' && data.farmId ? data.farmId : undefined,
          fieldName: String(data.fieldName || ''),
          cropType: data.cropType as CropType,
          plotType: data.plotType === 'home' ? 'home' : 'field',
          area: Number(data.area) || 0,
          areaUnit: data.areaUnit === 'соток' ? 'соток' : 'га',
          scheduledDate: String(data.scheduledDate || ''),
          operationalPlanId:
            typeof data.operationalPlanId === 'string' ? data.operationalPlanId : undefined,
          treatmentOperationalId:
            typeof data.treatmentOperationalId === 'string'
              ? data.treatmentOperationalId
              : undefined,
          status: ALLOWED_STATUSES.has(rawStatus) ? rawStatus : 'pending',
          note: typeof data.note === 'string' ? data.note : undefined,
          items: Array.isArray(data.items) ? (data.items as ProcurementRequestItem[]) : [],
          totalEstimatedCost:
            typeof data.totalEstimatedCost === 'number' ? data.totalEstimatedCost : undefined,
          primaryCurrency: ALLOWED_CURRENCIES.has(data.primaryCurrency as PriceCurrency)
            ? (data.primaryCurrency as PriceCurrency)
            : undefined,
          stockRestockedAtMs:
            typeof data.stockRestockedAtMs === 'number' ? data.stockRestockedAtMs : undefined,
          createdAtMs: getTimestampMillis(data.createdAt),
          updatedAtMs: getTimestampMillis(data.updatedAt),
        };
      });

      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

export async function createProcurementRequest(
  uid: string,
  input: CreateProcurementRequestInput
): Promise<ProcurementRequest> {
  const requestId = `pr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${requestId}`;
  const sanitized = sanitizeProcurementRequestPayload(uid, input);

  try {
    await setDoc(doc(db, COLLECTION_NAME, requestId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: requestId,
      farmId: sanitized.farmId as string | undefined,
      fieldName: sanitized.fieldName as string,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      area: sanitized.area as number,
      areaUnit: sanitized.areaUnit as 'соток' | 'га',
      scheduledDate: sanitized.scheduledDate as string,
      operationalPlanId: sanitized.operationalPlanId as string | undefined,
      treatmentOperationalId: sanitized.treatmentOperationalId as string | undefined,
      status: 'pending',
      note: sanitized.note as string | undefined,
      items: sanitized.items as ProcurementRequestItem[],
      totalEstimatedCost: sanitized.totalEstimatedCost as number | undefined,
      primaryCurrency: sanitized.primaryCurrency as PriceCurrency | undefined,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateProcurementRequestStatus(
  requestId: string,
  status: ProcurementRequestStatus,
  stockRestockedAtMs?: number
): Promise<void> {
  if (requestId.startsWith('local_')) return;
  const docPath = `${COLLECTION_NAME}/${requestId}`;
  const updatePayload: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };

  if (status === 'received' && typeof stockRestockedAtMs === 'number') {
    updatePayload.stockRestockedAtMs = stockRestockedAtMs;
  }

  try {
    await updateDoc(doc(db, COLLECTION_NAME, requestId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteProcurementRequest(requestId: string): Promise<void> {
  if (requestId.startsWith('local_')) return;
  const docPath = `${COLLECTION_NAME}/${requestId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
