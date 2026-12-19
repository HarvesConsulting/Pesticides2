import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { CropType, Plan, PlotType, ProtectionTemplate } from '../types';

const COLLECTION_NAME = 'protection_templates';
const SHARED_TEMPLATES_LIMIT = 100;

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, val]) => {
      if (val !== undefined) {
        result[key] = stripUndefinedDeep(val);
      }
    });
    return result as T;
  }
  return value;
}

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

export interface CreateProtectionTemplateInput {
  templateName: string;
  description?: string;
  authorName?: string;
  cropType: CropType;
  plotType: PlotType;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  plan: Plan[];
}

function sanitizeAuthorName(raw?: string): string | undefined {
  const clean = String(raw || '').trim().slice(0, 120);
  if (!clean || clean.includes('@')) {
    return undefined;
  }
  return clean;
}

function sanitizeTemplatePayload(uid: string, input: CreateProtectionTemplateInput) {
  const templateName = String(input.templateName || '').trim().slice(0, 120);
  if (!templateName) {
    throw new Error('Вкажіть назву шаблону.');
  }

  const cropTypeStr = String(input.cropType || '').trim().slice(0, 80);
  if (!cropTypeStr) {
    throw new Error('Не вказано культуру для шаблону.');
  }

  const plotType: PlotType = input.plotType === 'home' ? 'home' : 'field';

  const sanitizedTreatments: Plan[] = (input.plan || []).slice(0, 60).map((t) =>
    stripUndefinedDeep({
      treatmentNumber: Number(t.treatmentNumber),
      products: (t.products || []).map((p) => stripUndefinedDeep(p)),
      uncoveredTargets: Array.isArray(t.uncoveredTargets)
        ? t.uncoveredTargets.map((target) => String(target))
        : [],
      interval: typeof t.interval === 'number' && Number.isFinite(t.interval) ? t.interval : 0,
    })
  );

  if (sanitizedTreatments.length === 0) {
    throw new Error('Шаблон системи захисту повинен містити щонайменше одну обробку.');
  }

  const payload: Record<string, unknown> = {
    ownerId: uid,
    templateName,
    cropType: cropTypeStr,
    plotType,
    isPreCare: Boolean(input.isPreCare),
    isAdamaOnly: Boolean(input.isAdamaOnly),
    isUaLawOnly: Boolean(input.isUaLawOnly),
    isEuLawOnly: Boolean(input.isEuLawOnly),
    plan: sanitizedTreatments,
  };

  const trimmedDesc = (input.description || '').trim().slice(0, 400);
  if (trimmedDesc) {
    payload.description = trimmedDesc;
  }

  const cleanAuthorName = sanitizeAuthorName(input.authorName);
  if (cleanAuthorName) {
    payload.authorName = cleanAuthorName;
  }

  if (typeof input.period === 'number' && Number.isFinite(input.period)) {
    payload.period = Math.min(365, Math.max(21, Math.round(input.period)));
  }

  return payload;
}

function mapProtectionTemplatesSnapshot(
  snapshot: QuerySnapshot<DocumentData>
): ProtectionTemplate[] {
  const items: ProtectionTemplate[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const ownerId =
      typeof data.ownerId === 'string' && data.ownerId.trim() ? data.ownerId.trim() : undefined;
    const authorName = sanitizeAuthorName(
      typeof data.authorName === 'string' ? data.authorName : undefined
    );
    return {
      id: docSnap.id,
      ownerId,
      authorName,
      templateName: String(data.templateName || ''),
      description:
        typeof data.description === 'string' && data.description.trim()
          ? data.description
          : undefined,
      cropType: data.cropType as CropType,
      plotType: data.plotType === 'home' ? 'home' : 'field',
      period: typeof data.period === 'number' ? data.period : undefined,
      isPreCare: typeof data.isPreCare === 'boolean' ? data.isPreCare : undefined,
      isAdamaOnly: typeof data.isAdamaOnly === 'boolean' ? data.isAdamaOnly : undefined,
      isUaLawOnly: typeof data.isUaLawOnly === 'boolean' ? data.isUaLawOnly : undefined,
      isEuLawOnly: typeof data.isEuLawOnly === 'boolean' ? data.isEuLawOnly : undefined,
      plan: Array.isArray(data.plan) ? (data.plan as Plan[]) : [],
      createdAtMs: getTimestampMillis(data.createdAt),
      updatedAtMs: getTimestampMillis(data.updatedAt),
    };
  });

  items.sort((a, b) => (b.updatedAtMs || b.createdAtMs || 0) - (a.updatedAtMs || a.createdAtMs || 0));
  return items;
}

export async function fetchProtectionTemplates(): Promise<ProtectionTemplate[]> {
  const templatesQuery = query(
    collection(db, COLLECTION_NAME),
    orderBy('updatedAt', 'desc'),
    limit(SHARED_TEMPLATES_LIMIT)
  );
  try {
    const snapshot = await getDocs(templatesQuery);
    return mapProtectionTemplatesSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}

export function subscribeProtectionTemplates(
  onData: (templates: ProtectionTemplate[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const templatesQuery = query(
    collection(db, COLLECTION_NAME),
    orderBy('updatedAt', 'desc'),
    limit(SHARED_TEMPLATES_LIMIT)
  );

  return onSnapshot(
    templatesQuery,
    (snapshot) => {
      onData(mapProtectionTemplatesSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch (wrappedError) {
        if (onError) {
          onError(wrappedError);
        }
      }
    }
  );
}

export async function createProtectionTemplate(
  uid: string,
  input: CreateProtectionTemplateInput
): Promise<ProtectionTemplate> {
  const templateId = `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${templateId}`;
  const sanitized = sanitizeTemplatePayload(uid, input);

  try {
    await setDoc(doc(db, COLLECTION_NAME, templateId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: templateId,
      ownerId: uid,
      authorName: sanitized.authorName as string | undefined,
      templateName: sanitized.templateName as string,
      description: sanitized.description as string | undefined,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      period: sanitized.period as number | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      isUaLawOnly: sanitized.isUaLawOnly as boolean,
      isEuLawOnly: sanitized.isEuLawOnly as boolean,
      plan: sanitized.plan as Plan[],
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateProtectionTemplateMetadata(
  templateId: string,
  templateName: string,
  description?: string
): Promise<void> {
  const cleanName = String(templateName || '').trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Назва шаблону не може бути порожньою.');
  }

  const cleanDesc = String(description || '').trim().slice(0, 400);
  const docPath = `${COLLECTION_NAME}/${templateId}`;

  try {
    await updateDoc(doc(db, COLLECTION_NAME, templateId), {
      templateName: cleanName,
      description: cleanDesc,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteProtectionTemplate(templateId: string): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${templateId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
