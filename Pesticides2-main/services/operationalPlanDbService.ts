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
  if (treatment.isAddedOperationally || treatment.isCancelled || treatment.isInterimTreatment) {
    return true;
  }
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
  customOperationalName?: string,
  fieldLinkOverride?: { fieldId?: string; seasonId?: string }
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

  const resolvedFieldId =
    fieldLinkOverride && 'fieldId' in fieldLinkOverride
      ? fieldLinkOverride.fieldId
      : basePlan.fieldId;
  const resolvedSeasonId =
    fieldLinkOverride && 'seasonId' in fieldLinkOverride
      ? fieldLinkOverride.seasonId
      : basePlan.seasonId;

  return {
    farmId: basePlan.farmId,
    fieldId: resolvedFieldId,
    seasonId: resolvedFieldId ? resolvedSeasonId : undefined,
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
    harvestDateOverride: basePlan.harvestDateOverride,
    isPreCare: Boolean(basePlan.isPreCare),
    isAdamaOnly: Boolean(basePlan.isAdamaOnly),
    isUaLawOnly: Boolean(basePlan.isUaLawOnly),
    isEuLawOnly: Boolean(basePlan.isEuLawOnly),
    plan: operationalTreatments,
  };
}

function stableCanonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableCanonicalJson(item)).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${stableCanonicalJson(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function normalizeComparableBaseFields(planLike: {
  cropType: CropType;
  plotType: PlotType;
  fieldName?: string;
  hybridName?: string;
  sowingDate?: string;
  area: number;
  areaUnit: 'соток' | 'га';
  period?: number;
  harvestDateOverride?: string;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
}) {
  const cropType = String(planLike.cropType || '').trim().slice(0, 80);
  const plotType: PlotType = planLike.plotType === 'home' ? 'home' : 'field';
  const fieldName = ((planLike.fieldName || '').trim() || cropType).slice(0, 120);
  const hybridName = (planLike.hybridName || '').trim().slice(0, 120);
  const rawDate = (planLike.sowingDate || '').trim();
  const sowingDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : '';
  const rawHarvest = (planLike.harvestDateOverride || '').trim();
  const harvestDateOverride = /^\d{4}-\d{2}-\d{2}$/.test(rawHarvest) ? rawHarvest : '';
  const area = Number(planLike.area) || 0;
  const areaUnit: 'соток' | 'га' = planLike.areaUnit === 'соток' ? 'соток' : 'га';
  const period =
    typeof planLike.period === 'number' && Number.isFinite(planLike.period)
      ? Math.min(365, Math.max(21, Math.round(planLike.period)))
      : null;

  return {
    cropType,
    plotType,
    fieldName,
    hybridName,
    sowingDate,
    harvestDateOverride,
    area,
    areaUnit,
    period,
    isPreCare: Boolean(planLike.isPreCare),
    isAdamaOnly: Boolean(planLike.isAdamaOnly),
    isUaLawOnly: Boolean(planLike.isUaLawOnly),
    isEuLawOnly: Boolean(planLike.isEuLawOnly),
  };
}

export function getBasePlanSyncSignature(basePlan: SavedPlan): string {
  const meta = normalizeComparableBaseFields(basePlan);
  const sanitizedTreatments = sanitizeBaseTreatmentList(basePlan.plan || []);
  return `${stableCanonicalJson(meta)}::${stableCanonicalJson(sanitizedTreatments)}`;
}

export function isOperationalBaseOutOfSync(
  opPlan: OperationalPlan,
  basePlan: SavedPlan
): boolean {
  const baseMeta = normalizeComparableBaseFields(basePlan);
  const opMeta = normalizeComparableBaseFields(opPlan);

  // If base doesn't specify a valid sowingDate, don't compare sowingDate against fallback
  if (!baseMeta.sowingDate) {
    opMeta.sowingDate = '';
  }

  if (stableCanonicalJson(baseMeta) !== stableCanonicalJson(opMeta)) {
    return true;
  }

  const baseTreatmentsSig = stableCanonicalJson(sanitizeBaseTreatmentList(basePlan.plan || []));
  const opSnapshotSig = stableCanonicalJson(sanitizeBaseTreatmentList(opPlan.basePlanSnapshot || []));
  return baseTreatmentsSig !== opSnapshotSig;
}

export function syncOperationalPlanWithBase(
  existingOp: OperationalPlan,
  updatedBase: SavedPlan
): Omit<OperationalPlan, 'id'> {
  const nextBaseSnapshot = sanitizeBaseTreatmentList(updatedBase.plan || []);
  const nextCropType = updatedBase.cropType;
  const nextPlotType: PlotType = updatedBase.plotType === 'home' ? 'home' : 'field';
  const nextFieldName = ((updatedBase.fieldName || '').trim() || nextCropType).slice(0, 120);
  const rawSowingDate = (updatedBase.sowingDate || '').trim();
  const nextSowingDate = /^\d{4}-\d{2}-\d{2}$/.test(rawSowingDate)
    ? rawSowingDate
    : existingOp.sowingDate || getTodayDateISO();
  const nextHybridName = (updatedBase.hybridName || '').trim().slice(0, 120) || undefined;
  const nextArea = Number(updatedBase.area) || existingOp.area;
  const nextAreaUnit: 'соток' | 'га' = updatedBase.areaUnit === 'соток' ? 'соток' : 'га';
  const nextPeriod =
    typeof updatedBase.period === 'number' && Number.isFinite(updatedBase.period)
      ? Math.min(365, Math.max(21, Math.round(updatedBase.period)))
      : undefined;
  const rawHarvestOverride = (updatedBase.harvestDateOverride || '').trim();
  const nextHarvestDateOverride = /^\d{4}-\d{2}-\d{2}$/.test(rawHarvestOverride)
    ? rawHarvestOverride
    : undefined;

  const prevDefaultFieldName = (existingOp.fieldName || '').trim();
  const currentOpName = (existingOp.operationalName || '').trim();
  const shouldUpdateOpName =
    !currentOpName ||
    currentOpName === prevDefaultFieldName ||
    currentOpName === existingOp.cropType;
  const nextOperationalName = shouldUpdateOpName
    ? nextFieldName.slice(0, 140)
    : currentOpName.slice(0, 140);

  const existingTreatments = existingOp.plan || [];
  const usedExistingIndices = new Set<number>();

  // Pass 1: match by exact baseTreatmentIndex + baseTreatmentNumber
  const matchedByBaseIdx = new Map<number, number>();
  nextBaseSnapshot.forEach((baseTr, baseIdx) => {
    const foundIdx = existingTreatments.findIndex(
      (opTr, opIdx) =>
        !usedExistingIndices.has(opIdx) &&
        !opTr.isAddedOperationally &&
        opTr.baseTreatmentIndex === baseIdx &&
        (opTr.baseTreatmentNumber ?? opTr.treatmentNumber) === baseTr.treatmentNumber
    );
    if (foundIdx >= 0) {
      usedExistingIndices.add(foundIdx);
      matchedByBaseIdx.set(baseIdx, foundIdx);
    }
  });

  // Pass 2: match remaining base treatments by baseTreatmentNumber / treatmentNumber in order
  nextBaseSnapshot.forEach((baseTr, baseIdx) => {
    if (matchedByBaseIdx.has(baseIdx)) return;
    const foundIdx = existingTreatments.findIndex(
      (opTr, opIdx) =>
        !usedExistingIndices.has(opIdx) &&
        !opTr.isAddedOperationally &&
        (opTr.baseTreatmentNumber ?? opTr.treatmentNumber) === baseTr.treatmentNumber
    );
    if (foundIdx >= 0) {
      usedExistingIndices.add(foundIdx);
      matchedByBaseIdx.set(baseIdx, foundIdx);
    }
  });

  const usedOpIds = new Set<string>();
  const makeUniqueOpId = (preferred: string | undefined, baseIdx: number, trNum: number): string => {
    const baseCandidate =
      preferred && preferred.trim() ? preferred.trim().slice(0, 80) : `op_tr_${baseIdx}_${trNum}`;
    if (!usedOpIds.has(baseCandidate)) {
      usedOpIds.add(baseCandidate);
      return baseCandidate;
    }
    let counter = 2;
    while (usedOpIds.has(`${baseCandidate}_${counter}`)) {
      counter += 1;
    }
    const unique = `${baseCandidate}_${counter}`.slice(0, 80);
    usedOpIds.add(unique);
    return unique;
  };

  const syncedBaseTreatments: OperationalTreatment[] = nextBaseSnapshot.map((baseTr, baseIdx) => {
    const matchedOpIdx = matchedByBaseIdx.get(baseIdx);
    if (matchedOpIdx === undefined) {
      return {
        ...JSON.parse(JSON.stringify(baseTr)),
        operationalId: makeUniqueOpId(undefined, baseIdx, baseTr.treatmentNumber),
        baseTreatmentIndex: baseIdx,
        baseTreatmentNumber: baseTr.treatmentNumber,
        status: 'planned' as OperationalTreatmentStatus,
      };
    }

    const existingTr = JSON.parse(JSON.stringify(existingTreatments[matchedOpIdx])) as OperationalTreatment;
    const opId = makeUniqueOpId(existingTr.operationalId, baseIdx, baseTr.treatmentNumber);

    // Keep factual executed treatments intact, updating only base index mapping
    if (existingTr.status === 'executed' || existingTr.status === 'executed_modified') {
      return {
        ...existingTr,
        operationalId: opId,
        baseTreatmentIndex: baseIdx,
        baseTreatmentNumber: baseTr.treatmentNumber,
      };
    }

    // Keep operational overrides on planned_modified treatments and re-verify against new base snapshot
    if (existingTr.status === 'planned_modified') {
      const updatedOpTr: OperationalTreatment = {
        ...existingTr,
        operationalId: opId,
        treatmentNumber: baseTr.treatmentNumber,
        baseTreatmentIndex: baseIdx,
        baseTreatmentNumber: baseTr.treatmentNumber,
      };
      const stillModified = isTreatmentModifiedFromBase(
        updatedOpTr,
        nextBaseSnapshot,
        nextPlotType,
        nextSowingDate,
        nextCropType
      );
      updatedOpTr.status = stillModified ? 'planned_modified' : 'planned';
      return updatedOpTr;
    }

    // Unmodified planned treatment -> synchronize directly with updated base treatment
    return {
      ...JSON.parse(JSON.stringify(baseTr)),
      operationalId: opId,
      baseTreatmentIndex: baseIdx,
      baseTreatmentNumber: baseTr.treatmentNumber,
      status: 'planned' as OperationalTreatmentStatus,
    };
  });

  // Preserve operationally-added treatments and already-executed treatments even if removed from base
  const preservedExtras: OperationalTreatment[] = [];
  existingTreatments.forEach((opTr, opIdx) => {
    if (usedExistingIndices.has(opIdx)) return;
    const isExecuted = opTr.status === 'executed' || opTr.status === 'executed_modified';
    if (!opTr.isAddedOperationally && !isExecuted) {
      // Unexecuted base-derived treatment deleted from base -> remove from operational schedule
      return;
    }
    const clone = JSON.parse(JSON.stringify(opTr)) as OperationalTreatment;
    clone.operationalId = makeUniqueOpId(clone.operationalId, opIdx, clone.treatmentNumber);
    delete clone.baseTreatmentIndex;
    delete clone.baseTreatmentNumber;
    if (!isExecuted) {
      clone.status = 'planned_modified';
    }
    preservedExtras.push(clone);
  });

  return {
    farmId: updatedBase.farmId ?? existingOp.farmId,
    fieldId: updatedBase.fieldId || existingOp.fieldId,
    seasonId: updatedBase.seasonId || existingOp.seasonId,
    basePlanId: updatedBase.id,
    basePlanSnapshot: nextBaseSnapshot,
    operationalName: nextOperationalName,
    cropType: nextCropType,
    plotType: nextPlotType,
    area: nextArea,
    areaUnit: nextAreaUnit,
    sowingDate: nextSowingDate,
    fieldName: nextFieldName,
    hybridName: nextHybridName,
    period: nextPeriod,
    harvestDateOverride: nextHarvestDateOverride,
    isPreCare: Boolean(updatedBase.isPreCare),
    isAdamaOnly: Boolean(updatedBase.isAdamaOnly),
    isUaLawOnly: Boolean(updatedBase.isUaLawOnly),
    isEuLawOnly: Boolean(updatedBase.isEuLawOnly),
    plan: [...syncedBaseTreatments, ...preservedExtras],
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
    if (t.isInterimTreatment) {
      clean.isInterimTreatment = true;
    }
    if (typeof t.interimFieldName === 'string' && t.interimFieldName.trim()) {
      clean.interimFieldName = t.interimFieldName.trim().slice(0, 120);
    }
    if (typeof t.interimCropType === 'string' && t.interimCropType.trim()) {
      clean.interimCropType = t.interimCropType.trim().slice(0, 80) as CropType;
    }
    if (typeof t.interimArea === 'number' && Number.isFinite(t.interimArea) && t.interimArea > 0) {
      clean.interimArea = Math.min(1000000, Math.round(t.interimArea * 1000) / 1000);
    }
    if (t.interimAreaUnit === 'соток' || t.interimAreaUnit === 'га') {
      clean.interimAreaUnit = t.interimAreaUnit;
    }
    if (t.interimPlotType === 'home' || t.interimPlotType === 'field') {
      clean.interimPlotType = t.interimPlotType;
    }
    if (typeof t.procurementRequestId === 'string' && t.procurementRequestId.trim()) {
      clean.procurementRequestId = t.procurementRequestId.trim().slice(0, 128);
    }
    if (Array.isArray(t.stockDeductions) && t.stockDeductions.length > 0) {
      const allowedUnits = new Set(['л', 'кг', 'г', 'мл']);
      const validDeductions = t.stockDeductions
        .filter(
          (d) =>
            d &&
            typeof d.productName === 'string' &&
            d.productName.trim().length > 0 &&
            typeof d.quantity === 'number' &&
            Number.isFinite(d.quantity) &&
            d.quantity > 0 &&
            allowedUnits.has(d.unit)
        )
        .slice(0, 20)
        .map((d) => ({
          productName: d.productName.trim().slice(0, 160),
          quantity: Math.round(d.quantity * 1000) / 1000,
          unit: d.unit,
        }));
      if (validDeductions.length > 0) {
        clean.stockDeductions = validDeductions;
      }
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
    isUaLawOnly: Boolean(input.isUaLawOnly),
    isEuLawOnly: Boolean(input.isEuLawOnly),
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
  const plansQuery = query(
    collection(db, COLLECTION_NAME),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    plansQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const opPlan: OperationalPlan = {
          id: docSnap.id,
          farmId: typeof data.farmId === 'string' && data.farmId ? data.farmId : undefined,
          fieldId: typeof data.fieldId === 'string' && data.fieldId ? data.fieldId : undefined,
          seasonId: typeof data.seasonId === 'string' && data.seasonId ? data.seasonId : undefined,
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
          harvestDateOverride:
            typeof data.harvestDateOverride === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(data.harvestDateOverride)
              ? data.harvestDateOverride
              : undefined,
          isPreCare: typeof data.isPreCare === 'boolean' ? data.isPreCare : undefined,
          isAdamaOnly: typeof data.isAdamaOnly === 'boolean' ? data.isAdamaOnly : undefined,
          isUaLawOnly: typeof data.isUaLawOnly === 'boolean' ? data.isUaLawOnly : undefined,
          isEuLawOnly: typeof data.isEuLawOnly === 'boolean' ? data.isEuLawOnly : undefined,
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
      farmId: sanitized.farmId as string | undefined,
      fieldId: sanitized.fieldId as string | undefined,
      seasonId: sanitized.seasonId as string | undefined,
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
      harvestDateOverride: sanitized.harvestDateOverride as string | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      isUaLawOnly: sanitized.isUaLawOnly as boolean,
      isEuLawOnly: sanitized.isEuLawOnly as boolean,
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
    isUaLawOnly: sanitized.isUaLawOnly,
    isEuLawOnly: sanitized.isEuLawOnly,
    plan: sanitized.plan,
    farmId: sanitized.farmId ? sanitized.farmId : deleteField(),
    fieldId: sanitized.fieldId ? sanitized.fieldId : deleteField(),
    seasonId: sanitized.seasonId ? sanitized.seasonId : deleteField(),
    operationalName: sanitized.operationalName ? sanitized.operationalName : deleteField(),
    hybridName: sanitized.hybridName ? sanitized.hybridName : deleteField(),
    period: typeof sanitized.period === 'number' ? sanitized.period : deleteField(),
    harvestDateOverride: sanitized.harvestDateOverride
      ? sanitized.harvestDateOverride
      : deleteField(),
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, COLLECTION_NAME, operationalPlanId), updatePayload);
    return {
      id: operationalPlanId,
      farmId: sanitized.farmId as string | undefined,
      fieldId: sanitized.fieldId as string | undefined,
      seasonId: sanitized.seasonId as string | undefined,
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
      harvestDateOverride: sanitized.harvestDateOverride as string | undefined,
      isPreCare: sanitized.isPreCare as boolean,
      isAdamaOnly: sanitized.isAdamaOnly as boolean,
      isUaLawOnly: sanitized.isUaLawOnly as boolean,
      isEuLawOnly: sanitized.isEuLawOnly as boolean,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export async function linkOperationalPlanToFieldSeason(
  operationalPlanId: string,
  fieldId?: string,
  seasonId?: string
): Promise<void> {
  const docPath = `${COLLECTION_NAME}/${operationalPlanId}`;
  const cleanFieldId = (fieldId || '').trim();
  const cleanSeasonId = (seasonId || '').trim();
  if (cleanFieldId && !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanFieldId)) {
    throw new Error('Некоректний ідентифікатор поля.');
  }
  if (cleanSeasonId && !/^[a-zA-Z0-9_\-]{1,128}$/.test(cleanSeasonId)) {
    throw new Error('Некоректний ідентифікатор сезону.');
  }

  try {
    await updateDoc(doc(db, COLLECTION_NAME, operationalPlanId), {
      fieldId: cleanFieldId ? cleanFieldId : deleteField(),
      seasonId: cleanFieldId && cleanSeasonId ? cleanSeasonId : deleteField(),
      updatedAt: serverTimestamp(),
    });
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
