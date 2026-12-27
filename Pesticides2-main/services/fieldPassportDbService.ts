import {
  collection,
  deleteDoc,
  deleteField,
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
  FieldCultivationType,
  FieldPassport,
  FieldSeason,
  PlotType,
  SaveFieldPassportInput,
  SaveFieldSeasonInput,
} from '../types';

export const FIELDS_COLLECTION = 'fields';
export const FIELD_SEASONS_COLLECTION = 'field_seasons';

const LOCAL_FIELDS_STORAGE_PREFIX = 'agro_local_fields_v1_';
const LOCAL_SEASONS_STORAGE_PREFIX = 'agro_local_field_seasons_v1_';
const ACTIVE_FIELD_STORAGE_PREFIX = 'agro_active_field_id_v1_';

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]{1,128}$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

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

export function isValidEntityId(id: unknown): id is string {
  return typeof id === 'string' && VALID_ID_REGEX.test(id.trim());
}

export function detectDefaultTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.trim().length > 0 && tz.trim().length <= 64) {
      return tz.trim();
    }
  } catch {
    // ignore
  }
  return 'Europe/Kyiv';
}

export function calculatePlantDensityPerHa(
  rowSpacingCm?: number,
  plantSpacingCm?: number
): number | undefined {
  if (
    typeof rowSpacingCm !== 'number' ||
    typeof plantSpacingCm !== 'number' ||
    !Number.isFinite(rowSpacingCm) ||
    !Number.isFinite(plantSpacingCm) ||
    rowSpacingCm <= 0 ||
    plantSpacingCm <= 0
  ) {
    return undefined;
  }
  // 1 ha = 10,000 m² = 100,000,000 cm²
  const density = Math.round(100_000_000 / (rowSpacingCm * plantSpacingCm));
  if (!Number.isFinite(density) || density <= 0 || density > 100_000_000) {
    return undefined;
  }
  return density;
}

export function convertPlanAreaToHa(area: number, areaUnit: 'га' | 'соток'): number {
  const numeric = Number(area);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  const ha = areaUnit === 'соток' ? numeric / 100 : numeric;
  return Math.round(ha * 1000) / 1000;
}

export function convertHaToPlanArea(areaHa: number, plotType: PlotType): number {
  const numeric = Number(areaHa);
  if (!Number.isFinite(numeric) || numeric <= 0) return 0;
  if (plotType === 'home') {
    return Math.round(numeric * 100 * 100) / 100;
  }
  return Math.round(numeric * 1000) / 1000;
}

export function deriveSeasonYearFromDate(dateIso?: string): number {
  const trimmed = (dateIso || '').trim();
  if (ISO_DATE_REGEX.test(trimmed)) {
    const parsedYear = parseInt(trimmed.slice(0, 4), 10);
    if (Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100) {
      return parsedYear;
    }
  }
  return new Date().getFullYear();
}

export function sortFieldSeasonsDesc(items: FieldSeason[]): FieldSeason[] {
  return [...items].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0);
  });
}

