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
  CropType,
  CustomProductEntry,
  CustomProductType,
  FungicideRotDetails,
  ProductControlsMap,
  RotDiseaseKey,
  SoilApplicationProfile,
  SystemicType,
} from '../types';
import { ROT_DISEASE_KEYS } from '../data/fungicideRotDetails';
import { sanitizeSoilApplicationProfile } from '../data/soilApplicationDetails';

const CUSTOM_PRODUCTS_COLLECTION = 'custom_products';

const ALLOWED_TYPES = new Set<CustomProductType>(['fungicide', 'insecticide', 'herbicide']);
const ALLOWED_SYSTEMIC = new Set<SystemicType>([
  'системний',
  'контактний',
  'системно-контактний',
  'шлунковий',
  'гормональний',
  'грунтовий',
]);
const ALLOWED_CROP_VALUES = new Set<string>(Object.values(CropType));
const ALLOWED_CONTROL_KEYS = new Set<keyof ProductControlsMap>([
  'bacteriosis',
  'phytophthora',
  'rots',
  'rootRots',
  'aphids',
  'thrips',
  'whiteflies',
  'mites',
  'lepidoptera',
  'coleoptera',
]);
const ALLOWED_ROT_DETAIL_KEYS = new Set<RotDiseaseKey>(ROT_DISEASE_KEYS);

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

export interface SaveCustomProductInput {
  id?: string;
  productName: string;
  productType: CustomProductType;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  resistanceCode?: string;
  category?: 1 | 2 | 3;
  applicationType?: 'soil' | 'foliar';
  systemicType?: SystemicType;
  preCare?: boolean;
  rateHome?: string;
  rateField?: string;
  controls?: ProductControlsMap;
  rotDetails?: FungicideRotDetails;
  soilApplication?: SoilApplicationProfile;
  applicationTime?: 'до' | 'після' | 'до/після';
  description?: string;
  applicationInfo?: string;
  crops: CropType[];
  sourceType: 'manual' | 'parsed';
  sourceName?: string;
  sourceUrl?: string;
}

function sanitizeControls(raw?: ProductControlsMap): ProductControlsMap | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: ProductControlsMap = {};
  (Object.keys(raw) as Array<keyof ProductControlsMap>).forEach((k) => {
    if (ALLOWED_CONTROL_KEYS.has(k) && typeof raw[k] === 'boolean') {
      out[k] = Boolean(raw[k]);
    }
  });
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeRotDetails(raw?: FungicideRotDetails): FungicideRotDetails | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: FungicideRotDetails = {};
  (Object.keys(raw) as RotDiseaseKey[]).forEach((k) => {
    if (ALLOWED_ROT_DETAIL_KEYS.has(k) && typeof raw[k] === 'boolean') {
      out[k] = Boolean(raw[k]);
    }
  });
  return out;
}

