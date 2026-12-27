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
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  ForecastAdjustmentChangeItem,
  ForecastAdjustmentRecord,
  SaveForecastAdjustmentInput,
} from '../types';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const COLLECTION_NAME = 'forecast_adjustments';

function generateAdjustmentId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `fadj_${Date.now()}_${rand}`;
}

function toTimestampMs(val: unknown): number | undefined {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (val && typeof val === 'object' && 'seconds' in (val as Record<string, unknown>)) {
    const secs = Number((val as { seconds?: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  return undefined;
}

function sanitizeChanges(items: ForecastAdjustmentChangeItem[]): Record<string, unknown>[] {
  return (items || []).slice(0, 30).map((item) => {
    const clean: Record<string, unknown> = {
      changeType: item.changeType,
      treatmentNumber: Math.max(1, Math.floor(item.treatmentNumber || 1)),
      proposedDateISO: String(item.proposedDateISO || '').slice(0, 10),
      originalProducts: (item.originalProducts || [])
        .slice(0, 12)
        .map((s) => String(s).trim().slice(0, 100)),
      proposedProducts: (item.proposedProducts || [])
        .slice(0, 12)
        .map((s) => String(s).trim().slice(0, 100)),
      reason: String(item.reason || '').trim().slice(0, 400),
      affectsAdjacentWeek: Boolean(item.affectsAdjacentWeek),
    };
    if (item.originalDateISO) {
      clean.originalDateISO = String(item.originalDateISO).slice(0, 10);
    }
    return clean;
  });
}

function mapDocToRecord(id: string, raw: Record<string, unknown>): ForecastAdjustmentRecord {
  const rawChanges = Array.isArray(raw.changes) ? raw.changes : [];
  const changes: ForecastAdjustmentChangeItem[] = rawChanges
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      changeType:
        c.changeType === 'reschedule_date' ||
        c.changeType === 'adjust_interval' ||
        c.changeType === 'add_treatment' ||
        c.changeType === 'review_composition'
          ? c.changeType
          : 'reschedule_date',
      treatmentNumber: Number(c.treatmentNumber) || 1,
      originalDateISO: typeof c.originalDateISO === 'string' ? c.originalDateISO : undefined,
      proposedDateISO: typeof c.proposedDateISO === 'string' ? c.proposedDateISO : '',
      originalProducts: Array.isArray(c.originalProducts)
        ? c.originalProducts.map((s) => String(s))
        : [],
      proposedProducts: Array.isArray(c.proposedProducts)
        ? c.proposedProducts.map((s) => String(s))
        : [],
      reason: typeof c.reason === 'string' ? c.reason : '',
      affectsAdjacentWeek: Boolean(c.affectsAdjacentWeek),
    }));

  return {
    id,
    ownerId: String(raw.ownerId || ''),
    farmId: typeof raw.farmId === 'string' ? raw.farmId : undefined,
    fieldId: typeof raw.fieldId === 'string' ? raw.fieldId : undefined,
    seasonId: typeof raw.seasonId === 'string' ? raw.seasonId : undefined,
    operationalPlanId: String(raw.operationalPlanId || ''),
    basePlanId: String(raw.basePlanId || ''),
    fieldName: String(raw.fieldName || ''),
    weekKey: String(raw.weekKey || ''),
    weekStart: String(raw.weekStart || ''),
    weekEnd: String(raw.weekEnd || ''),
    analysisMode: raw.analysisMode === 'retrospective' ? 'retrospective' : 'forecast',
    evaluationStatus:
      raw.evaluationStatus === 'matches_forecast' ||
      raw.evaluationStatus === 'needs_adjustment' ||
      raw.evaluationStatus === 'insufficient_data'
        ? raw.evaluationStatus
        : 'needs_adjustment',
    modelSource: String(raw.modelSource || 'Tomato Disease Forecaster (Harvest Consulting)'),
    decision:
      raw.decision === 'approved' || raw.decision === 'rejected' || raw.decision === 'manual_edit'
        ? raw.decision
        : 'approved',
    summary: String(raw.summary || ''),
    reasons: Array.isArray(raw.reasons) ? raw.reasons.map((s) => String(s)) : [],
    changes,
    adjacentWeekImpactNotes: Array.isArray(raw.adjacentWeekImpactNotes)
      ? raw.adjacentWeekImpactNotes.map((s) => String(s))
      : [],
    createdAtMs: toTimestampMs(raw.createdAt),
    updatedAtMs: toTimestampMs(raw.updatedAt),
  };
}

export function subscribeForecastAdjustments(
  uid: string,
  onData: (records: ForecastAdjustmentRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTION_NAME),
    where('ownerId', '==', uid),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => mapDocToRecord(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
      } catch {
        // Error surfaced via onError callback
      }
    }
  );
}

export async function saveForecastAdjustmentRecord(
  uid: string,
  input: SaveForecastAdjustmentInput
): Promise<ForecastAdjustmentRecord> {
  const id = generateAdjustmentId();
  const docRef = doc(db, COLLECTION_NAME, id);

  const payload: Record<string, unknown> = {
    id,
    ownerId: uid,
    operationalPlanId: input.operationalPlanId.trim().slice(0, 128),
    basePlanId: input.basePlanId.trim().slice(0, 128),
    fieldName: (input.fieldName || 'Поле').trim().slice(0, 140),
    weekKey: input.weekKey.trim().slice(0, 32),
    weekStart: input.weekStart.trim().slice(0, 10),
    weekEnd: input.weekEnd.trim().slice(0, 10),
    analysisMode: input.analysisMode,
    evaluationStatus: input.evaluationStatus,
    modelSource: (input.modelSource || 'Tomato Disease Forecaster (Harvest Consulting)')
      .trim()
      .slice(0, 120),
    decision: input.decision,
    summary: (input.summary || 'Оцінювання Tomato Disease Forecaster').trim().slice(0, 600),
    reasons: (input.reasons || [])
      .slice(0, 20)
      .map((r) => String(r).trim().slice(0, 400))
      .filter(Boolean),
    changes: sanitizeChanges(input.changes),
    adjacentWeekImpactNotes: (input.adjacentWeekImpactNotes || [])
      .slice(0, 15)
      .map((n) => String(n).trim().slice(0, 400))
      .filter(Boolean),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.farmId && input.farmId.trim()) {
    payload.farmId = input.farmId.trim().slice(0, 128);
  }
  if (input.fieldId && input.fieldId.trim()) {
    payload.fieldId = input.fieldId.trim().slice(0, 128);
  }
  if (input.seasonId && input.seasonId.trim()) {
    payload.seasonId = input.seasonId.trim().slice(0, 128);
  }

  try {
    await setDoc(docRef, payload);
    const nowMs = Date.now();
    return {
      ...input,
      id,
      ownerId: uid,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${COLLECTION_NAME}/${id}`);
    throw error;
  }
}

export async function deleteForecastAdjustmentRecord(adjustmentId: string): Promise<void> {
  const docRef = doc(db, COLLECTION_NAME, adjustmentId);
  try {
    await deleteDoc(docRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${COLLECTION_NAME}/${adjustmentId}`);
  }
}
