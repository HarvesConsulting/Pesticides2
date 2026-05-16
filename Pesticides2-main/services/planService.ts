
import { CropType, PlotType, Fungicide, Insecticide, Product, Plan } from '../types';
import { cropData } from '../data/cropData';

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const TOP_5_FUNGICIDES = ['Зорвек Інкантія', 'Ридоміл Голд Р', 'Сігнум', 'Квадріс', 'Медян Екстра'];

const SPECIAL_SYSTEMIC_FUNGICIDES = ['Ридоміл Голд Р', 'Ридоміл Голд', 'Акробат МЦ'];

const getCanonicalName = (productName: string): string => {
    if (productName === 'Ридоміл Голд Р') return 'Ридоміл Голд';
    if (['Квадріс', 'Кустодія', 'Квадріс Топ'].includes(productName)) return 'Квадріс';
    if (['Лірум', 'Ексірель'].includes(productName)) return 'Ексірель';
    return productName;
};

const isCopperBased = (product: Fungicide): boolean => {
    const copperIngredients = ['міді гідроксид', 'міді хлорокис', 'міді сульфат', 'міді оксид', 'фосфат міді'];
    return copperIngredients.some(ci => product.activeIngredient.toLowerCase().includes(ci));
};

const ADAMA_PRODUCTS = [
    'Агіл', 'Апріорі', 'Бельведер Форте', 'Відблок Плюс', 'Галіган', 'Гліфоган', 'Голтікс Голд', 'Голтікс Титан', 'Евентус', 'Ерроу', 'Каліф', 'Каліф Мега', 'Легато Тріо', 'Містраль', 'Нікоган', 'Пауертвін', 'Пендіган', 'Прометрекс', 'Рейсер', 'Султан', 'Султан Твін', 'Томіган', 'Триггер', 'Трифлурекс',
    'Бампер', 'Бампер Супер', 'Банджо', 'Банджо Форте', 'Бенелус', 'Екселеріс', 'Карнеоль', 'Кустодія', 'Ліндер', 'Максентіс', 'Меганік', 'Мерпан Платинум', 'Оріус', 'Супрім', 'Сфінкс Екстра', 'Фольпан', 'Фольпан Голд',
    'Аполло', 'Аркеро', 'Галіл', 'Корморан', 'Косейр', 'Ламдекс', 'Маврік', 'Пірінекс Супер', 'Рімон Фаст', 'Цезар'
];

export const isAdamaProduct = (productName: string) => {
    return ADAMA_PRODUCTS.some(adamaName => 
        productName.toLowerCase().includes(adamaName.toLowerCase())
    );
};

