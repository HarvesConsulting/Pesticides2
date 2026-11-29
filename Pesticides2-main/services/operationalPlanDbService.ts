import {
  collection,
  deleteDoc,
  deleteField,
  doc,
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
  OperationalPlan,
  OperationalTreatment,
  OperationalTreatmentStatus,
  Plan,
  PlotType,
  Product,
  SavedPlan,
} from '../types';
import {
  formatDateISO,
  getCumulativeTreatmentDate,
  getTodayDateISO,
  parseLocalDate,
} from './weeklyScheduleService';

const COLLECTION_NAME = 'operational_plans';

const VALID_STATUSES: OperationalTreatmentStatus[] = [
  'planned',
  'planned_modified',
  'executed',
  'executed_modified',
];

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

function normalizeProductsSignature(products: Product[] | undefined, plotType: PlotType): string {
  return (products || [])
    .map((p) => {
      const rate = (plotType === 'home' ? p.rateHome : p.rateField) || '';
      return `${(p.productName || '').trim().toLowerCase()}::${rate.trim().toLowerCase()}`;
    })
    .join('|');
}

export function isTreatmentModifiedFromBase(
  treatment: OperationalTreatment,
  basePlanSnapshot: Plan[],
  plotType: PlotType,
  sowingDate?: string,
  cropType?: CropType
): boolean {
  if (treatment.isAddedOperationally || treatment.isCancelled) return true;
  if (
    typeof treatment.baseTreatmentIndex !== 'number' ||
    treatment.baseTreatmentIndex < 0 ||
    treatment.baseTreatmentIndex >= basePlanSnapshot.length
  ) {
    return true;
  }
  const baseTr = basePlanSnapshot[treatment.baseTreatmentIndex];
  if (!baseTr) return true;

  const baseSig = normalizeProductsSignature(baseTr.products, plotType);
  const currSig = normalizeProductsSignature(treatment.products, plotType);
  if (baseSig !== currSig) return true;

  if (treatment.modificationNote && treatment.modificationNote.trim().length > 0) {
    return true;
  }

  if (treatment.scheduledDateOverride && parseLocalDate(treatment.scheduledDateOverride)) {
    const baseDate = getCumulativeTreatmentDate(
      sowingDate,
      basePlanSnapshot,
      treatment.baseTreatmentIndex,
      cropType
    );
    const baseISO = baseDate ? formatDateISO(baseDate) : null;
    if (!baseISO || treatment.scheduledDateOverride !== baseISO) {
      return true;
    }
  } else if ((treatment.interval || 0) !== (baseTr.interval || 0)) {
    return true;
  }

  return false;
}

export function isExecutionModifiedFromOperational(
  treatment: OperationalTreatment,
  plotType: PlotType,
  scheduledDateISO: string,
  plannedArea: number
): boolean {
  if (treatment.actualDate && scheduledDateISO && treatment.actualDate !== scheduledDateISO) {
    return true;
  }
  if (
    typeof treatment.actualArea === 'number' &&
    Number.isFinite(treatment.actualArea) &&
    Math.abs(treatment.actualArea - plannedArea) > 0.001
  ) {
    return true;
  }
  if (treatment.actualProducts && treatment.actualProducts.length > 0) {
    const opSig = normalizeProductsSignature(treatment.products, plotType);
    const actSig = normalizeProductsSignature(treatment.actualProducts, plotType);
    if (opSig !== actSig) return true;
  }
  if (treatment.executionNote && treatment.executionNote.trim().length > 0) {
    return true;
  }
  return false;
}

export function buildOperationalPlanFromBase(
  basePlan: SavedPlan,
  customOperationalName?: string
): Omit<OperationalPlan, 'id'> {
  const clonedBaseSnapshot: Plan[] = JSON.parse(JSON.stringify(basePlan.plan || []));
  const operationalTreatments: OperationalTreatment[] = clonedBaseSnapshot.map((tr, idx) => ({
    ...JSON.parse(JSON.stringify(tr)),
    operationalId: `op_tr_${idx}_${tr.treatmentNumber}`,
    baseTreatmentIndex: idx,
    baseTreatmentNumber: tr.treatmentNumber,
    status: 'planned' as OperationalTreatmentStatus,
  }));

  const defaultName =
    customOperationalName?.trim() ||
    `${(basePlan.fieldName || '').trim() || basePlan.cropType}`;

  return {
    basePlanId: basePlan.id,
    basePlanSnapshot: clonedBaseSnapshot,
    operationalName: defaultName.slice(0, 140),
    cropType: basePlan.cropType,
    plotType: basePlan.plotType,
    area: basePlan.area,
    areaUnit: basePlan.areaUnit,
    sowingDate: basePlan.sowingDate || getTodayDateISO(),
    fieldName: (basePlan.fieldName || '').trim() || basePlan.cropType,
    hybridName: basePlan.hybridName,
    period: basePlan.period,
    isPreCare: Boolean(basePlan.isPreCare),
    isAdamaOnly: Boolean(basePlan.isAdamaOnly),
    plan: operationalTreatments,
  };
}

