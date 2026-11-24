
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
  spectrum: {
    sensitive: string[];
    moderatelySensitive: string[];
    resistant: string[];
  };
}

export interface Fungicide {
  productName: string;
  manufacturer?: string;
  formulation?: string;
  activeIngredient: string;
  activeIngredientEN?: string;
  fracCode?: string;
  category: 1 | 2 | 3; // 1: contact, 2: systemic, 3: biological
  applicationType: 'soil' | 'foliar';
  rateHome?: string;
  rateField?: string;
  controls: {
    bacteriosis: boolean;
    phytophthora: boolean;
    rots: boolean;
    rootRots: boolean;
  };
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
  cropType: CropType;
  plotType: PlotType;
  area: number;
  areaUnit: 'соток' | 'га';
  plan: Plan[];
  sowingDate?: string;
  fieldName?: string;
  hybridName?: string;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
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
  templateName: string;
  description?: string;
  cropType: CropType;
  plotType: PlotType;
  period?: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  plan: Plan[];
  createdAtMs?: number;
  updatedAtMs?: number;
}

