import {
  CropType,
  FarmProfile,
  FieldPassport,
  FieldSeason,
  OperationalPlan,
  OperationalTreatment,
  Plan,
  Product,
  ProductPriceEntry,
  ProductStockEntry,
  ProtectionTemplate,
  SavedPlan,
  UserProfile,
} from '../types';
import { cropData } from './cropData';
import {
  LocalWorkspaceData,
  saveLocalWorkspaceData,
} from '../services/localProfileService';
import {
  saveLocalFieldPassports,
  saveLocalFieldSeasons,
} from '../services/fieldPassportDbService';
import { setStoredActiveFarmId } from '../services/farmProfileDbService';

export const DEMO_LOCAL_PROFILE_ID = 'demo_preview_profile';
export const DEMO_FARM_ID = 'demo_farm_agro_start';
const DEMO_SEED_VERSION_KEY = 'agro_demo_workspace_seed_version_v1';
const DEMO_SEED_VERSION = '2026-12-demo-v1';
const LOCAL_FARMS_STORAGE_PREFIX = 'agro_local_farms_v1_';

function formatIsoDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function pickCatalogProduct(
  crop: CropType,
  kind: 'fungicide' | 'insecticide' | 'herbicide',
  productName: string
): Product | null {
  const data = cropData[crop];
  if (!data) return null;
  const target = productName.trim().toLowerCase();

  if (kind === 'fungicide') {
    const found = data.fungicides.find((p) => p.productName.trim().toLowerCase() === target);
    return found ? { ...found, type: 'fungicide' } : null;
  }
  if (kind === 'insecticide') {
    const found = data.insecticides.find((p) => p.productName.trim().toLowerCase() === target);
    return found ? { ...found, type: 'insecticide' } : null;
  }
  const found = data.herbicides.find((p) => p.productName.trim().toLowerCase() === target);
  return found ? { ...found, type: 'herbicide' } : null;
}

function buildProductsList(
  crop: CropType,
  specs: Array<{ kind: 'fungicide' | 'insecticide' | 'herbicide'; name: string }>
): Product[] {
  const items: Product[] = [];
  for (const spec of specs) {
    const prod = pickCatalogProduct(crop, spec.kind, spec.name);
    if (prod) {
      items.push(prod);
    }
  }
  return items;
}

export function createDemoUserProfile(language: 'uk' | 'en' = 'uk'): UserProfile {
  const now = Date.now();
  return {
    uid: DEMO_LOCAL_PROFILE_ID,
    email: '',
    displayName: language === 'uk' ? 'Демо-агроном' : 'Demo Agronomist',
    farmName: language === 'uk' ? 'Демо-господарство «Агро-Старт»' : 'Demo Farm "Agro-Start"',
    roleTitle: language === 'uk' ? 'Ознайомчий доступ' : 'Preview access',
    region: language === 'uk' ? 'Київська обл.' : 'Kyiv region',
    defaultAreaUnit: 'га',
    defaultPlotType: 'field',
    createdAtMs: now,
    updatedAtMs: now,
    lastLoginAtMs: now,
  };
}

export function createDemoFarmProfiles(): FarmProfile[] {
  const now = Date.now();
  return [
    {
      id: DEMO_FARM_ID,
      farmName: 'Демо-господарство «Агро-Старт»',
      region: 'Київська обл.',
      totalAreaHa: 20,
      defaultPlotType: 'field',
      defaultAreaUnit: 'га',
      notes: 'Ознайомче господарство з прикладами полів, систем захисту, тижневих графіків, складу та цін.',
      isDefault: true,
      createdAtMs: now,
      updatedAtMs: now,
    },
  ];
}

export interface DemoWorkspaceBundle {
  farms: FarmProfile[];
  fields: FieldPassport[];
  seasons: FieldSeason[];
  workspace: LocalWorkspaceData;
}

