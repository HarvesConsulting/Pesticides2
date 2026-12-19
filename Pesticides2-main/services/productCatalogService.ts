import { cropData } from '../data/cropData';
import { getDefaultFormulation } from '../data/formulations';
import {
  getDefaultFungicideRotDetails,
  mergeRotDetails,
} from '../data/fungicideRotDetails';
import {
  getDefaultSoilApplicationProfile,
  sanitizeSoilApplicationProfile,
} from '../data/soilApplicationDetails';
import { getManufacturer } from '../data/manufacturers';
import {
  CropData,
  CropType,
  CustomProductEntry,
  Fungicide,
  Herbicide,
  Insecticide,
  ProductControlsMap,
  UnifiedCatalogCropDetail,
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
    ...(entry.rotDetails !== undefined ? { rotDetails: { ...entry.rotDetails } } : {}),
    ...(entry.soilApplication
      ? { soilApplication: sanitizeSoilApplicationProfile(entry.soilApplication) }
      : {}),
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
    ...(entry.soilApplication
      ? { soilApplication: sanitizeSoilApplicationProfile(entry.soilApplication) }
      : {}),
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
    ...(entry.soilApplication
      ? { soilApplication: sanitizeSoilApplicationProfile(entry.soilApplication) }
      : {}),
  };
}

function mergeControls(
  base?: ProductControlsMap,
  incoming?: ProductControlsMap
): ProductControlsMap | undefined {
  if (!base && !incoming) return undefined;
  const merged: ProductControlsMap = { ...(base || {}) };
  if (incoming) {
    (Object.keys(incoming) as Array<keyof ProductControlsMap>).forEach((key) => {
      if (incoming[key]) {
        merged[key] = true;
      } else if (merged[key] === undefined) {
        merged[key] = false;
      }
    });
  }
  return merged;
}

const BUILT_IN_PRODUCT_KEYS: Set<string> = (() => {
  const keys = new Set<string>();
  (Object.values(cropData) as CropData[]).forEach((data) => {
    data.fungicides.forEach((f) => {
      if (f.productName.trim()) {
        keys.add(`${f.productName.trim().toLowerCase()}::fungicide`);
      }
    });
    data.insecticides.forEach((i) => {
      if (i.productName.trim()) {
        keys.add(`${i.productName.trim().toLowerCase()}::insecticide`);
      }
    });
    data.herbicides.forEach((h) => {
      if (h.productName.trim()) {
        keys.add(`${h.productName.trim().toLowerCase()}::herbicide`);
      }
    });
  });
  return keys;
})();

export function isBuiltInCatalogProduct(
  productName: string,
  productType: 'fungicide' | 'insecticide' | 'herbicide'
): boolean {
  return BUILT_IN_PRODUCT_KEYS.has(`${productName.trim().toLowerCase()}::${productType}`);
}

