import {
  CompatibilityRule,
  CustomProductEntry,
  OperationalPlan,
  PlotType,
  ProcurementRequest,
  ProductFormulationMapping,
  ProductPriceEntry,
  ProductRotationLimitMapping,
  ProductStockEntry,
  ProtectionTemplate,
  SavedPlan,
  UpdateUserProfileInput,
  UserProfile,
} from '../types';
import { createProtectionPlan } from './planDbService';
import { createProtectionTemplate } from './templateDbService';
import {
  saveCompatibilityRule,
  saveProductFormulation,
  saveProductRotationLimit,
} from './compatibilityDbService';
import { saveProductPricesBatch } from './priceDbService';
import { saveProductStock } from './stockDbService';
import { saveCustomProductsBatch } from './productDbService';
import { createOperationalPlan } from './operationalPlanDbService';
import { createProcurementRequest } from './procurementDbService';
import { getSafeExternalHref } from '../utils/safeUrl';
import {
  createFarmProfile,
  DEFAULT_LOCAL_FARM_ID,
  ensureDefaultFarmProfile,
  getLocalFarmProfiles,
} from './farmProfileDbService';

const PROFILES_STORAGE_KEY = 'agro_local_profiles_v1';
const ACTIVE_PROFILE_STORAGE_KEY = 'agro_active_local_profile_v1';
const WORKSPACE_STORAGE_PREFIX = 'agro_local_workspace_v1_';
const DEFAULT_LOCAL_PROFILE_ID = 'local_guest';

export interface LocalWorkspaceData {
  savedPlans: SavedPlan[];
  savedTemplates: ProtectionTemplate[];
  compatibilityRules: CompatibilityRule[];
  productFormulations: ProductFormulationMapping[];
  productRotationLimits: ProductRotationLimitMapping[];
  productPrices: ProductPriceEntry[];
  productStock: ProductStockEntry[];
  customProducts: CustomProductEntry[];
  operationalPlans: OperationalPlan[];
  procurementRequests: ProcurementRequest[];
}

export interface LocalProfileExportBundle {
  version: 1;
  exportedAt: string;
  profile: UserProfile;
  workspace: LocalWorkspaceData;
}

export function createEmptyLocalWorkspace(): LocalWorkspaceData {
  return {
    savedPlans: [],
    savedTemplates: [],
    compatibilityRules: [],
    productFormulations: [],
    productRotationLimits: [],
    productPrices: [],
    productStock: [],
    customProducts: [],
    operationalPlans: [],
    procurementRequests: [],
  };
}

function createDefaultLocalProfile(): UserProfile {
  const now = Date.now();
  return {
    uid: DEFAULT_LOCAL_PROFILE_ID,
    email: '',
    displayName: 'Гість (Локальний профіль)',
    defaultAreaUnit: 'га',
    defaultPlotType: 'field',
    createdAtMs: now,
    updatedAtMs: now,
    lastLoginAtMs: now,
  };
}

export function getLocalProfiles(): UserProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(
          (p): p is UserProfile =>
            Boolean(p) &&
            typeof p.uid === 'string' &&
            typeof p.displayName === 'string' &&
            p.displayName.trim().length > 0
        );
      }
    }
  } catch {
    // Fallback to default local profile
  }
  const initial = [createDefaultLocalProfile()];
  saveLocalProfiles(initial);
  return initial;
}

function saveLocalProfiles(profiles: UserProfile[]): void {
  try {
    localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
  } catch (err) {
    console.error('Failed to persist local profiles:', err);
  }
}

export function getActiveLocalProfileId(): string {
  const profiles = getLocalProfiles();
  try {
    const storedId = localStorage.getItem(ACTIVE_PROFILE_STORAGE_KEY);
    if (storedId && profiles.some((p) => p.uid === storedId)) {
      return storedId;
    }
  } catch {
    // ignore storage read errors
  }
  const fallbackId = profiles[0]?.uid || DEFAULT_LOCAL_PROFILE_ID;
  setActiveLocalProfileId(fallbackId);
  return fallbackId;
}

export function setActiveLocalProfileId(uid: string): void {
  try {
    localStorage.setItem(ACTIVE_PROFILE_STORAGE_KEY, uid);
  } catch {
    // ignore storage write errors
  }
}