export function buildDemoWorkspaceBundle(): DemoWorkspaceBundle {
  const now = Date.now();
  const today = new Date();
  const currentYear = today.getFullYear();

  const tomatoPlantingDate = formatIsoDateLocal(addDays(today, -28));
  const tomatoHarvestDate = formatIsoDateLocal(addDays(today, 62));
  const onionPlantingDate = formatIsoDateLocal(addDays(today, -35));
  const onionHarvestDate = formatIsoDateLocal(addDays(today, 55));

  const tomatoFieldId = 'demo_field_tomato_north';
  const onionFieldId = 'demo_field_onion_south';
  const tomatoSeasonId = `demo_season_tomato_${currentYear}`;
  const onionSeasonId = `demo_season_onion_${currentYear}`;

  const farms = createDemoFarmProfiles();

  const fields: FieldPassport[] = [
    {
      id: tomatoFieldId,
      ownerId: DEMO_LOCAL_PROFILE_ID,
      farmId: DEMO_FARM_ID,
      fieldName: 'Поле №1 — Томат (Північне)',
      areaHa: 12,
      country: 'Україна',
      region: 'Київська обл.',
      latitude: 49.842,
      longitude: 30.112,
      timezone: 'Europe/Kyiv',
      cultivationType: 'open_field',
      soilType: 'Чорнозем типовий',
      irrigationType: 'Крапельне зрошення',
      createdAtMs: now - 14 * 86400000,
      updatedAtMs: now,
    },
    {
      id: onionFieldId,
      ownerId: DEMO_LOCAL_PROFILE_ID,
      farmId: DEMO_FARM_ID,
      fieldName: 'Поле №2 — Цибуля (Південне)',
      areaHa: 8,
      country: 'Україна',
      region: 'Черкаська обл.',
      latitude: 49.444,
      longitude: 32.059,
      timezone: 'Europe/Kyiv',
      cultivationType: 'open_field',
      soilType: 'Темно-сірий опідзолений',
      irrigationType: 'Крапельне зрошення',
      createdAtMs: now - 12 * 86400000,
      updatedAtMs: now,
    },
  ];

  const seasons: FieldSeason[] = [
    {
      seasonId: tomatoSeasonId,
      fieldId: tomatoFieldId,
      ownerId: DEMO_LOCAL_PROFILE_ID,
      year: currentYear,
      cropType: CropType.Tomato,
      hybridName: 'Бобкат F1',
      plantingDate: tomatoPlantingDate,
      harvestDate: tomatoHarvestDate,
      cropStage: 'Цвітіння 2–3 китиці',
      rowSpacingCm: 140,
      plantSpacingCm: 35,
      plantDensity: 20400,
      createdAtMs: now - 14 * 86400000,
      updatedAtMs: now,
    },
    {
      seasonId: onionSeasonId,
      fieldId: onionFieldId,
      ownerId: DEMO_LOCAL_PROFILE_ID,
      year: currentYear,
      cropType: CropType.Onion,
      hybridName: 'Халцедон',
      plantingDate: onionPlantingDate,
      harvestDate: onionHarvestDate,
      cropStage: '4–5 справжніх листків',
      rowSpacingCm: 45,
      plantSpacingCm: 5,
      plantDensity: 444000,
      createdAtMs: now - 12 * 86400000,
      updatedAtMs: now,
    },
  ];

  const tomatoSteps: Plan[] = [
    {
      treatmentNumber: 1,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Ридоміл Голд Р' },
        { kind: 'insecticide', name: 'Актара' },
      ]),
    },
    {
      treatmentNumber: 2,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Квадріс Топ' },
        { kind: 'insecticide', name: 'Кораген' },
      ]),
    },
    {
      treatmentNumber: 3,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Ревус Топ' },
        { kind: 'insecticide', name: 'Вертімек' },
      ]),
    },
    {
      treatmentNumber: 4,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Луна Експірієнс' },
        { kind: 'insecticide', name: 'Енжіо' },
      ]),
    },
    {
      treatmentNumber: 5,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Зорвек Інкантія' },
        { kind: 'insecticide', name: 'Мовенто' },
      ]),
    },
    {
      treatmentNumber: 6,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Tomato, [
        { kind: 'fungicide', name: 'Світч' },
        { kind: 'insecticide', name: 'Радіант' },
      ]),
    },
  ].filter((step) => step.products.length > 0);

  const onionSteps: Plan[] = [
    {
      treatmentNumber: 1,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Onion, [
        { kind: 'fungicide', name: 'Ридоміл Голд Р' },
        { kind: 'insecticide', name: 'Актара' },
      ]),
    },
    {
      treatmentNumber: 2,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Onion, [
        { kind: 'fungicide', name: 'Пергадо' },
        { kind: 'insecticide', name: 'Радіант' },
      ]),
    },
    {
      treatmentNumber: 3,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Onion, [
        { kind: 'fungicide', name: 'Орондіс Ево' },
        { kind: 'insecticide', name: 'Мовенто' },
      ]),
    },
    {
      treatmentNumber: 4,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Onion, [
        { kind: 'fungicide', name: 'Орвего' },
        { kind: 'insecticide', name: 'Вертімек' },
      ]),
    },
    {
      treatmentNumber: 5,
      interval: 10,
      uncoveredTargets: [],
      products: buildProductsList(CropType.Onion, [
        { kind: 'fungicide', name: 'Ревіона' },
        { kind: 'insecticide', name: 'Карате Зеон' },
      ]),
    },
  ].filter((step) => step.products.length > 0);

  const tomatoPlanId = 'demo_plan_tomato_north';
  const onionPlanId = 'demo_plan_onion_south';

  const savedPlans: SavedPlan[] = [
    {
      id: tomatoPlanId,
      farmId: DEMO_FARM_ID,
      fieldId: tomatoFieldId,
      seasonId: tomatoSeasonId,
      cropType: CropType.Tomato,
      plotType: 'field',
      area: 12,
      areaUnit: 'га',
      sowingDate: tomatoPlantingDate,
      harvestDateOverride: tomatoHarvestDate,
      fieldName: 'Поле №1 — Томат (Північне)',
      hybridName: 'Бобкат F1',
      period: 90,
      plan: tomatoSteps,
    },
    {
      id: onionPlanId,
      farmId: DEMO_FARM_ID,
      fieldId: onionFieldId,
      seasonId: onionSeasonId,
      cropType: CropType.Onion,
      plotType: 'field',
      area: 8,
      areaUnit: 'га',
      sowingDate: onionPlantingDate,
      harvestDateOverride: onionHarvestDate,
      fieldName: 'Поле №2 — Цибуля (Південне)',
      hybridName: 'Халцедон',
      period: 90,
      plan: onionSteps,
    },
  ];

  const tomatoOffsets = [-19, -9, 1, 11, 21, 31];
  const tomatoOpTreatments: OperationalTreatment[] = tomatoSteps.map((step, idx) => {
    const scheduledDate = formatIsoDateLocal(addDays(today, tomatoOffsets[idx] ?? idx * 10));
    const isExecuted = idx < 2;
    return {
      ...step,
      operationalId: `demo_op_tomato_t${step.treatmentNumber}`,
      baseTreatmentIndex: idx,
      baseTreatmentNumber: step.treatmentNumber,
      scheduledDateOverride: scheduledDate,
      status: isExecuted ? 'executed' : 'planned',
      ...(isExecuted
        ? {
            actualDate: scheduledDate,
            actualArea: 12,
            actualProducts: step.products,
            executionNote: idx === 0 ? 'Внесено вранці при безвітряній погоді' : 'Профілактичне внесення за графіком',
            executedAtMs: now - (idx === 0 ? 19 : 9) * 86400000,
          }
        : {}),
    };
  });

  const onionOffsets = [-21, -11, 2, 12, 22];
  const onionOpTreatments: OperationalTreatment[] = onionSteps.map((step, idx) => {
    const scheduledDate = formatIsoDateLocal(addDays(today, onionOffsets[idx] ?? idx * 10));
    const isExecuted = idx < 2;
    return {
      ...step,
      operationalId: `demo_op_onion_t${step.treatmentNumber}`,
      baseTreatmentIndex: idx,
      baseTreatmentNumber: step.treatmentNumber,
      scheduledDateOverride: scheduledDate,
      status: isExecuted ? 'executed' : 'planned',
      ...(isExecuted
        ? {
            actualDate: scheduledDate,
            actualArea: 8,
            actualProducts: step.products,
            executionNote: 'Виконано у вечірні години з прилипачем',
            executedAtMs: now - (idx === 0 ? 21 : 11) * 86400000,
          }
        : {}),
    };
  });

  const operationalPlans: OperationalPlan[] = [
    {
      id: 'demo_op_plan_tomato_north',
      farmId: DEMO_FARM_ID,
      fieldId: tomatoFieldId,
      seasonId: tomatoSeasonId,
      basePlanId: tomatoPlanId,
      basePlanSnapshot: tomatoSteps,
      operationalName: 'Оперативний план — Томат (Північне)',
      cropType: CropType.Tomato,
      plotType: 'field',
      area: 12,
      areaUnit: 'га',
      sowingDate: tomatoPlantingDate,
      harvestDateOverride: tomatoHarvestDate,
      fieldName: 'Поле №1 — Томат (Північне)',
      hybridName: 'Бобкат F1',
      period: 90,
      plan: tomatoOpTreatments,
      createdAtMs: now - 20 * 86400000,
      updatedAtMs: now,
    },
    {
      id: 'demo_op_plan_onion_south',
      farmId: DEMO_FARM_ID,
      fieldId: onionFieldId,
      seasonId: onionSeasonId,
      basePlanId: onionPlanId,
      basePlanSnapshot: onionSteps,
      operationalName: 'Оперативний план — Цибуля (Південне)',
      cropType: CropType.Onion,
      plotType: 'field',
      area: 8,
      areaUnit: 'га',
      sowingDate: onionPlantingDate,
      harvestDateOverride: onionHarvestDate,
      fieldName: 'Поле №2 — Цибуля (Південне)',
      hybridName: 'Халцедон',
      period: 90,
      plan: onionOpTreatments,
      createdAtMs: now - 22 * 86400000,
      updatedAtMs: now,
    },
  ];

  const productStock: ProductStockEntry[] = [
    { id: 'demo_stk_1', farmId: DEMO_FARM_ID, productName: 'Ридоміл Голд Р', quantity: 55, unit: 'кг', batchNote: 'Демо-склад · партія #2401', updatedAtMs: now },
    { id: 'demo_stk_2', farmId: DEMO_FARM_ID, productName: 'Квадріс Топ', quantity: 15, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_3', farmId: DEMO_FARM_ID, productName: 'Ревус Топ', quantity: 10, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_4', farmId: DEMO_FARM_ID, productName: 'Луна Експірієнс', quantity: 10, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_5', farmId: DEMO_FARM_ID, productName: 'Зорвек Інкантія', quantity: 5, unit: 'л', batchNote: 'Потребує дозакупівлі 1 л', updatedAtMs: now },
    { id: 'demo_stk_6', farmId: DEMO_FARM_ID, productName: 'Орондіс Ево', quantity: 10, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_7', farmId: DEMO_FARM_ID, productName: 'Актара', quantity: 25, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_8', farmId: DEMO_FARM_ID, productName: 'Кораген', quantity: 4, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_9', farmId: DEMO_FARM_ID, productName: 'Вертімек', quantity: 25, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_10', farmId: DEMO_FARM_ID, productName: 'Радіант', quantity: 8, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
    { id: 'demo_stk_11', farmId: DEMO_FARM_ID, productName: 'Мовенто', quantity: 15, unit: 'л', batchNote: 'Демо-склад', updatedAtMs: now },
  ];

  const productPrices: ProductPriceEntry[] = [
    { id: 'demo_prc_1', farmId: DEMO_FARM_ID, productName: 'Ридоміл Голд Р', price: 3950, currency: 'UAH', packAmount: 5, packUnit: 'кг', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_2', farmId: DEMO_FARM_ID, productName: 'Квадріс Топ', price: 11200, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_3', farmId: DEMO_FARM_ID, productName: 'Ревус Топ', price: 10800, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_4', farmId: DEMO_FARM_ID, productName: 'Луна Експірієнс', price: 12400, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_5', farmId: DEMO_FARM_ID, productName: 'Зорвек Інкантія', price: 13500, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_6', farmId: DEMO_FARM_ID, productName: 'Світч', price: 3850, currency: 'UAH', packAmount: 1, packUnit: 'кг', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_7', farmId: DEMO_FARM_ID, productName: 'Пергадо', price: 4100, currency: 'UAH', packAmount: 5, packUnit: 'кг', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_8', farmId: DEMO_FARM_ID, productName: 'Орондіс Ево', price: 11900, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_9', farmId: DEMO_FARM_ID, productName: 'Орвего', price: 7900, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_10', farmId: DEMO_FARM_ID, productName: 'Ревіона', price: 9600, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_11', farmId: DEMO_FARM_ID, productName: 'Актара', price: 3200, currency: 'UAH', packAmount: 1, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_12', farmId: DEMO_FARM_ID, productName: 'Кораген', price: 6900, currency: 'UAH', packAmount: 1, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_13', farmId: DEMO_FARM_ID, productName: 'Вертімек', price: 10500, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_14', farmId: DEMO_FARM_ID, productName: 'Енжіо', price: 9400, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_15', farmId: DEMO_FARM_ID, productName: 'Мовенто', price: 12900, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_16', farmId: DEMO_FARM_ID, productName: 'Радіант', price: 16200, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
    { id: 'demo_prc_17', farmId: DEMO_FARM_ID, productName: 'Карате Зеон', price: 5400, currency: 'UAH', packAmount: 5, packUnit: 'л', sourceType: 'manual', sourceName: 'Демо-прайс', updatedAtMs: now },
  ];

  const savedTemplates: ProtectionTemplate[] = [
    {
      id: 'local_demo_tpl_tomato_base',
      ownerId: DEMO_LOCAL_PROFILE_ID,
      authorName: 'Демо-агроном',
      isLocal: true,
      templateName: 'Томат відкритого ґрунту — базова схема (демо)',
      description: 'Збалансована ротація фунгіцидів та інсектицидів проти фітофторозу, альтернаріозу та сисних шкідників.',
      cropType: CropType.Tomato,
      plotType: 'field',
      period: 90,
      plan: tomatoSteps,
      createdAtMs: now - 10 * 86400000,
      updatedAtMs: now,
    },
  ];

  const workspace: LocalWorkspaceData = {
    savedPlans,
    savedTemplates,
    compatibilityRules: [],
    productFormulations: [],
    productRotationLimits: [],
    productPrices,
    productStock,
    customProducts: [],
    operationalPlans,
    procurementRequests: [],
  };

  return {
    farms,
    fields,
    seasons,
    workspace,
  };
}

export function resetDemoWorkspaceStorage(): DemoWorkspaceBundle {
  const bundle = buildDemoWorkspaceBundle();
  try {
    localStorage.setItem(
      `${LOCAL_FARMS_STORAGE_PREFIX}${DEMO_LOCAL_PROFILE_ID}`,
      JSON.stringify(bundle.farms)
    );
    setStoredActiveFarmId(DEMO_LOCAL_PROFILE_ID, DEMO_FARM_ID);
    saveLocalFieldPassports(DEMO_LOCAL_PROFILE_ID, bundle.fields);
    saveLocalFieldSeasons(DEMO_LOCAL_PROFILE_ID, bundle.seasons);
    saveLocalWorkspaceData(DEMO_LOCAL_PROFILE_ID, bundle.workspace);
    localStorage.setItem(DEMO_SEED_VERSION_KEY, DEMO_SEED_VERSION);
  } catch (err) {
    console.warn('Could not persist demo workspace to localStorage:', err);
  }
  return bundle;
}

export function ensureDemoWorkspaceSeeded(): void {
  try {
    const existingVersion = localStorage.getItem(DEMO_SEED_VERSION_KEY);
    if (existingVersion === DEMO_SEED_VERSION) {
      return;
    }
  } catch {
    // proceed to seed
  }
  resetDemoWorkspaceStorage();
}