function sanitizeBaseTreatmentList(list: Plan[]): Plan[] {
  return (list || []).slice(0, 60).map((t) =>
    stripUndefinedDeep({
      treatmentNumber: Number(t.treatmentNumber),
      products: (t.products || []).map((p) => stripUndefinedDeep(p)),
      uncoveredTargets: Array.isArray(t.uncoveredTargets)
        ? t.uncoveredTargets.map((target) => String(target))
        : [],
      interval: typeof t.interval === 'number' && Number.isFinite(t.interval) ? t.interval : 0,
    })
  );
}

function sanitizeOperationalTreatmentList(list: OperationalTreatment[]): OperationalTreatment[] {
  return (list || []).slice(0, 60).map((t, idx) => {
    const status: OperationalTreatmentStatus = VALID_STATUSES.includes(t.status)
      ? t.status
      : 'planned';

    const clean: OperationalTreatment = {
      treatmentNumber: Number(t.treatmentNumber),
      products: (t.products || []).map((p) => stripUndefinedDeep(p)),
      uncoveredTargets: Array.isArray(t.uncoveredTargets)
        ? t.uncoveredTargets.map((target) => String(target))
        : [],
      interval: typeof t.interval === 'number' && Number.isFinite(t.interval) ? t.interval : 0,
      operationalId:
        typeof t.operationalId === 'string' && t.operationalId.trim()
          ? t.operationalId.trim().slice(0, 80)
          : `op_tr_${idx}_${t.treatmentNumber}`,
      status,
    };

    if (typeof t.baseTreatmentIndex === 'number' && Number.isFinite(t.baseTreatmentIndex)) {
      clean.baseTreatmentIndex = t.baseTreatmentIndex;
    }
    if (typeof t.baseTreatmentNumber === 'number' && Number.isFinite(t.baseTreatmentNumber)) {
      clean.baseTreatmentNumber = t.baseTreatmentNumber;
    }
    if (typeof t.scheduledDateOverride === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.scheduledDateOverride.trim())) {
      clean.scheduledDateOverride = t.scheduledDateOverride.trim();
    }
    if (typeof t.modificationNote === 'string' && t.modificationNote.trim()) {
      clean.modificationNote = t.modificationNote.trim().slice(0, 300);
    }
    if (typeof t.actualDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.actualDate.trim())) {
      clean.actualDate = t.actualDate.trim();
    }
    if (typeof t.actualArea === 'number' && Number.isFinite(t.actualArea) && t.actualArea > 0) {
      clean.actualArea = Math.min(1000000, t.actualArea);
    }
    if (Array.isArray(t.actualProducts) && t.actualProducts.length > 0) {
      clean.actualProducts = t.actualProducts.map((p) => stripUndefinedDeep(p));
    }
    if (typeof t.executionNote === 'string' && t.executionNote.trim()) {
      clean.executionNote = t.executionNote.trim().slice(0, 300);
    }
    if (typeof t.executedAtMs === 'number' && Number.isFinite(t.executedAtMs)) {
      clean.executedAtMs = t.executedAtMs;
    }
    if (t.isAddedOperationally) {
      clean.isAddedOperationally = true;
    }
    if (t.isCancelled) {
      clean.isCancelled = true;
    }
    return stripUndefinedDeep(clean);
  });
}

