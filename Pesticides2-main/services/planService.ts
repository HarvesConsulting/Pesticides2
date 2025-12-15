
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

export const generateLocalProtectionPlan = (cropType: CropType, plotType: PlotType, period: number, isPreCare: boolean = false): Plan[] => {
    const crop = cropData[cropType];
    if (!crop) return [];

    const soilFungicides = ['Превікур Енерджі', 'Магнікур Енерджи', 'Юніформ', 'Веранго'];
    const soilInsecticides = ['Верімарк', 'Регент', 'Форс'];

    const availableFungicides: Product[] = crop.fungicides
        .filter(f =>
            (plotType === 'home' ? f.rateHome : f.rateField) &&
            f.applicationType === 'foliar' &&
            !soilFungicides.includes(f.productName)
        ).map(f => ({ ...f, type: 'fungicide' }));

    const availableInsecticides: Product[] = crop.insecticides
        .filter(i =>
            (plotType === 'home' ? i.rateHome : i.rateField) &&
            !soilInsecticides.includes(i.productName) &&
            i.applicationType === 'foliar' &&
            (!isPreCare || i.preCare) // Filter by PreCare if enabled
        ).map(i => ({ ...i, type: 'insecticide' }));

    const numTreatments = Math.max(0, Math.floor((period - 20) / 7));
    if (numTreatments === 0) return [];

    const plan: Plan[] = [];
    const productUsage: { [key: string]: number } = {};
    let lastTreatmentProducts: string[] = [];
    let lastTreatmentUsedCopper = false;

    // --- 1. Seedling Treatment (Stage -1) or Soil Application ---
    const seedlingProducts: Product[] = [];
    const isRootCrop = cropType === CropType.Beet || cropType === CropType.Carrot;

    if (isRootCrop) {
        // Specific logic for Beet and Carrot (Soil Application)
        const regent = crop.insecticides.find(i => i.productName === 'Регент');
        if (regent) seedlingProducts.push({ ...regent, type: 'insecticide' });

        if (cropType === CropType.Carrot) {
            const verango = crop.fungicides.find(f => f.productName === 'Веранго');
            if (verango) seedlingProducts.push({ ...verango, type: 'fungicide' });
        }
    } else {
        // Standard Seedling Treatment logic for other crops
        const seedlingInsecticide = crop.insecticides.find(i => ['Актара', 'Конфідор', 'Конфідор Екстра'].includes(i.productName));
        const seedlingFungicide = crop.fungicides.find(f => ['Превікур Енерджі', 'Магнікур Енерджи', 'Магнікур Фіно'].includes(f.productName));

        if (seedlingInsecticide) seedlingProducts.push({ ...seedlingInsecticide, type: 'insecticide' });
        if (seedlingFungicide) {
             seedlingProducts.push({ ...seedlingFungicide, type: 'fungicide' });
        } else {
            const genericSoilFungicide = crop.fungicides.find(f => f.applicationType === 'soil' && !['Юніформ'].includes(f.productName));
            if (genericSoilFungicide) seedlingProducts.push({ ...genericSoilFungicide, type: 'fungicide' });
        }
    }

    if (seedlingProducts.length > 0) {
        plan.push({
            treatmentNumber: -1, // -1 indicates Seedling Stage or Soil Application depending on crop
            products: seedlingProducts,
            uncoveredTargets: [],
        });
        seedlingProducts.forEach(p => {
             const canonicalName = getCanonicalName(p.productName);
             productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
        });
    }

    // --- 2. Fertigation (Treatment # 0) ---
    // Skip Fertigation for Beet and Carrot
    if (!isRootCrop) {
        const fertigationProducts: Product[] = [];
        const dripFungicide = crop.fungicides.find(f => ['Юніформ', 'Велум'].includes(f.productName));
        const dripInsecticide = crop.insecticides.find(i => ['Верімарк', 'Актара', 'Конфідор'].includes(i.productName) && !seedlingProducts.some(sp => sp.productName === i.productName));

        if (dripFungicide) fertigationProducts.push({ ...dripFungicide, type: 'fungicide' });
        if (dripInsecticide) fertigationProducts.push({ ...dripInsecticide, type: 'insecticide' });

        if (fertigationProducts.length > 0) {
             plan.push({
                treatmentNumber: 0, // 0 indicates Fertigation Stage
                products: fertigationProducts,
                uncoveredTargets: [],
            });
            fertigationProducts.forEach(p => {
                 const canonicalName = getCanonicalName(p.productName);
                 productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
            });
        }
    }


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

            // FIX: If no insecticide is in the mix yet, prioritize them in the list.
            // This ensures that if a fungicide and an insecticide have the same score (tie),
            // the insecticide is chosen first, preventing the mix from filling up with only fungicides.
            const hasInsecticide = currentMix.some(p => p.type === 'insecticide');
            if (!hasInsecticide) {
                candidates.sort((a, b) => {
                    if (a.type === 'insecticide' && b.type !== 'insecticide') return -1;
                    if (a.type !== 'insecticide' && b.type === 'insecticide') return 1;
                    return 0;
                });
            }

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

                } else { // Insecticide
                     if (cropType === CropType.Tomato && i < 6 && product.controls.mites && !product.controls.aphids && !product.controls.thrips && !product.controls.whiteflies) {
                        isRuleViolated = true;
                     }
                      if (product.systemicType === 'контактний') {
                        if (currentMix.some(p => p.type === 'insecticide' && p.systemicType === 'контактний')) {
                            isRuleViolated = true;
                        }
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
                
                if (cropType === CropType.Cabbage && product.type === 'insecticide' && product.controls.whiteflies) {
                    score += 2; // Special priority bonus for whitefly control on cabbage
                }

                const isMidSeason = i > numTreatments / 3 && i < numTreatments - 1;
                if (['Ексірель', 'Лірум'].includes(product.productName) && isMidSeason) {
                    score += 2; // Priority bonus for Exirel/Lirum in mid-season
                }

                if (i > 3 && product.type === 'fungicide' && TOP_5_FUNGICIDES.includes(product.productName)) {
                    score += 2; // Priority bonus for TOP 5 products
                }
                
                if (isPreCare && product.type === 'insecticide') {
                    score += 5; // Huge bonus for available PreCare products when PreCare is active
                }

                if (product.type === 'fungicide' && product.category === 2) {
                    if (product.controls.phytophthora && systemicCoveredTargets.has('phytophthora')) penalty += 10;
                    if (product.controls.rots && systemicCoveredTargets.has('rots')) penalty += 10;
                }

                if (product.type === 'insecticide' && product.controls.lepidoptera && currentMix.some(p => p.type === 'insecticide' && p.controls.lepidoptera)) {
                    penalty += 10;
                }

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
                (p.systemicType === 'системний' || p.systemicType === 'системно-контактний')
            );

            if (!hasSystemicInsecticide && currentMix.length < 4) {
                let bestSystemicInsecticide: Product | null = null;
                let bestScore = -1;

                const systemicCandidates = getFilteredCandidates().filter(p =>
                    p.type === 'insecticide' &&
                    (p.systemicType === 'системний' || p.systemicType === 'системно-контактний') &&
                    !currentMix.some(m => m.productName === p.productName) &&
                    !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
                );

                for (const candidate of systemicCandidates) {
                    let score = 0;
                    const candidateControls = candidate.controls as Record<string, boolean>;
                    for (const target of Object.keys(candidateControls)) {
                        if (candidateControls[target] && !coveredTargets.has(target)) {
                            score++;
                        }
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        bestSystemicInsecticide = candidate;
                    }
                }

                if (bestSystemicInsecticide) {
                    addProductToMix(bestSystemicInsecticide);
                }
            }
        }


        if (!coveredTargets.has('bacteriosis') && currentMix.length < 4) {
            const candidate = getFilteredCandidates().find(p => p.productName === 'Серенада' && !currentMix.some(m => m.productName === p.productName));
            if (candidate) {
              addProductToMix(candidate);
            }
        }

        const allPossibleTargets = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS].filter(t => t !== 'rootRots');
        const uncoveredTargets = allPossibleTargets.filter(t => !coveredTargets.has(t));

        currentMix.forEach(p => {
            const canonicalName = getCanonicalName(p.productName);
            productUsage[canonicalName] = (productUsage[canonicalName] || 0) + 1;
        });

        lastTreatmentProducts = currentMix.map(p => getCanonicalName(p.productName));
        lastTreatmentUsedCopper = currentMix.some(p => p.type === 'fungicide' && isCopperBased(p));

        plan.push({
            treatmentNumber: i,
            products: currentMix,
            uncoveredTargets,
        });
    }

    return plan;
};
