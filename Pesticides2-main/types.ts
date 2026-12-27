
export enum CropType {
  Tomato = 'Томат',
  Pepper = 'Перець',
  Cabbage = 'Капуста',
  Onion = 'Цибуля',
  Carrot = 'Морква',
  Pumpkin = 'Гарбузові',
  Eggplant = 'Баклажан',
  Beet = 'Буряк',
  Celery = 'Селера',
  Leek = 'Порей',
  Daikon = 'Дайкон',
  Garlic = 'Часник',
  Watermelon = 'Кавун',
  Melon = 'Диня',
  Potato = 'Картопля',
  IcebergLettuce = 'Салат Айсберг',
  Corn = 'Кукурудза',
}

export enum ProblemType {
  Weeds = 'weeds',
  Diseases = 'diseases',
  Pests = 'pests',
  Integrated = 'integrated',
}

export type PlotType = 'home' | 'field';

export type SoilApplicationCapability = 'none' | 'soil_only' | 'dual';

export type SoilApplicationMethodKey =
  | 'fertigation'
  | 'seedlingDrench'
  | 'inFurrow'
  | 'soilSpray'
  | 'incorporation'
  | 'tuberTreatment';

export interface SoilApplicationProfile {
  capability: SoilApplicationCapability;
  methods?: SoilApplicationMethodKey[];
  soilRate?: string;
  soilNote?: string;
}

export interface Herbicide {
  productName: string;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  applicationTime: 'до' | 'після' | 'до/після';
  registrationUA: '+' | '-';
  registrationWorld?: '+' | '-';
  description: string;
  applicationInfo: string;
  soilApplication?: SoilApplicationProfile;
  spectrum: {
    sensitive: string[];
    moderatelySensitive: string[];
    resistant: string[];
  };
}

export type RotDiseaseKey =
  | 'alternaria'
  | 'grayMold'
  | 'anthracnose'
  | 'septoria'
  | 'stemphylium'
  | 'fusarium'
  | 'powderyMildew'
  | 'whiteMold'
  | 'phoma'
  | 'cladosporium';

export type FungicideRotDetails = Partial<Record<RotDiseaseKey, boolean>>;

export interface Fungicide {
  productName: string;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  fracCode?: string;
  category: 1 | 2 | 3; // 1: contact, 2: systemic, 3: biological
  applicationType: 'soil' | 'foliar';
  soilApplication?: SoilApplicationProfile;
  rateHome?: string;
  rateField?: string;
  controls: {
    bacteriosis: boolean;
    phytophthora: boolean;
    rots: boolean;
    rootRots: boolean;
  };
  rotDetails?: FungicideRotDetails;
}

export type SystemicType = 'системний' | 'контактний' | 'системно-контактний' | 'шлунковий' | 'гормональний' | 'грунтовий';

export interface Insecticide {
  productName: string;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  iracCode?: string;
  applicationType: 'soil' | 'foliar';
  soilApplication?: SoilApplicationProfile;
  systemicType?: SystemicType;
  rateHome?: string;
  rateField?: string;
  preCare?: boolean;
  controls: {
    aphids: boolean;
    thrips: boolean;
    whiteflies: boolean;
    mites: boolean;
    lepidoptera: boolean;
    coleoptera: boolean;
  };
}

export interface CropData {
  herbicides: Herbicide[];
  fungicides: Fungicide[];
  insecticides: Insecticide[];
}

export type Product = 
  | (Fungicide & { type: 'fungicide' }) 
  | (Insecticide & { type: 'insecticide' }) 
  | (Herbicide & { type: 'herbicide', rateHome?: string, rateField?: string, controls?: any });

export interface Plan {
    treatmentNumber: number;
    products: Product[];
    uncoveredTargets: string[];
    interval?: number;
}

export interface SavedPlan {
  id: string;
  farmId?: string;
  fieldId?: string;
  seasonId?: string;
  cropType: CropType;
  plotType: PlotType;
  area: number;
  areaUnit: 'соток' | 'га';
  plan: Plan[];
  sowingDate?: string;
  harvestDateOverride?: string;
  fieldName?: string;
  hybridName?: string;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  isLocked?: boolean;
}