export const generateLocalProtectionPlan = (cropType: CropType, plotType: PlotType, period: number, isPreCare: boolean = false, isAdamaOnly: boolean = false): Plan[] => {
    const crop = cropData[cropType];
    if (!crop) return [];

    const fungicidesList = isAdamaOnly ? crop.fungicides.filter(f => isAdamaProduct(f.productName)) : crop.fungicides;
    const insecticidesList = isAdamaOnly ? crop.insecticides.filter(i => isAdamaProduct(i.productName)) : crop.insecticides;

    const soilFungicides = ['Превікур Енерджі', 'Магнікур Енерджи', 'Юніформ', 'Веранго', 'Селест Топ'];
    const soilInsecticides = ['Верімарк', 'Регент', 'Форс', 'Актара'];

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

    const numTreatments = Math.max(0, Math.floor((period - 20) / 7));
    if (numTreatments === 0) return [];

    const plan: Plan[] = [];
    const productUsage: { [key: string]: number } = {};
    let lastTreatmentProducts: string[] = [];
    let lastTreatmentUsedCopper = false;

    // --- 1. Tuber/Seedling Treatment (Stage -1) or Soil Application ---
    const seedlingProducts: Product[] = [];
    
    if (cropType === CropType.Potato) {
        const selestTop = fungicidesList.find(f => f.productName === 'Селест Топ');
        const aktaraSoil = insecticidesList.find(i => i.productName === 'Актара' && i.applicationType === 'soil');
        
        if (selestTop) seedlingProducts.push({ ...selestTop, type: 'fungicide' });
        if (aktaraSoil) seedlingProducts.push({ ...aktaraSoil, type: 'insecticide' });
    } else if (cropType === CropType.Corn) {
        const force = insecticidesList.find(i => i.productName === 'Форс');
        if (force) seedlingProducts.push({ ...force, type: 'insecticide' });
    } else {
        const isRootCrop = cropType === CropType.Beet || cropType === CropType.Carrot;

        if (isRootCrop) {
            const regent = insecticidesList.find(i => i.productName === 'Регент');
            if (regent) seedlingProducts.push({ ...regent, type: 'insecticide' });

            if (cropType === CropType.Carrot) {
                const verango = fungicidesList.find(f => f.productName === 'Веранго');
                if (verango) seedlingProducts.push({ ...verango, type: 'fungicide' });
            }
        } else {
            let seedlingInsecticide = insecticidesList.find(i => i.productName === 'Верімарк');
            if (!seedlingInsecticide) {
                seedlingInsecticide = insecticidesList.find(i => ['Актара', 'Конфідор', 'Конфідор Екстра'].includes(i.productName));
            }

            const seedlingFungicide = fungicidesList.find(f => ['Превікур Енерджі', 'Магнікур Енерджи', 'Магнікур Фіно'].includes(f.productName));

            if (seedlingInsecticide) seedlingProducts.push({ ...seedlingInsecticide, type: 'insecticide' });
            if (seedlingFungicide) {
                 seedlingProducts.push({ ...seedlingFungicide, type: 'fungicide' });
            } else {
                const genericSoilFungicide = fungicidesList.find(f => f.applicationType === 'soil' && !['Юніформ'].includes(f.productName));
                if (genericSoilFungicide) seedlingProducts.push({ ...genericSoilFungicide, type: 'fungicide' });
            }
        }
    }

    if (seedlingProducts.length > 0) {
        plan.push({
            treatmentNumber: -1,
            products: seedlingProducts,
            uncoveredTargets: [],
            interval: 0
        });
        seedlingProducts.forEach(p => {
             const canonicalName = getCanonicalName(p.productName);
             productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
        });
    }

    // --- 2. Fertigation (Treatment # 0) ---
    // Remove CropType.Corn from exclusion to allow fertigation for corn
    const isRootCropForFertigation = cropType === CropType.Beet || cropType === CropType.Carrot || cropType === CropType.Potato;
    if (!isRootCropForFertigation) {
        const fertigationProducts: Product[] = [];
        const dripFungicide = fungicidesList.find(f => ['Юніформ', 'Велум'].includes(f.productName));
        const dripInsecticide = insecticidesList.find(i => ['Верімарк', 'Актара', 'Конфідор'].includes(i.productName) && !seedlingProducts.some(sp => sp.productName === i.productName));

        if (dripFungicide) fertigationProducts.push({ ...dripFungicide, type: 'fungicide' });
        if (dripInsecticide) fertigationProducts.push({ ...dripInsecticide, type: 'insecticide' });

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
            });
        }
    }

    // --- 3. Foliar Treatments (1..N) ---
    for (let i = 1; i <= numTreatments; i++) {
        const currentMix: Product[] = [];
        const coveredTargets = new Set<string>();
        const systemicCoveredTargets = new Set<string>();
        const currentActiveIngredients = new Set<string>();

        const addProductToMix = (product: Product) => {
            currentMix.push(product);
            product.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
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

        const getFilteredCandidates = () => {
             return [...availableFungicides, ...availableInsecticides].filter(p => {
                const canonicalName = getCanonicalName(p.productName);
                return !lastTreatmentProducts.includes(canonicalName) && (productUsage[canonicalName] || 0) < 2;
            });
        }

        if (i > 3) {
            let candidates = getFilteredCandidates();
            const broadSpectrum = candidates.find(p => p.type === 'fungicide' && p.category === 2 && p.controls.phytophthora && p.controls.rots);
            if (broadSpectrum) {
                addProductToMix(broadSpectrum);
            } else {
                const phyto = candidates.find(p => p.type === 'fungicide' && p.category === 2 && p.controls.phytophthora);
                if (phyto) addProductToMix(phyto);

                if (!systemicCoveredTargets.has('rots')) {
                     candidates = getFilteredCandidates().filter(p => !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase())));
                     const rots = candidates.find(p => p.type === 'fungicide' && p.category === 2 && p.controls.rots);
                     if (rots) addProductToMix(rots);
                }
            }
        }

        while (currentMix.length < 4) {
            let bestProduct: Product | null = null;
            let bestScore = -Infinity;

            let candidates = getFilteredCandidates().filter(p =>
                !currentMix.some(m => m.productName === p.productName) &&
                !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
            );

            for (const product of candidates) {
                let isRuleViolated = false;
                
                if (product.type === 'insecticide' && currentMix.filter(p => p.type === 'insecticide').length >= 2) isRuleViolated = true;
                
                const mixHasContact = currentMix.some(p => p.type === 'fungicide' && p.category === 1);
                const mixHasSpecialSystemic = currentMix.some(p => p.type === 'fungicide' && SPECIAL_SYSTEMIC_FUNGICIDES.includes(p.productName));

                if (product.type === 'fungicide') {
                    if (product.category === 1 && mixHasContact) isRuleViolated = true;
                    if (mixHasSpecialSystemic && product.category === 1) isRuleViolated = true;
                    if (SPECIAL_SYSTEMIC_FUNGICIDES.includes(product.productName) && mixHasContact) isRuleViolated = true;
                    
                    if (i <= 3) {
                        if (TOP_5_FUNGICIDES.includes(product.productName) || product.category !== 1) {
                             if (product.category === 2) isRuleViolated = true;
                        }
                    } else {
                        if (product.category === 1 && !currentMix.some(p => p.type === 'fungicide' && p.category === 2)) isRuleViolated = true;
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

                let score = 0;
                let penalty = 0;
                const productControls = product.controls as Record<string, boolean>;

                for (const target of Object.keys(productControls)) {
                    if (productControls[target] && !coveredTargets.has(target)) {
                        score++;
                    }
                }
                
                const mixHasInsecticide = currentMix.some(p => p.type === 'insecticide');
                if (product.type === 'insecticide' && !mixHasInsecticide) {
                    score += 15;
                }

                if (cropType === CropType.Cabbage && product.type === 'insecticide' && product.controls.whiteflies) score += 2;
                if (cropType === CropType.Eggplant && product.type === 'insecticide' && product.controls.coleoptera) score += 5;
                if (cropType === CropType.Pumpkin && product.type === 'insecticide' && (product.controls.aphids || product.controls.mites)) score += 5;

                const isMidSeason = i > numTreatments / 3 && i < numTreatments - 1;
                if (['Ексірель', 'Лірум'].includes(product.productName) && isMidSeason) score += 2;

                if (i > 3 && product.type === 'fungicide' && TOP_5_FUNGICIDES.includes(product.productName)) score += 2;

                if (product.type === 'fungicide' && product.category === 2) {
                    if (product.controls.phytophthora && systemicCoveredTargets.has('phytophthora')) penalty += 10;
                    if (product.controls.rots && systemicCoveredTargets.has('rots')) penalty += 10;
                }

                if (product.type === 'insecticide' && product.controls.lepidoptera && currentMix.some(p => p.type === 'insecticide' && p.controls.lepidoptera)) penalty += 10;

                if (score - penalty > bestScore) {
                    bestScore = score - penalty;
                    bestProduct = product;
                }
            }

            if (bestProduct && bestScore >= 0) {
                addProductToMix(bestProduct);
            } else {
                break;
            }
        }
        
        if (i > 3) {
            const hasSystemicInsecticide = currentMix.some(p =>
                p.type === 'insecticide' &&
                ((p as Insecticide).systemicType === 'системний' || (p as Insecticide).systemicType === 'системно-контактний')
            );

            if (!hasSystemicInsecticide && currentMix.length < 4) {
                let bestSystemicInsecticide: Product | null = null;
                let bScore = -1;

                const systemicCandidates = getFilteredCandidates().filter(p =>
                    p.type === 'insecticide' &&
                    ((p as Insecticide).systemicType === 'системний' || (p as Insecticide).systemicType === 'системно-контактний') &&
                    !currentMix.some(m => m.productName === p.productName) &&
                    !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
                );

                for (const candidate of systemicCandidates) {
                    let sScore = 0;
                    const cControls = candidate.controls as Record<string, boolean>;
                    for (const target of Object.keys(cControls)) {
                        if (cControls[target] && !coveredTargets.has(target)) sScore++;
                    }
                    if (sScore > bScore) {
                        bScore = sScore;
                        bestSystemicInsecticide = candidate;
                    }
                }

                if (bestSystemicInsecticide) addProductToMix(bestSystemicInsecticide);
            }
        }

        if (!coveredTargets.has('bacteriosis') && currentMix.length < 4) {
            const candidate = getFilteredCandidates().find(p => p.productName === 'Серенада' && !currentMix.some(m => m.productName === p.productName));
            if (candidate) addProductToMix(candidate);
        }

        const allPossibleTargets = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS];
        const uncoveredTargets = allPossibleTargets.filter(t => !coveredTargets.has(t));

        currentMix.forEach(p => {
            const canonicalName = getCanonicalName(p.productName);
            productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
        });

        lastTreatmentProducts = currentMix.map(p => getCanonicalName(p.productName));
        lastTreatmentUsedCopper = currentMix.some(p => p.type === 'fungicide' && isCopperBased(p as Fungicide));

        // Default intervals: 10 days for first 3 foliar treatments, 7 days after that
        const defaultInterval = i <= 3 ? 10 : 7;

        plan.push({
            treatmentNumber: i,
            products: currentMix,
            uncoveredTargets,
            interval: defaultInterval
        });
    }

    return plan;
};