export function sanitizeFieldPassportInput(input: SaveFieldPassportInput) {
  const farmId = String(input.farmId || '').trim();
  if (!VALID_ID_REGEX.test(farmId)) {
    throw new Error('Оберіть дійсне господарство для паспорта поля.');
  }

  const fieldName = String(input.fieldName || '').trim().slice(0, 120);
  if (!fieldName) {
    throw new Error('Назва поля обов’язкова.');
  }

  const areaHa = Math.round(Number(input.areaHa) * 1000) / 1000;
  if (!Number.isFinite(areaHa) || areaHa <= 0 || areaHa > 1_000_000) {
    throw new Error('Площа поля (га) повинна бути більшою за 0.');
  }

  const country = (String(input.country || '').trim() || 'Україна').slice(0, 80);
  const regionRaw = String(input.region || '').trim().slice(0, 100);
  const region = regionRaw || undefined;

  const hasLat = input.latitude !== undefined && input.latitude !== null && String(input.latitude).trim() !== '';
  const hasLng = input.longitude !== undefined && input.longitude !== null && String(input.longitude).trim() !== '';
  if (hasLat !== hasLng) {
    throw new Error('Вкажіть обидві координати (широту й довготу) або залиште обидва поля порожніми.');
  }

  let latitude: number | undefined;
  let longitude: number | undefined;
  if (hasLat && hasLng) {
    const parsedLat = Math.round(Number(input.latitude) * 1_000_000) / 1_000_000;
    if (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90) {
      throw new Error('Широта (latitude) повинна бути в межах від -90 до 90.');
    }
    const parsedLng = Math.round(Number(input.longitude) * 1_000_000) / 1_000_000;
    if (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180) {
      throw new Error('Довгота (longitude) повинна бути в межах від -180 до 180.');
    }
    latitude = parsedLat;
    longitude = parsedLng;
  }

  const timezone = (String(input.timezone || '').trim() || detectDefaultTimezone()).slice(0, 64);
  const cultivationType: FieldCultivationType =
    input.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field';

  const soilType = input.soilType ? input.soilType.trim().slice(0, 100) || undefined : undefined;
  const irrigationType = input.irrigationType
    ? input.irrigationType.trim().slice(0, 100) || undefined
    : undefined;

  return {
    farmId,
    fieldName,
    areaHa,
    country,
    region,
    latitude,
    longitude,
    timezone,
    cultivationType,
    soilType,
    irrigationType,
  };
}

export function sanitizeFieldSeasonInput(input: SaveFieldSeasonInput) {
  const fieldId = String(input.fieldId || '').trim();
  if (!VALID_ID_REGEX.test(fieldId)) {
    throw new Error('Потрібно вказати дійсний паспорт поля для сезону.');
  }

  const year = Math.round(Number(input.year));
  if (!Number.isInteger(year) || year < 2000 || year > 2100) {
    throw new Error('Рік сезону має бути в межах 2000–2100.');
  }

  const cropType = String(input.cropType || '').trim().slice(0, 80) as CropType;
  if (!cropType) {
    throw new Error('Оберіть культуру для сезону.');
  }

  const hybridName = input.hybridName
    ? input.hybridName.trim().slice(0, 120) || undefined
    : undefined;

  const rawPlanting = (input.plantingDate || '').trim();
  const plantingDate = ISO_DATE_REGEX.test(rawPlanting) ? rawPlanting : undefined;

  const rawHarvest = (input.harvestDate || '').trim();
  const harvestDate = ISO_DATE_REGEX.test(rawHarvest) ? rawHarvest : undefined;

  const cropStage = input.cropStage
    ? input.cropStage.trim().slice(0, 100) || undefined
    : undefined;

  let rowSpacingCm: number | undefined;
  if (input.rowSpacingCm !== undefined && input.rowSpacingCm !== null) {
    const val = Math.round(Number(input.rowSpacingCm) * 100) / 100;
    if (Number.isFinite(val) && val > 0 && val <= 5000) {
      rowSpacingCm = val;
    }
  }

  let plantSpacingCm: number | undefined;
  if (input.plantSpacingCm !== undefined && input.plantSpacingCm !== null) {
    const val = Math.round(Number(input.plantSpacingCm) * 100) / 100;
    if (Number.isFinite(val) && val > 0 && val <= 5000) {
      plantSpacingCm = val;
    }
  }

  let plantDensity: number | undefined;
  if (input.plantDensity !== undefined && input.plantDensity !== null) {
    const val = Math.round(Number(input.plantDensity));
    if (Number.isFinite(val) && val > 0 && val <= 100_000_000) {
      plantDensity = val;
    }
  } else if (rowSpacingCm && plantSpacingCm) {
    plantDensity = calculatePlantDensityPerHa(rowSpacingCm, plantSpacingCm);
  }

  return {
    fieldId,
    year,
    cropType,
    hybridName,
    plantingDate,
    harvestDate,
    cropStage,
    rowSpacingCm,
    plantSpacingCm,
    plantDensity,
  };
}