export function getEffectiveCropData(
  customProducts: CustomProductEntry[] = []
): Record<CropType, CropData> {
  const merged = {} as Record<CropType, CropData>;

  (Object.keys(cropData) as CropType[]).forEach((crop) => {
    const base = cropData[crop];
    merged[crop] = {
      herbicides: base.herbicides.map((h) => ({
        ...h,
        soilApplication: h.soilApplication
          ? sanitizeSoilApplicationProfile(h.soilApplication)
          : getDefaultSoilApplicationProfile({
              productName: h.productName,
              productType: 'herbicide',
              applicationTime: h.applicationTime,
            }),
      })),
      fungicides: base.fungicides.map((f) => ({
        ...f,
        rotDetails: f.rotDetails
          ? { ...f.rotDetails }
          : getDefaultFungicideRotDetails(f.productName),
        soilApplication: f.soilApplication
          ? sanitizeSoilApplicationProfile(f.soilApplication)
          : getDefaultSoilApplicationProfile({
              productName: f.productName,
              productType: 'fungicide',
              applicationType: f.applicationType,
            }),
      })),
      insecticides: base.insecticides.map((i) => ({
        ...i,
        soilApplication: i.soilApplication
          ? sanitizeSoilApplicationProfile(i.soilApplication)
          : getDefaultSoilApplicationProfile({
              productName: i.productName,
              productType: 'insecticide',
              applicationType: i.applicationType,
            }),
      })),
    };
  });

  if (!customProducts || customProducts.length === 0) {
    return merged;
  }

  customProducts.forEach((entry) => {
    const normName = entry.productName.trim().toLowerCase();
    if (!normName) return;

    const assignedCrops = new Set(entry.crops || []);
    const isAuthoritativeEdit =
      entry.sourceType === 'manual' && entry.sourceName !== 'Державний реєстр пестицидів';

    if (isAuthoritativeEdit) {
      (Object.keys(merged) as CropType[]).forEach((crop) => {
        if (assignedCrops.has(crop)) return;
        const target = merged[crop];
        if (!target) return;
        if (entry.productType === 'fungicide') {
          target.fungicides = target.fungicides.filter(
            (f) => f.productName.trim().toLowerCase() !== normName
          );
        } else if (entry.productType === 'insecticide') {
          target.insecticides = target.insecticides.filter(
            (i) => i.productName.trim().toLowerCase() !== normName
          );
        } else if (entry.productType === 'herbicide') {
          target.herbicides = target.herbicides.filter(
            (h) => h.productName.trim().toLowerCase() !== normName
          );
        }
      });
    }

    (entry.crops || []).forEach((crop) => {
      const target = merged[crop];
      if (!target) return;

      if (entry.productType === 'fungicide') {
        const nextItem = entryToFungicide(entry);
        const existingIdx = target.fungicides.findIndex(
          (f) => f.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          const prev = target.fungicides[existingIdx];
          target.fungicides[existingIdx] = isAuthoritativeEdit
            ? {
                ...prev,
                ...nextItem,
                manufacturer: nextItem.manufacturer,
                formulation: nextItem.formulation,
                activeIngredientEN: nextItem.activeIngredientEN,
                fracCode: nextItem.fracCode,
                rateHome: nextItem.rateHome,
                rateField: nextItem.rateField,
                rotDetails:
                  entry.rotDetails !== undefined
                    ? { ...entry.rotDetails }
                    : prev.rotDetails,
                soilApplication:
                  entry.soilApplication !== undefined
                    ? sanitizeSoilApplicationProfile(entry.soilApplication)
                    : prev.soilApplication,
              }
            : {
                ...prev,
                ...nextItem,
                manufacturer: nextItem.manufacturer || prev.manufacturer,
                formulation: nextItem.formulation || prev.formulation,
                activeIngredientEN: nextItem.activeIngredientEN || prev.activeIngredientEN,
                fracCode: nextItem.fracCode || prev.fracCode,
                rateHome: nextItem.rateHome || prev.rateHome,
                rateField: nextItem.rateField || prev.rateField,
                rotDetails:
                  entry.rotDetails !== undefined
                    ? mergeRotDetails(prev.rotDetails, entry.rotDetails)
                    : prev.rotDetails,
                soilApplication:
                  entry.soilApplication !== undefined
                    ? sanitizeSoilApplicationProfile(entry.soilApplication)
                    : prev.soilApplication,
              };
        } else {
          target.fungicides.push({
            ...nextItem,
            rotDetails:
              entry.rotDetails !== undefined
                ? { ...entry.rotDetails }
                : getDefaultFungicideRotDetails(nextItem.productName),
            soilApplication:
              entry.soilApplication !== undefined
                ? sanitizeSoilApplicationProfile(entry.soilApplication)
                : getDefaultSoilApplicationProfile({
                    productName: nextItem.productName,
                    productType: 'fungicide',
                    applicationType: nextItem.applicationType,
                  }),
          });
        }
      } else if (entry.productType === 'insecticide') {
        const nextItem = entryToInsecticide(entry);
        const existingIdx = target.insecticides.findIndex(
          (i) => i.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          const prev = target.insecticides[existingIdx];
          target.insecticides[existingIdx] = isAuthoritativeEdit
            ? {
                ...prev,
                ...nextItem,
                manufacturer: nextItem.manufacturer,
                formulation: nextItem.formulation,
                activeIngredientEN: nextItem.activeIngredientEN,
                iracCode: nextItem.iracCode,
                rateHome: nextItem.rateHome,
                rateField: nextItem.rateField,
                soilApplication:
                  entry.soilApplication !== undefined
                    ? sanitizeSoilApplicationProfile(entry.soilApplication)
                    : prev.soilApplication,
              }
            : {
                ...prev,
                ...nextItem,
                manufacturer: nextItem.manufacturer || prev.manufacturer,
                formulation: nextItem.formulation || prev.formulation,
                activeIngredientEN: nextItem.activeIngredientEN || prev.activeIngredientEN,
                iracCode: nextItem.iracCode || prev.iracCode,
                rateHome: nextItem.rateHome || prev.rateHome,
                rateField: nextItem.rateField || prev.rateField,
                soilApplication:
                  entry.soilApplication !== undefined
                    ? sanitizeSoilApplicationProfile(entry.soilApplication)
                    : prev.soilApplication,
              };
        } else {
          target.insecticides.push({
            ...nextItem,
            soilApplication:
              entry.soilApplication !== undefined
                ? sanitizeSoilApplicationProfile(entry.soilApplication)
                : getDefaultSoilApplicationProfile({
                    productName: nextItem.productName,
                    productType: 'insecticide',
                    applicationType: nextItem.applicationType,
                  }),
          });
        }
      } else if (entry.productType === 'herbicide') {
        const nextItem = entryToHerbicide(entry);
        const existingIdx = target.herbicides.findIndex(
          (h) => h.productName.trim().toLowerCase() === normName
        );
        if (existingIdx >= 0) {
          const prev = target.herbicides[existingIdx];
          target.herbicides[existingIdx] = {
            ...prev,
            ...nextItem,
            manufacturer: isAuthoritativeEdit
              ? nextItem.manufacturer
              : nextItem.manufacturer || prev.manufacturer,
            formulation: isAuthoritativeEdit
              ? nextItem.formulation
              : nextItem.formulation || prev.formulation,
            activeIngredientEN: isAuthoritativeEdit
              ? nextItem.activeIngredientEN
              : nextItem.activeIngredientEN || prev.activeIngredientEN,
            registrationUA: prev.registrationUA || nextItem.registrationUA,
            registrationWorld: prev.registrationWorld,
            spectrum: prev.spectrum || nextItem.spectrum,
            description:
              entry.description !== undefined ? entry.description : prev.description,
            applicationInfo: isAuthoritativeEdit
              ? nextItem.applicationInfo
              : nextItem.applicationInfo || prev.applicationInfo,
            soilApplication:
              entry.soilApplication !== undefined
                ? sanitizeSoilApplicationProfile(entry.soilApplication)
                : prev.soilApplication,
          };
        } else {
          target.herbicides.push({
            ...nextItem,
            soilApplication:
              entry.soilApplication !== undefined
                ? sanitizeSoilApplicationProfile(entry.soilApplication)
                : getDefaultSoilApplicationProfile({
                    productName: nextItem.productName,
                    productType: 'herbicide',
                    applicationTime: nextItem.applicationTime,
                  }),
          });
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
    UnifiedCatalogProduct & {
      cropSet: Set<CropType>;
      cropDetailMap: Map<CropType, UnifiedCatalogCropDetail>;
    }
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
      const cropDetail: UnifiedCatalogCropDetail = {
        crop,
        rateField: f.rateField,
        rateHome: f.rateHome,
        controls: f.controls,
        rotDetails: f.rotDetails,
        soilApplication: f.soilApplication,
      };
      if (existing) {
        existing.cropSet.add(crop);
        if (!existing.cropDetailMap.has(crop)) {
          existing.cropDetailMap.set(crop, cropDetail);
        }
        if (!existing.rateField && f.rateField) existing.rateField = f.rateField;
        if (!existing.rateHome && f.rateHome) existing.rateHome = f.rateHome;
        if (!existing.activeIngredientEN && f.activeIngredientEN) {
          existing.activeIngredientEN = f.activeIngredientEN;
        }
        if (!existing.resistanceCode && f.fracCode) {
          existing.resistanceCode = f.fracCode;
        }
        if (!existing.soilApplication && f.soilApplication) {
          existing.soilApplication = f.soilApplication;
        }
        existing.controls = mergeControls(existing.controls, f.controls);
        existing.rotDetails = mergeRotDetails(existing.rotDetails, f.rotDetails);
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
          controls: { ...f.controls },
          rotDetails: f.rotDetails ? { ...f.rotDetails } : getDefaultFungicideRotDetails(f.productName),
          soilApplication:
            f.soilApplication ||
            getDefaultSoilApplicationProfile({
              productName: f.productName,
              productType: 'fungicide',
              applicationType: f.applicationType,
            }),
          crops: [],
          cropSet: new Set([crop]),
          cropDetailMap: new Map([[crop, cropDetail]]),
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
      const cropDetail: UnifiedCatalogCropDetail = {
        crop,
        rateField: i.rateField,
        rateHome: i.rateHome,
        controls: i.controls,
        soilApplication: i.soilApplication,
      };
      if (existing) {
        existing.cropSet.add(crop);
        if (!existing.cropDetailMap.has(crop)) {
          existing.cropDetailMap.set(crop, cropDetail);
        }
        if (!existing.rateField && i.rateField) existing.rateField = i.rateField;
        if (!existing.rateHome && i.rateHome) existing.rateHome = i.rateHome;
        if (!existing.activeIngredientEN && i.activeIngredientEN) {
          existing.activeIngredientEN = i.activeIngredientEN;
        }
        if (!existing.resistanceCode && i.iracCode) {
          existing.resistanceCode = i.iracCode;
        }
        if (!existing.soilApplication && i.soilApplication) {
          existing.soilApplication = i.soilApplication;
        }
        if (i.preCare) existing.preCare = true;
        existing.controls = mergeControls(existing.controls, i.controls);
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
          controls: { ...i.controls },
          soilApplication:
            i.soilApplication ||
            getDefaultSoilApplicationProfile({
              productName: i.productName,
              productType: 'insecticide',
              applicationType: i.applicationType,
            }),
          crops: [],
          cropSet: new Set([crop]),
          cropDetailMap: new Map([[crop, cropDetail]]),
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
      const cropDetail: UnifiedCatalogCropDetail = {
        crop,
        applicationInfo: h.applicationInfo,
        description: h.description,
        soilApplication: h.soilApplication,
      };
      if (existing) {
        existing.cropSet.add(crop);
        if (!existing.cropDetailMap.has(crop)) {
          existing.cropDetailMap.set(crop, cropDetail);
        }
        if (!existing.applicationInfo && h.applicationInfo) {
          existing.applicationInfo = h.applicationInfo;
          existing.rateField = h.applicationInfo;
        }
        if (!existing.description && h.description) {
          existing.description = h.description;
        }
        if (!existing.activeIngredientEN && h.activeIngredientEN) {
          existing.activeIngredientEN = h.activeIngredientEN;
        }
        if (!existing.registrationWorld && h.registrationWorld) {
          existing.registrationWorld = h.registrationWorld;
        }
        if (!existing.soilApplication && h.soilApplication) {
          existing.soilApplication = h.soilApplication;
        }
        if (existing.spectrum && h.spectrum) {
          existing.spectrum = {
            sensitive: Array.from(
              new Set([...existing.spectrum.sensitive, ...(h.spectrum.sensitive || [])])
            ),
            moderatelySensitive: Array.from(
              new Set([
                ...existing.spectrum.moderatelySensitive,
                ...(h.spectrum.moderatelySensitive || []),
              ])
            ),
            resistant: Array.from(
              new Set([...existing.spectrum.resistant, ...(h.spectrum.resistant || [])])
            ),
          };
        }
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
          applicationTime: h.applicationTime,
          registrationUA: h.registrationUA,
          registrationWorld: h.registrationWorld,
          description: h.description,
          applicationInfo: h.applicationInfo,
          rateField: h.applicationInfo,
          spectrum: h.spectrum
            ? {
                sensitive: [...(h.spectrum.sensitive || [])],
                moderatelySensitive: [...(h.spectrum.moderatelySensitive || [])],
                resistant: [...(h.spectrum.resistant || [])],
              }
            : undefined,
          soilApplication:
            h.soilApplication ||
            getDefaultSoilApplicationProfile({
              productName: h.productName,
              productType: 'herbicide',
              applicationTime: h.applicationTime,
            }),
          crops: [],
          cropSet: new Set([crop]),
          cropDetailMap: new Map([[crop, cropDetail]]),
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
    .map(({ cropSet, cropDetailMap, ...rest }) => ({
      ...rest,
      crops: Array.from(cropSet),
      cropDetails: Array.from(cropDetailMap.values()),
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName, 'uk'));
}