export function sanitizeCustomProductInput(input: SaveCustomProductInput) {
  const productName = input.productName.trim().slice(0, 160);
  if (!productName) {
    throw new Error('Назва препарату обов’язкова.');
  }

  const productType: CustomProductType = ALLOWED_TYPES.has(input.productType)
    ? input.productType
    : 'fungicide';

  const activeIngredient = (input.activeIngredient || '').trim().slice(0, 240);
  if (!activeIngredient) {
    throw new Error(`Вкажіть діючу речовину для препарату "${productName}".`);
  }

  const crops = Array.from(
    new Set(
      (Array.isArray(input.crops) ? input.crops : []).filter((c): c is CropType =>
        ALLOWED_CROP_VALUES.has(c)
      )
    )
  ).slice(0, 20);

  if (crops.length === 0) {
    throw new Error(`Оберіть хоча б одну культуру для препарату "${productName}".`);
  }

  const manufacturer = input.manufacturer?.trim().slice(0, 120) || undefined;
  const formulation = input.formulation?.trim().slice(0, 40) || undefined;
  const activeIngredientEN = input.activeIngredientEN?.trim().slice(0, 240) || undefined;
  const resistanceCode = input.resistanceCode?.trim().slice(0, 40) || undefined;
  const category: 1 | 2 | 3 | undefined =
    productType === 'fungicide'
      ? input.category === 1 || input.category === 2 || input.category === 3
        ? input.category
        : 2
      : undefined;
  const applicationType: 'soil' | 'foliar' | undefined =
    productType === 'herbicide'
      ? undefined
      : input.applicationType === 'soil'
        ? 'soil'
        : 'foliar';
  const systemicType: SystemicType | undefined =
    productType === 'insecticide' && input.systemicType && ALLOWED_SYSTEMIC.has(input.systemicType)
      ? input.systemicType
      : productType === 'insecticide'
        ? 'системно-контактний'
        : undefined;
  const preCare = productType === 'insecticide' ? Boolean(input.preCare) : undefined;
  const rateHome = input.rateHome?.trim().slice(0, 120) || undefined;
  const rateField = input.rateField?.trim().slice(0, 120) || undefined;
  const controls = sanitizeControls(input.controls);
  const rotDetails =
    productType === 'fungicide' ? sanitizeRotDetails(input.rotDetails) : undefined;
  const soilApplication = sanitizeSoilApplicationProfile(input.soilApplication);
  const applicationTime =
    productType === 'herbicide' &&
    (input.applicationTime === 'до' || input.applicationTime === 'після' || input.applicationTime === 'до/після')
      ? input.applicationTime
      : productType === 'herbicide'
        ? 'після'
        : undefined;
  const description = input.description?.trim().slice(0, 500) || undefined;
  const applicationInfo = input.applicationInfo?.trim().slice(0, 240) || undefined;
  const sourceType: 'manual' | 'parsed' = input.sourceType === 'parsed' ? 'parsed' : 'manual';
  const sourceName = input.sourceName?.trim().slice(0, 120) || undefined;
  const sourceUrl = sanitizeHttpsUrl(input.sourceUrl);

  return {
    productName,
    productType,
    manufacturer,
    formulation,
    activeIngredient,
    activeIngredientEN,
    resistanceCode,
    category,
    applicationType,
    systemicType,
    preCare,
    rateHome,
    rateField,
    controls,
    rotDetails,
    soilApplication,
    applicationTime,
    description,
    applicationInfo,
    crops,
    sourceType,
    sourceName,
    sourceUrl,
  };
}

function buildCreatePayload(uid: string, clean: ReturnType<typeof sanitizeCustomProductInput>) {
  const payload: Record<string, unknown> = {
    ownerId: uid,
    productName: clean.productName,
    productType: clean.productType,
    activeIngredient: clean.activeIngredient,
    crops: clean.crops,
    sourceType: clean.sourceType,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.manufacturer) payload.manufacturer = clean.manufacturer;
  if (clean.formulation) payload.formulation = clean.formulation;
  if (clean.activeIngredientEN) payload.activeIngredientEN = clean.activeIngredientEN;
  if (clean.resistanceCode) payload.resistanceCode = clean.resistanceCode;
  if (clean.category !== undefined) payload.category = clean.category;
  if (clean.applicationType) payload.applicationType = clean.applicationType;
  if (clean.systemicType) payload.systemicType = clean.systemicType;
  if (clean.preCare !== undefined) payload.preCare = clean.preCare;
  if (clean.rateHome) payload.rateHome = clean.rateHome;
  if (clean.rateField) payload.rateField = clean.rateField;
  if (clean.controls) payload.controls = clean.controls;
  if (clean.rotDetails !== undefined) payload.rotDetails = clean.rotDetails;
  if (clean.soilApplication) payload.soilApplication = clean.soilApplication;
  if (clean.applicationTime) payload.applicationTime = clean.applicationTime;
  if (clean.description) payload.description = clean.description;
  if (clean.applicationInfo) payload.applicationInfo = clean.applicationInfo;
  if (clean.sourceName) payload.sourceName = clean.sourceName;
  if (clean.sourceUrl) payload.sourceUrl = clean.sourceUrl;

  return payload;
}

