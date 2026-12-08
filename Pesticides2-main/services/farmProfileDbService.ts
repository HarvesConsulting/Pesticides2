import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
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
import { FarmProfile, PlotType, SaveFarmProfileInput } from '../types';

const FARM_PROFILES_COLLECTION = 'farm_profiles';
const LOCAL_FARMS_STORAGE_PREFIX = 'agro_local_farms_v1_';
const ACTIVE_FARM_STORAGE_PREFIX = 'agro_active_farm_id_v1_';
export const DEFAULT_LOCAL_FARM_ID = 'local_farm_default';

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

export function isValidFirestoreId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9_\-]{1,128}$/.test(id.trim());
}

export function sanitizeFarmProfileInput(input: SaveFarmProfileInput) {
  const farmName = String(input.farmName || '').trim().slice(0, 140);
  if (!farmName) {
    throw new Error('Назва господарства обов’язкова.');
  }

  const region = input.region ? input.region.trim().slice(0, 100) || undefined : undefined;
  const notes = input.notes ? input.notes.trim().slice(0, 400) || undefined : undefined;

  let totalAreaHa: number | undefined;
  if (input.totalAreaHa !== undefined && input.totalAreaHa !== null) {
    const parsedArea = Math.round(Number(input.totalAreaHa) * 100) / 100;
    if (Number.isFinite(parsedArea) && parsedArea > 0 && parsedArea <= 10000000) {
      totalAreaHa = parsedArea;
    }
  }

  const defaultPlotType: PlotType = input.defaultPlotType === 'home' ? 'home' : 'field';
  const defaultAreaUnit: 'га' | 'соток' = input.defaultAreaUnit === 'соток' ? 'соток' : 'га';

  return {
    farmName,
    region,
    totalAreaHa,
    defaultPlotType,
    defaultAreaUnit,
    notes,
    isDefault: typeof input.isDefault === 'boolean' ? input.isDefault : undefined,
  };
}

export function doesRecordBelongToFarm(
  recordFarmId: string | undefined,
  activeFarm: FarmProfile | null | undefined
): boolean {
  if (!activeFarm) return true;
  if (recordFarmId && recordFarmId.trim()) {
    return recordFarmId.trim() === activeFarm.id;
  }
  return Boolean(activeFarm.isDefault);
}

