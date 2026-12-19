import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CropType, RotDiseaseKey } from '../types';
import {
  ActiveIngredientGuide,
  CloudCropReferenceEntry,
  CropThreatCategory,
  ThreatHabitatZone,
} from '../data/cropsReferenceData';

const COLLECTION_NAME = 'crop_reference_entries';
const FETCH_LIMIT = 300;
export const MAX_REFERENCE_PHOTOS = 3;
export const MAX_PHOTO_CAPTION_LENGTH = 240;
const MAX_SINGLE_PHOTO_DATA_URL_LENGTH = 260000;
const VALID_IMAGE_DATA_URL_REGEX = /^data:image\/(jpeg|png|webp);base64,/;

function sanitizeImageDataUrls(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is string =>
        typeof item === 'string' &&
        item.length <= MAX_SINGLE_PHOTO_DATA_URL_LENGTH &&
        VALID_IMAGE_DATA_URL_REGEX.test(item)
    )
    .slice(0, MAX_REFERENCE_PHOTOS);
}

function sanitizeImageCaptions(raw: unknown, photoCount: number): string[] {
  const count = Math.min(Math.max(photoCount, 0), MAX_REFERENCE_PHOTOS);
  if (count === 0 || !Array.isArray(raw)) return [];
  const aligned = Array.from({ length: count }, (_, idx) => {
    const val = raw[idx];
    return typeof val === 'string' ? val.trim().slice(0, MAX_PHOTO_CAPTION_LENGTH) : '';
  });
  return aligned.some((caption) => caption.length > 0) ? aligned : [];
}

const VALID_CROPS = new Set<string>(Object.values(CropType));
const VALID_CATEGORIES = new Set<CropThreatCategory>(['diseases', 'pests', 'weeds']);
const VALID_HABITAT_ZONES = new Set<ThreatHabitatZone>(['foliar', 'soil', 'both']);
const VALID_FUNGICIDE_KEYS = new Set(['bacteriosis', 'phytophthora', 'rots', 'rootRots']);
const VALID_INSECTICIDE_KEYS = new Set([
  'aphids',
  'thrips',
  'whiteflies',
  'mites',
  'lepidoptera',
  'coleoptera',
]);

function getTimestampMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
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

function defaultSubType(category: CropThreatCategory): { uk: string; en: string } {
  if (category === 'diseases') return { uk: 'Хвороба культури', en: 'Crop disease' };
  if (category === 'pests') return { uk: 'Шкідник культури', en: 'Crop pest' };
  return { uk: 'Бур’ян', en: 'Weed' };
}

function normalizeActiveIngredients(raw: unknown): ActiveIngredientGuide[] {
  if (!Array.isArray(raw)) return [];
  const out: ActiveIngredientGuide[] = [];
  for (const item of raw.slice(0, 30)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const nameUk = String(obj.nameUk || '').trim().slice(0, 140);
    const nameEn = String(obj.nameEn || '').trim().slice(0, 140) || nameUk;
    if (!nameUk) continue;
    const groupCode = String(obj.groupCode || '').trim().slice(0, 48);
    const noteUk = String(obj.noteUk || '').trim().slice(0, 320);
    const noteEn = String(obj.noteEn || '').trim().slice(0, 320) || noteUk;
    out.push({
      nameUk,
      nameEn,
      ...(groupCode ? { groupCode } : {}),
      noteUk,
      noteEn,
    });
  }
  return out;
}