function sortFields(items: FieldPassport[]): FieldPassport[] {
  return [...items].sort((a, b) => a.fieldName.localeCompare(b.fieldName, 'uk'));
}

function sortSeasons(items: FieldSeason[]): FieldSeason[] {
  return [...items].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    return (b.createdAtMs || 0) - (a.createdAtMs || 0);
  });
}

// ============================================================================
// Active Field Selection Persistence (per farm scope)
// ============================================================================

export function getStoredActiveFieldId(scopeKey: string): string | null {
  try {
    const value = localStorage.getItem(`${ACTIVE_FIELD_STORAGE_PREFIX}${scopeKey}`);
    return value && value.trim() ? value.trim() : null;
  } catch {
    return null;
  }
}

export function setStoredActiveFieldId(scopeKey: string, fieldId: string | null): void {
  try {
    const key = `${ACTIVE_FIELD_STORAGE_PREFIX}${scopeKey}`;
    if (!fieldId) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, fieldId);
    }
  } catch {
    // ignore storage errors
  }
}

// ============================================================================
// Firestore CRUD — Fields Collection (/fields/{fieldId})
// ============================================================================

export function subscribeFieldPassports(
  uid: string,
  onData: (fields: FieldPassport[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const fieldsQuery = query(
    collection(db, FIELDS_COLLECTION),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    fieldsQuery,
    (snapshot) => {
      const items: FieldPassport[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const hasValidLat = typeof data.latitude === 'number' && Number.isFinite(data.latitude);
        const hasValidLng = typeof data.longitude === 'number' && Number.isFinite(data.longitude);
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId || uid),
          farmId: String(data.farmId || ''),
          fieldName: String(data.fieldName || ''),
          areaHa: typeof data.areaHa === 'number' && Number.isFinite(data.areaHa) ? data.areaHa : 0,
          country: String(data.country || 'Україна'),
          region: typeof data.region === 'string' && data.region.trim() ? data.region.trim() : undefined,
          latitude: hasValidLat && hasValidLng ? data.latitude : undefined,
          longitude: hasValidLat && hasValidLng ? data.longitude : undefined,
          timezone: String(data.timezone || 'Europe/Kyiv'),
          cultivationType: data.cultivationType === 'greenhouse' ? 'greenhouse' : 'open_field',
          soilType: typeof data.soilType === 'string' && data.soilType ? data.soilType : undefined,
          irrigationType:
            typeof data.irrigationType === 'string' && data.irrigationType
              ? data.irrigationType
              : undefined,
          createdAtMs: getTimestampMillis(data.createdAt),
          updatedAtMs: getTimestampMillis(data.updatedAt),
        };
      });

      onData(sortFields(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, FIELDS_COLLECTION);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

export async function createFieldPassport(
  uid: string,
  input: SaveFieldPassportInput
): Promise<FieldPassport> {
  const clean = sanitizeFieldPassportInput(input);
  const fieldId = `field_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${FIELDS_COLLECTION}/${fieldId}`;

  const payload: Record<string, unknown> = {
    id: fieldId,
    ownerId: uid,
    farmId: clean.farmId,
    fieldName: clean.fieldName,
    areaHa: clean.areaHa,
    country: clean.country,
    timezone: clean.timezone,
    cultivationType: clean.cultivationType,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.region) payload.region = clean.region;
  if (typeof clean.latitude === 'number' && typeof clean.longitude === 'number') {
    payload.latitude = clean.latitude;
    payload.longitude = clean.longitude;
  }
  if (clean.soilType) payload.soilType = clean.soilType;
  if (clean.irrigationType) payload.irrigationType = clean.irrigationType;

  try {
    await setDoc(doc(db, FIELDS_COLLECTION, fieldId), payload);
    const now = Date.now();
    return {
      id: fieldId,
      ownerId: uid,
      ...clean,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateFieldPassport(
  uid: string,
  fieldId: string,
  input: SaveFieldPassportInput
): Promise<FieldPassport> {
  const clean = sanitizeFieldPassportInput(input);
  const docPath = `${FIELDS_COLLECTION}/${fieldId}`;

  const updatePayload: Record<string, unknown> = {
    farmId: clean.farmId,
    fieldName: clean.fieldName,
    areaHa: clean.areaHa,
    country: clean.country,
    region: clean.region ? clean.region : deleteField(),
    latitude:
      typeof clean.latitude === 'number' && typeof clean.longitude === 'number'
        ? clean.latitude
        : deleteField(),
    longitude:
      typeof clean.latitude === 'number' && typeof clean.longitude === 'number'
        ? clean.longitude
        : deleteField(),
    timezone: clean.timezone,
    cultivationType: clean.cultivationType,
    soilType: clean.soilType ? clean.soilType : deleteField(),
    irrigationType: clean.irrigationType ? clean.irrigationType : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, FIELDS_COLLECTION, fieldId), updatePayload);
    return {
      id: fieldId,
      ownerId: uid,
      ...clean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteFieldPassport(fieldId: string): Promise<void> {
  if (fieldId.startsWith('local_')) return;
  const docPath = `${FIELDS_COLLECTION}/${fieldId}`;
  try {
    await deleteDoc(doc(db, FIELDS_COLLECTION, fieldId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ============================================================================
// Firestore CRUD — Field Seasons Collection (/field_seasons/{seasonId})
// ============================================================================

export function subscribeFieldSeasons(
  uid: string,
  onData: (seasons: FieldSeason[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const seasonsQuery = query(
    collection(db, FIELD_SEASONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(400)
  );

  return onSnapshot(
    seasonsQuery,
    (snapshot) => {
      const items: FieldSeason[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          seasonId: docSnap.id,
          fieldId: String(data.fieldId || ''),
          ownerId: String(data.ownerId || uid),
          year: typeof data.year === 'number' ? data.year : new Date().getFullYear(),
          cropType: data.cropType as CropType,
          hybridName:
            typeof data.hybridName === 'string' && data.hybridName ? data.hybridName : undefined,
          plantingDate:
            typeof data.plantingDate === 'string' && ISO_DATE_REGEX.test(data.plantingDate)
              ? data.plantingDate
              : undefined,
          harvestDate:
            typeof data.harvestDate === 'string' && ISO_DATE_REGEX.test(data.harvestDate)
              ? data.harvestDate
              : undefined,
          cropStage:
            typeof data.cropStage === 'string' && data.cropStage ? data.cropStage : undefined,
          rowSpacingCm:
            typeof data.rowSpacingCm === 'number' && Number.isFinite(data.rowSpacingCm)
              ? data.rowSpacingCm
              : undefined,
          plantSpacingCm:
            typeof data.plantSpacingCm === 'number' && Number.isFinite(data.plantSpacingCm)
              ? data.plantSpacingCm
              : undefined,
          plantDensity:
            typeof data.plantDensity === 'number' && Number.isFinite(data.plantDensity)
              ? data.plantDensity
              : undefined,
          createdAtMs: getTimestampMillis(data.createdAt),
          updatedAtMs: getTimestampMillis(data.updatedAt),
        };
      });

      onData(sortSeasons(items));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, FIELD_SEASONS_COLLECTION);
      } catch (wrappedError) {
        if (onError) onError(wrappedError);
      }
    }
  );
}

export async function createFieldSeason(
  uid: string,
  input: SaveFieldSeasonInput
): Promise<FieldSeason> {
  const clean = sanitizeFieldSeasonInput(input);
  const seasonId = `season_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${FIELD_SEASONS_COLLECTION}/${seasonId}`;

  const payload: Record<string, unknown> = {
    seasonId,
    fieldId: clean.fieldId,
    ownerId: uid,
    year: clean.year,
    cropType: clean.cropType,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (clean.hybridName) payload.hybridName = clean.hybridName;
  if (clean.plantingDate) payload.plantingDate = clean.plantingDate;
  if (clean.harvestDate) payload.harvestDate = clean.harvestDate;
  if (clean.cropStage) payload.cropStage = clean.cropStage;
  if (typeof clean.rowSpacingCm === 'number') payload.rowSpacingCm = clean.rowSpacingCm;
  if (typeof clean.plantSpacingCm === 'number') payload.plantSpacingCm = clean.plantSpacingCm;
  if (typeof clean.plantDensity === 'number') payload.plantDensity = clean.plantDensity;

  try {
    await setDoc(doc(db, FIELD_SEASONS_COLLECTION, seasonId), payload);
    const now = Date.now();
    return {
      seasonId,
      ownerId: uid,
      ...clean,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateFieldSeason(
  uid: string,
  seasonId: string,
  input: SaveFieldSeasonInput
): Promise<FieldSeason> {
  const clean = sanitizeFieldSeasonInput(input);
  const docPath = `${FIELD_SEASONS_COLLECTION}/${seasonId}`;

  const updatePayload: Record<string, unknown> = {
    year: clean.year,
    cropType: clean.cropType,
    hybridName: clean.hybridName ? clean.hybridName : deleteField(),
    plantingDate: clean.plantingDate ? clean.plantingDate : deleteField(),
    harvestDate: clean.harvestDate ? clean.harvestDate : deleteField(),
    cropStage: clean.cropStage ? clean.cropStage : deleteField(),
    rowSpacingCm: typeof clean.rowSpacingCm === 'number' ? clean.rowSpacingCm : deleteField(),
    plantSpacingCm: typeof clean.plantSpacingCm === 'number' ? clean.plantSpacingCm : deleteField(),
    plantDensity: typeof clean.plantDensity === 'number' ? clean.plantDensity : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, FIELD_SEASONS_COLLECTION, seasonId), updatePayload);
    return {
      seasonId,
      ownerId: uid,
      ...clean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteFieldSeason(seasonId: string): Promise<void> {
  if (seasonId.startsWith('local_')) return;
  const docPath = `${FIELD_SEASONS_COLLECTION}/${seasonId}`;
  try {
    await deleteDoc(doc(db, FIELD_SEASONS_COLLECTION, seasonId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ============================================================================
// Local Guest Profile Storage Fallback (for offline/local profiles)
// ============================================================================

export function getLocalFieldPassports(profileUid: string): FieldPassport[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_FIELDS_STORAGE_PREFIX}${profileUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortFields(
      parsed.filter(
        (f): f is FieldPassport =>
          Boolean(f) &&
          typeof f.id === 'string' &&
          typeof f.fieldName === 'string' &&
          f.fieldName.trim().length > 0
      )
    );
  } catch {
    return [];
  }
}

export function saveLocalFieldPassports(profileUid: string, fields: FieldPassport[]): void {
  try {
    localStorage.setItem(`${LOCAL_FIELDS_STORAGE_PREFIX}${profileUid}`, JSON.stringify(fields));
  } catch (err) {
    console.error('Failed to persist local field passports:', err);
  }
}

export function createLocalFieldPassport(
  profileUid: string,
  input: SaveFieldPassportInput
): FieldPassport {
  const clean = sanitizeFieldPassportInput(input);
  const existing = getLocalFieldPassports(profileUid);
  const now = Date.now();
  const created: FieldPassport = {
    id: `local_field_${now}_${Math.random().toString(36).slice(2, 7)}`,
    ownerId: profileUid,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  saveLocalFieldPassports(profileUid, sortFields([...existing, created]));
  return created;
}

export function updateLocalFieldPassport(
  profileUid: string,
  fieldId: string,
  input: SaveFieldPassportInput
): FieldPassport {
  const clean = sanitizeFieldPassportInput(input);
  const existing = getLocalFieldPassports(profileUid);
  const now = Date.now();
  let updatedItem: FieldPassport | null = null;
  const next = existing.map((item) => {
    if (item.id !== fieldId) return item;
    updatedItem = {
      ...item,
      ...clean,
      updatedAtMs: now,
    };
    return updatedItem;
  });
  if (!updatedItem) {
    updatedItem = {
      id: fieldId,
      ownerId: profileUid,
      ...clean,
      createdAtMs: now,
      updatedAtMs: now,
    };
    next.push(updatedItem);
  }
  saveLocalFieldPassports(profileUid, sortFields(next));
  return updatedItem;
}

export function deleteLocalFieldPassport(profileUid: string, fieldId: string): FieldPassport[] {
  const next = getLocalFieldPassports(profileUid).filter((f) => f.id !== fieldId);
  saveLocalFieldPassports(profileUid, next);
  const seasons = getLocalFieldSeasons(profileUid).filter((s) => s.fieldId !== fieldId);
  saveLocalFieldSeasons(profileUid, seasons);
  return next;
}

export function getLocalFieldSeasons(profileUid: string): FieldSeason[] {
  try {
    const raw = localStorage.getItem(`${LOCAL_SEASONS_STORAGE_PREFIX}${profileUid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortSeasons(
      parsed.filter(
        (s): s is FieldSeason =>
          Boolean(s) &&
          typeof s.seasonId === 'string' &&
          typeof s.fieldId === 'string' &&
          typeof s.year === 'number'
      )
    );
  } catch {
    return [];
  }
}

export function saveLocalFieldSeasons(profileUid: string, seasons: FieldSeason[]): void {
  try {
    localStorage.setItem(`${LOCAL_SEASONS_STORAGE_PREFIX}${profileUid}`, JSON.stringify(seasons));
  } catch (err) {
    console.error('Failed to persist local field seasons:', err);
  }
}

export function createLocalFieldSeason(
  profileUid: string,
  input: SaveFieldSeasonInput
): FieldSeason {
  const clean = sanitizeFieldSeasonInput(input);
  const existing = getLocalFieldSeasons(profileUid);
  const now = Date.now();
  const created: FieldSeason = {
    seasonId: `local_season_${now}_${Math.random().toString(36).slice(2, 7)}`,
    ownerId: profileUid,
    ...clean,
    createdAtMs: now,
    updatedAtMs: now,
  };
  saveLocalFieldSeasons(profileUid, sortSeasons([...existing, created]));
  return created;
}

export function updateLocalFieldSeason(
  profileUid: string,
  seasonId: string,
  input: SaveFieldSeasonInput
): FieldSeason {
  const clean = sanitizeFieldSeasonInput(input);
  const existing = getLocalFieldSeasons(profileUid);
  const now = Date.now();
  let updatedItem: FieldSeason | null = null;
  const next = existing.map((item) => {
    if (item.seasonId !== seasonId) return item;
    updatedItem = {
      ...item,
      ...clean,
      updatedAtMs: now,
    };
    return updatedItem;
  });
  if (!updatedItem) {
    updatedItem = {
      seasonId,
      ownerId: profileUid,
      ...clean,
      createdAtMs: now,
      updatedAtMs: now,
    };
    next.push(updatedItem);
  }
  saveLocalFieldSeasons(profileUid, sortSeasons(next));
  return updatedItem;
}

export function deleteLocalFieldSeason(profileUid: string, seasonId: string): FieldSeason[] {
  const next = getLocalFieldSeasons(profileUid).filter((s) => s.seasonId !== seasonId);
  saveLocalFieldSeasons(profileUid, next);
  return next;
}
