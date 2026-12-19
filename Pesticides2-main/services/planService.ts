import { CropData, CropType, PlotType, Fungicide, Insecticide, Product, Plan, TankMixCompatibilityDatabase } from '../types';
import { cropData } from '../data/cropData';
import { getProductResistanceSummary } from './resistanceService';
import { checkCandidateAgainstMix, getProductMaxApplications } from './compatibilityService';
import { getNumericAmountForArea } from './calculationService';
import { normalizeProductNameKey } from './priceCalculationService';
import { FreeStockRemainder, toBaseDimensionAmount } from './systemsAnalyticsService';
import { DEFAULT_SEEDLING_OFFSET_DAYS, isSeedlingTreatmentStage } from './weeklyScheduleService';
import {
    checkProductCropRegistration,
    extractCropRateFromRegistryScope,
    StateRegistryEntry,
} from './stateRegistryService';
import {
    EuActiveSubstance,
    isProductApprovedInEu,
} from './euPesticidesService';

export interface FreeStockPrioritizationOptions {
    freeStockMap?: Map<string, FreeStockRemainder>;
    area?: number;
    prioritizeFreeStock?: boolean;
}

export interface UaLawFilterOptions {
    isUaLawOnly?: boolean;
    stateRegistryEntries?: StateRegistryEntry[];
}

export interface EuLawFilterOptions {
    isEuLawOnly?: boolean;
    euSubstances?: EuActiveSubstance[];
}

export const isProductPermittedInEu = (
    productName: string,
    activeIngredient: string,
    activeIngredientEN: string | undefined,
    euSubstances: EuActiveSubstance[]
): boolean => {
    return isProductApprovedInEu(productName, activeIngredient, activeIngredientEN, euSubstances);
};

export const isProductRegisteredInUaForCrop = (
    productName: string,
    cropType: CropType,
    stateRegistryEntries: StateRegistryEntry[],
    activeIngredient?: string
): boolean => {
    if (!stateRegistryEntries || stateRegistryEntries.length === 0) return false;
    return (
        checkProductCropRegistration(
            productName,
            cropType,
            stateRegistryEntries,
            activeIngredient
        ).status === 'registered_active'
    );
};

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const TOP_5_FUNGICIDES = ['Блу Голд', 'Зорвек Інкантія', 'Ридоміл Голд Р', 'Сігнум', 'Квадріс', 'Медян Екстра'];
const PRIORITY_FUNGICIDES = ['Блу Голд'];
const EARLY_PRIORITY_INSECTICIDES = ['Аркеро', 'Моспілан'];
const DELAYED_INSECTICIDES = ['Мовенто', 'Кораген'];

const SPECIAL_SYSTEMIC_FUNGICIDES = ['Ридоміл Голд Р', 'Ридоміл Голд', 'Акробат МЦ'];

const HIGH_RISK_FRAC_CODES = new Set(['1', '4', '7', '11', '40', '49']);

const getCanonicalName = (productName: string): string => {
    if (productName === 'Ридоміл Голд Р') return 'Ридоміл Голд';
    if (['Квадріс', 'Кустодія', 'Квадріс Топ'].includes(productName)) return 'Квадріс';
    if (['Лірум', 'Ексірель'].includes(productName)) return 'Ексірель';
    return productName;
};

const isCopperBased = (product: Fungicide): boolean => {
    const copperIngredients = ['міді гідроксид', 'гідроокис міді', 'міді хлорокис', 'хлорокис міді', 'оксихлорид міді', 'міді сульфат', 'міді оксид', 'оксид міді', 'фосфат міді'];
    return copperIngredients.some(ci => product.activeIngredient.toLowerCase().includes(ci));
};

const ADAMA_PRODUCTS = [
    'Агіл', 'Апріорі', 'Бельведер Форте', 'Відблок Плюс', 'Галіган', 'Гліфоган', 'Голтікс Голд', 'Голтікс Титан', 'Евентус', 'Ерроу', 'Каліф', 'Каліф Мега', 'Легато Тріо', 'Містраль', 'Нікоган', 'Пауертвін', 'Пендіган', 'Прометрекс', 'Рейсер', 'Султан', 'Султан Твін', 'Томіган', 'Триггер', 'Трифлурекс',
    'Бампер', 'Бампер Супер', 'Банджо', 'Банджо Форте', 'Бенелус', 'Екселеріс', 'Карнеоль', 'Кустодія', 'Ліндер', 'Максентіс', 'Меганік', 'Мерпан Платинум', 'Оріус', 'Супрім', 'Сфінкс Екстра', 'Фольпан', 'Фольпан Голд',
    'Аполло', 'Аркеро', 'Галіл', 'Корморан', 'Косейр', 'Ламдекс', 'Маврік', 'Пірімор', 'Пірінекс Супер', 'Рімон Фаст', 'Цезар'
];

export const isAdamaProduct = (productName: string) => {
    return ADAMA_PRODUCTS.some(adamaName => 
        productName.toLowerCase().includes(adamaName.toLowerCase())
    );
};