function mapDocToEntry(id: string, data: DocumentData): CloudCropReferenceEntry | null {
  const rawCategory = String(data.category || '') as CropThreatCategory;
  if (!VALID_CATEGORIES.has(rawCategory)) return null;
  const nameUk = String(data.nameUk || '').trim();
  if (!nameUk) return null;

  const crops: CropType[] = Array.isArray(data.crops)
    ? Array.from(
        new Set(
          data.crops
            .map((c: unknown) => String(c || '').trim())
            .filter((c: string) => VALID_CROPS.has(c))
        )
      ) as CropType[]
    : [];

  const identificationUk = Array.isArray(data.identificationUk)
    ? data.identificationUk.map((s: unknown) => String(s || '').trim()).filter(Boolean)
    : [];
  const identificationEn = Array.isArray(data.identificationEn)
    ? data.identificationEn.map((s: unknown) => String(s || '').trim()).filter(Boolean)
    : identificationUk;

  const subDefaults = defaultSubType(rawCategory);
  const imageDataUrls = sanitizeImageDataUrls(data.imageDataUrls);
  const imageCaptions = sanitizeImageCaptions(data.imageCaptions, imageDataUrls.length);

  const rawHabitat =
    typeof data.habitatZone === 'string' && VALID_HABITAT_ZONES.has(data.habitatZone as ThreatHabitatZone)
      ? (data.habitatZone as ThreatHabitatZone)
      : undefined;

  const entry: CloudCropReferenceEntry = {
    id,
    category: rawCategory,
    ...(rawHabitat ? { habitatZone: rawHabitat } : {}),
    crops,
    nameUk,
    nameEn: String(data.nameEn || '').trim() || nameUk,
    latinName: String(data.latinName || '').trim(),
    subTypeUk: String(data.subTypeUk || '').trim() || subDefaults.uk,
    subTypeEn: String(data.subTypeEn || '').trim() || subDefaults.en,
    riskLevel: data.riskLevel === 'medium' ? 'medium' : 'high',
    descriptionUk: String(data.descriptionUk || '').trim(),
    descriptionEn: String(data.descriptionEn || '').trim() || String(data.descriptionUk || '').trim(),
    identificationUk: identificationUk.length > 0 ? identificationUk : [nameUk],
    identificationEn: identificationEn.length > 0 ? identificationEn : identificationUk,
    differentialTipUk: String(data.differentialTipUk || '').trim(),
    differentialTipEn:
      String(data.differentialTipEn || '').trim() || String(data.differentialTipUk || '').trim(),
    activeIngredients: normalizeActiveIngredients(data.activeIngredients),
    isCustom: Boolean(data.isCustom),
    ...(data.isDeleted === true ? { isDeleted: true } : {}),
    ...(typeof data.fungicideControlKey === 'string' && VALID_FUNGICIDE_KEYS.has(data.fungicideControlKey)
      ? {
          fungicideControlKey: data.fungicideControlKey as
            | 'bacteriosis'
            | 'phytophthora'
            | 'rots'
            | 'rootRots',
        }
      : {}),
    ...(typeof data.rotDetailKey === 'string' && data.rotDetailKey.trim()
      ? { rotDetailKey: data.rotDetailKey.trim() as RotDiseaseKey }
      : {}),
    ...(typeof data.insecticideControlKey === 'string' &&
    VALID_INSECTICIDE_KEYS.has(data.insecticideControlKey)
      ? {
          insecticideControlKey: data.insecticideControlKey as
            | 'aphids'
            | 'thrips'
            | 'whiteflies'
            | 'mites'
            | 'lepidoptera'
            | 'coleoptera',
        }
      : {}),
    ...(Array.isArray(data.weedKeywords)
      ? {
          weedKeywords: data.weedKeywords
            .map((k: unknown) => String(k || '').trim())
            .filter(Boolean)
            .slice(0, 20),
        }
      : {}),
    ...(imageDataUrls.length > 0 ? { imageDataUrls } : {}),
    ...(imageCaptions.length > 0 ? { imageCaptions } : {}),
    updatedByUid: typeof data.updatedByUid === 'string' ? data.updatedByUid : undefined,
    updatedAtMs: getTimestampMillis(data.updatedAt) || getTimestampMillis(data.createdAt),
  };

  return entry;
}

