import {
  collection,
  deleteDoc,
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
  CompatibilityRule,
  CompatibilityRuleType,
  CompatibilityStatus,
  ProductFormulationMapping,
  ProductRotationLimitMapping,
} from '../types';
import {
  DEFAULT_FORMULATION_MATRIX_ENTRIES,
  buildFormulationPairKey,
  getFirestoreMatrixRuleId,
} from '../data/formulationMatrix';
import {
  DEFAULT_ACTIVE_INGREDIENT_ENTRIES,
  ParsedCompatibilityCsvRule,
  getFirestoreAiRuleId,
  hashActiveIngredientPair,
  isBuiltInCompatibilityRuleId,
} from '../data/activeIngredientRules';
import {
  DEFAULT_MAX_APPLICATIONS_PER_ROTATION,
  getActiveIngredientPairKey,
  MAX_ALLOWED_APPLICATIONS_LIMIT,
  normalizeFormulationCode,
} from './compatibilityService';

const RULES_COLLECTION = 'compatibility_rules';
const FORMULATIONS_COLLECTION = 'product_formulations';
const ROTATION_LIMITS_COLLECTION = 'product_rotation_limits';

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

const COMPATIBILITY_QUERY_LIMIT = 500;

function mapCompatibilityRulesSnapshot(snapshot: QuerySnapshot<DocumentData>): CompatibilityRule[] {
  const items = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const rule: CompatibilityRule = {
      id: docSnap.id,
      ruleType:
        data.ruleType === 'formulation' ? 'formulation' : 'active_ingredient',
      itemA: String(data.itemA || ''),
      itemB: String(data.itemB || ''),
      status:
        data.status === 'incompatible' || data.status === 'conditional'
          ? data.status
          : 'compatible',
      note: typeof data.note === 'string' && data.note.trim() ? data.note : undefined,
    };
    return {
      rule,
      createdAtMs: getTimestampMillis(data.createdAt),
    };
  });

  items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return items.map((x) => x.rule);
}

export async function fetchCompatibilityRules(uid: string): Promise<CompatibilityRule[]> {
  const rulesQuery = query(
    collection(db, RULES_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );
  try {
    const snapshot = await getDocs(rulesQuery);
    return mapCompatibilityRulesSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, RULES_COLLECTION);
  }
}