export interface IdentificationResult {
  crop: string;
  type: string;
  name: string;
  description: string;
  confidence: number;
}

export interface ProductListModalData {
  cropName: string;
  herbicides: any[];
  fungicides: any[];
  insecticides: any[];
}

export type CompatibilityRuleType = 'formulation' | 'active_ingredient';
export type CompatibilityStatus = 'incompatible' | 'conditional' | 'compatible';

export interface CompatibilityRule {
  id: string;
  ruleType: CompatibilityRuleType;
  itemA: string;
  itemB: string;
  status: CompatibilityStatus;
  note?: string;
}

export interface ProductFormulationMapping {
  id: string;
  productName: string;
  formulation: string;
}

export interface ProductRotationLimitMapping {
  id: string;
  productName: string;
  maxApplications: number;
}

export interface TankMixCompatibilityDatabase {
  rules: CompatibilityRule[];
  productFormulations: ProductFormulationMapping[];
  productRotationLimits?: ProductRotationLimitMapping[];
}

export interface ProtectionTemplate {
  id: string;
  ownerId?: string;
  authorName?: string;
  isLocal?: boolean;
  templateName: string;
  description?: string;
  cropType: CropType;
  plotType: PlotType;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  plan: Plan[];
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type PricePackUnit = 'л' | 'кг' | 'г' | 'мл';
export type PriceCurrency = 'UAH' | 'USD' | 'EUR';
export type PriceSourceType = 'manual' | 'parsed';

export interface ProductPriceEntry {
  id: string;
  farmId?: string;
  productName: string;
  price: number;
  currency: PriceCurrency;
  packAmount: number;
  packUnit: PricePackUnit;
  sourceType: PriceSourceType;
  sourceName?: string;
  sourceUrl?: string;
  matchedTitle?: string;
  updatedAtMs?: number;
}

export interface ProductStockEntry {
  id: string;
  farmId?: string;
  productName: string;
  quantity: number;
  unit: PricePackUnit;
  batchNote?: string;
  updatedAtMs?: number;
}

export interface MonitoringSiteInfo {
  id: 'syngenta' | 'agro-trade' | 'agriks' | 'fermercenter' | 'hectare';
  name: string;
  baseUrl: string;
  catalogUrl: string;
  descriptionUK: string;
  descriptionEN: string;
  brandsCovered: string[];
  supportsBulkCatalog: boolean;
  supportsDirectSearch: boolean;
}

export interface ScrapedPriceOffer {
  matchedProductName?: string;
  rawTitle: string;
  price: number;
  currency: 'UAH';
  packAmount: number;
  packUnit: PricePackUnit;
  unitPricePerStandard: number;
  standardUnit: 'л' | 'кг';
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  inStock?: boolean;
  packInferred?: boolean;
}

export interface ProductCostItem {
  productName: string;
  productType: 'fungicide' | 'insecticide' | 'herbicide';
  rate: string;
  priceEntry?: ProductPriceEntry;
  cost: number | null;
  costPerUnitArea: number | null;
  currency: PriceCurrency;
  reason?: 'no_price' | 'non_area_rate' | 'unit_mismatch';
}

export interface TreatmentCostSummary {
  treatmentIndex: number;
  treatmentNumber: number;
  totalCost: number;
  totalCostPerUnitArea: number;
  currencyTotals: Record<PriceCurrency, number>;
  currencyTotalsPerUnitArea: Record<PriceCurrency, number>;
  pricedCount: number;
  totalCount: number;
  items: ProductCostItem[];
}

export interface SystemCostReport {
  hasArea: boolean;
  area: number;
  areaUnit: 'га' | 'соток';
  primaryCurrency: PriceCurrency;
  mixedCurrencies: boolean;
  currencyTotals: Record<PriceCurrency, number>;
  currencyTotalsPerUnitArea: Record<PriceCurrency, number>;
  totalCost: number;
  totalCostPerUnitArea: number;
  categoryTotals: {
    fungicide: number;
    insecticide: number;
    herbicide: number;
  };
  categoryCurrencyTotals: {
    fungicide: Record<PriceCurrency, number>;
    insecticide: Record<PriceCurrency, number>;
    herbicide: Record<PriceCurrency, number>;
  };
  pricedApplications: number;
  totalApplications: number;
  uniquePricedProducts: number;
  uniqueTotalProducts: number;
  missingPriceProducts: string[];
  nonAreaRateProducts: string[];
  treatmentCosts: TreatmentCostSummary[];
}

export type CustomProductType = 'fungicide' | 'insecticide' | 'herbicide';

export interface ProductControlsMap {
  bacteriosis?: boolean;
  phytophthora?: boolean;
  rots?: boolean;
  rootRots?: boolean;
  aphids?: boolean;
  thrips?: boolean;
  whiteflies?: boolean;
  mites?: boolean;
  lepidoptera?: boolean;
  coleoptera?: boolean;
}

export interface CustomProductEntry {
  id: string;
  productName: string;
  productType: CustomProductType;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  resistanceCode?: string;
  category?: 1 | 2 | 3;
  applicationType?: 'soil' | 'foliar';
  soilApplication?: SoilApplicationProfile;
  systemicType?: SystemicType;
  preCare?: boolean;
  rateHome?: string;
  rateField?: string;
  controls?: ProductControlsMap;
  rotDetails?: FungicideRotDetails;
  applicationTime?: 'до' | 'після' | 'до/після';
  description?: string;
  applicationInfo?: string;
  crops: CropType[];
  sourceType: 'manual' | 'parsed';
  sourceName?: string;
  sourceUrl?: string;
  updatedAtMs?: number;
}

export interface ScrapedProductCandidate {
  candidateKey: string;
  productName: string;
  rawTitle: string;
  productType: CustomProductType;
  manufacturer: string;
  formulation: string;
  activeIngredient: string;
  resistanceCode?: string;
  applicationType: 'soil' | 'foliar';
  category?: 1 | 2 | 3;
  systemicType?: SystemicType;
  preCare?: boolean;
  rateHome?: string;
  rateField?: string;
  suggestedCrops: string[];
  controls: ProductControlsMap;
  description?: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  alreadyInCatalog: boolean;
  matchedCatalogName?: string;
  detailsLoaded: boolean;
}

export interface UnifiedCatalogCropDetail {
  crop: CropType;
  rateField?: string;
  rateHome?: string;
  applicationInfo?: string;
  soilApplication?: SoilApplicationProfile;
  controls?: ProductControlsMap;
  rotDetails?: FungicideRotDetails;
  description?: string;
}

export interface UnifiedCatalogProduct {
  productName: string;
  productType: CustomProductType;
  manufacturer: string;
  formulation: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  resistanceCode?: string;
  applicationType?: 'soil' | 'foliar';
  soilApplication?: SoilApplicationProfile;
  category?: 1 | 2 | 3;
  systemicType?: SystemicType;
  preCare?: boolean;
  rateHome?: string;
  rateField?: string;
  applicationTime?: 'до' | 'після' | 'до/після';
  registrationUA?: '+' | '-';
  registrationWorld?: '+' | '-';
  description?: string;
  applicationInfo?: string;
  spectrum?: {
    sensitive: string[];
    moderatelySensitive: string[];
    resistant: string[];
  };
  controls?: ProductControlsMap;
  rotDetails?: FungicideRotDetails;
  crops: CropType[];
  cropDetails?: UnifiedCatalogCropDetail[];
  isCustom: boolean;
  customEntry?: CustomProductEntry;
  sourceType?: 'manual' | 'parsed';
  sourceName?: string;
  sourceUrl?: string;
}

export interface AnalogCandidate {
  productName: string;
  activeIngredient: string;
  manufacturer: string;
  formulation: string;
  productType: CustomProductType;
  matchLevel: 'exact' | 'partial';
  matchedTokens: string[];
  packInfo?: string;
  priceHint?: string;
  rateForCrop?: string;
  cropsSummary?: string;
  registeredCrops: string[];
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  inLocalCatalog: boolean;
}

export interface AnalogWebReference {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

export interface FindAnalogsResponse {
  queryProductName: string;
  queryActiveIngredient: string;
  aiTokens: string[];
  analogs: AnalogCandidate[];
  webReferences: AnalogWebReference[];
  sourcesChecked: string[];
  searchedAt?: string;
}

export type PlanningLevel = 'base' | 'operational';

export type OperationalTreatmentStatus =
  | 'planned'
  | 'planned_modified'
  | 'executed'
  | 'executed_modified';

export interface InterimStockDeduction {
  productName: string;
  quantity: number;
  unit: PricePackUnit;
}

export interface OperationalTreatment extends Plan {
  operationalId?: string;
  baseTreatmentIndex?: number;
  baseTreatmentNumber?: number;
  scheduledDateOverride?: string;
  status: OperationalTreatmentStatus;
  modificationNote?: string;
  actualDate?: string;
  actualArea?: number;
  actualProducts?: Product[];
  executionNote?: string;
  executedAtMs?: number;
  isAddedOperationally?: boolean;
  isCancelled?: boolean;
  isInterimTreatment?: boolean;
  interimFieldName?: string;
  interimCropType?: CropType;
  interimArea?: number;
  interimAreaUnit?: 'соток' | 'га';
  interimPlotType?: PlotType;
  procurementRequestId?: string;
  stockDeductions?: InterimStockDeduction[];
}

export interface OperationalPlan {
  id: string;
  farmId?: string;
  fieldId?: string;
  seasonId?: string;
  basePlanId: string;
  basePlanSnapshot: Plan[];
  operationalName?: string;
  cropType: CropType;
  plotType: PlotType;
  area: number;
  areaUnit: 'соток' | 'га';
  sowingDate?: string;
  harvestDateOverride?: string;
  fieldName?: string;
  hybridName?: string;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
  plan: OperationalTreatment[];
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type ProcurementRequestStatus = 'pending' | 'ordered' | 'received' | 'cancelled';

export interface ProcurementRequestItem {
  productName: string;
  productType: CustomProductType;
  activeIngredient: string;
  manufacturer?: string;
  rate: string;
  requiredAmount: number;
  requiredUnit: PricePackUnit;
  takenFromStockAmount: number;
  takenFromStockUnit?: PricePackUnit;
  toPurchaseAmount: number;
  toPurchaseUnit: PricePackUnit;
  estimatedPacksExact?: number;
  estimatedPacksCeil?: number;
  packAmount?: number;
  packUnit?: PricePackUnit;
  estimatedCost?: number;
  currency?: PriceCurrency;
}

export interface ProcurementRequest {
  id: string;
  farmId?: string;
  fieldName: string;
  cropType: CropType;
  plotType: PlotType;
  area: number;
  areaUnit: 'соток' | 'га';
  scheduledDate: string;
  operationalPlanId?: string;
  treatmentOperationalId?: string;
  status: ProcurementRequestStatus;
  note?: string;
  items: ProcurementRequestItem[];
  totalEstimatedCost?: number;
  primaryCurrency?: PriceCurrency;
  stockRestockedAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type AppSection =
  | 'landing'
  | 'fields'
  | 'crops'
  | 'about'
  | 'chat'
  | 'builder'
  | 'operational'
  | 'weeklySchedules'
  | 'systemsAnalytics'
  | 'savedSystems'
  | 'templates'
  | 'stockDb'
  | 'compatibilityDb'
  | 'priceDb'
  | 'productDb'
  | 'pestsDb'
  | 'diseasesDb'
  | 'weedsDb'
  | 'threatsDb'
  | 'stateRegistryDb'
  | 'euRegistryDb';

export type CommunityChatTopic =
  | 'diseases'
  | 'pests'
  | 'weeds'
  | 'nutrition'
  | 'general';

export interface CommunityChatMessage {
  id: string;
  authorId: string;
  authorName: string;
  authorRegion?: string;
  authorPhotoUrl?: string;
  topic: CommunityChatTopic;
  cropType?: string;
  text: string;
  imageDataUrl?: string;
  imageDataUrls?: string[];
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
  isEdited?: boolean;
  isDemo?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
  createdAtMs?: number;
  updatedAtMs?: number;
  lastLoginAtMs?: number;
}

export interface UpdateUserProfileInput {
  displayName: string;
  farmName?: string;
  roleTitle?: string;
  region?: string;
  phone?: string;
  defaultAreaUnit?: 'га' | 'соток';
  defaultPlotType?: PlotType;
}

export interface FarmProfile {
  id: string;
  farmName: string;
  region?: string;
  totalAreaHa?: number;
  defaultPlotType?: PlotType;
  defaultAreaUnit?: 'га' | 'соток';
  notes?: string;
  isDefault?: boolean;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SaveFarmProfileInput {
  farmName: string;
  region?: string;
  totalAreaHa?: number;
  defaultPlotType?: PlotType;
  defaultAreaUnit?: 'га' | 'соток';
  notes?: string;
  isDefault?: boolean;
}

export type FieldCultivationType = 'open_field' | 'greenhouse';

export interface FieldPassport {
  id: string;
  ownerId: string;
  farmId: string;
  fieldName: string;
  areaHa: number;
  country: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  timezone: string;
  cultivationType: FieldCultivationType;
  soilType?: string;
  irrigationType?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SaveFieldPassportInput {
  farmId: string;
  fieldName: string;
  areaHa: number;
  country?: string;
  region?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  cultivationType?: FieldCultivationType;
  soilType?: string;
  irrigationType?: string;
}

export interface FieldSeason {
  seasonId: string;
  fieldId: string;
  ownerId: string;
  year: number;
  cropType: CropType;
  hybridName?: string;
  plantingDate?: string;
  harvestDate?: string;
  cropStage?: string;
  rowSpacingCm?: number;
  plantSpacingCm?: number;
  plantDensity?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
}

export interface SaveFieldSeasonInput {
  fieldId: string;
  year: number;
  cropType: CropType;
  hybridName?: string;
  plantingDate?: string;
  harvestDate?: string;
  cropStage?: string;
  rowSpacingCm?: number;
  plantSpacingCm?: number;
  plantDensity?: number;
}

export type ForecastAdjustmentDecision = 'approved' | 'rejected' | 'manual_edit';

export interface ForecastAdjustmentChangeItem {
  changeType: 'reschedule_date' | 'adjust_interval' | 'add_treatment' | 'review_composition';
  treatmentNumber: number;
  originalDateISO?: string;
  proposedDateISO: string;
  originalProducts: string[];
  proposedProducts: string[];
  reason: string;
  affectsAdjacentWeek: boolean;
}

export interface ForecastAdjustmentRecord {
  id: string;
  ownerId: string;
  farmId?: string;
  fieldId?: string;
  seasonId?: string;
  operationalPlanId: string;
  basePlanId: string;
  fieldName: string;
  weekKey: string;
  weekStart: string;
  weekEnd: string;
  analysisMode: 'forecast' | 'retrospective';
  evaluationStatus: 'matches_forecast' | 'needs_adjustment' | 'insufficient_data';
  modelSource: string;
  decision: ForecastAdjustmentDecision;
  summary: string;
  reasons: string[];
  changes: ForecastAdjustmentChangeItem[];
  adjacentWeekImpactNotes: string[];
  createdAtMs?: number;
  updatedAtMs?: number;
}

export type SaveForecastAdjustmentInput = Omit<
  ForecastAdjustmentRecord,
  'id' | 'ownerId' | 'createdAtMs' | 'updatedAtMs'
>;


