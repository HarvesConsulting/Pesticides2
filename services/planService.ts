import { CropType, PlotType, Fungicide, Insecticide } from '../types';
import { cropData } from '../data/cropData';

export interface Plan {
    treatmentNumber: number;
    products: (Fungicide | Insecticide)[];
    uncoveredTargets: string[];
}

// Define a discriminated union type for products to enable proper type narrowing.
type Product = (Fungicide & { type: 'fungicide' }) | (Insecticide & { type: 'insecticide' });

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const TOP_5_FUNGICIDES = ['Зорвек Інкантія', 'Ридоміл Голд Р', 'Сігнум', 'Квадріс', 'Медян Екстра'];
const SPECIAL_SYSTEMIC_FUNGICIDES = ['Ридоміл Голд Р', 'Ридоміл Голд', 'Акробат МЦ'];

// Helper function to get a canonical name for product rotation equivalence.
const getCanonicalName = (productName: string): string => {
    if (productName === 'Ридоміл Голд Р') {
        return 'Ридоміл Голд';
    }
    if (productName === 'Кустодія') {
        return 'Квадріс Топ';
    }
    return productName;
};


// Helper function to check for copper-based active ingredients
const isCopperBased = (product: Fungicide): boolean => {
    const copperIngredients = ['міді гідроксид', 'міді хлорокис', 'міді сульфат', 'міді оксид', 'фосфат міді'];
    return copperIngredients.some(ci => product.activeIngredient.toLowerCase().includes(ci));
};