export function subscribeCompatibilityRules(
  uid: string,
  onData: (rules: CompatibilityRule[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const rulesQuery = query(
    collection(db, RULES_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );

  return onSnapshot(
    rulesQuery,
    (snapshot) => {
      onData(mapCompatibilityRulesSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, RULES_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export interface SaveCompatibilityRuleInput {
  id?: string;
  ruleType: CompatibilityRuleType;
  itemA: string;
  itemB: string;
  status: CompatibilityStatus;
  note?: string;
}

export async function saveCompatibilityRule(
  uid: string,
  input: SaveCompatibilityRuleInput
): Promise<CompatibilityRule> {
  const itemA = input.itemA.trim().slice(0, 160);
  const itemB = input.itemB.trim().slice(0, 160);

  if (!itemA || !itemB) {
    throw new Error('Обидва компоненти правила мають бути заповнені.');
  }

  const note = (input.note || '').trim().slice(0, 400);
  const ruleType: CompatibilityRuleType =
    input.ruleType === 'formulation' ? 'formulation' : 'active_ingredient';
  const status: CompatibilityStatus =
    input.status === 'incompatible' || input.status === 'conditional'
      ? input.status
      : 'compatible';

  if (input.id && !isBuiltInCompatibilityRuleId(input.id)) {
    const docPath = `${RULES_COLLECTION}/${input.id}`;
    const updatePayload: Record<string, unknown> = {
      ruleType,
      itemA,
      itemB,
      status,
      note,
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(doc(db, RULES_COLLECTION, input.id), updatePayload);
      return {
        id: input.id,
        ruleType,
        itemA,
        itemB,
        status,
        note: note || undefined,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const ruleId = `rule_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${RULES_COLLECTION}/${ruleId}`;

  const createPayload: Record<string, unknown> = {
    ownerId: uid,
    ruleType,
    itemA,
    itemB,
    status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (note) {
    createPayload.note = note;
  }

  try {
    await setDoc(doc(db, RULES_COLLECTION, ruleId), createPayload);
    return {
      id: ruleId,
      ruleType,
      itemA,
      itemB,
      status,
      note: note || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function seedFormulationMatrixRules(
  uid: string,
  existingRules: CompatibilityRule[],
  overwriteExisting: boolean = false
): Promise<number> {
  const existingFormulationByPair = new Map<string, CompatibilityRule[]>();
  existingRules
    .filter((r) => r.ruleType === 'formulation')
    .forEach((r) => {
      const normA = normalizeFormulationCode(r.itemA) || r.itemA.trim().toUpperCase();
      const normB = normalizeFormulationCode(r.itemB) || r.itemB.trim().toUpperCase();
      const pairKey = buildFormulationPairKey(normA, normB);
      const list = existingFormulationByPair.get(pairKey) || [];
      list.push(r);
      existingFormulationByPair.set(pairKey, list);
    });

  const existingById = new Set(existingRules.map((r) => r.id));

  let batch = writeBatch(db);
  let opsInBatch = 0;
  let writtenCount = 0;

  const commitAndResetBatch = async () => {
    if (opsInBatch === 0) return;
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, RULES_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  const ensureBatchSpace = async (needed: number) => {
    if (opsInBatch + needed > 400) {
      await commitAndResetBatch();
    }
  };

  for (const entry of DEFAULT_FORMULATION_MATRIX_ENTRIES) {
    const pairKey = buildFormulationPairKey(entry.rule.itemA, entry.rule.itemB);
    const existingForPair = existingFormulationByPair.get(pairKey) || [];
    const targetDocId = getFirestoreMatrixRuleId(uid, entry.asciiA, entry.asciiB);

    if (!overwriteExisting && existingForPair.length > 0) {
      continue;
    }

    if (overwriteExisting && existingForPair.length > 0) {
      // Remove any custom-ID duplicates that are not the canonical deterministic matrix doc ID
      for (const oldRule of existingForPair) {
        if (oldRule.id !== targetDocId) {
          await ensureBatchSpace(1);
          batch.delete(doc(db, RULES_COLLECTION, oldRule.id));
          opsInBatch += 1;
        }
      }
    }

    if (existingById.has(targetDocId)) {
      await ensureBatchSpace(1);
      batch.update(doc(db, RULES_COLLECTION, targetDocId), {
        ruleType: 'formulation',
        itemA: entry.rule.itemA,
        itemB: entry.rule.itemB,
        status: entry.rule.status,
        note: entry.rule.note || '',
        updatedAt: serverTimestamp(),
      });
      opsInBatch += 1;
      writtenCount += 1;
    } else {
      await ensureBatchSpace(1);
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        ruleType: 'formulation',
        itemA: entry.rule.itemA,
        itemB: entry.rule.itemB,
        status: entry.rule.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (entry.rule.note) {
        createPayload.note = entry.rule.note;
      }
      batch.set(doc(db, RULES_COLLECTION, targetDocId), createPayload);
      opsInBatch += 1;
      writtenCount += 1;
    }
  }

  await commitAndResetBatch();
  return writtenCount;
}

export async function seedActiveIngredientRules(
  uid: string,
  existingRules: CompatibilityRule[],
  overwriteExisting: boolean = false
): Promise<number> {
  const existingAiByPair = new Map<string, CompatibilityRule[]>();
  existingRules
    .filter((r) => r.ruleType === 'active_ingredient')
    .forEach((r) => {
      const pairKey = getActiveIngredientPairKey(r.itemA, r.itemB);
      const list = existingAiByPair.get(pairKey) || [];
      list.push(r);
      existingAiByPair.set(pairKey, list);
    });

  const existingById = new Set(existingRules.map((r) => r.id));

  let batch = writeBatch(db);
  let opsInBatch = 0;
  let writtenCount = 0;

  const commitAndResetBatch = async () => {
    if (opsInBatch === 0) return;
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, RULES_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  const ensureBatchSpace = async (needed: number) => {
    if (opsInBatch + needed > 400) {
      await commitAndResetBatch();
    }
  };

  for (const entry of DEFAULT_ACTIVE_INGREDIENT_ENTRIES) {
    const pairKey = getActiveIngredientPairKey(entry.rule.itemA, entry.rule.itemB);
    const existingForPair = existingAiByPair.get(pairKey) || [];
    const targetDocId = getFirestoreAiRuleId(uid, entry.pairHash);

    if (!overwriteExisting && existingForPair.length > 0) {
      continue;
    }

    if (overwriteExisting && existingForPair.length > 0) {
      for (const oldRule of existingForPair) {
        if (oldRule.id !== targetDocId) {
          await ensureBatchSpace(1);
          batch.delete(doc(db, RULES_COLLECTION, oldRule.id));
          opsInBatch += 1;
        }
      }
    }

    if (existingById.has(targetDocId)) {
      await ensureBatchSpace(1);
      batch.update(doc(db, RULES_COLLECTION, targetDocId), {
        ruleType: 'active_ingredient',
        itemA: entry.rule.itemA.slice(0, 160),
        itemB: entry.rule.itemB.slice(0, 160),
        status: entry.rule.status,
        note: (entry.rule.note || '').slice(0, 400),
        updatedAt: serverTimestamp(),
      });
      opsInBatch += 1;
      writtenCount += 1;
    } else {
      await ensureBatchSpace(1);
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        ruleType: 'active_ingredient',
        itemA: entry.rule.itemA.slice(0, 160),
        itemB: entry.rule.itemB.slice(0, 160),
        status: entry.rule.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (entry.rule.note) {
        createPayload.note = entry.rule.note.slice(0, 400);
      }
      batch.set(doc(db, RULES_COLLECTION, targetDocId), createPayload);
      opsInBatch += 1;
      writtenCount += 1;
    }
  }

  await commitAndResetBatch();
  return writtenCount;
}

export async function importActiveIngredientRulesBatch(
  uid: string,
  existingRules: CompatibilityRule[],
  parsedRules: ParsedCompatibilityCsvRule[]
): Promise<number> {
  if (parsedRules.length === 0) return 0;

  const existingByPair = new Map<string, CompatibilityRule>();
  existingRules
    .filter((r) => r.ruleType === 'active_ingredient')
    .forEach((r) => {
      existingByPair.set(getActiveIngredientPairKey(r.itemA, r.itemB), r);
    });

  let batch = writeBatch(db);
  let opsInBatch = 0;
  let writtenCount = 0;

  const commitAndResetBatch = async () => {
    if (opsInBatch === 0) return;
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, RULES_COLLECTION);
    }
    batch = writeBatch(db);
    opsInBatch = 0;
  };

  const ensureBatchSpace = async (needed: number) => {
    if (opsInBatch + needed > 400) {
      await commitAndResetBatch();
    }
  };

  const seenPairsInBatch = new Set<string>();

  for (const row of parsedRules) {
    const itemA = row.itemA.trim().slice(0, 160);
    const itemB = row.itemB.trim().slice(0, 160);
    if (!itemA || !itemB) continue;

    const pairKey = getActiveIngredientPairKey(itemA, itemB);
    if (seenPairsInBatch.has(pairKey)) continue;
    seenPairsInBatch.add(pairKey);

    const existing = existingByPair.get(pairKey);
    const note = (row.note || '').trim().slice(0, 400);

    await ensureBatchSpace(1);
    if (existing && !isBuiltInCompatibilityRuleId(existing.id)) {
      batch.update(doc(db, RULES_COLLECTION, existing.id), {
        ruleType: 'active_ingredient',
        itemA,
        itemB,
        status: row.status,
        note,
        updatedAt: serverTimestamp(),
      });
    } else {
      const pairHash = hashActiveIngredientPair(itemA, itemB);
      const targetDocId = getFirestoreAiRuleId(uid, pairHash);
      const createPayload: Record<string, unknown> = {
        ownerId: uid,
        ruleType: 'active_ingredient',
        itemA,
        itemB,
        status: row.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (note) {
        createPayload.note = note;
      }
      batch.set(doc(db, RULES_COLLECTION, targetDocId), createPayload);
    }
    opsInBatch += 1;
    writtenCount += 1;
  }

  await commitAndResetBatch();
  return writtenCount;
}

export async function deleteCompatibilityRule(ruleId: string): Promise<void> {
  const docPath = `${RULES_COLLECTION}/${ruleId}`;
  try {
    await deleteDoc(doc(db, RULES_COLLECTION, ruleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function mapFormulationsSnapshot(
  snapshot: QuerySnapshot<DocumentData>
): ProductFormulationMapping[] {
  const mappings: ProductFormulationMapping[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    return {
      id: docSnap.id,
      productName: String(data.productName || ''),
      formulation: String(data.formulation || ''),
    };
  });
  mappings.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  return mappings;
}

export async function fetchProductFormulations(
  uid: string
): Promise<ProductFormulationMapping[]> {
  const formulationsQuery = query(
    collection(db, FORMULATIONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );
  try {
    const snapshot = await getDocs(formulationsQuery);
    return mapFormulationsSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, FORMULATIONS_COLLECTION);
  }
}

export function subscribeProductFormulations(
  uid: string,
  onData: (mappings: ProductFormulationMapping[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const formulationsQuery = query(
    collection(db, FORMULATIONS_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );

  return onSnapshot(
    formulationsQuery,
    (snapshot) => {
      onData(mapFormulationsSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, FORMULATIONS_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export async function saveProductFormulation(
  uid: string,
  productName: string,
  formulation: string,
  existingMappingId?: string
): Promise<ProductFormulationMapping> {
  const cleanName = productName.trim().slice(0, 160);
  const cleanFormulation = formulation.trim().slice(0, 40);

  if (!cleanName || !cleanFormulation) {
    throw new Error('Назва препарату та формуляція обов’язкові.');
  }

  if (existingMappingId) {
    const docPath = `${FORMULATIONS_COLLECTION}/${existingMappingId}`;
    try {
      await updateDoc(doc(db, FORMULATIONS_COLLECTION, existingMappingId), {
        productName: cleanName,
        formulation: cleanFormulation,
        updatedAt: serverTimestamp(),
      });
      return {
        id: existingMappingId,
        productName: cleanName,
        formulation: cleanFormulation,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const mappingId = `pf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${FORMULATIONS_COLLECTION}/${mappingId}`;

  try {
    await setDoc(doc(db, FORMULATIONS_COLLECTION, mappingId), {
      ownerId: uid,
      productName: cleanName,
      formulation: cleanFormulation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: mappingId,
      productName: cleanName,
      formulation: cleanFormulation,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteProductFormulation(mappingId: string): Promise<void> {
  const docPath = `${FORMULATIONS_COLLECTION}/${mappingId}`;
  try {
    await deleteDoc(doc(db, FORMULATIONS_COLLECTION, mappingId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

function mapRotationLimitsSnapshot(
  snapshot: QuerySnapshot<DocumentData>
): ProductRotationLimitMapping[] {
  const limits: ProductRotationLimitMapping[] = snapshot.docs.map((docSnap) => {
    const data = docSnap.data();
    const rawMax = Number(data.maxApplications);
    const sanitizedMax = Number.isFinite(rawMax) && rawMax >= 1
      ? Math.min(MAX_ALLOWED_APPLICATIONS_LIMIT, Math.round(rawMax))
      : DEFAULT_MAX_APPLICATIONS_PER_ROTATION;
    return {
      id: docSnap.id,
      productName: String(data.productName || ''),
      maxApplications: sanitizedMax,
    };
  });
  limits.sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
  return limits;
}

export async function fetchProductRotationLimits(
  uid: string
): Promise<ProductRotationLimitMapping[]> {
  const limitsQuery = query(
    collection(db, ROTATION_LIMITS_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );
  try {
    const snapshot = await getDocs(limitsQuery);
    return mapRotationLimitsSnapshot(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ROTATION_LIMITS_COLLECTION);
  }
}

export function subscribeProductRotationLimits(
  uid: string,
  onData: (limits: ProductRotationLimitMapping[]) => void,
  onError?: (error: unknown) => void
): () => void {
  const limitsQuery = query(
    collection(db, ROTATION_LIMITS_COLLECTION),
    where('ownerId', '==', uid),
    limit(COMPATIBILITY_QUERY_LIMIT)
  );

  return onSnapshot(
    limitsQuery,
    (snapshot) => {
      onData(mapRotationLimitsSnapshot(snapshot));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, ROTATION_LIMITS_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export async function saveProductRotationLimit(
  uid: string,
  productName: string,
  maxApplications: number,
  existingMappingId?: string
): Promise<ProductRotationLimitMapping> {
  const cleanName = productName.trim().slice(0, 160);
  const sanitizedMax = Number.isFinite(maxApplications)
    ? Math.max(1, Math.min(MAX_ALLOWED_APPLICATIONS_LIMIT, Math.round(maxApplications)))
    : DEFAULT_MAX_APPLICATIONS_PER_ROTATION;

  if (!cleanName) {
    throw new Error('Назва препарату обов’язкова.');
  }

  if (existingMappingId) {
    const docPath = `${ROTATION_LIMITS_COLLECTION}/${existingMappingId}`;
    try {
      await updateDoc(doc(db, ROTATION_LIMITS_COLLECTION, existingMappingId), {
        productName: cleanName,
        maxApplications: sanitizedMax,
        updatedAt: serverTimestamp(),
      });
      return {
        id: existingMappingId,
        productName: cleanName,
        maxApplications: sanitizedMax,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  const limitId = `prl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const docPath = `${ROTATION_LIMITS_COLLECTION}/${limitId}`;

  try {
    await setDoc(doc(db, ROTATION_LIMITS_COLLECTION, limitId), {
      ownerId: uid,
      productName: cleanName,
      maxApplications: sanitizedMax,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: limitId,
      productName: cleanName,
      maxApplications: sanitizedMax,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, docPath);
  }
}

export async function deleteProductRotationLimit(limitId: string): Promise<void> {
  const docPath = `${ROTATION_LIMITS_COLLECTION}/${limitId}`;
  try {
    await deleteDoc(doc(db, ROTATION_LIMITS_COLLECTION, limitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}
