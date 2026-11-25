import { cropData } from '../data/cropData';
import { getDefaultFormulation } from '../data/formulations';
import { getManufacturer } from '../data/manufacturers';
import {
  CropData,
  CropType,
  CustomProductEntry,
  Fungicide,
  Herbicide,
  Insecticide,
  UnifiedCatalogProduct,
} from '../types';

export const ALL_CROP_TYPES: CropType[] = Object.values(CropType);

export const CORE_VEGETABLE_CROPS: CropType[] = [
  CropType.Tomato,
  CropType.Pepper,
  CropType.Eggplant,
  CropType.Cabbage,
  CropType.Onion,
  CropType.Pumpkin,
  CropType.Carrot,
  CropType.Potato,
];

function entryToFungicide(entry: CustomProductEntry): Fungicide {
  return {
    productName: entry.productName,
    manufacturer: entry.manufacturer,
    formulation: entry.formulation,
    activeIngredient: entry.activeIngredient,
    activeIngredientEN: entry.activeIngredientEN,
    fracCode: entry.resistanceCode,
    category: entry.category || 2,
    applicationType: entry.applicationType || 'foliar',
    rateHome: entry.rateHome || '',
    rateField: entry.rateField || '',
    controls: {
      bacteriosis: Boolean(entry.controls?.bacteriosis),
      phytophthora: Boolean(entry.controls?.phytophthora),
      rots: Boolean(entry.controls?.rots),
      rootRots: Boolean(entry.controls?.rootRots),
    },
  };
}

function entryToInsecticide(entry: CustomProductEntry): Insecticide {
  return {
    productName: entry.productName,
    manufacturer: entry.manufacturer,
    formulation: entry.formulation,
    activeIngredient: entry.activeIngredient,
    activeIngredientEN: entry.activeIngredientEN,
    iracCode: entry.resistanceCode,
    applicationType: entry.applicationType || 'foliar',
    systemicType: entry.systemicType || 'системно-контактний',
    preCare: Boolean(entry.preCare),
    rateHome: entry.rateHome || '',
    rateField: entry.rateField || '',
    controls: {
      aphids: Boolean(entry.controls?.aphids),
      thrips: Boolean(entry.controls?.thrips),
      whiteflies: Boolean(entry.controls?.whiteflies),
      mites: Boolean(entry.controls?.mites),
      lepidoptera: Boolean(entry.controls?.lepidoptera),
      coleoptera: Boolean(entry.controls?.coleoptera),
    },
  };
}

function entryToHerbicide(entry: CustomProductEntry): Herbicide {
  const rateText = entry.applicationInfo || entry.rateField || entry.rateHome || '';
  return {
    productName: entry.productName,
    manufacturer: entry.manufacturer,
    formulation: entry.formulation,
    activeIngredient: entry.activeIngredient,
    activeIngredientEN: entry.activeIngredientEN,
    applicationTime: entry.applicationTime || 'після',
    registrationUA: '+',
    description: entry.description || entry.activeIngredient,
    applicationInfo: rateText,
    spectrum: {
      sensitive: [],
      moderatelySensitive: [],
      resistant: [],
    },
  };
}

export function getEffectiveCropData(
  customProducts: CustomProductEntry[] = []
): Record<CropType, CropData> {
  const merged = {} as Record<CropType, CropData>;

  (Object.keys(cropData) as CropType[]).forEach((crop) => {
    const base = cropData[crop];
    merged[crop] = {
      herbicides: [...base.herbicides],
      fungicides: [...base.fungicides],
      insecticides: [...base.insecticides],
    };
  });

  if (!customProducts || customProducts.length === 0) {
    return merged;
  }

  customProducts.forEach((entry) => {
    const normName = entry.productName.trim().toLowerCase();
    if (!normName) return;

    (entry.crops || []).forEach((crop) => {
      const target = merged[crop];
      if (!target) return;

      if (entry.productType === 'fungicide') {
        const nextItem = entryToFungicide(entry);
        const existingIdx = target.fungicides.findIndex(
          (f) => f.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          target.fungicides[existingIdx] = {
            ...target.fungicides[existingIdx],
            ...nextItem,
            rateHome: nextItem.rateHome || target.fungicides[existingIdx].rateHome,
            rateField: nextItem.rateField || target.fungicides[existingIdx].rateField,
          };
        } else {
          target.fungicides.push(nextItem);
        }
      } else if (entry.productType === 'insecticide') {
        const nextItem = entryToInsecticide(entry);
        const existingIdx = target.insecticides.findIndex(
          (i) => i.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          target.insecticides[existingIdx] = {
            ...target.insecticides[existingIdx],
            ...nextItem,
            rateHome: nextItem.rateHome || target.insecticides[existingIdx].rateHome,
            rateField: nextItem.rateField || target.insecticides[existingIdx].rateField,
          };
        } else {
          target.insecticides.push(nextItem);
        }
      } else if (entry.productType === 'herbicide') {
        const nextItem = entryToHerbicide(entry);
        const existingIdx = target.herbicides.findIndex(
          (h) => h.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          target.herbicides[existingIdx] = {
            ...target.herbicides[existingIdx],
            ...nextItem,
            applicationInfo: nextItem.applicationInfo || target.herbicides[existingIdx].applicationInfo,
          };
        } else {
          target.herbicides.push(nextItem);
        }
      }
    });
  });

  return merged;
}