export async function fetchCropReferenceEntries(): Promise<Record<string, CloudCropReferenceEntry>> {
  try {
    const q = query(collection(db, COLLECTION_NAME), limit(FETCH_LIMIT));
    const snapshot = await getDocs(q);
    const result: Record<string, CloudCropReferenceEntry> = {};
    snapshot.forEach((docSnap) => {
      const parsed = mapDocToEntry(docSnap.id, docSnap.data());
      if (parsed) {
        result[parsed.id] = parsed;
      }
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}

export interface SaveCropReferenceEntryInput {
  id?: string;
  category: CropThreatCategory;
  habitatZone?: ThreatHabitatZone;
  crops: CropType[];
  nameUk: string;
  nameEn?: string;
  latinName?: string;
  subTypeUk?: string;
  subTypeEn?: string;
  riskLevel: 'high' | 'medium';
  descriptionUk: string;
  descriptionEn?: string;
  identificationUk: string[];
  identificationEn?: string[];
  differentialTipUk?: string;
  differentialTipEn?: string;
  activeIngredients: ActiveIngredientGuide[];
  isCustom: boolean;
  isDeleted?: boolean;
  fungicideControlKey?: 'bacteriosis' | 'phytophthora' | 'rots' | 'rootRots';
  rotDetailKey?: RotDiseaseKey;
  insecticideControlKey?: 'aphids' | 'thrips' | 'whiteflies' | 'mites' | 'lepidoptera' | 'coleoptera';
  weedKeywords?: string[];
  imageDataUrls?: string[];
  imageCaptions?: string[];
}

export async function saveCropReferenceEntry(
  adminUid: string,
  input: SaveCropReferenceEntryInput,
  existsInCloud: boolean
): Promise<CloudCropReferenceEntry> {
  const entryId =
    input.id && /^[a-zA-Z0-9_\-]+$/.test(input.id)
      ? input.id.slice(0, 128)
      : `custom_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const category: CropThreatCategory = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'diseases';
  const subDefaults = defaultSubType(category);

  const nameUk = String(input.nameUk || '').trim().slice(0, 140);
  if (!nameUk) {
    throw new Error('Вкажіть назву запису.');
  }
  const nameEn = (String(input.nameEn || '').trim() || nameUk).slice(0, 140);
  const latinName = String(input.latinName || '').trim().slice(0, 160);
  const subTypeUk = (String(input.subTypeUk || '').trim() || subDefaults.uk).slice(0, 80);
  const subTypeEn = (String(input.subTypeEn || '').trim() || subTypeUk || subDefaults.en).slice(
    0,
    80
  );
  const riskLevel: 'high' | 'medium' = input.riskLevel === 'medium' ? 'medium' : 'high';
  const descriptionUk = String(input.descriptionUk || '').trim().slice(0, 2500);
  if (!descriptionUk) {
    throw new Error('Вкажіть опис.');
  }
  const descriptionEn = (String(input.descriptionEn || '').trim() || descriptionUk).slice(0, 2500);

  const identificationUk = (input.identificationUk || [])
    .map((s) => String(s || '').trim().slice(0, 400))
    .filter(Boolean)
    .slice(0, 20);
  if (identificationUk.length === 0) {
    throw new Error('Додайте хоча б одну ознаку ідентифікації.');
  }
  const rawIdentEn = (input.identificationEn || [])
    .map((s) => String(s || '').trim().slice(0, 400))
    .filter(Boolean)
    .slice(0, 20);
  const identificationEn = rawIdentEn.length > 0 ? rawIdentEn : identificationUk;

  const differentialTipUk = String(input.differentialTipUk || '').trim().slice(0, 800);
  const differentialTipEn = (
    String(input.differentialTipEn || '').trim() || differentialTipUk
  ).slice(0, 800);

  const crops = Array.from(
    new Set(
      (input.crops || [])
        .map((c) => String(c || '').trim())
        .filter((c) => VALID_CROPS.has(c))
    )
  ).slice(0, 20) as CropType[];

  const activeIngredients = normalizeActiveIngredients(input.activeIngredients);

  const basePayload: Record<string, unknown> = {
    category,
    crops,
    nameUk,
    nameEn,
    latinName,
    subTypeUk,
    subTypeEn,
    riskLevel,
    descriptionUk,
    descriptionEn,
    identificationUk,
    identificationEn,
    differentialTipUk,
    differentialTipEn,
    activeIngredients,
    isCustom: Boolean(input.isCustom),
    updatedByUid: adminUid,
  };

  if (input.isDeleted === true) {
    basePayload.isDeleted = true;
  } else if (existsInCloud) {
    basePayload.isDeleted = false;
  }

  const normalizedHabitatZone: ThreatHabitatZone | undefined =
    input.habitatZone && VALID_HABITAT_ZONES.has(input.habitatZone)
      ? input.habitatZone
      : undefined;

  if (normalizedHabitatZone) {
    basePayload.habitatZone = normalizedHabitatZone;
  }

  if (input.fungicideControlKey && VALID_FUNGICIDE_KEYS.has(input.fungicideControlKey)) {
    basePayload.fungicideControlKey = input.fungicideControlKey;
  }
  if (input.rotDetailKey && String(input.rotDetailKey).trim()) {
    basePayload.rotDetailKey = String(input.rotDetailKey).trim().slice(0, 60);
  }
  if (input.insecticideControlKey && VALID_INSECTICIDE_KEYS.has(input.insecticideControlKey)) {
    basePayload.insecticideControlKey = input.insecticideControlKey;
  }
  if (Array.isArray(input.weedKeywords) && input.weedKeywords.length > 0) {
    basePayload.weedKeywords = input.weedKeywords
      .map((k) => String(k || '').trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 20);
  }

  const imageDataUrls = sanitizeImageDataUrls(input.imageDataUrls);
  const imageCaptions = sanitizeImageCaptions(input.imageCaptions, imageDataUrls.length);
  if (imageDataUrls.length > 0 || existsInCloud) {
    basePayload.imageDataUrls = imageDataUrls;
  }
  if (imageCaptions.length > 0 || existsInCloud) {
    basePayload.imageCaptions = imageCaptions;
  }

  const docRef = doc(db, COLLECTION_NAME, entryId);
  try {
    if (existsInCloud) {
      await updateDoc(docRef, {
        ...basePayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...basePayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      existsInCloud ? OperationType.UPDATE : OperationType.CREATE,
      `${COLLECTION_NAME}/${entryId}`
    );
  }

  return {
    id: entryId,
    category,
    ...(normalizedHabitatZone ? { habitatZone: normalizedHabitatZone } : {}),
    crops,
    nameUk,
    nameEn,
    latinName,
    subTypeUk,
    subTypeEn,
    riskLevel,
    descriptionUk,
    descriptionEn,
    identificationUk,
    identificationEn,
    differentialTipUk,
    differentialTipEn,
    activeIngredients,
    isCustom: Boolean(input.isCustom),
    ...(input.isDeleted === true ? { isDeleted: true } : {}),
    ...(input.fungicideControlKey ? { fungicideControlKey: input.fungicideControlKey } : {}),
    ...(input.rotDetailKey ? { rotDetailKey: input.rotDetailKey } : {}),
    ...(input.insecticideControlKey ? { insecticideControlKey: input.insecticideControlKey } : {}),
    ...(Array.isArray(input.weedKeywords) && input.weedKeywords.length > 0
      ? { weedKeywords: input.weedKeywords }
      : {}),
    ...(imageDataUrls.length > 0 ? { imageDataUrls } : {}),
    ...(imageCaptions.length > 0 ? { imageCaptions } : {}),
    updatedByUid: adminUid,
    updatedAtMs: Date.now(),
  };
}

export async function deleteCropReferenceEntry(entryId: string): Promise<void> {
  const docRef = doc(db, COLLECTION_NAME, entryId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${entryId}`);
  }
}