export function getActiveLocalProfile(): UserProfile {
  const profiles = getLocalProfiles();
  const activeId = getActiveLocalProfileId();
  return profiles.find((p) => p.uid === activeId) || profiles[0] || createDefaultLocalProfile();
}

export function createLocalProfile(input: {
  displayName: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
}): UserProfile {
  const displayName = input.displayName.trim().slice(0, 120);
  if (!displayName) {
    throw new Error("Вкажіть ім'я профілю.");
  }

  const now = Date.now();
  const newProfile: UserProfile = {
    uid: `local_user_${now}_${Math.random().toString(36).slice(2, 7)}`,
    email: '',
    displayName,
    farmName: input.farmName?.trim().slice(0, 140) || undefined,
    roleTitle: input.roleTitle?.trim().slice(0, 100) || undefined,
    region: input.region?.trim().slice(0, 100) || undefined,
    phone: input.phone?.trim().slice(0, 40) || undefined,
    defaultAreaUnit: input.defaultAreaUnit === 'соток' ? 'соток' : 'га',
    defaultPlotType: input.defaultPlotType === 'home' ? 'home' : 'field',
    createdAtMs: now,
    updatedAtMs: now,
    lastLoginAtMs: now,
  };

  const profiles = getLocalProfiles();
  saveLocalProfiles([...profiles, newProfile]);
  setActiveLocalProfileId(newProfile.uid);
  return newProfile;
}

export function updateLocalProfile(uid: string, input: UpdateUserProfileInput): UserProfile {
  const displayName = input.displayName.trim().slice(0, 120);
  if (!displayName) {
    throw new Error("Ім'я профілю не може бути порожнім.");
  }

  const profiles = getLocalProfiles();
  const now = Date.now();
  let updatedProfile: UserProfile | null = null;

  const nextProfiles = profiles.map((p) => {
    if (p.uid !== uid) return p;
    updatedProfile = {
      ...p,
      displayName,
      farmName: input.farmName?.trim().slice(0, 140) || undefined,
      roleTitle: input.roleTitle?.trim().slice(0, 100) || undefined,
      region: input.region?.trim().slice(0, 100) || undefined,
      phone: input.phone?.trim().slice(0, 40) || undefined,
      defaultAreaUnit: input.defaultAreaUnit === 'соток' ? 'соток' : 'га',
      defaultPlotType: input.defaultPlotType === 'home' ? 'home' : 'field',
      updatedAtMs: now,
    };
    return updatedProfile;
  });

  if (!updatedProfile) {
    updatedProfile = {
      uid,
      email: '',
      displayName,
      farmName: input.farmName?.trim().slice(0, 140) || undefined,
      roleTitle: input.roleTitle?.trim().slice(0, 100) || undefined,
      region: input.region?.trim().slice(0, 100) || undefined,
      phone: input.phone?.trim().slice(0, 40) || undefined,
      defaultAreaUnit: input.defaultAreaUnit === 'соток' ? 'соток' : 'га',
      defaultPlotType: input.defaultPlotType === 'home' ? 'home' : 'field',
      createdAtMs: now,
      updatedAtMs: now,
      lastLoginAtMs: now,
    };
    nextProfiles.push(updatedProfile);
  }

  saveLocalProfiles(nextProfiles);
  return updatedProfile;
}

export function deleteLocalProfile(uid: string): UserProfile {
  const profiles = getLocalProfiles();
  if (profiles.length <= 1) {
    throw new Error('Неможливо видалити єдиний локальний профіль.');
  }
  const remaining = profiles.filter((p) => p.uid !== uid);
  saveLocalProfiles(remaining);
  try {
    localStorage.removeItem(`${WORKSPACE_STORAGE_PREFIX}${uid}`);
    localStorage.removeItem(`agro_local_farms_v1_${uid}`);
    localStorage.removeItem(`agro_active_farm_id_v1_${uid}`);
  } catch {
    // ignore storage delete error
  }
  const nextActive = remaining[0] || createDefaultLocalProfile();
  setActiveLocalProfileId(nextActive.uid);
  return nextActive;
}