export const generateLocalProtectionPlan = (cropType: CropType, plotType: PlotType, period: number): Plan[] => {
    const crop = cropData[cropType];
    if (!crop) return [];

    const soilFungicides = ['Превікур Енерджі', 'Магнікур Енерджи'];

    const availableFungicides: (Fungicide & {type: 'fungicide'})[] = crop.fungicides
        .filter(f =>
            (plotType === 'home' ? f.rateHome : f.rateField) &&
            f.applicationType === 'foliar' &&
            !soilFungicides.includes(f.productName)
        ).map(f => ({...f, type: 'fungicide'}));

    const availableInsecticides: (Insecticide & {type: 'insecticide'})[] = crop.insecticides
        .filter(i =>
            (plotType === 'home' ? i.rateHome : i.rateField) &&
            i.applicationType === 'foliar'
        ).map(i => ({...i, type: 'insecticide'}));
    
    const numTreatments = Math.max(0, Math.floor((period - 20) / 7));
    if (numTreatments === 0) return [];
    
    const plan: Plan[] = [];
    const productUsage: { [productName: string]: number } = {};
    let lastTreatmentProducts: string[] = [];
    let lastTreatmentUsedCopper = false;

    for (let i = 1; i <= numTreatments; i++) {
        const currentMix: Product[] = [];
        const coveredTargets = new Set<string>();
        const systemicCoveredTargets = new Set<string>();
        const currentActiveIngredients = new Set<string>();

        const addProductToMix = (product: Product) => {
            currentMix.push(product);
            product.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));

            const controls = product.controls;
            Object.keys(controls).forEach(target => {
                // @ts-ignore
                if (controls[target]) {
                    coveredTargets.add(target);
                    if (product.type === 'fungicide' && product.category === 2) {
                        systemicCoveredTargets.add(target);
                    }
                }
            });
        };

        let potentialProducts = [
            ...availableFungicides,
            ...availableInsecticides
        ].filter(p => {
            const canonicalName = getCanonicalName(p.productName);
            return !lastTreatmentProducts.includes(canonicalName) && (productUsage[canonicalName] || 0) < 2;
        });

        if (i > 3) {
            const broadSpectrumSystemic = potentialProducts
                .find(p => p.type === 'fungicide' && p.category === 2 && p.controls.phytophthora && p.controls.rots) as Product | undefined;
            
            if (broadSpectrumSystemic) {
                addProductToMix(broadSpectrumSystemic);
            } else {
                const phytoSystemic = potentialProducts.find(p => p.type === 'fungicide' && p.category === 2 && p.controls.phytophthora) as Product | undefined;
                if (phytoSystemic) {
                    addProductToMix(phytoSystemic);
                }

                if (!systemicCoveredTargets.has('rots')) {
                    const rotsSystemic = potentialProducts.find(p =>
                        p.type === 'fungicide' &&
                        p.category === 2 && 
                        p.controls.rots &&
                        !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
                    ) as Product | undefined;
                    if (rotsSystemic) {
                        addProductToMix(rotsSystemic);
                    }
                }
            }
        }

        while (currentMix.length < 4) {
            let bestProduct: Product | null = null;
            let bestScore = -1;

            const candidates = potentialProducts.filter(p => 
                !currentMix.some(m => m.productName === p.productName) &&
                !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
            );

            for (const product of candidates) {
                let isRuleViolated = false;
                let penalty = 0;
                
                if (product.type === 'insecticide' && currentMix.filter(p => p.type === 'insecticide').length >= 2) {
                    isRuleViolated = true;
                }

                const mixHasSpecialSystemic = currentMix.some(p => p.type === 'fungicide' && SPECIAL_SYSTEMIC_FUNGICIDES.includes(p.productName));
                const mixHasContact = currentMix.some(p => p.type === 'fungicide' && p.category === 1);

                if (product.type === 'fungicide') {
                    if (product.category === 1 && mixHasContact) {
                        isRuleViolated = true;
                    }
                    
                    if (mixHasSpecialSystemic && product.category === 1) {
                        isRuleViolated = true;
                    }
                    if (SPECIAL_SYSTEMIC_FUNGICIDES.includes(product.productName) && mixHasContact) {
                        isRuleViolated = true;
                    }

                    if (i <= 3) {
                        if (TOP_5_FUNGICIDES.includes(product.productName) || product.category !== 1) {
                             isRuleViolated = true;
                        }
                    } else {
                         if (product.category === 1 && !currentMix.some(p => p.type === 'fungicide' && p.category === 2)) {
                             isRuleViolated = true;
                         }
                    }
                    if (isCopperBased(product) && lastTreatmentUsedCopper) {
                        isRuleViolated = true;
                    }
                } else { // Insecticide
                    if (cropType === CropType.Tomato && i < 6 && product.controls.mites && !(product.controls.aphids || product.controls.thrips || product.controls.whiteflies)) {
                        isRuleViolated = true;
                    }
                }

                if(isRuleViolated) continue;
                
                let newTargets = 0;
                const productControls = product.controls;

                for (const target of Object.keys(productControls)) {
                    // @ts-ignore
                    if (productControls[target]) {
                        if (!coveredTargets.has(target)) {
                            newTargets++;
                        } else {
                            if (product.type === 'fungicide' && product.category === 2 && systemicCoveredTargets.has(target)) {
                                if (target === 'phytophthora' || target === 'rots') {
                                    penalty += 10;
                                }
                            }
                            if (product.type === 'insecticide' && target === 'lepidoptera' && currentMix.some(p => p.type === 'insecticide' && p.controls.lepidoptera)) {
                                penalty += 10;
                            }
                        }
                    }
                }
                
                const score = newTargets - penalty;
                if (score > bestScore) {
                    bestScore = score;
                    bestProduct = product;
                }
            }

            if (bestProduct && bestScore >= 0) {
                addProductToMix(bestProduct);
            } else {
                break;
            }
        }
        
        if (!coveredTargets.has('bacteriosis') && currentMix.length < 4) {
            const bacteriosisProducts = ['Серенада', 'Казумін 2Л'];
            const bacteriosisCandidate = availableFungicides.find(p => {
                const canonicalName = getCanonicalName(p.productName);
                return bacteriosisProducts.includes(p.productName) &&
                    !currentMix.some(m => m.productName === p.productName) &&
                    !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase())) &&
                    (productUsage[canonicalName] || 0) < 2 &&
                    !lastTreatmentProducts.includes(canonicalName);
            }) as Product | undefined;

            if (bacteriosisCandidate) {
                addProductToMix(bacteriosisCandidate);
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