function buildUpdatePayload(clean: ReturnType<typeof sanitizeCustomProductInput>) {
  return {
    productName: clean.productName,
    productType: clean.productType,
    manufacturer: clean.manufacturer || deleteField(),
    formulation: clean.formulation || deleteField(),
    activeIngredient: clean.activeIngredient,
    activeIngredientEN: clean.activeIngredientEN || deleteField(),
    resistanceCode: clean.resistanceCode || deleteField(),
    category: clean.category !== undefined ? clean.category : deleteField(),
    applicationType: clean.applicationType || deleteField(),
    systemicType: clean.systemicType || deleteField(),
    preCare: clean.preCare !== undefined ? clean.preCare : deleteField(),
    rateHome: clean.rateHome || deleteField(),
    rateField: clean.rateField || deleteField(),
    controls: clean.controls || deleteField(),
    rotDetails: clean.rotDetails !== undefined ? clean.rotDetails : deleteField(),
    soilApplication: clean.soilApplication || deleteField(),
    applicationTime: clean.applicationTime || deleteField(),
    description: clean.description || deleteField(),
    applicationInfo: clean.applicationInfo || deleteField(),
    crops: clean.crops,
    sourceType: clean.sourceType,
    sourceName: clean.sourceName || deleteField(),
    sourceUrl: clean.sourceUrl || deleteField(),
    updatedAt: serverTimestamp(),
  };
}

const CUSTOM_PRODUCTS_LIMIT = 500;

function mapCustomProductsSnapshot(
  snapshot: QuerySnapshot<DocumentData>
): CustomProductEntry[] {
  const entries: CustomProductEntry[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const rawType = String(data.productType || 'fungicide') as CustomProductType;
    const crops = Array.isArray(data.crops)
      ? data.crops.filter((c): c is CropType => typeof c === 'string' && ALLOWED_CROP_VALUES.has(c))
      : [];

    return {
      id: docSnap.id,
      productName: String(data.productName || ''),
      productType: ALLOWED_TYPES.has(rawType) ? rawType : 'fungicide',
      manufacturer: typeof data.manufacturer === 'string' && data.manufacturer ? data.manufacturer : undefined,
      formulation: typeof data.formulation === 'string' && data.formulation ? data.formulation : undefined,
      activeIngredient: String(data.activeIngredient || ''),
      activeIngredientEN:
        typeof data.activeIngredientEN === 'string' && data.activeIngredientEN
          ? data.activeIngredientEN
          : undefined,
      resistanceCode:
        typeof data.resistanceCode === 'string' && data.resistanceCode ? data.resistanceCode : undefined,
      category:
        data.category === 1 || data.category === 2 || data.category === 3 ? data.category : undefined,
      applicationType:
        data.applicationType === 'soil' || data.applicationType === 'foliar'
          ? data.applicationType
          : undefined,
      systemicType:
        typeof data.systemicType === 'string' && ALLOWED_SYSTEMIC.has(data.systemicType as SystemicType)
          ? (data.systemicType as SystemicType)
          : undefined,
      preCare: typeof data.preCare === 'boolean' ? data.preCare : undefined,
      rateHome: typeof data.rateHome === 'string' && data.rateHome ? data.rateHome : undefined,
      rateField: typeof data.rateField === 'string' && data.rateField ? data.rateField : undefined,
      controls:
        data.controls && typeof data.controls === 'object'
          ? (data.controls as ProductControlsMap)
          : undefined,
      rotDetails:
        data.rotDetails && typeof data.rotDetails === 'object'
          ? sanitizeRotDetails(data.rotDetails as FungicideRotDetails)
          : undefined,
      soilApplication:
        data.soilApplication && typeof data.soilApplication === 'object'
          ? sanitizeSoilApplicationProfile(data.soilApplication as SoilApplicationProfile)
          : undefined,
      applicationTime:
        data.applicationTime === 'до' ||
        data.applicationTime === 'після' ||
        data.applicationTime === 'до/після'
          ? data.applicationTime
          : undefined,
      description: typeof data.description === 'string' && data.description ? data.description : undefined,
      applicationInfo:
        typeof data.applicationInfo === 'string' && data.applicationInfo ? data.applicationInfo : undefined,
      crops,
      sourceType: data.sourceType === 'parsed' ? 'parsed' : 'manual',
      sourceName: typeof data.sourceName === 'string' && data.sourceName ? data.sourceName : undefined,
      sourceUrl: typeof data.sourceUrl === 'string' && data.sourceUrl ? data.sourceUrl : undefined,
      updatedAtMs: getTimestampMillis(data.updatedAt) || getTimestampMillis(data.createdAt),
    };
  });

  entries.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  return entries;
}