export function getStoredActiveFarmId(scopeKey: string): string | null {
  try {
    const value = localStorage.getItem(`${ACTIVE_FARM_STORAGE_PREFIX}${scopeKey}`);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredActiveFarmId(scopeKey: string, farmId: string): void {
  try {
    localStorage.setItem(`${ACTIVE_FARM_STORAGE_PREFIX}${scopeKey}`, farmId);
  } catch {
    // ignore storage errors
  }
}

function sortFarmProfiles(items: FarmProfile[]): FarmProfile[] {
  return [...items].sort((a, b) => {
    if (Boolean(a.isDefault) !== Boolean(b.isDefault)) {
      return a.isDefault ? -1 : 1;
    }
    return (a.createdAtMs || 0) - (b.createdAtMs || 0);
  });
}

export function subscribeFarmProfiles(
  uid: string,
  onData: (profiles: FarmProfile[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const farmsQuery = query(
    collection(db, FARM_PROFILES_COLLECTION),
    where('ownerId', '==', uid),
    limit(50)
  );

  return onSnapshot(
    farmsQuery,
    (snapshot) => {
      const profiles: FarmProfile[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          farmName: String(data.farmName || 'Основне господарство'),
          region: typeof data.region === 'string' && data.region ? data.region : undefined,
          totalAreaHa:
            typeof data.totalAreaHa === 'number' && Number.isFinite(data.totalAreaHa)
              ? data.totalAreaHa
              : undefined,
          defaultPlotType: data.defaultPlotType === 'home' ? 'home' : 'field',
          defaultAreaUnit: data.defaultAreaUnit === 'соток' ? 'соток' : 'га',
          notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
          isDefault: typeof data.isDefault === 'boolean' ? data.isDefault : false,
          createdAtMs: getTimestampMillis(data.createdAt),
          updatedAtMs: getTimestampMillis(data.updatedAt),
        };
      });

      onData(sortFarmProfiles(profiles));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, FARM_PROFILES_COLLECTION);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

export async function ensureDefaultFarmProfile(
  uid: string,
  seed?: {
    farmName?: string;
    region?: string;
    defaultPlotType?: PlotType;
    defaultAreaUnit?: 'га' | 'соток';
  }
): Promise<FarmProfile> {
  const defaultId = `farm_default_${uid}`;
  const docPath = `${FARM_PROFILES_COLLECTION}/${defaultId}`;
  const ref = doc(db, FARM_PROFILES_COLLECTION, defaultId);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (snap.exists()) {
    const data = snap.data();
    return {
      id: snap.id,
      farmName: String(data.farmName || 'Основне господарство'),
      region: typeof data.region === 'string' && data.region ? data.region : undefined,
      totalAreaHa:
        typeof data.totalAreaHa === 'number' && Number.isFinite(data.totalAreaHa)
          ? data.totalAreaHa
          : undefined,
      defaultPlotType: data.defaultPlotType === 'home' ? 'home' : 'field',
      defaultAreaUnit: data.defaultAreaUnit === 'соток' ? 'соток' : 'га',
      notes: typeof data.notes === 'string' && data.notes ? data.notes : undefined,
      isDefault: Boolean(data.isDefault),
      createdAtMs: getTimestampMillis(data.createdAt),
      updatedAtMs: getTimestampMillis(data.updatedAt),
    };
  }

  const clean = sanitizeFarmProfileInput({
    farmName: seed?.farmName?.trim() || 'Основне господарство',
    region: seed?.region,
    defaultPlotType: seed?.defaultPlotType || 'field',
    defaultAreaUnit: seed?.defaultAreaUnit || 'га',
    isDefault: true,
  });

  const payload: Record<string, unknown> = {
    ownerId: uid,
    farmName: clean.farmName,
    defaultPlotType: clean.defaultPlotType,
    defaultAreaUnit: clean.defaultAreaUnit,
    isDefault: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (clean.region) payload.region = clean.region;

  try {
    await setDoc(ref, payload);
    const now = Date.now();
    return {
      id: defaultId,
      farmName: clean.farmName,
      region: clean.region,
      defaultPlotType: clean.defaultPlotType,
      defaultAreaUnit: clean.defaultAreaUnit,
      isDefault: true,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function createFarmProfile(
  uid: string,
  input: SaveFarmProfileInput
): Promise<FarmProfile> {
  const clean = sanitizeFarmProfileInput(input);
  const farmId = `farm_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${FARM_PROFILES_COLLECTION}/${farmId}`;

  const payload: Record<string, unknown> = {
    ownerId: uid,
    farmName: clean.farmName,
    defaultPlotType: clean.defaultPlotType,
    defaultAreaUnit: clean.defaultAreaUnit,
    isDefault: Boolean(clean.isDefault),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.region) payload.region = clean.region;
  if (typeof clean.totalAreaHa === 'number') payload.totalAreaHa = clean.totalAreaHa;
  if (clean.notes) payload.notes = clean.notes;

  try {
    await setDoc(doc(db, FARM_PROFILES_COLLECTION, farmId), payload);
    const now = Date.now();
    return {
      id: farmId,
      farmName: clean.farmName,
      region: clean.region,
      totalAreaHa: clean.totalAreaHa,
      defaultPlotType: clean.defaultPlotType,
      defaultAreaUnit: clean.defaultAreaUnit,
      notes: clean.notes,
      isDefault: Boolean(clean.isDefault),
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateFarmProfile(
  farmId: string,
  input: SaveFarmProfileInput
): Promise<FarmProfile> {
  const clean = sanitizeFarmProfileInput(input);
  const docPath = `${FARM_PROFILES_COLLECTION}/${farmId}`;

  const updatePayload: Record<string, unknown> = {
    farmName: clean.farmName,
    defaultPlotType: clean.defaultPlotType,
    defaultAreaUnit: clean.defaultAreaUnit,
    region: clean.region ? clean.region : deleteField(),
    totalAreaHa: typeof clean.totalAreaHa === 'number' ? clean.totalAreaHa : deleteField(),
    notes: clean.notes ? clean.notes : deleteField(),
    updatedAt: serverTimestamp(),
  };

  if (typeof clean.isDefault === 'boolean') {
    updatePayload.isDefault = clean.isDefault;
  }

  try {
    await updateDoc(doc(db, FARM_PROFILES_COLLECTION, farmId), updatePayload);
    return {
      id: farmId,
      farmName: clean.farmName,
      region: clean.region,
      totalAreaHa: clean.totalAreaHa,
      defaultPlotType: clean.defaultPlotType,
      defaultAreaUnit: clean.defaultAreaUnit,
      notes: clean.notes,
      isDefault: clean.isDefault,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteFarmProfile(farmId: string): Promise<void> {
  if (farmId.startsWith('local_')) return;
  const docPath = `${FARM_PROFILES_COLLECTION}/${farmId}`;
  try {
    await deleteDoc(doc(db, FARM_PROFILES_COLLECTION, farmId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function createDefaultLocalFarm(seed?: {
  farmName?: string;
  region?: string;
  defaultPlotType?: PlotType;
  defaultAreaUnit?: 'га' | 'соток';
}): FarmProfile {
  const now = Date.now();
  return {
    id: DEFAULT_LOCAL_FARM_ID,
    farmName: seed?.farmName?.trim() || 'Основне господарство',
    region: seed?.region?.trim() || undefined,
    defaultPlotType: seed?.defaultPlotType === 'home' ? 'home' : 'field',
    defaultAreaUnit: seed?.defaultAreaUnit === 'соток' ? 'соток' : 'га',
    isDefault: true,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export function getLocalFarmProfiles(
  profileUid: string,
  seed?: {
    farmName?: string;
    region?: string;
    defaultPlotType?: PlotType;
    defaultAreaUnit?: 'га' | 'соток';
  }
): FarmProfile[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_FARMS_STORAGE_PREFIX}${profileUid}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = parsed.filter(
          (f): f is FarmProfile =>
            Boolean(f) &&
            typeof f.id === 'string' &&
            typeof f.farmName === 'string' &&
            f.farmName.trim().length > 0
        );
        if (valid.length > 0) {
          if (!valid.some((f) => f.isDefault)) {
            valid[0] = { ...valid[0], isDefault: true };
            saveLocalFarmProfiles(profileUid, valid);
          }
          return sortFarmProfiles(valid);
        }
      }
    }
  } catch {
    // fallback to default local farm
  }

  const initial = [createDefaultLocalFarm(seed)];
  saveLocalFarmProfiles(profileUid, initial);
  return initial;
}

export function saveLocalFarmProfiles(profileUid: string, profiles: FarmProfile[]): void {
  try {
    localStorage.setItem(`${LOCAL_FARMS_STORAGE_PREFIX}${profileUid}`, JSON.stringify(profiles));
  } catch (err) {
    console.error('Failed to persist local farm profiles:', err);
  }
}

export function createLocalFarmProfile(
  profileUid: string,
  input: SaveFarmProfileInput
): FarmProfile {
  const clean = sanitizeFarmProfileInput(input);
  const existing = getLocalFarmProfiles(profileUid);
  const now = Date.now();
  const created: FarmProfile = {
    id: `local_farm_${now}_${Math.random().toString(36).slice(2, 7)}`,
    farmName: clean.farmName,
    region: clean.region,
    totalAreaHa: clean.totalAreaHa,
    defaultPlotType: clean.defaultPlotType,
    defaultAreaUnit: clean.defaultAreaUnit,
    notes: clean.notes,
    isDefault: existing.length === 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
  saveLocalFarmProfiles(profileUid, sortFarmProfiles([...existing, created]));
  return created;
}

export function updateLocalFarmProfile(
  profileUid: string,
  farmId: string,
  input: SaveFarmProfileInput
): FarmProfile {
  const clean = sanitizeFarmProfileInput(input);
  const existing = getLocalFarmProfiles(profileUid);
  const now = Date.now();
  let updatedItem: FarmProfile | null = null;

  const next = existing.map((f) => {
    if (f.id !== farmId) return f;
    updatedItem = {
      ...f,
      farmName: clean.farmName,
      region: clean.region,
      totalAreaHa: clean.totalAreaHa,
      defaultPlotType: clean.defaultPlotType,
      defaultAreaUnit: clean.defaultAreaUnit,
      notes: clean.notes,
      isDefault: typeof clean.isDefault === 'boolean' ? clean.isDefault : f.isDefault,
      updatedAtMs: now,
    };
    return updatedItem;
  });

  if (!updatedItem) {
    updatedItem = {
      id: farmId,
      farmName: clean.farmName,
      region: clean.region,
      totalAreaHa: clean.totalAreaHa,
      defaultPlotType: clean.defaultPlotType,
      defaultAreaUnit: clean.defaultAreaUnit,
      notes: clean.notes,
      isDefault: existing.length === 0,
      createdAtMs: now,
      updatedAtMs: now,
    };
    next.push(updatedItem);
  }

  saveLocalFarmProfiles(profileUid, sortFarmProfiles(next));
  return updatedItem;
}

export function deleteLocalFarmProfile(profileUid: string, farmId: string): FarmProfile[] {
  const existing = getLocalFarmProfiles(profileUid);
  if (existing.length <= 1) {
    throw new Error('Неможливо видалити єдине господарство.');
  }
  const remaining = existing.filter((f) => f.id !== farmId);
  if (!remaining.some((f) => f.isDefault) && remaining.length > 0) {
    remaining[0] = { ...remaining[0], isDefault: true };
  }
  const sorted = sortFarmProfiles(remaining);
  saveLocalFarmProfiles(profileUid, sorted);
  return sorted;
}