export function loadLocalWorkspaceData(profileUid: string): LocalWorkspaceData {
  const empty = createEmptyLocalWorkspace();
  try {
    const raw = localStorage.getItem(`${WORKSPACE_STORAGE_PREFIX}${profileUid}`);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceData>;
    return {
      savedPlans: Array.isArray(parsed.savedPlans) ? parsed.savedPlans : [],
      savedTemplates: Array.isArray(parsed.savedTemplates) ? parsed.savedTemplates : [],
      compatibilityRules: Array.isArray(parsed.compatibilityRules)
        ? parsed.compatibilityRules
        : [],
      productFormulations: Array.isArray(parsed.productFormulations)
        ? parsed.productFormulations
        : [],
      productRotationLimits: Array.isArray(parsed.productRotationLimits)
        ? parsed.productRotationLimits
        : [],
      productPrices: Array.isArray(parsed.productPrices) ? parsed.productPrices : [],
      productStock: Array.isArray(parsed.productStock) ? parsed.productStock : [],
      customProducts: Array.isArray(parsed.customProducts) ? parsed.customProducts : [],
      operationalPlans: Array.isArray(parsed.operationalPlans) ? parsed.operationalPlans : [],
      procurementRequests: Array.isArray(parsed.procurementRequests)
        ? parsed.procurementRequests
        : [],
    };
  } catch {
    return empty;
  }
}

export function saveLocalWorkspaceData(
  profileUid: string,
  data: LocalWorkspaceData
): { ok: boolean; quotaExceeded?: boolean } {
  try {
    localStorage.setItem(`${WORKSPACE_STORAGE_PREFIX}${profileUid}`, JSON.stringify(data));
    return { ok: true };
  } catch (err) {
    const quotaExceeded =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22 ||
        err.code === 1014);
    console.error('Failed to save local workspace data:', err);
    return { ok: false, quotaExceeded };
  }
}

export function clearLocalWorkspaceData(profileUid: string): void {
  try {
    localStorage.removeItem(`${WORKSPACE_STORAGE_PREFIX}${profileUid}`);
  } catch {
    // ignore
  }
}

export function countLocalWorkspaceRecords(data: LocalWorkspaceData): number {
  return (
    data.savedPlans.length +
    data.savedTemplates.length +
    data.compatibilityRules.length +
    data.productFormulations.length +
    data.productRotationLimits.length +
    data.productPrices.length +
    data.productStock.length +
    data.customProducts.length +
    data.operationalPlans.length +
    data.procurementRequests.length
  );
}

export function buildLocalProfileExportBundle(
  profile: UserProfile,
  workspace: LocalWorkspaceData
): LocalProfileExportBundle {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile,
    workspace,
  };
}

export function parseLocalProfileImportBundle(rawJson: string): LocalProfileExportBundle {
  const parsed = JSON.parse(rawJson) as Partial<LocalProfileExportBundle>;
  if (!parsed || typeof parsed !== 'object' || !parsed.workspace || !parsed.profile) {
    throw new Error('Невірний формат файлу резервної копії профілю.');
  }
  const w = parsed.workspace as Partial<LocalWorkspaceData>;
  return {
    version: 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    profile: {
      uid:
        typeof parsed.profile.uid === 'string' && parsed.profile.uid
          ? parsed.profile.uid
          : DEFAULT_LOCAL_PROFILE_ID,
      email: '',
      displayName:
        typeof parsed.profile.displayName === 'string' && parsed.profile.displayName.trim()
          ? parsed.profile.displayName.trim().slice(0, 120)
          : 'Імпортований профіль',
      farmName:
        typeof parsed.profile.farmName === 'string'
          ? parsed.profile.farmName.trim().slice(0, 140) || undefined
          : undefined,
      roleTitle:
        typeof parsed.profile.roleTitle === 'string'
          ? parsed.profile.roleTitle.trim().slice(0, 100) || undefined
          : undefined,
      region:
        typeof parsed.profile.region === 'string'
          ? parsed.profile.region.trim().slice(0, 100) || undefined
          : undefined,
      phone:
        typeof parsed.profile.phone === 'string'
          ? parsed.profile.phone.trim().slice(0, 40) || undefined
          : undefined,
      defaultAreaUnit: parsed.profile.defaultAreaUnit === 'соток' ? 'соток' : 'га',
      defaultPlotType: parsed.profile.defaultPlotType === 'home' ? 'home' : 'field',
    },
    workspace: {
      savedPlans: Array.isArray(w.savedPlans) ? w.savedPlans : [],
      savedTemplates: Array.isArray(w.savedTemplates) ? w.savedTemplates : [],
      compatibilityRules: Array.isArray(w.compatibilityRules) ? w.compatibilityRules : [],
      productFormulations: Array.isArray(w.productFormulations) ? w.productFormulations : [],
      productRotationLimits: Array.isArray(w.productRotationLimits)
        ? w.productRotationLimits
        : [],
      productPrices: Array.isArray(w.productPrices)
        ? w.productPrices.map((p) =>
            p && typeof p === 'object'
              ? { ...p, sourceUrl: getSafeExternalHref(p.sourceUrl) || undefined }
              : p
          )
        : [],
      productStock: Array.isArray(w.productStock) ? w.productStock : [],
      customProducts: Array.isArray(w.customProducts)
        ? w.customProducts.map((c) =>
            c && typeof c === 'object'
              ? { ...c, sourceUrl: getSafeExternalHref(c.sourceUrl) || undefined }
              : c
          )
        : [],
      operationalPlans: Array.isArray(w.operationalPlans) ? w.operationalPlans : [],
      procurementRequests: Array.isArray(w.procurementRequests) ? w.procurementRequests : [],
    },
  };
}

