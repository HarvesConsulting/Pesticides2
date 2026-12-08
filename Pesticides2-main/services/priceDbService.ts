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
import {
  PriceCurrency,
  PricePackUnit,
  PriceSourceType,
  ProductPriceEntry,
} from '../types';

const PRODUCT_PRICES_COLLECTION = 'product_prices';

const ALLOWED_CURRENCIES = new Set<PriceCurrency>(['UAH', 'USD', 'EUR']);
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

function sanitizeHttpsUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed.startsWith('https://')) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString().slice(0, 500);
  } catch {
    return undefined;
  }
}

export interface SaveProductPriceInput {
  id?: string;
  farmId?: string;
  productName: string;
  price: number;
  currency?: PriceCurrency;
  packAmount: number;
  packUnit: PricePackUnit;
  sourceType: PriceSourceType;
  sourceName?: string;
  sourceUrl?: string;
  matchedTitle?: string;
}

function sanitizeInput(input: SaveProductPriceInput) {
  const productName = input.productName.trim().slice(0, 160);
  if (!productName) {
    throw new Error('Назва препарату обов’язкова.');
  }

  const price = Math.round(Number(input.price) * 100) / 100;
  if (!Number.isFinite(price) || price <= 0 || price > 10000000) {
    throw new Error('Ціна має бути додатним числом (до 10 000 000).');
  }

  const packAmount = Math.round(Number(input.packAmount) * 1000) / 1000;
  if (!Number.isFinite(packAmount) || packAmount <= 0 || packAmount > 10000) {
    throw new Error('Об’єм/вага фасування має бути додатним числом.');
  }

  const currency: PriceCurrency =
    input.currency && ALLOWED_CURRENCIES.has(input.currency) ? input.currency : 'UAH';
  const packUnit: PricePackUnit = ALLOWED_PACK_UNITS.has(input.packUnit)
    ? input.packUnit
    : 'л';
  const sourceType: PriceSourceType = input.sourceType === 'parsed' ? 'parsed' : 'manual';
  const sourceName = input.sourceName ? input.sourceName.trim().slice(0, 120) : undefined;
  const sourceUrl = sanitizeHttpsUrl(input.sourceUrl);
  const matchedTitle = input.matchedTitle ? input.matchedTitle.trim().slice(0, 240) : undefined;
  const trimmedFarmId = input.farmId ? input.farmId.trim() : '';
  const farmId =
    trimmedFarmId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedFarmId) ? trimmedFarmId : undefined;

  return {
    farmId,
    productName,
    price,
    currency,
    packAmount,
    packUnit,
    sourceType,
    sourceName,
    sourceUrl,
    matchedTitle,
  };
}

const PRODUCT_PRICES_LIMIT = 500;

function mapPricesSnapshot(snapshot: QuerySnapshot<DocumentData>): ProductPriceEntry[] {
  const entries: ProductPriceEntry[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const rawCurrency = String(data.currency || 'UAH') as PriceCurrency;
    const rawUnit = String(data.packUnit || 'л') as PricePackUnit;

    return {
      id: docSnap.id,
      farmId: typeof data.farmId === 'string' && data.farmId ? data.farmId : undefined,
      productName: String(data.productName || ''),
      price: Number(data.price) || 0,
      currency: ALLOWED_CURRENCIES.has(rawCurrency) ? rawCurrency : 'UAH',
      packAmount: Number(data.packAmount) || 1,
      packUnit: ALLOWED_PACK_UNITS.has(rawUnit) ? rawUnit : 'л',
      sourceType: data.sourceType === 'parsed' ? 'parsed' : 'manual',
      sourceName: typeof data.sourceName === 'string' && data.sourceName ? data.sourceName : undefined,
      sourceUrl: typeof data.sourceUrl === 'string' && data.sourceUrl ? data.sourceUrl : undefined,
      matchedTitle:
        typeof data.matchedTitle === 'string' && data.matchedTitle ? data.matchedTitle : undefined,
      updatedAtMs: getTimestampMillis(data.updatedAt) || getTimestampMillis(data.createdAt),
    };
  });

  entries.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  return entries;
}

export async function fetchProductPrices(uid: string): Promise<ProductPriceEntry[]> {
  const pricesQuery = query(
    collection(db, PRODUCT_PRICES_COLLECTION),
    where('ownerId', '==', uid),
    limit(PRODUCT_PRICES_LIMIT)
  );
  try {
    const snapshot = await getDocs(pricesQuery);
    return mapPricesSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PRODUCT_PRICES_COLLECTION);
  }
}

