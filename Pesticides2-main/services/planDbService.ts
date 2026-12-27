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
import { CropType, Plan, PlotType, SavedPlan } from '../types';
import { getTodayDateISO } from './weeklyScheduleService';

const COLLECTION_NAME = 'protection_plans';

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

function sanitizePlanPayload(uid: string, input: Omit<SavedPlan, 'id'>) {
  const numericArea = Number(input.area);
  if (!Number.isFinite(numericArea) || numericArea <= 0 || numericArea > 1000000) {
    throw new Error('Area must be greater than 0 and at most 1,000,000.');
  }

  const cropTypeStr = String(input.cropType || '').trim().slice(0, 80);
  if (!cropTypeStr) {
    throw new Error('Crop type is required.');
  }

  const plotType: PlotType = input.plotType === 'home' ? 'home' : 'field';
  const areaUnit: 'соток' | 'га' = input.areaUnit === 'соток' ? 'соток' : 'га';

  const rawFieldName = (input.fieldName || '').trim();
  const fieldName = (rawFieldName || cropTypeStr).slice(0, 120);

  const rawSowingDate = (input.sowingDate || '').trim();
  const sowingDate = /^\d{4}-\d{2}-\d{2}$/.test(rawSowingDate)
    ? rawSowingDate
    : getTodayDateISO();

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
    throw new Error('Protection plan must include at least one treatment.');
  }

  const payload: Record<string, unknown> = {
    ownerId: uid,
    cropType: cropTypeStr,
    plotType,
    fieldName,
    sowingDate,
    area: numericArea,
    areaUnit,
    isPreCare: Boolean(input.isPreCare),
    isAdamaOnly: Boolean(input.isAdamaOnly),
    isUaLawOnly: Boolean(input.isUaLawOnly),
    isEuLawOnly: Boolean(input.isEuLawOnly),
    isLocked: Boolean(input.isLocked),
    plan: sanitizedTreatments,
  };

  const trimmedHybrid = (input.hybridName || '').trim().slice(0, 120);
  if (trimmedHybrid) {
    payload.hybridName = trimmedHybrid;
  }

  const trimmedFarmId = (input.farmId || '').trim();
  if (trimmedFarmId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedFarmId)) {
    payload.farmId = trimmedFarmId;
  }

  const trimmedFieldId = (input.fieldId || '').trim();
  if (trimmedFieldId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedFieldId)) {
    payload.fieldId = trimmedFieldId;
  }

  const trimmedSeasonId = (input.seasonId || '').trim();
  if (trimmedSeasonId && /^[a-zA-Z0-9_\-]{1,128}$/.test(trimmedSeasonId)) {
    payload.seasonId = trimmedSeasonId;
  }

  if (typeof input.period === 'number' && Number.isFinite(input.period)) {
    payload.period = Math.min(365, Math.max(21, Math.round(input.period)));
  }

  const rawHarvestOverride = (input.harvestDateOverride || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawHarvestOverride)) {
    payload.harvestDateOverride = rawHarvestOverride;
  }

  return payload;
}