export async function migrateLocalWorkspaceToCloud(
  cloudUid: string,
  localData: LocalWorkspaceData,
  existingCloudPrices: ProductPriceEntry[],
  existingCloudCustomProducts: CustomProductEntry[],
  authorName?: string,
  sourceLocalProfileUid?: string
): Promise<number> {
  let migratedCount = 0;
  const planIdMap = new Map<string, string>();
  const opPlanIdMap = new Map<string, string>();
  const farmIdMap = new Map<string, string>();
  const safeAuthorName =
    authorName && !authorName.includes('@') ? authorName.trim().slice(0, 120) : undefined;

  const defaultCloudFarm = await ensureDefaultFarmProfile(cloudUid);
  farmIdMap.set(DEFAULT_LOCAL_FARM_ID, defaultCloudFarm.id);

  if (sourceLocalProfileUid) {
    const localFarms = getLocalFarmProfiles(sourceLocalProfileUid);
    for (const lf of localFarms) {
      if (lf.isDefault || lf.id === DEFAULT_LOCAL_FARM_ID) {
        farmIdMap.set(lf.id, defaultCloudFarm.id);
        continue;
      }
      const createdFarm = await createFarmProfile(cloudUid, {
        farmName: lf.farmName,
        region: lf.region,
        totalAreaHa: lf.totalAreaHa,
        defaultPlotType: lf.defaultPlotType,
        defaultAreaUnit: lf.defaultAreaUnit,
        notes: lf.notes,
        isDefault: false,
      });
      farmIdMap.set(lf.id, createdFarm.id);
    }
  }

  const resolveTargetFarmId = (localFarmId?: string): string | undefined => {
    if (!localFarmId) return defaultCloudFarm.id;
    return farmIdMap.get(localFarmId) || defaultCloudFarm.id;
  };

  for (const plan of localData.savedPlans) {
    const { id: oldId, ...rest } = plan;
    const created = await createProtectionPlan(cloudUid, {
      ...rest,
      farmId: resolveTargetFarmId(plan.farmId),
    });
    planIdMap.set(oldId, created.id);
    migratedCount += 1;
  }

  for (const tpl of localData.savedTemplates) {
    if (tpl.id && !tpl.id.startsWith('local_')) {
      continue;
    }
    await createProtectionTemplate(cloudUid, {
      templateName: tpl.templateName,
      description: tpl.description,
      authorName: tpl.authorName || safeAuthorName,
      cropType: tpl.cropType,
      plotType: tpl.plotType,
      period: tpl.period,
      isPreCare: tpl.isPreCare,
      isAdamaOnly: tpl.isAdamaOnly,
      isUaLawOnly: tpl.isUaLawOnly,
      isEuLawOnly: tpl.isEuLawOnly,
      plan: tpl.plan,
    });
    migratedCount += 1;
  }

  for (const rule of localData.compatibilityRules) {
    await saveCompatibilityRule(cloudUid, {
      ruleType: rule.ruleType,
      itemA: rule.itemA,
      itemB: rule.itemB,
      status: rule.status,
      note: rule.note,
    });
    migratedCount += 1;
  }

  for (const mapping of localData.productFormulations) {
    await saveProductFormulation(cloudUid, mapping.productName, mapping.formulation);
    migratedCount += 1;
  }

  for (const limit of localData.productRotationLimits) {
    await saveProductRotationLimit(cloudUid, limit.productName, limit.maxApplications);
    migratedCount += 1;
  }

  if (localData.productPrices.length > 0) {
    migratedCount += await saveProductPricesBatch(
      cloudUid,
      localData.productPrices.map((p) => ({
        farmId: resolveTargetFarmId(p.farmId),
        productName: p.productName,
        price: p.price,
        currency: p.currency,
        packAmount: p.packAmount,
        packUnit: p.packUnit,
        sourceType: p.sourceType,
        sourceName: p.sourceName,
        sourceUrl: p.sourceUrl,
        matchedTitle: p.matchedTitle,
      })),
      existingCloudPrices
    );
  }

  for (const stock of localData.productStock) {
    await saveProductStock(cloudUid, {
      farmId: resolveTargetFarmId(stock.farmId),
      productName: stock.productName,
      quantity: stock.quantity,
      unit: stock.unit,
      batchNote: stock.batchNote,
    });
    migratedCount += 1;
  }

  if (localData.customProducts.length > 0) {
    migratedCount += await saveCustomProductsBatch(
      cloudUid,
      localData.customProducts.map((cp) => ({
        productName: cp.productName,
        productType: cp.productType,
        manufacturer: cp.manufacturer,
        formulation: cp.formulation,
        activeIngredient: cp.activeIngredient,
        activeIngredientEN: cp.activeIngredientEN,
        resistanceCode: cp.resistanceCode,
        category: cp.category,
        applicationType: cp.applicationType,
        systemicType: cp.systemicType,
        preCare: cp.preCare,
        rateHome: cp.rateHome,
        rateField: cp.rateField,
        controls: cp.controls,
        rotDetails: cp.rotDetails,
        soilApplication: cp.soilApplication,
        applicationTime: cp.applicationTime,
        description: cp.description,
        applicationInfo: cp.applicationInfo,
        crops: cp.crops,
        sourceType: cp.sourceType,
        sourceName: cp.sourceName,
        sourceUrl: cp.sourceUrl,
      })),
      existingCloudCustomProducts
    );
  }

  for (const op of localData.operationalPlans) {
    const mappedBaseId = planIdMap.get(op.basePlanId) || op.basePlanId;
    if (!mappedBaseId || mappedBaseId.startsWith('local_')) {
      continue;
    }
    const { id: oldOpId, createdAtMs: _c, updatedAtMs: _u, ...rest } = op;
    const createdOp = await createOperationalPlan(cloudUid, {
      ...rest,
      farmId: resolveTargetFarmId(op.farmId),
      basePlanId: mappedBaseId,
    });
    opPlanIdMap.set(oldOpId, createdOp.id);
    migratedCount += 1;
  }

  for (const req of localData.procurementRequests) {
    const mappedOpId = req.operationalPlanId
      ? opPlanIdMap.get(req.operationalPlanId) ||
        (req.operationalPlanId.startsWith('local_') ? undefined : req.operationalPlanId)
      : undefined;
    await createProcurementRequest(cloudUid, {
      farmId: resolveTargetFarmId(req.farmId),
      fieldName: req.fieldName,
      cropType: req.cropType,
      plotType: req.plotType,
      area: req.area,
      areaUnit: req.areaUnit,
      scheduledDate: req.scheduledDate,
      operationalPlanId: mappedOpId,
      treatmentOperationalId: req.treatmentOperationalId,
      note: req.note,
      items: req.items,
      totalEstimatedCost: req.totalEstimatedCost,
      primaryCurrency: req.primaryCurrency,
    });
    migratedCount += 1;
  }

  return migratedCount;
}