export function getUnifiedCatalogProducts(
  customProducts: CustomProductEntry[] = []
): UnifiedCatalogProduct[] {
  const effective = getEffectiveCropData(customProducts);
  const map = new Map<
    string,
    UnifiedCatalogProduct & { cropSet: Set<CropType> }
  >();

  const customByKey = new Map<string, CustomProductEntry>();
  customProducts.forEach((cp) => {
    customByKey.set(`${cp.productName.trim().toLowerCase()}::${cp.productType}`, cp);
  });

  (Object.entries(effective) as Array<[CropType, CropData]>).forEach(([crop, data]) => {
    data.fungicides.forEach((f) => {
      const key = `${f.productName.trim().toLowerCase()}::fungicide`;
      const customMatch = customByKey.get(key);
      const existing = map.get(key);
      if (existing) {
        existing.cropSet.add(crop);
        if (!existing.rateField && f.rateField) existing.rateField = f.rateField;
        if (!existing.rateHome && f.rateHome) existing.rateHome = f.rateHome;
      } else {
        const mfr = f.manufacturer || getManufacturer(f.productName);
        const form = f.formulation || getDefaultFormulation(f.productName);
        map.set(key, {
          productName: f.productName,
          productType: 'fungicide',
          manufacturer: mfr,
          formulation: form,
          activeIngredient: f.activeIngredient,
          activeIngredientEN: f.activeIngredientEN,
          resistanceCode: f.fracCode || customMatch?.resistanceCode,
          applicationType: f.applicationType,
          category: f.category,
          rateHome: f.rateHome,
          rateField: f.rateField,
          controls: f.controls,
          crops: [],
          cropSet: new Set([crop]),
          isCustom: Boolean(customMatch),
          customEntry: customMatch,
          sourceType: customMatch?.sourceType,
          sourceName: customMatch?.sourceName,
          sourceUrl: customMatch?.sourceUrl,
        });
      }
    });

    data.insecticides.forEach((i) => {
      const key = `${i.productName.trim().toLowerCase()}::insecticide`;
      const customMatch = customByKey.get(key);
      const existing = map.get(key);
      if (existing) {
        existing.cropSet.add(crop);
        if (!existing.rateField && i.rateField) existing.rateField = i.rateField;
        if (!existing.rateHome && i.rateHome) existing.rateHome = i.rateHome;
      } else {
        const mfr = i.manufacturer || getManufacturer(i.productName);
        const form = i.formulation || getDefaultFormulation(i.productName);
        map.set(key, {
          productName: i.productName,
          productType: 'insecticide',
          manufacturer: mfr,
          formulation: form,
          activeIngredient: i.activeIngredient,
          activeIngredientEN: i.activeIngredientEN,
          resistanceCode: i.iracCode || customMatch?.resistanceCode,
          applicationType: i.applicationType,
          systemicType: i.systemicType,
          preCare: i.preCare,
          rateHome: i.rateHome,
          rateField: i.rateField,
          controls: i.controls,
          crops: [],
          cropSet: new Set([crop]),
          isCustom: Boolean(customMatch),
          customEntry: customMatch,
          sourceType: customMatch?.sourceType,
          sourceName: customMatch?.sourceName,
          sourceUrl: customMatch?.sourceUrl,
        });
      }
    });

    data.herbicides.forEach((h) => {
      if (!h.productName.trim()) return;
      const key = `${h.productName.trim().toLowerCase()}::herbicide`;
      const customMatch = customByKey.get(key);
      const existing = map.get(key);
      if (existing) {
        existing.cropSet.add(crop);
      } else {
        const mfr = h.manufacturer || getManufacturer(h.productName);
        const form = h.formulation || getDefaultFormulation(h.productName);
        map.set(key, {
          productName: h.productName,
          productType: 'herbicide',
          manufacturer: mfr,
          formulation: form,
          activeIngredient: h.activeIngredient,
          activeIngredientEN: h.activeIngredientEN,
          applicationInfo: h.applicationInfo,
          rateField: h.applicationInfo,
          crops: [],
          cropSet: new Set([crop]),
          isCustom: Boolean(customMatch),
          customEntry: customMatch,
          sourceType: customMatch?.sourceType,
          sourceName: customMatch?.sourceName,
          sourceUrl: customMatch?.sourceUrl,
        });
      }
    });
  });

  return Array.from(map.values())
    .map(({ cropSet, ...rest }) => ({
      ...rest,
      crops: Array.from(cropSet),
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
}