function getTimestampMillis(ts: unknown): number {
  if (ts instanceof Timestamp) {
    return ts.toMillis();
  }
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: unknown }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function subscribeProtectionPlans(
  uid: string,
  onData: (plans: SavedPlan[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const plansQuery = query(
    collection(db, COLLECTION_NAME),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    plansQuery,
    (snapshot) => {
      const docsWithMeta = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const plan: SavedPlan = {
          id: docSnap.id,
          farmId: typeof data.farmId === 'string' && data.farmId ? data.farmId : undefined,
          fieldId: typeof data.fieldId === 'string' && data.fieldId ? data.fieldId : undefined,
          seasonId: typeof data.seasonId === 'string' && data.seasonId ? data.seasonId : undefined,
          cropType: data.cropType as CropType,
          plotType: data.plotType === 'home' ? 'home' : 'field',
          area: Number(data.area) || 0,
          areaUnit: data.areaUnit === 'соток' ? 'соток' : 'га',
          plan: Array.isArray(data.plan) ? (data.plan as Plan[]) : [],
          sowingDate: typeof data.sowingDate === 'string' ? data.sowingDate : undefined,
          fieldName: typeof data.fieldName === 'string' ? data.fieldName : undefined,
          hybridName: typeof data.hybridName === 'string' ? data.hybridName : undefined,
          period: typeof data.period === 'number' ? data.period : undefined,
          harvestDateOverride:
            typeof data.harvestDateOverride === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(data.harvestDateOverride)
              ? data.harvestDateOverride
              : undefined,
          isPreCare: typeof data.isPreCare === 'boolean' ? data.isPreCare : undefined,
          isAdamaOnly: typeof data.isAdamaOnly === 'boolean' ? data.isAdamaOnly : undefined,
          isUaLawOnly: typeof data.isUaLawOnly === 'boolean' ? data.isUaLawOnly : undefined,
          isEuLawOnly: typeof data.isEuLawOnly === 'boolean' ? data.isEuLawOnly : undefined,
          isLocked: typeof data.isLocked === 'boolean' ? data.isLocked : false,
        };
        return {
          plan,
          createdAtMs: getTimestampMillis(data.createdAt),
        };
      });

      docsWithMeta.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(docsWithMeta.map((item) => item.plan));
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

export async function createProtectionPlan(
  uid: string,
  planData: Omit<SavedPlan, 'id'>
): Promise<SavedPlan> {
  const planId = `plan_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${planId}`;
  const sanitized = sanitizePlanPayload(uid, planData);

  try {
    await setDoc(doc(db, COLLECTION_NAME, planId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: planId,
      farmId: sanitized.farmId as string | undefined,
      fieldId: sanitized.fieldId as string | undefined,
      seasonId: sanitized.seasonId as string | undefined,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      area: sanitized.area as number,
      areaUnit: sanitized.areaUnit as 'соток' | 'га',
      plan: sanitized.plan as Plan[],
      sowingDate: sanitized.sowingDate as string,
      fieldName: sanitized.fieldName as string,
      hybridName: sanitized.hybridName as string | undefined,
      period: sanitized.period as number | undefined,
      harvestDateOverride: sanitized.harvestDateOverride as string | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      isUaLawOnly: sanitized.isUaLawOnly as boolean,
      isEuLawOnly: sanitized.isEuLawOnly as boolean,
      isLocked: sanitized.isLocked as boolean,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateProtectionPlan(
  uid: string,
  planId: string,
  planData: Omit<SavedPlan, 'id'>
): Promise<SavedPlan> {
  const docPath = `${COLLECTION_NAME}/${planId}`;
  const sanitized = sanitizePlanPayload(uid, planData);

  const updatePayload: Record<string, unknown> = {
    cropType: sanitized.cropType,
    plotType: sanitized.plotType,
    fieldName: sanitized.fieldName,
    sowingDate: sanitized.sowingDate,
    area: sanitized.area,
    areaUnit: sanitized.areaUnit,
    isPreCare: sanitized.isPreCare,
    isAdamaOnly: sanitized.isAdamaOnly,
    isUaLawOnly: sanitized.isUaLawOnly,
    isEuLawOnly: sanitized.isEuLawOnly,
    isLocked: sanitized.isLocked,
    plan: sanitized.plan,
    farmId: sanitized.farmId ? sanitized.farmId : deleteField(),
    fieldId: sanitized.fieldId ? sanitized.fieldId : deleteField(),
    seasonId: sanitized.seasonId ? sanitized.seasonId : deleteField(),
    hybridName: sanitized.hybridName ? sanitized.hybridName : deleteField(),
    period: typeof sanitized.period === 'number' ? sanitized.period : deleteField(),
    harvestDateOverride: sanitized.harvestDateOverride
      ? sanitized.harvestDateOverride
      : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, COLLECTION_NAME, planId), updatePayload);
    return {
      id: planId,
      farmId: sanitized.farmId as string | undefined,
      fieldId: sanitized.fieldId as string | undefined,
      seasonId: sanitized.seasonId as string | undefined,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      area: sanitized.area as number,
      areaUnit: sanitized.areaUnit as 'соток' | 'га',
      plan: sanitized.plan as Plan[],
      sowingDate: sanitized.sowingDate as string,
      fieldName: sanitized.fieldName as string,
      hybridName: sanitized.hybridName as string | undefined,
      period: sanitized.period as number | undefined,
      harvestDateOverride: sanitized.harvestDateOverride as string | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      isUaLawOnly: sanitized.isUaLawOnly as boolean,
      isEuLawOnly: sanitized.isEuLawOnly as boolean,
      isLocked: sanitized.isLocked as boolean,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function updateProtectionPlanLock(planId: string, isLocked: boolean): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${planId}`;
  try {
    await updateDoc(doc(db, COLLECTION_NAME, planId), {
      isLocked: Boolean(isLocked),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function linkProtectionPlanToFieldSeason(
  planId: string,
  fieldId?: string,
  seasonId?: string
): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${planId}`;
  const cleanFieldId = (fieldId || '').trim();
  const cleanSeasonId = (seasonId || '').trim();
  if (cleanFieldId && !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanFieldId)) {
    throw new Error('Некоректний ідентифікатор поля.');
  }
  if (cleanSeasonId && !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanSeasonId)) {
    throw new Error('Некоректний ідентифікатор сезону.');
  }

  try {
    await updateDoc(doc(db, COLLECTION_NAME, planId), {
      fieldId: cleanFieldId ? cleanFieldId : deleteField(),
      seasonId: cleanFieldId && cleanSeasonId ? cleanSeasonId : deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteProtectionPlan(planId: string): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${planId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