export const generateLocalProtectionPlan = (
    cropType: CropType,
    plotType: PlotType,
    period: number,
    isPreCare: boolean = false,
    isAdamaOnly: boolean = false,
    customInterval?: number,
    compatibilityDb?: TankMixCompatibilityDatabase,
    customCropData?: Record<CropType, CropData>,
    freeStockOptions?: FreeStockPrioritizationOptions,
    uaLawOptions?: UaLawFilterOptions,
    euLawOptions?: EuLawFilterOptions
): Plan[] => {
    const allCropData = customCropData || cropData;
    const crop = allCropData[cropType];
    if (!crop) return [];

    const prioritizeFreeStock = freeStockOptions?.prioritizeFreeStock ?? true;
    const plannedArea = freeStockOptions?.area && freeStockOptions.area > 0 ? freeStockOptions.area : 0;
    const workingFreeStock = new Map<string, { freeMassG: number; freeVolumeMl: number; assignedUses: number }>();

    if (prioritizeFreeStock && freeStockOptions?.freeStockMap) {
        freeStockOptions.freeStockMap.forEach((rem, key) => {
            if (!rem.unitMismatch && (rem.freeMassG > 0.0001 || rem.freeVolumeMl > 0.0001)) {
                workingFreeStock.set(key, {
                    freeMassG: rem.freeMassG,
                    freeVolumeMl: rem.freeVolumeMl,
                    assignedUses: 0,
                });
            }
        });
    }

    const getProductFreeStockBonus = (product: {
        productName: string;
        rateHome?: string;
        rateField?: string;
        applicationInfo?: string;
    }): number => {
        if (!prioritizeFreeStock || workingFreeStock.size === 0) return 0;
        const key = normalizeProductNameKey(product.productName);
        const entry = workingFreeStock.get(key);
        if (!entry || (entry.freeMassG <= 0.0001 && entry.freeVolumeMl <= 0.0001)) {
            return 0;
        }

        if (plannedArea > 0) {
            const rate =
                (plotType === 'home' ? product.rateHome : product.rateField) ||
                product.applicationInfo ||
                '';
            const amt = getNumericAmountForArea(rate, plannedArea, plotType);
            if (amt) {
                const base = toBaseDimensionAmount(amt.value, amt.unit);
                if (base?.dimension === 'mass') {
                    if (entry.freeMassG <= 0.0001) return 0;
                    if (entry.freeMassG >= base.baseAmount - 0.0001) {
                        return entry.assignedUses === 0 ? 125 : 105;
                    }
                    return 70;
                }
                if (base?.dimension === 'volume') {
                    if (entry.freeVolumeMl <= 0.0001) return 0;
                    if (entry.freeVolumeMl >= base.baseAmount - 0.0001) {
                        return entry.assignedUses === 0 ? 125 : 105;
                    }
                    return 70;
                }
            }
        }

        return entry.assignedUses === 0 ? 120 : 75;
    };

    const consumeFreeStockForProduct = (product: {
        productName: string;
        rateHome?: string;
        rateField?: string;
        applicationInfo?: string;
    }) => {
        if (!prioritizeFreeStock || workingFreeStock.size === 0) return;
        const key = normalizeProductNameKey(product.productName);
        const entry = workingFreeStock.get(key);
        if (!entry) return;

        entry.assignedUses += 1;
        if (plannedArea > 0) {
            const rate =
                (plotType === 'home' ? product.rateHome : product.rateField) ||
                product.applicationInfo ||
                '';
            const amt = getNumericAmountForArea(rate, plannedArea, plotType);
            if (amt) {
                const base = toBaseDimensionAmount(amt.value, amt.unit);
                if (base?.dimension === 'mass' && entry.freeMassG > 0) {
                    entry.freeMassG = Math.max(0, entry.freeMassG - base.baseAmount);
                } else if (base?.dimension === 'volume' && entry.freeVolumeMl > 0) {
                    entry.freeVolumeMl = Math.max(0, entry.freeVolumeMl - base.baseAmount);
                }
            }
        }
    };

    const sortByFreeStockPriority = <T extends { productName: string; rateHome?: string; rateField?: string }>(
        items: T[]
    ): T[] => {
        if (!prioritizeFreeStock || workingFreeStock.size === 0) return items;
        return [...items].sort((a, b) => getProductFreeStockBonus(b) - getProductFreeStockBonus(a));
    };

    const isUaLawOnly = Boolean(uaLawOptions?.isUaLawOnly);
    const stateRegistryEntries = uaLawOptions?.stateRegistryEntries;

    let fungicidesList: Fungicide[] = crop.fungicides;
    let insecticidesList: Insecticide[] = crop.insecticides;

    if (isUaLawOnly) {
        if (!stateRegistryEntries || stateRegistryEntries.length === 0) {
            return [];
        }

        const seenFungicides = new Set<string>();
        const uaFungicides: Fungicide[] = [];
        for (const f of crop.fungicides) {
            const key = f.productName.trim().toLowerCase();
            if (seenFungicides.has(key)) continue;
            if (isProductRegisteredInUaForCrop(f.productName, cropType, stateRegistryEntries, f.activeIngredient)) {
                seenFungicides.add(key);
                uaFungicides.push(f);
            }
        }
        // Supplement with catalog products from other crops that are actively registered in Ukraine for this crop
        for (const otherData of Object.values(allCropData)) {
            for (const f of otherData.fungicides) {
                const key = f.productName.trim().toLowerCase();
                if (seenFungicides.has(key)) continue;
                const check = checkProductCropRegistration(f.productName, cropType, stateRegistryEntries, f.activeIngredient);
                if (check.status === 'registered_active') {
                    seenFungicides.add(key);
                    const extracted = check.matchedEntry
                        ? extractCropRateFromRegistryScope(check.matchedEntry.scope, check.matchedEntry.notes, cropType)
                        : null;
                    uaFungicides.push({
                        ...f,
                        rateField: extracted?.fieldRate || f.rateField,
                        rateHome: extracted?.homeRate || f.rateHome,
                    });
                }
            }
        }
        fungicidesList = uaFungicides;

        const seenInsecticides = new Set<string>();
        const uaInsecticides: Insecticide[] = [];
        for (const ins of crop.insecticides) {
            const key = ins.productName.trim().toLowerCase();
            if (seenInsecticides.has(key)) continue;
            if (isProductRegisteredInUaForCrop(ins.productName, cropType, stateRegistryEntries, ins.activeIngredient)) {
                seenInsecticides.add(key);
                uaInsecticides.push(ins);
            }
        }
        for (const otherData of Object.values(allCropData)) {
            for (const ins of otherData.insecticides) {
                const key = ins.productName.trim().toLowerCase();
                if (seenInsecticides.has(key)) continue;
                const check = checkProductCropRegistration(ins.productName, cropType, stateRegistryEntries, ins.activeIngredient);
                if (check.status === 'registered_active') {
                    seenInsecticides.add(key);
                    const extracted = check.matchedEntry
                        ? extractCropRateFromRegistryScope(check.matchedEntry.scope, check.matchedEntry.notes, cropType)
                        : null;
                    uaInsecticides.push({
                        ...ins,
                        rateField: extracted?.fieldRate || ins.rateField,
                        rateHome: extracted?.homeRate || ins.rateHome,
                    });
                }
            }
        }
        insecticidesList = uaInsecticides;
    }

    const isEuLawOnly = Boolean(euLawOptions?.isEuLawOnly);
    const euSubstances = euLawOptions?.euSubstances;

    if (isEuLawOnly) {
        if (!euSubstances || euSubstances.length === 0) {
            return [];
        }
        fungicidesList = fungicidesList.filter(f =>
            isProductPermittedInEu(f.productName, f.activeIngredient, f.activeIngredientEN, euSubstances)
        );
        insecticidesList = insecticidesList.filter(i =>
            isProductPermittedInEu(i.productName, i.activeIngredient, i.activeIngredientEN, euSubstances)
        );
    }

    if (isAdamaOnly) {
        fungicidesList = fungicidesList.filter(f => isAdamaProduct(f.productName));
        insecticidesList = insecticidesList.filter(i => isAdamaProduct(i.productName));
    }

    if (fungicidesList.length === 0 && insecticidesList.length === 0) {
        return [];
    }

    const soilFungicides = ['Превікур Енерджі', 'Магнікур Енерджи', 'Юніформ', 'Веранго', 'Селест Топ'];
    const soilInsecticides = ['Верімарк', 'Регент', 'Форс', 'Актара', 'Пірінекс Супер'];

    const availableFungicides: Product[] = fungicidesList
        .filter(f =>
            (plotType === 'home' ? f.rateHome : f.rateField) &&
            f.applicationType === 'foliar' &&
            !soilFungicides.includes(f.productName)
        ).map(f => ({ ...f, type: 'fungicide' }));

    const availableInsecticides: Product[] = insecticidesList
        .filter(i =>
            (plotType === 'home' ? i.rateHome : i.rateField) &&
            !soilInsecticides.includes(i.productName) &&
            i.applicationType === 'foliar' &&
            (!isPreCare || i.preCare)
        ).map(i => ({ ...i, type: 'insecticide' }));

    const PRE_HARVEST_STOP_DAYS = 20;
    const FIRST_FOLIAR_TARGET_DAY = 10;
    const lastAllowedDay = period - PRE_HARVEST_STOP_DAYS;
    if (lastAllowedDay <= 0) return [];

    const plan: Plan[] = [];
    const productUsage: { [key: string]: number } = {};
    const exactProductUsage: { [key: string]: number } = {};
    let lastTreatmentProducts: string[] = [];
    let lastTreatmentUsedCopper = false;

    // FRAC & IRAC Resistance Tracking
    let lastTreatmentSingleSiteFrac = new Set<string>();
    const fracUsageCount: Record<string, number> = {};
    const fracSoloUsageCount: Record<string, number> = {};

    let lastTreatmentIrac = new Set<string>();
    let prev2TreatmentIrac = new Set<string>();
    const iracUsageCount: Record<string, number> = {};

    // --- 1. Tuber/Seedling Treatment (Stage -1) or Soil Application ---
    const seedlingProducts: Product[] = [];
    
    if (cropType === CropType.Potato) {
        const potatoSoilFungicides = sortByFreeStockPriority([
            ...fungicidesList.filter(f => f.productName === 'Селест Топ'),
            ...fungicidesList.filter(f => f.applicationType === 'soil' && f.productName !== 'Селест Топ' && f.productName !== 'Юніформ'),
        ]);
        const selestTop = potatoSoilFungicides[0];
        const potatoSoilInsecticides = !isPreCare
            ? sortByFreeStockPriority([
                ...insecticidesList.filter(i => i.productName === 'Актара' && i.applicationType === 'soil'),
                ...insecticidesList.filter(i => i.applicationType === 'soil' && i.productName !== 'Актара'),
              ])
            : [];
        const aktaraSoil = potatoSoilInsecticides[0];
        
        if (selestTop) {
            const stProd: Product = { ...selestTop, type: 'fungicide' };
            seedlingProducts.push(stProd);
            consumeFreeStockForProduct(stProd);
        }
        if (aktaraSoil) {
            const aktProd: Product = { ...aktaraSoil, type: 'insecticide' };
            if (checkCandidateAgainstMix(aktProd, seedlingProducts, compatibilityDb).status !== 'incompatible') {
                seedlingProducts.push(aktProd);
                consumeFreeStockForProduct(aktProd);
            }
        }
    } else if (cropType === CropType.Corn) {
        const cornSoilInsecticides = sortByFreeStockPriority([
            ...insecticidesList.filter(i => i.productName === 'Форс'),
            ...insecticidesList.filter(i => i.applicationType === 'soil' && i.productName !== 'Форс'),
        ]);
        const force = cornSoilInsecticides[0];
        if (force) {
            const fProd: Product = { ...force, type: 'insecticide' };
            seedlingProducts.push(fProd);
            consumeFreeStockForProduct(fProd);
        }
    } else {
        const isRootCrop = cropType === CropType.Beet || cropType === CropType.Carrot;

        if (isRootCrop) {
            if (cropType === CropType.Carrot) {
                const carrotSoilFungicides = sortByFreeStockPriority([
                    ...fungicidesList.filter(f => f.productName === 'Веранго'),
                    ...fungicidesList.filter(f => f.applicationType === 'soil' && f.productName !== 'Веранго' && f.productName !== 'Юніформ'),
                ]);
                const verango = carrotSoilFungicides[0];
                if (verango) {
                    const vProd: Product = { ...verango, type: 'fungicide' };
                    seedlingProducts.push(vProd);
                    consumeFreeStockForProduct(vProd);
                }
            } else {
                const beetSoilInsecticides = sortByFreeStockPriority([
                    ...insecticidesList.filter(i => i.productName === 'Регент'),
                    ...insecticidesList.filter(i => i.applicationType === 'soil' && i.productName !== 'Регент'),
                ]);
                const regent = beetSoilInsecticides[0];
                if (regent) {
                    const rProd: Product = { ...regent, type: 'insecticide' };
                    seedlingProducts.push(rProd);
                    consumeFreeStockForProduct(rProd);
                }
            }
        } else {
            const isCabbage = cropType === CropType.Cabbage;
            const targetSeedlingInsecticideName = isCabbage ? 'Верімарк' : 'Актара';
            const fallbackSeedlingInsecticides = isCabbage
                ? ['Актара', 'Конфідор', 'Конфідор Екстра']
                : ['Конфідор', 'Конфідор Екстра', 'Верімарк'];

            const isAllowedForSeedling = (i: Insecticide): boolean =>
                !isPreCare || Boolean(i.preCare) || i.productName.trim().toLowerCase() === 'актара';

            const primarySeedlingInsecticide = insecticidesList.find(
                i =>
                    i.productName.trim().toLowerCase() === targetSeedlingInsecticideName.toLowerCase() &&
                    isAllowedForSeedling(i)
            );

            const fallbackSeedlingInsecticidePool = sortByFreeStockPriority([
                ...fallbackSeedlingInsecticides
                    .map(name =>
                        insecticidesList.find(
                            i => i.productName.trim().toLowerCase() === name.toLowerCase()
                        )
                    )
                    .filter((i): i is Insecticide => Boolean(i)),
                ...insecticidesList.filter(
                    i =>
                        i.applicationType === 'soil' &&
                        i.productName.trim().toLowerCase() !== targetSeedlingInsecticideName.toLowerCase() &&
                        !fallbackSeedlingInsecticides.some(
                            name => name.toLowerCase() === i.productName.trim().toLowerCase()
                        ) &&
                        i.productName !== 'Пірінекс Супер'
                ),
            ]).filter(isAllowedForSeedling);

            const seedlingInsecticide =
                primarySeedlingInsecticide || fallbackSeedlingInsecticidePool[0];

            const preferredSeedlingFungicides = ['Превікур Енерджі', 'Магнікур Енерджи', 'Магнікур Фіно'];
            const seedlingFungicidePool = sortByFreeStockPriority([
                ...preferredSeedlingFungicides
                    .map(name => fungicidesList.find(f => f.productName === name))
                    .filter((f): f is Fungicide => Boolean(f)),
                ...fungicidesList.filter(
                    f =>
                        f.applicationType === 'soil' &&
                        !preferredSeedlingFungicides.includes(f.productName) &&
                        !['Юніформ', 'Велум'].includes(f.productName)
                ),
            ]);
            const seedlingFungicide = seedlingFungicidePool[0];

            if (seedlingInsecticide) {
                const siProd: Product = { ...seedlingInsecticide, type: 'insecticide' };
                seedlingProducts.push(siProd);
                consumeFreeStockForProduct(siProd);
            }
            if (seedlingFungicide) {
                 const sfProd: Product = {
                   ...seedlingFungicide,
                   type: 'fungicide',
                   ...(seedlingFungicide.productName === 'Превікур Енерджі' ? { rateField: '0,5 л/га' } : {})
                 };
                 if (checkCandidateAgainstMix(sfProd, seedlingProducts, compatibilityDb).status !== 'incompatible') {
                    seedlingProducts.push(sfProd);
                    consumeFreeStockForProduct(sfProd);
                 }
            }
        }
    }

    if (seedlingProducts.length > 0) {
        plan.push({
            treatmentNumber: -1,
            products: seedlingProducts,
            uncoveredTargets: [],
            interval: isSeedlingTreatmentStage(cropType, -1) ? DEFAULT_SEEDLING_OFFSET_DAYS : 0
        });
        seedlingProducts.forEach(p => {
             const canonicalName = getCanonicalName(p.productName);
             productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
             const exactKey = p.productName.trim().toLowerCase();
             exactProductUsage[exactKey] = (exactProductUsage[exactKey] || 0) + 1;
        });
    }

    if (cropType === CropType.Carrot) {
        const carrotSoilInsecticides = sortByFreeStockPriority([
            ...insecticidesList.filter(i => i.productName === 'Регент'),
            ...insecticidesList.filter(i => i.applicationType === 'soil' && i.productName !== 'Регент'),
        ]);
        const regent = carrotSoilInsecticides[0];
        if (regent) {
            const regProd: Product = { ...regent, type: 'insecticide' };
            plan.push({
                treatmentNumber: -4,
                products: [regProd],
                uncoveredTargets: [],
                interval: 0
            });
            consumeFreeStockForProduct(regProd);
            const canonicalName = getCanonicalName(regProd.productName);
            productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
            const exactKey = regProd.productName.trim().toLowerCase();
            exactProductUsage[exactKey] = (exactProductUsage[exactKey] || 0) + 1;
        }
    }

    // --- 2. Fertigation (Treatment # 0) ---
    const isRootCropForFertigation = cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Potato;
    if (!isRootCropForFertigation && lastAllowedDay >= 2) {
        const fertigationProducts: Product[] = [];
        const preferredDripFungicides = ['Юніформ', 'Велум'];
        const dripFungicidePool = sortByFreeStockPriority(
            preferredDripFungicides
                .map(name => fungicidesList.find(f => f.productName === name))
                .filter((f): f is Fungicide => Boolean(f))
        );
        const dripFungicide = dripFungicidePool[0];

        const preferredDripInsecticides = ['Верімарк', 'Актара', 'Конфідор'];
        const dripInsecticidePool = sortByFreeStockPriority([
            ...preferredDripInsecticides
                .map(name => insecticidesList.find(i => i.productName === name))
                .filter((i): i is Insecticide => Boolean(i))
                .filter(
                    i =>
                        (!isPreCare || i.productName !== 'Актара') &&
                        !seedlingProducts.some(sp => sp.productName === i.productName)
                ),
            ...(plotType === 'field'
                ? insecticidesList.filter(i => i.productName === 'Пірінекс Супер')
                : []),
        ]);
        const dripInsecticide = dripInsecticidePool[0];

        if (dripFungicide) {
            const dfProd: Product = { ...dripFungicide, type: 'fungicide' };
            fertigationProducts.push(dfProd);
            consumeFreeStockForProduct(dfProd);
        }
        if (dripInsecticide) {
            const diProd: Product = {
                ...dripInsecticide,
                type: 'insecticide',
                ...(dripInsecticide.productName === 'Конфідор' ? { rateField: '1 л/га' } : {})
            };
            if (checkCandidateAgainstMix(diProd, fertigationProducts, compatibilityDb).status !== 'incompatible') {
                fertigationProducts.push(diProd);
                consumeFreeStockForProduct(diProd);
            }
        }

        if (fertigationProducts.length > 0) {
             plan.push({
                treatmentNumber: 0,
                products: fertigationProducts,
                uncoveredTargets: [],
                interval: 2
            });
            fertigationProducts.forEach(p => {
                 const canonicalName = getCanonicalName(p.productName);
                 productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
                 const exactKey = p.productName.trim().toLowerCase();
                 exactProductUsage[exactKey] = (exactProductUsage[exactKey] || 0) + 1;
                 const res = getProductResistanceSummary(p);
                 if (res.system === 'IRAC') {
                     res.codeStrings.forEach(code => {
                         lastTreatmentIrac.add(code);
                         iracUsageCount[code] = (iracUsageCount[code] || 0) + 1;
                     });
                 }
            });
        }
    }

    // Calculate exact foliar intervals so that:
    // 1) First foliar treatment occurs on day 10 after planting (accounting for fertigation offset)
    // 2) Home gardens ('home') default to 14 days between treatments
    // 3) Field integrated systems ('field') default to 10 days between 1st→2nd and 2nd→3rd, then 7 days
    // 4) Last treatment strictly stops at least 20 days before harvest (day <= period - 20)
    const preFoliarDays = plan.reduce(
        (sum, stage) => (stage.treatmentNumber === -1 ? sum : sum + (stage.interval || 0)),
        0
    );

    const foliarIntervals: number[] = [];
    if (lastAllowedDay > preFoliarDays) {
        const targetFirstDay = Math.min(FIRST_FOLIAR_TARGET_DAY, lastAllowedDay);
        const firstFoliarDay = Math.max(preFoliarDays + 1, targetFirstDay);
        if (firstFoliarDay <= lastAllowedDay) {
            foliarIntervals.push(firstFoliarDay - preFoliarDays);
            let currentDay = firstFoliarDay;
            let foliarIndex = 2;
            while (true) {
                const defaultStep = plotType === 'home' ? 14 : (foliarIndex <= 3 ? 10 : 7);
                const step = customInterval && customInterval >= 1
                    ? customInterval
                    : defaultStep;
                if (currentDay + step > lastAllowedDay) break;
                foliarIntervals.push(step);
                currentDay += step;
                foliarIndex += 1;
            }
        }
    }

    const numTreatments = foliarIntervals.length;

    const getFracSeasonalLimit = (code: string, isMixture: boolean): number => {
        if (code === '4') return 1; // FRAC 4 (Metalaxyl/Mefenoxam / Ridomil) max 1 time per season
        if (code === '1') return 2;
        if (code === '40') return Math.max(1, Math.floor(numTreatments / 3));
        if (code === '7' || code === '11' || code === '49') {
            if (numTreatments >= 4) {
                return isMixture ? Math.max(2, Math.floor(numTreatments / 2)) : Math.max(1, Math.floor(numTreatments / 3));
            }
            return isMixture ? 2 : 1;
        }
        return Math.max(2, Math.ceil(numTreatments / 2));
    };

    const getIracSeasonalLimit = (): number => {
        return Math.max(2, Math.ceil(numTreatments / 3));
    };

    // --- 3. Foliar Treatments (1..N) ---
    for (let i = 1; i <= numTreatments; i++) {
        const currentMix: Product[] = [];
        const coveredTargets = new Set<string>();
        const systemicCoveredTargets = new Set<string>();
        const currentActiveIngredients = new Set<string>();
        const currentMixSingleSiteFrac = new Set<string>();
        const currentMixAllFrac = new Set<string>();
        const currentMixIrac = new Set<string>();

        const addProductToMix = (product: Product) => {
            currentMix.push(product);
            consumeFreeStockForProduct(product);
            product.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
            const res = getProductResistanceSummary(product);
            if (res.system === 'FRAC') {
                res.singleSiteCodes.forEach(c => currentMixSingleSiteFrac.add(c));
                res.codeStrings.forEach(c => currentMixAllFrac.add(c));
            } else if (res.system === 'IRAC') {
                res.codeStrings.forEach(c => currentMixIrac.add(c));
            }
            const controls = product.controls as Record<string, boolean>;
            Object.keys(controls).forEach(target => {
                if (controls[target]) {
                    coveredTargets.add(target);
                    if (product.type === 'fungicide' && product.category === 2) {
                        systemicCoveredTargets.add(target);
                    }
                }
            });
        };

        const passesResistanceFilter = (product: Product, tier: 1 | 2 | 3): boolean => {
            const canonicalName = getCanonicalName(product.productName);
            const exactKey = product.productName.trim().toLowerCase();
            const exactUsage = exactProductUsage[exactKey] || 0;
            const maxRotationUses = getProductMaxApplications(product.productName, compatibilityDb);

            if (lastTreatmentProducts.includes(canonicalName)) return false;

            if (exactUsage >= maxRotationUses) return false;

            // Never duplicate active ingredient within same tank mix
            if (product.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))) {
                return false;
            }

            // Enforce user-defined Tank-Mix Compatibility DB (formulations + active ingredients)
            if (checkCandidateAgainstMix(product, currentMix, compatibilityDb).status === 'incompatible') {
                return false;
            }

            const res = getProductResistanceSummary(product);

            if (product.type === 'fungicide') {
                // Hard FRAC 4 limit: never more than 1 time per season
                if (res.singleSiteCodes.includes('4') && (fracUsageCount['4'] || 0) >= 1) {
                    return false;
                }

                // Never mix two products sharing the same single-site FRAC code in the same tank mix
                if (res.singleSiteCodes.some(c => currentMixSingleSiteFrac.has(c))) {
                    return false;
                }

                // Avoid mixing two multi-site products of the exact same FRAC group (e.g., two M01 coppers)
                if (res.isMultiSiteOnly && res.codeStrings.some(c => currentMixAllFrac.has(c))) {
                    return false;
                }

                if (tier <= 2) {
                    // Strict FRAC consecutive alternation: do NOT repeat any single-site FRAC code from i-1
                    if (res.singleSiteCodes.some(c => lastTreatmentSingleSiteFrac.has(c))) {
                        return false;
                    }
                } else {
                    // In Tier 3, still enforce alternation for all FRAC groups marked strictAlternation !== false
                    const strictFracCodes = res.codes
                        .filter(c => !c.isMultiSite && c.strictAlternation !== false)
                        .map(c => c.code);
                    if (strictFracCodes.some(c => lastTreatmentSingleSiteFrac.has(c))) {
                        return false;
                    }
                }

                if (tier === 1) {
                    const hasMixPartner = res.isMixture || currentMix.some(m => m.type === 'fungicide');
                    for (const code of res.singleSiteCodes) {
                        const usedCount = fracUsageCount[code] || 0;
                        const limit = getFracSeasonalLimit(code, hasMixPartner);
                        if (usedCount >= limit) return false;

                        if (!res.isMixture && HIGH_RISK_FRAC_CODES.has(code)) {
                            const soloLimit = Math.max(1, Math.floor(numTreatments / 3));
                            if ((fracSoloUsageCount[code] || 0) >= soloLimit) return false;
                        }
                    }
                }
            } else if (product.type === 'insecticide') {
                // Мовенто та Кораген застосовуються лише після другої обробки (починаючи з 3-ї)
                if (i <= 2 && DELAYED_INSECTICIDES.includes(product.productName)) {
                    return false;
                }

                // Never mix two insecticides sharing any IRAC code in the same tank mix
                if (res.codeStrings.some(c => currentMixIrac.has(c))) {
                    return false;
                }

                // Strict IRAC consecutive rule across all tiers (covers BOTH components of combination products)
                if (res.codeStrings.some(c => lastTreatmentIrac.has(c))) {
                    return false;
                }

                const isUnusedEarlyStarter =
                    i <= 4 &&
                    EARLY_PRIORITY_INSECTICIDES.includes(product.productName) &&
                    exactUsage === 0;

                if (tier === 1) {
                    // Generation/Application Window rule: avoid reusing any IRAC code from i-2 (~21 day window)
                    if (!isUnusedEarlyStarter && res.codeStrings.some(c => prev2TreatmentIrac.has(c))) {
                        return false;
                    }
                    const iracCap = isUnusedEarlyStarter ? Math.max(3, getIracSeasonalLimit()) : getIracSeasonalLimit();
                    if (res.codeStrings.some(c => (iracUsageCount[c] || 0) >= iracCap)) {
                        return false;
                    }
                }
            }

            return true;
        };

        const getCandidatesForTier = (tier: 1 | 2 | 3) => {
            return [...availableFungicides, ...availableInsecticides].filter(p =>
                !currentMix.some(m => m.productName === p.productName) &&
                passesResistanceFilter(p, tier)
            );
        };

        const scoreFungicideForPreSelection = (f: Product): number => {
            const res = getProductResistanceSummary(f);
            let s = getProductFreeStockBonus(f);
            if (f.controls.phytophthora) s += 3;
            if (f.controls.rots) s += 3;
            if (f.controls.bacteriosis) s += 1;
            if (res.isMixture) s += 2; // Ready-mix with different MOA preferred for anti-resistance
            if (TOP_5_FUNGICIDES.includes(f.productName)) s += 1;
            const maxFracUsed = res.singleSiteCodes.reduce((acc, c) => Math.max(acc, fracUsageCount[c] || 0), 0);
            s -= maxFracUsed * 1.5; // Balance FRAC codes across season
            return s;
        };

        // Systemic fungicide anchor for treatments after i > 3
        if (i > 3) {
            let systemicCandidates = getCandidatesForTier(1).filter(p => p.type === 'fungicide' && p.category === 2);
            if (systemicCandidates.length === 0) {
                systemicCandidates = getCandidatesForTier(2).filter(p => p.type === 'fungicide' && p.category === 2);
            }

            const broadSpectrumCandidates = systemicCandidates
                .filter(p => p.controls.phytophthora && p.controls.rots)
                .sort((a, b) => scoreFungicideForPreSelection(b) - scoreFungicideForPreSelection(a));

            const hasFreeBroad = broadSpectrumCandidates.some(p => getProductFreeStockBonus(p) > 0);
            const hasFreeSpecificSystemic = systemicCandidates.some(
                p => getProductFreeStockBonus(p) > 0 && (p.controls.phytophthora || p.controls.rots)
            );

            if (broadSpectrumCandidates.length > 0 && (hasFreeBroad || !hasFreeSpecificSystemic)) {
                addProductToMix(broadSpectrumCandidates[0]);
            } else {
                const phytoCandidates = systemicCandidates
                    .filter(p => p.controls.phytophthora)
                    .sort((a, b) => scoreFungicideForPreSelection(b) - scoreFungicideForPreSelection(a));
                if (phytoCandidates.length > 0) addProductToMix(phytoCandidates[0]);

                if (!systemicCoveredTargets.has('rots')) {
                    let rotsPool = getCandidatesForTier(1).filter(p => p.type === 'fungicide' && p.category === 2 && p.controls.rots);
                    if (rotsPool.length === 0) {
                        rotsPool = getCandidatesForTier(2).filter(p => p.type === 'fungicide' && p.category === 2 && p.controls.rots);
                    }
                    rotsPool.sort((a, b) => scoreFungicideForPreSelection(b) - scoreFungicideForPreSelection(a));
                    if (rotsPool.length > 0) addProductToMix(rotsPool[0]);
                }
            }
        }

        const pickBestFromPool = (candidates: Product[], allowOverlapFallback: boolean): { product: Product | null; score: number } => {
            let bestProduct: Product | null = null;
            let bestScore = -Infinity;

            const mixHasFungicide = currentMix.some(p => p.type === 'fungicide');
            const mixHasInsecticide = currentMix.some(p => p.type === 'insecticide');
            const hasFreeContactFungicide =
                i <= 3 &&
                candidates.some(
                    c => c.type === 'fungicide' && c.category === 1 && getProductFreeStockBonus(c) > 0
                );

            for (const product of candidates) {
                let isRuleViolated = false;

                if (product.type === 'insecticide' && currentMix.filter(p => p.type === 'insecticide').length >= 2) {
                    isRuleViolated = true;
                }

                const mixHasContact = currentMix.some(p => p.type === 'fungicide' && p.category === 1);
                const mixHasSpecialSystemic = currentMix.some(p => p.type === 'fungicide' && SPECIAL_SYSTEMIC_FUNGICIDES.includes(p.productName));
                const productFreeBonus = getProductFreeStockBonus(product);

                if (product.type === 'fungicide') {
                    if (product.category === 1 && mixHasContact) isRuleViolated = true;
                    if (mixHasSpecialSystemic && product.category === 1) isRuleViolated = true;
                    if (SPECIAL_SYSTEMIC_FUNGICIDES.includes(product.productName) && mixHasContact) isRuleViolated = true;

                    if (i <= 3) {
                        const allowFreeSystemicInShortSeason =
                            numTreatments <= 3 && productFreeBonus > 0 && !hasFreeContactFungicide;
                        if (!allowFreeSystemicInShortSeason && (TOP_5_FUNGICIDES.includes(product.productName) || product.category !== 1)) {
                            if (product.category === 2) isRuleViolated = true;
                        }
                    } else {
                        if (product.category === 1 && !currentMix.some(p => p.type === 'fungicide' && p.category === 2)) {
                            isRuleViolated = true;
                        }
                    }

                    if (isCopperBased(product) && lastTreatmentUsedCopper) isRuleViolated = true;
                } else if (product.type === 'insecticide') {
                    if (cropType === CropType.Tomato && i < 6 && product.controls.mites && !product.controls.aphids && !product.controls.thrips && !product.controls.whiteflies) {
                        isRuleViolated = true;
                    }
                    if ((product as Insecticide).systemicType === 'контактний' && currentMix.some(p => p.type === 'insecticide' && (p as Insecticide).systemicType === 'контактний')) {
                        isRuleViolated = true;
                    }
                    if (['Ексірель', 'Лірум'].includes(product.productName) && i >= numTreatments - 1) {
                        isRuleViolated = true;
                    }
                }

                if (isRuleViolated) continue;

                const res = getProductResistanceSummary(product);
                // In Tier 3 emergency fallback, NEVER violate consecutive FRAC/IRAC alternation if the mix already has a product of that type
                if (allowOverlapFallback) {
                    if (product.type === 'fungicide' && mixHasFungicide && res.singleSiteCodes.some(c => lastTreatmentSingleSiteFrac.has(c))) {
                        continue;
                    }
                    if (product.type === 'insecticide' && mixHasInsecticide && res.codeStrings.some(c => lastTreatmentIrac.has(c))) {
                        continue;
                    }
                }

                let score = productFreeBonus;
                let penalty = 0;
                let newTargetsCovered = 0;
                const productControls = product.controls as Record<string, boolean>;

                for (const target of Object.keys(productControls)) {
                    if (productControls[target] && !coveredTargets.has(target)) {
                        newTargetsCovered++;
                        score++;
                    }
                }

                const mixHasHighRiskSolo = currentMix.some(m => {
                    if (m.type !== 'fungicide') return false;
                    const mRes = getProductResistanceSummary(m);
                    return !mRes.isMixture && mRes.singleSiteCodes.some(c => HIGH_RISK_FRAC_CODES.has(c));
                });
                const isAntiResistancePartner = product.type === 'fungicide' && res.isMultiSiteOnly && mixHasHighRiskSolo;

                if (newTargetsCovered === 0 && !isAntiResistancePartner) continue;

                if (product.type === 'insecticide' && !mixHasInsecticide) {
                    score += 15;
                }

                if (cropType === CropType.Cabbage && product.type === 'insecticide' && product.controls.whiteflies) score += 2;
                if (cropType === CropType.Eggplant && product.type === 'insecticide' && product.controls.coleoptera) score += 5;
                if (cropType === CropType.Pumpkin && product.type === 'insecticide' && (product.controls.aphids || product.controls.mites)) score += 5;

                const isMidSeason = i > numTreatments / 3 && i < numTreatments - 1;
                if (['Ексірель', 'Лірум'].includes(product.productName) && isMidSeason) score += 2;

                if (i > 3 && product.type === 'fungicide' && TOP_5_FUNGICIDES.includes(product.productName)) score += 2;
                if (product.type === 'fungicide' && PRIORITY_FUNGICIDES.includes(product.productName)) score += 20;

                if (product.type === 'fungicide' && product.category === 2) {
                    if (product.controls.phytophthora && systemicCoveredTargets.has('phytophthora')) penalty += 10;
                    if (product.controls.rots && systemicCoveredTargets.has('rots')) penalty += 10;
                }

                if (product.type === 'insecticide' && product.controls.lepidoptera && currentMix.some(p => p.type === 'insecticide' && p.controls.lepidoptera)) {
                    penalty += 10;
                }

                // FRAC/IRAC Anti-resistance scoring
                if (product.type === 'fungicide') {
                    // Reward multi-site contact partner when a high-risk solo fungicide is in the mix
                    if (isAntiResistancePartner) {
                        score += 4;
                    }
                    if (res.isMixture) {
                        score += 1.5;
                    }
                    // Balance usage across FRAC groups
                    const maxUsed = res.singleSiteCodes.reduce((acc, c) => Math.max(acc, fracUsageCount[c] || 0), 0);
                    penalty += maxUsed * 0.75;

                    // Heavy penalty in Tier 3 proportional to overlapping single-site FRAC codes
                    const fracOverlapCount = res.singleSiteCodes.filter(c => lastTreatmentSingleSiteFrac.has(c)).length;
                    if (fracOverlapCount > 0) {
                        penalty += fracOverlapCount * 50;
                    }
                } else if (product.type === 'insecticide') {
                    const exactUsage = exactProductUsage[product.productName.trim().toLowerCase()] || 0;

                    // Ставити Аркеро та Моспілан завжди у перші обробки
                    if (i <= 4 && EARLY_PRIORITY_INSECTICIDES.includes(product.productName) && exactUsage === 0) {
                        score += 35;
                    }

                    // Уникати інших інсектицидів IRAC 3A у 1–2 обробках, поки Аркеро ще не застосовано
                    const arkeroAvailableUnused =
                        i <= 2 &&
                        availableInsecticides.some(ai => ai.productName === 'Аркеро') &&
                        (exactProductUsage['аркеро'] || 0) === 0;
                    if (productFreeBonus === 0 && arkeroAvailableUnused && product.productName !== 'Аркеро' && res.codeStrings.includes('3A')) {
                        penalty += 25;
                    }

                    // Reward IRAC groups not used recently
                    if (!res.codeStrings.some(c => prev2TreatmentIrac.has(c))) {
                        score += 3;
                    }
                    const maxUsed = res.codeStrings.reduce((acc, c) => Math.max(acc, iracUsageCount[c] || 0), 0);
                    penalty += maxUsed * 1.25;

                    // Heavy penalty in Tier 3 proportional to overlapping IRAC codes
                    const iracOverlapCount = res.codeStrings.filter(c => lastTreatmentIrac.has(c)).length;
                    if (iracOverlapCount > 0) {
                        penalty += iracOverlapCount * 50;
                    }
                }

                // Tank-mix conditional compatibility penalty (prefer fully compatible partners first)
                const mixCompatibility = checkCandidateAgainstMix(product, currentMix, compatibilityDb);
                if (mixCompatibility.status === 'conditional') {
                    penalty += 25;
                }

                if (score - penalty > bestScore) {
                    bestScore = score - penalty;
                    bestProduct = product;
                }
            }

            return { product: bestProduct, score: bestScore };
        };

        while (currentMix.length < 4) {
            // Try Tier 1 (strict FRAC & IRAC), then Tier 2 (strict consecutive alternation), then Tier 3 (emergency fallback)
            let picked = pickBestFromPool(getCandidatesForTier(1), false);
            if (!picked.product || picked.score < 0) {
                const tier2Picked = pickBestFromPool(getCandidatesForTier(2), false);
                if (tier2Picked.product && tier2Picked.score >= 0) {
                    picked = tier2Picked;
                }
            }
            if (!picked.product || picked.score < 0) {
                const tier3Picked = pickBestFromPool(getCandidatesForTier(3), true);
                if (tier3Picked.product && tier3Picked.score > -120) {
                    picked = tier3Picked;
                }
            }

            if (picked.product && picked.score > -120) {
                addProductToMix(picked.product);
            } else {
                break;
            }
        }

        // Ensure systemic insecticide coverage in mid/late season while respecting IRAC alternation
        if (i > 3) {
            const hasSystemicInsecticide = currentMix.some(p =>
                p.type === 'insecticide' &&
                ((p as Insecticide).systemicType === 'системний' || (p as Insecticide).systemicType === 'системно-контактний')
            );

            if (!hasSystemicInsecticide && currentMix.length < 4) {
                const findSystemicInsecticide = (tier: 1 | 2) => {
                    const systemicCandidates = getCandidatesForTier(tier).filter(p =>
                        p.type === 'insecticide' &&
                        ((p as Insecticide).systemicType === 'системний' || (p as Insecticide).systemicType === 'системно-контактний')
                    );

                    let bestSystemicInsecticide: Product | null = null;
                    let bScore = -1;

                    for (const candidate of systemicCandidates) {
                        let sScore = getProductFreeStockBonus(candidate);
                        const cControls = candidate.controls as Record<string, boolean>;
                        for (const target of Object.keys(cControls)) {
                            if (cControls[target] && !coveredTargets.has(target)) sScore++;
                        }
                        if (sScore > bScore) {
                            bScore = sScore;
                            bestSystemicInsecticide = candidate;
                        }
                    }
                    return bestSystemicInsecticide;
                };

                const sysInsecticide = findSystemicInsecticide(1) || findSystemicInsecticide(2);
                if (sysInsecticide) addProductToMix(sysInsecticide);
            }
        }

        if (!coveredTargets.has('bacteriosis') && currentMix.length < 4) {
            const tier2Fungicides = getCandidatesForTier(2).filter(
                p => p.type === 'fungicide' && p.controls.bacteriosis
            );
            const freeBacteriosis = sortByFreeStockPriority(tier2Fungicides).find(
                p => getProductFreeStockBonus(p) > 0
            );
            const candidate = freeBacteriosis || getCandidatesForTier(2).find(p => p.productName === 'Серенада');
            if (candidate) addProductToMix(candidate);
        }

        const allPossibleTargets = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS];
        const uncoveredTargets = allPossibleTargets.filter(t => !coveredTargets.has(t));

        // Update seasonal & consecutive FRAC/IRAC tracking
        const nextSingleSiteFrac = new Set<string>();
        const nextIrac = new Set<string>();
        const foliarFungicidesInMix = currentMix.filter(p => p.type === 'fungicide');
        const hasDifferentMoaPartnerInMix = foliarFungicidesInMix.length > 1;

        currentMix.forEach(p => {
            const canonicalName = getCanonicalName(p.productName);
            productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
            const exactKey = p.productName.trim().toLowerCase();
            exactProductUsage[exactKey] = (exactProductUsage[exactKey] || 0) + 1;

            const res = getProductResistanceSummary(p);
            if (res.system === 'FRAC') {
                res.codeStrings.forEach(code => {
                    fracUsageCount[code] = (fracUsageCount[code] || 0) + 1;
                });
                res.singleSiteCodes.forEach(code => {
                    nextSingleSiteFrac.add(code);
                    if (!res.isMixture && !hasDifferentMoaPartnerInMix) {
                        fracSoloUsageCount[code] = (fracSoloUsageCount[code] || 0) + 1;
                    }
                });
            } else if (res.system === 'IRAC') {
                res.codeStrings.forEach(code => {
                    nextIrac.add(code);
                    iracUsageCount[code] = (iracUsageCount[code] || 0) + 1;
                });
            }
        });

        lastTreatmentProducts = currentMix.map(p => getCanonicalName(p.productName));
        lastTreatmentUsedCopper = currentMix.some(p => p.type === 'fungicide' && isCopperBased(p as Fungicide));
        lastTreatmentSingleSiteFrac = nextSingleSiteFrac;
        prev2TreatmentIrac = lastTreatmentIrac;
        lastTreatmentIrac = nextIrac;

        // Exact precomputed interval ensuring first foliar treatment on day 10 and stopping >= 20 days before harvest
        const treatmentInterval = foliarIntervals[i - 1];

        plan.push({
            treatmentNumber: i,
            products: currentMix,
            uncoveredTargets,
            interval: treatmentInterval
        });
    }

    return plan;
};