export function sanitizeOperationalPlanPayload(
  uid: string,
  input: Omit<OperationalPlan, 'id'>
) {
  const basePlanId = String(input.basePlanId || '').trim();
  if (!basePlanId || !/^[a-zA-Z0-9_\-]{1,128}$/.test(basePlanId)) {
    throw new Error('Valid basePlanId is required.');
  }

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

  const sanitizedBaseSnapshot = sanitizeBaseTreatmentList(input.basePlanSnapshot);
  const sanitizedPlan = sanitizeOperationalTreatmentList(input.plan);

  if (sanitizedBaseSnapshot.length === 0 || sanitizedPlan.length === 0) {
    throw new Error('Operational plan and base snapshot must contain at least one treatment.');
  }

  const payload: Record<string, unknown> = {
    ownerId: uid,
    basePlanId,
    basePlanSnapshot: sanitizedBaseSnapshot,
    cropType: cropTypeStr,
    plotType,
    fieldName,
    sowingDate,
    area: numericArea,
    areaUnit,
    isPreCare: Boolean(input.isPreCare),
    isAdamaOnly: Boolean(input.isAdamaOnly),
    plan: sanitizedPlan,
  };

  const trimmedOpName = (input.operationalName || '').trim().slice(0, 140);
  if (trimmedOpName) {
    payload.operationalName = trimmedOpName;
  }

  const trimmedHybrid = (input.hybridName || '').trim().slice(0, 120);
  if (trimmedHybrid) {
    payload.hybridName = trimmedHybrid;
  }

  if (typeof input.period === 'number' && Number.isFinite(input.period)) {
    payload.period = Math.min(365, Math.max(21, Math.round(input.period)));
  }

  return payload;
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

export function subscribeOperationalPlans(
  uid: string,
  onData: (plans: OperationalPlan[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const plansQuery = query(collection(db, COLLECTION_NAME), where('ownerId', '==', uid));

  return onSnapshot(
    plansQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const opPlan: OperationalPlan = {
          id: docSnap.id,
          basePlanId: String(data.basePlanId || ''),
          basePlanSnapshot: Array.isArray(data.basePlanSnapshot)
            ? (data.basePlanSnapshot as Plan[])
            : [],
          operationalName:
            typeof data.operationalName === 'string' ? data.operationalName : undefined,
          cropType: data.cropType as CropType,
          plotType: data.plotType === 'home' ? 'home' : 'field',
          area: Number(data.area) || 0,
          areaUnit: data.areaUnit === 'соток' ? 'соток' : 'га',
          plan: Array.isArray(data.plan) ? (data.plan as OperationalTreatment[]) : [],
          sowingDate: typeof data.sowingDate === 'string' ? data.sowingDate : undefined,
          fieldName: typeof data.fieldName === 'string' ? data.fieldName : undefined,
          hybridName: typeof data.hybridName === 'string' ? data.hybridName : undefined,
          period: typeof data.period === 'number' ? data.period : undefined,
          isPreCare: typeof data.isPreCare === 'boolean' ? data.isPreCare : undefined,
          isAdamaOnly: typeof data.isAdamaOnly === 'boolean' ? data.isAdamaOnly : undefined,
          createdAtMs: getTimestampMillis(data.createdAt),
          updatedAtMs: getTimestampMillis(data.updatedAt),
        };
        return opPlan;
      });

      items.sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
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

export async function createOperationalPlan(
  uid: string,
  planData: Omit<OperationalPlan, 'id'>
): Promise<OperationalPlan> {
  const operationalPlanId = `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${COLLECTION_NAME}/${operationalPlanId}`;
  const sanitized = sanitizeOperationalPlanPayload(uid, planData);

  try {
    await setDoc(doc(db, COLLECTION_NAME, operationalPlanId), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      id: operationalPlanId,
      basePlanId: sanitized.basePlanId as string,
      basePlanSnapshot: sanitized.basePlanSnapshot as Plan[],
      operationalName: sanitized.operationalName as string | undefined,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      area: sanitized.area as number,
      areaUnit: sanitized.areaUnit as 'соток' | 'га',
      plan: sanitized.plan as OperationalTreatment[],
      sowingDate: sanitized.sowingDate as string,
      fieldName: sanitized.fieldName as string,
      hybridName: sanitized.hybridName as string | undefined,
      period: sanitized.period as number | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      createdAtMs: Date.now(),
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function updateOperationalPlan(
  uid: string,
  operationalPlanId: string,
  planData: Omit<OperationalPlan, 'id'>
): Promise<OperationalPlan> {
  const docPath = `${COLLECTION_NAME}/${operationalPlanId}`;
  const sanitized = sanitizeOperationalPlanPayload(uid, planData);

  const updatePayload: Record<string, unknown> = {
    basePlanSnapshot: sanitized.basePlanSnapshot,
    cropType: sanitized.cropType,
    plotType: sanitized.plotType,
    fieldName: sanitized.fieldName,
    sowingDate: sanitized.sowingDate,
    area: sanitized.area,
    areaUnit: sanitized.areaUnit,
    isPreCare: sanitized.isPreCare,
    isAdamaOnly: sanitized.isAdamaOnly,
    plan: sanitized.plan,
    operationalName: sanitized.operationalName ? sanitized.operationalName : deleteField(),
    hybridName: sanitized.hybridName ? sanitized.hybridName : deleteField(),
    period: typeof sanitized.period === 'number' ? sanitized.period : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, COLLECTION_NAME, operationalPlanId), updatePayload);
    return {
      id: operationalPlanId,
      basePlanId: sanitized.basePlanId as string,
      basePlanSnapshot: sanitized.basePlanSnapshot as Plan[],
      operationalName: sanitized.operationalName as string | undefined,
      cropType: sanitized.cropType as CropType,
      plotType: sanitized.plotType as PlotType,
      area: sanitized.area as number,
      areaUnit: sanitized.areaUnit as 'соток' | 'га',
      plan: sanitized.plan as OperationalTreatment[],
      sowingDate: sanitized.sowingDate as string,
      fieldName: sanitized.fieldName as string,
      hybridName: sanitized.hybridName as string | undefined,
      period: sanitized.period as number | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function deleteOperationalPlan(operationalPlanId: string): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${operationalPlanId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, operationalPlanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
