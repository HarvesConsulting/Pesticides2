import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PricePackUnit, ProductStockEntry } from '../types';

const PRODUCT_STOCK_COLLECTION = 'product_stock';

const ALLOWED_PACK_UNITS = new Set<PricePackUnit>(['л', 'кг', 'г', 'мл']);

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

export interface SaveProductStockInput {
  id?: string;
  farmId?: string;
  productName: string;
  quantity: number;
  unit: PricePackUnit;
  batchNote?: string;
}

export function sanitizeProductStockInput(input: SaveProductStockInput) {
  const productName = input.productName.trim().slice(0, 160);
  if (!productName) {
    throw new Error('Назва препарату обов’язкова.');
  }

  const quantity = Math.round(Number(input.quantity) * 1000) / 1000;
  if (!Number.isFinite(quantity) || quantity < 0 || quantity > 1000000) {
    throw new Error('Кількість залишку має бути від 0 до 1 000 000.');
  }

  const unit: PricePackUnit = ALLOWED_PACK_UNITS.has(input.unit) ? input.unit : 'л';
  const batchNote = input.batchNote ? input.batchNote.trim().slice(0, 240) : undefined;
  const trimmedFarmId = input.farmId ? input.farmId.trim() : '';
  const farmId =
    trimmedFarmId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedFarmId) ? trimmedFarmId : undefined;

  return {
    farmId,
    productName,
    quantity,
    unit,
    batchNote,
  };
}

const PRODUCT_STOCK_LIMIT = 500;

function mapStockSnapshot(snapshot: QuerySnapshot<DocumentData>): ProductStockEntry[] {
  const entries: ProductStockEntry[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const rawUnit = String(data.unit || 'л') as PricePackUnit;

    return {
      id: docSnap.id,
      farmId: typeof data.farmId === 'string' && data.farmId ? data.farmId : undefined,
      productName: String(data.productName || ''),
      quantity: Math.max(0, Number(data.quantity) || 0),
      unit: ALLOWED_PACK_UNITS.has(rawUnit) ? rawUnit : 'л',
      batchNote:
        typeof data.batchNote === 'string' && data.batchNote ? data.batchNote : undefined,
      updatedAtMs: getTimestampMillis(data.updatedAt) || getTimestampMillis(data.createdAt),
    };
  });

  entries.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  return entries;
}

export async function fetchProductStock(uid: string): Promise<ProductStockEntry[]> {
  const stockQuery = query(
    collection(db, PRODUCT_STOCK_COLLECTION),
    where('ownerId', '==', uid),
    limit(PRODUCT_STOCK_LIMIT)
  );
  try {
    const snapshot = await getDocs(stockQuery);
    return mapStockSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PRODUCT_STOCK_COLLECTION);
  }
}

export function subscribeProductStock(
  uid: string,
  onData: (entries: ProductStockEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const stockQuery = query(
    collection(db, PRODUCT_STOCK_COLLECTION),
    where('ownerId', '==', uid),
    limit(PRODUCT_STOCK_LIMIT)
  );

  return onSnapshot(
    stockQuery,
    (snapshot) => {
      onData(mapStockSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PRODUCT_STOCK_COLLECTION);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

export async function saveProductStock(
  uid: string,
  input: SaveProductStockInput,
  existingStockId?: string
): Promise<ProductStockEntry> {
  const clean = sanitizeProductStockInput(input);
  const targetId = existingStockId || input.id;

  if (targetId && /^[a-zA-Z0-9_-]{3,128}$/.test(targetId) && !targetId.startsWith('local_')) {
    const docPath = `${PRODUCT_STOCK_COLLECTION}/${targetId}`;
    const updatePayload: Record<string, unknown> = {
      productName: clean.productName,
      quantity: clean.quantity,
      unit: clean.unit,
      farmId: clean.farmId ? clean.farmId : deleteField(),
      batchNote: clean.batchNote ? clean.batchNote : deleteField(),
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, PRODUCT_STOCK_COLLECTION, targetId), updatePayload);
      return {
        id: targetId,
        ...clean,
        updatedAtMs: Date.now(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const stockId = `ps_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${PRODUCT_STOCK_COLLECTION}/${stockId}`;

  const createPayload: Record<string, unknown> = {
    ownerId: uid,
    productName: clean.productName,
    quantity: clean.quantity,
    unit: clean.unit,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.farmId) {
    createPayload.farmId = clean.farmId;
  }
  if (clean.batchNote) {
    createPayload.batchNote = clean.batchNote;
  }

  try {
    await setDoc(doc(db, PRODUCT_STOCK_COLLECTION, stockId), createPayload);
    return {
      id: stockId,
      ...clean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function saveProductStockBatch(
  uid: string,
  items: SaveProductStockInput[],
  existingEntries: ProductStockEntry[]
): Promise<number> {
  if (items.length === 0) return 0;

  const existingByNorm = new Map<string, ProductStockEntry>();
  existingEntries.forEach((entry) => {
    existingByNorm.set(entry.productName.trim().toLowerCase(), entry);
  });

  const deduped = new Map<string, SaveProductStockInput>();
  items.forEach((item) => {
    const key = item.productName.trim().toLowerCase();
    if (key) deduped.set(key, item);
  });

  let batch = writeBatch(db);
  let opsInBatch = 0;
  let written = 0;

  const commitAndReset = async () => {
    if (opsInBatch === 0) return;
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, PRODUCT_STOCK_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  for (const [normKey, rawItem] of deduped.entries()) {
    const clean = sanitizeProductStockInput(rawItem);
    const existing = existingByNorm.get(normKey);

    if (opsInBatch >= 400) {
      await commitAndReset();
    }

    if (existing && !existing.id.startsWith('local_') && /^[a-zA-Z0-9_-]{3,128}$/.test(existing.id)) {
      batch.update(doc(db, PRODUCT_STOCK_COLLECTION, existing.id), {
        productName: clean.productName,
        quantity: clean.quantity,
        unit: clean.unit,
        farmId: clean.farmId ? clean.farmId : deleteField(),
        batchNote: clean.batchNote ? clean.batchNote : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const stockId = `ps_${Date.now()}_${written}_${Math.random().toString(36).slice(2, 7)}`;
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        productName: clean.productName,
        quantity: clean.quantity,
        unit: clean.unit,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clean.farmId) createPayload.farmId = clean.farmId;
      if (clean.batchNote) createPayload.batchNote = clean.batchNote;
      batch.set(doc(db, PRODUCT_STOCK_COLLECTION, stockId), createPayload);
    }

    opsInBatch += 1;
    written += 1;
  }

  await commitAndReset();
  return written;
}

export async function deleteProductStock(stockId: string): Promise<void> {
  if (stockId.startsWith('local_')) return;
  const docPath = `${PRODUCT_STOCK_COLLECTION}/${stockId}`;
  try {
    await deleteDoc(doc(db, PRODUCT_STOCK_COLLECTION, stockId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
