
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
}

export enum ProblemType {
  Weeds = 'weeds',
  Diseases = 'diseases',
  Pests = 'pests',
  Integrated = 'integrated',
}

export type PlotType = 'home' | 'field';

export interface IdentificationResult {
  crop: CropType | 'unknown';
  name: string;
  type: 'disease' | 'pest' | 'unknown';
  description: string;
  confidence: number;
}

export interface Herbicide {
  productName: string;
  activeIngredient: string;
  // FIX: Updated `applicationTime` to include `до/після` to match data.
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
  activeIngredient: string;
  rateHome?: string;
  rateField: string;
  category: 1 | 2 | 3; // 1: contact, 2: systemic, 3: biological
  applicationType: 'foliar' | 'soil';
  controls: {
    bacteriosis: boolean;
    phytophthora: boolean;
    rots: boolean;
    rootRots: boolean;
  };
}

export interface Insecticide {
  productName: string;
  activeIngredient: string;
  rateHome?: string;
  rateField: string;
  applicationType: 'foliar' | 'soil';
  controls: {
    aphids: boolean; // тлі
    thrips: boolean; // трипси
    whiteflies: boolean; // білокрилка
    mites: boolean; // кліщі
    lepidoptera: boolean; // лускокрилі
    coleoptera: boolean; // твердокрилі
  };
}

export interface CropData {
  herbicides: Herbicide[];
  fungicides: Fungicide[];
  insecticides: Insecticide[];
}