export async function fetchCustomProducts(uid: string): Promise<CustomProductEntry[]> {
  const q = query(
    collection(db, CUSTOM_PRODUCTS_COLLECTION),
    where('ownerId', '==', uid),
    limit(CUSTOM_PRODUCTS_LIMIT)
  );
  try {
    const snapshot = await getDocs(q);
    return mapCustomProductsSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, CUSTOM_PRODUCTS_COLLECTION);
  }
}

export function subscribeCustomProducts(
  uid: string,
  onData: (products: CustomProductEntry[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const q = query(
    collection(db, CUSTOM_PRODUCTS_COLLECTION),
    where('ownerId', '==', uid),
    limit(CUSTOM_PRODUCTS_LIMIT)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      onData(mapCustomProductsSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, CUSTOM_PRODUCTS_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export async function saveCustomProduct(
  uid: string,
  input: SaveCustomProductInput,
  existingId?: string
): Promise<CustomProductEntry> {
  const clean = sanitizeCustomProductInput(input);
  const targetId = existingId || input.id;

  if (targetId && /^[a-zA-Z0-9_-]{3,128}$/.test(targetId) && !targetId.startsWith('local_')) {
    const docPath = `${CUSTOM_PRODUCTS_COLLECTION}/${targetId}`;
    try {
      await updateDoc(doc(db, CUSTOM_PRODUCTS_COLLECTION, targetId), buildUpdatePayload(clean));
      return {
        id: targetId,
        ...clean,
        updatedAtMs: Date.now(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const productId = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${CUSTOM_PRODUCTS_COLLECTION}/${productId}`;
  try {
    await setDoc(doc(db, CUSTOM_PRODUCTS_COLLECTION, productId), buildCreatePayload(uid, clean));
    return {
      id: productId,
      ...clean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function saveCustomProductsBatch(
  uid: string,
  items: SaveCustomProductInput[],
  existingEntries: CustomProductEntry[]
): Promise<number> {
  if (items.length === 0) return 0;

  const existingByKey = new Map<string, CustomProductEntry>();
  existingEntries.forEach((entry) => {
    existingByKey.set(`${entry.productName.trim().toLowerCase()}::${entry.productType}`, entry);
  });

  const deduped = new Map<string, SaveCustomProductInput>();
  items.forEach((item) => {
    const key = `${item.productName.trim().toLowerCase()}::${item.productType}`;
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
      handleFirestoreError(error, OperationType.WRITE, CUSTOM_PRODUCTS_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  for (const [key, rawItem] of deduped.entries()) {
    const existing = existingByKey.get(key);
    const mergedCrops = existing
      ? Array.from(new Set([...existing.crops, ...rawItem.crops]))
      : rawItem.crops;
    const clean = sanitizeCustomProductInput({ ...rawItem, crops: mergedCrops });

    if (opsInBatch >= 400) {
      await commitAndReset();
    }

    if (existing && !existing.id.startsWith('local_') && /^[a-zA-Z0-9_-]{3,128}$/.test(existing.id)) {
      batch.update(doc(db, CUSTOM_PRODUCTS_COLLECTION, existing.id), buildUpdatePayload(clean));
    } else {
      const productId = `cp_${Date.now()}_${written}_${Math.random().toString(36).slice(2, 7)}`;
      batch.set(doc(db, CUSTOM_PRODUCTS_COLLECTION, productId), buildCreatePayload(uid, clean));
    }
    opsInBatch += 1;
    written += 1;
  }

  await commitAndReset();
  return written;
}

export async function deleteCustomProduct(productId: string): Promise<void> {
  if (productId.startsWith('local_')) return;
  const docPath = `${CUSTOM_PRODUCTS_COLLECTION}/${productId}`;
  try {
    await deleteDoc(doc(db, CUSTOM_PRODUCTS_COLLECTION, productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
