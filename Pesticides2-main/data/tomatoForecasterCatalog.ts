import {
  HARVEST_FUNGICIDE_CATALOG_RECORDS,
  lookupHarvestFungicideCatalog,
} from '../../shared/tomato-forecaster-core/services/harvestFungicideCatalog';
import type {
  ExtendedDiseaseKey,
  FungicideMobility,
  FungicideProductCatalogEntry,
} from '../../shared/tomato-forecaster-core/types';

export type TomatoDiseaseKey = ExtendedDiseaseKey;
export type { FungicideMobility };

export interface TomatoDiseaseMeta {
  key: TomatoDiseaseKey;
  nameUK: string;
  nameEN: string;
  modelName: string;
  modelId:
    | 'blitecast'
    | 'tomcast'
    | 'bacterial_spot_marcuzzo'
    | 'bacterial_speck_heuristic'
    | 'botrytis_48h'
    | 'leaf_mold_48h'
    | 'powdery_mildew_48h';
  scientificTier: 'validated_model' | 'adapted_model' | 'heuristic_model';
}

export const TOMATO_FORECASTER_DISEASES: TomatoDiseaseMeta[] = [
  {
    key: 'Phytophthora infestans',
    nameUK: 'Фітофтороз',
    nameEN: 'Late Blight',
    modelName: 'BLITECAST (Wallin SV + Hyre)',
    modelId: 'blitecast',
    scientificTier: 'adapted_model',
  },
  {
    key: 'Alternaria solani',
    nameUK: 'Альтернаріоз',
    nameEN: 'Early Blight',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Septoria lycopersici',
    nameUK: 'Септоріоз',
    nameEN: 'Septoria Leaf Spot',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Colletotrichum spp.',
    nameUK: 'Антракноз',
    nameEN: 'Anthracnose',
    modelName: 'TOM-CAST (DSV)',
    modelId: 'tomcast',
    scientificTier: 'validated_model',
  },
  {
    key: 'Xanthomonas campestris',
    nameUK: 'Бактеріальна плямистість',
    nameEN: 'Bacterial Spot',
    modelName: 'Marcuzzo, Fernandes & Becker (2009/2015)',
    modelId: 'bacterial_spot_marcuzzo',
    scientificTier: 'validated_model',
  },
  {
    key: 'Pseudomonas syringae pv. tomato',
    nameUK: 'Бактеріальна крапчастість',
    nameEN: 'Bacterial Speck',
    modelName: 'Tomato Disease Forecaster 48h Cool-Wet',
    modelId: 'bacterial_speck_heuristic',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Botrytis cinerea',
    nameUK: 'Сіра гниль',
    nameEN: 'Gray Mold',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'botrytis_48h',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Passalora fulva',
    nameUK: 'Кладоспоріоз (бура плямистість)',
    nameEN: 'Leaf Mold',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'leaf_mold_48h',
    scientificTier: 'heuristic_model',
  },
  {
    key: 'Leveillula taurica',
    nameUK: 'Борошниста роса',
    nameEN: 'Powdery Mildew',
    modelName: 'Tomato Disease Forecaster 48h (UC IPM)',
    modelId: 'powdery_mildew_48h',
    scientificTier: 'heuristic_model',
  },
];

export interface TomatoForecasterCatalogEntry {
  catalogId: string;
  source: 'harvest_consulting_catalog';
  productName: string;
  aliases: string[];
  activeIngredients: string[];
  targetDiseases: TomatoDiseaseKey[];
  mobility: FungicideMobility;
  expectedProtectionDays: number;
  rainfastnessHours: number;
  minRetreatmentIntervalDays: number;
  preHarvestIntervalDays: number;
  maxApplicationsPerSeason: number;
  fracGroups: string[];
}

function toCatalogEntry(
  record: FungicideProductCatalogEntry & { aliases?: readonly string[] }
): TomatoForecasterCatalogEntry {
  return {
    catalogId: record.catalogId,
    source: 'harvest_consulting_catalog',
    productName: record.productName,
    aliases: record.aliases ? [...record.aliases] : [],
    activeIngredients: [...record.activeIngredients],
    targetDiseases: [...record.targetDiseases],
    mobility: record.mobility,
    expectedProtectionDays: record.expectedProtectionDays ?? 7,
    rainfastnessHours: record.rainfastnessHours ?? 2,
    minRetreatmentIntervalDays: record.minRetreatmentIntervalDays ?? 7,
    preHarvestIntervalDays: record.preHarvestIntervalDays ?? 14,
    maxApplicationsPerSeason: record.maxApplicationsPerSeason ?? 3,
    fracGroups: [...record.fracGroups],
  };
}

/**
 * Single source of truth: derived directly from the shared Tomato Disease Forecaster
 * Harvest Consulting fungicide catalog (`shared/tomato-forecaster-core`).
 */
export const TOMATO_FORECASTER_CATALOG: TomatoForecasterCatalogEntry[] =
  HARVEST_FUNGICIDE_CATALOG_RECORDS.map(toCatalogEntry);

export function findTomatoForecasterCatalogEntry(
  productName?: string
): TomatoForecasterCatalogEntry | null {
  const found = lookupHarvestFungicideCatalog(productName);
  return found ? toCatalogEntry(found) : null;
}

export function getTomatoDiseaseMeta(key: TomatoDiseaseKey): TomatoDiseaseMeta {
  return (
    TOMATO_FORECASTER_DISEASES.find((d) => d.key === key) || {
      key,
      nameUK: key,
      nameEN: key,
      modelName: 'Tomato Disease Forecaster',
      modelId: 'tomcast',
      scientificTier: 'heuristic_model',
    }
  );
}