export function subscribeProductPrices(
  uid: string,
  onData: (prices: ProductPriceEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const pricesQuery = query(
    collection(db, PRODUCT_PRICES_COLLECTION),
    where('ownerId', '==', uid),
    limit(PRODUCT_PRICES_LIMIT)
  );

  return onSnapshot(
    pricesQuery,
    (snapshot) => {
      onData(mapPricesSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PRODUCT_PRICES_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export async function saveProductPrice(
  uid: string,
  input: SaveProductPriceInput,
  existingPriceId?: string
): Promise<ProductPriceEntry> {
  const clean = sanitizeInput(input);
  const targetId = existingPriceId || input.id;

  if (targetId && /^[a-zA-Z0-9_-]{3,128}$/.test(targetId) && !targetId.startsWith('local_')) {
    const docPath = `${PRODUCT_PRICES_COLLECTION}/${targetId}`;
    const updatePayload: Record<string, unknown> = {
      productName: clean.productName,
      price: clean.price,
      currency: clean.currency,
      packAmount: clean.packAmount,
      packUnit: clean.packUnit,
      sourceType: clean.sourceType,
      farmId: clean.farmId ? clean.farmId : deleteField(),
      sourceName: clean.sourceName ? clean.sourceName : deleteField(),
      sourceUrl: clean.sourceUrl ? clean.sourceUrl : deleteField(),
      matchedTitle: clean.matchedTitle ? clean.matchedTitle : deleteField(),
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(doc(db, PRODUCT_PRICES_COLLECTION, targetId), updatePayload);
      return {
        id: targetId,
        ...clean,
        updatedAtMs: Date.now(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const priceId = `pp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${PRODUCT_PRICES_COLLECTION}/${priceId}`;

  const createPayload: Record<string, unknown> = {
    ownerId: uid,
    productName: clean.productName,
    price: clean.price,
    currency: clean.currency,
    packAmount: clean.packAmount,
    packUnit: clean.packUnit,
    sourceType: clean.sourceType,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.farmId) createPayload.farmId = clean.farmId;
  if (clean.sourceName) createPayload.sourceName = clean.sourceName;
  if (clean.sourceUrl) createPayload.sourceUrl = clean.sourceUrl;
  if (clean.matchedTitle) createPayload.matchedTitle = clean.matchedTitle;

  try {
    await setDoc(doc(db, PRODUCT_PRICES_COLLECTION, priceId), createPayload);
    return {
      id: priceId,
      ...clean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function saveProductPricesBatch(
  uid: string,
  items: SaveProductPriceInput[],
  existingEntries: ProductPriceEntry[]
): Promise<number> {
  if (items.length === 0) return 0;

  const existingByNorm = new Map<string, ProductPriceEntry>();
  existingEntries.forEach((entry) => {
    existingByNorm.set(entry.productName.trim().toLowerCase(), entry);
  });

  // Deduplicate input batch by normalized productName (latest wins)
  const deduped = new Map<string, SaveProductPriceInput>();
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
      handleFirestoreError(error, OperationType.WRITE, PRODUCT_PRICES_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  for (const [normKey, rawItem] of deduped.entries()) {
    const clean = sanitizeInput(rawItem);
    const existing = existingByNorm.get(normKey);

    if (opsInBatch >= 400) {
      await commitAndReset();
    }

    if (existing && !existing.id.startsWith('local_') && /^[a-zA-Z0-9_-]{3,128}$/.test(existing.id)) {
      batch.update(doc(db, PRODUCT_PRICES_COLLECTION, existing.id), {
        productName: clean.productName,
        price: clean.price,
        currency: clean.currency,
        packAmount: clean.packAmount,
        packUnit: clean.packUnit,
        sourceType: clean.sourceType,
        farmId: clean.farmId ? clean.farmId : deleteField(),
        sourceName: clean.sourceName ? clean.sourceName : deleteField(),
        sourceUrl: clean.sourceUrl ? clean.sourceUrl : deleteField(),
        matchedTitle: clean.matchedTitle ? clean.matchedTitle : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const priceId = `pp_${Date.now()}_${written}_${Math.random().toString(36).slice(2, 7)}`;
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        productName: clean.productName,
        price: clean.price,
        currency: clean.currency,
        packAmount: clean.packAmount,
        packUnit: clean.packUnit,
        sourceType: clean.sourceType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (clean.farmId) createPayload.farmId = clean.farmId;
      if (clean.sourceName) createPayload.sourceName = clean.sourceName;
      if (clean.sourceUrl) createPayload.sourceUrl = clean.sourceUrl;
      if (clean.matchedTitle) createPayload.matchedTitle = clean.matchedTitle;
      batch.set(doc(db, PRODUCT_PRICES_COLLECTION, priceId), createPayload);
    }

    opsInBatch += 1;
    written += 1;
  }

  await commitAndReset();
  return written;
}

export async function deleteProductPrice(priceId: string): Promise<void> {
  if (priceId.startsWith('local_')) return;
  const docPath = `${PRODUCT_PRICES_COLLECTION}/${priceId}`;
  try {
    await deleteDoc(doc(db, PRODUCT_PRICES_COLLECTION, priceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
