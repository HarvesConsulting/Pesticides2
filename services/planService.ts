import { CropType, PlotType, Fungicide, Insecticide } from '../types';
import { cropData } from '../data/cropData';

export interface Plan {
    treatmentNumber: number;
    products: (Fungicide | Insecticide)[];
    uncoveredTargets: string[];
}

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const TOP_5_FUNGICIDES = ['Зорвек Інкантія', 'Ридоміл Голд Р', 'Сігнум', 'Квадріс', 'Медян Екстра'];

// Helper function to check for copper-based active ingredients
const isCopperBased = (product: Fungicide): boolean => {
    const copperIngredients = ['міді гідроксид', 'міді хлорокис', 'міді сульфат', 'міді оксид', 'фосфат міді'];
    return copperIngredients.some(ci => product.activeIngredient.toLowerCase().includes(ci));
};


export const generateLocalProtectionPlan = (cropType: CropType, plotType: PlotType, period: number): Plan[] => {
    // FIX: Define a discriminated union type for products to enable proper type narrowing.
    type Product = (Fungicide & { type: 'fungicide' }) | (Insecticide & { type: 'insecticide' });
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
        // FIX: Use the discriminated union `Product` type for `currentMix`.
        const currentMix: Product[] = [];
        const coveredTargets = new Set<string>();
        const currentActiveIngredients = new Set<string>();

        let potentialProducts = [
            ...availableFungicides,
            ...availableInsecticides
        ].filter(p => 
            !lastTreatmentProducts.includes(p.productName) &&
            (productUsage[p.productName] || 0) < 2
        );

        // Rule for treatments > 3: Must have systemic fungicides for phytophthora and rots
        if (i > 3) {
            // Priority 1: Find one broad-spectrum systemic for both
            const broadSpectrumSystemic = potentialProducts
                .find(p => {
                    if (p.type !== 'fungicide') return false;
                    return p.category === 2 && p.controls.phytophthora && p.controls.rots;
                });
            
            if (broadSpectrumSystemic) {
                currentMix.push(broadSpectrumSystemic);
                coveredTargets.add('phytophthora').add('rots');
                broadSpectrumSystemic.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
            } else {
                // Priority 2: Find separate systemics if no broad-spectrum is available
                const phytoSystemic = potentialProducts.find(p => {
                    if (p.type !== 'fungicide') return false;
                    return p.category === 2 && p.controls.phytophthora;
                });

                if (phytoSystemic && phytoSystemic.type === 'fungicide') {
                    currentMix.push(phytoSystemic);
                    coveredTargets.add('phytophthora');
                    if (phytoSystemic.controls.rots) coveredTargets.add('rots');
                    phytoSystemic.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
                }

                if (!coveredTargets.has('rots')) {
                    const rotsSystemic = potentialProducts.find(p => {
                        if (p.type !== 'fungicide') return false;
                        return p.category === 2 && 
                        p.controls.rots &&
                        !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()));
                    });
                    if (rotsSystemic) {
                        currentMix.push(rotsSystemic);
                        coveredTargets.add('rots');
                        rotsSystemic.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
                    }
                }
            }
        }

        // Build the rest of the tank mix
        while (currentMix.length < 4) {
            // FIX: Use the discriminated union `Product` type for `bestProduct`.
            let bestProduct: Product | null = null;
            let bestScore = -1; // Allow products with score 0 if they don't have penalties

            const candidates = potentialProducts.filter(p => 
                !currentMix.some(m => m.productName === p.productName) &&
                !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase()))
            );

            for (const product of candidates) {
                let isRuleViolated = false;
                if (product.type === 'fungicide') {
                    if (i <= 3) {
                        if (TOP_5_FUNGICIDES.includes(product.productName) || product.category !== 1) isRuleViolated = true;
                    } else { // i > 3
                         if (product.category === 1 && !currentMix.some(p => p.type === 'fungicide' && p.category === 2)) isRuleViolated = true;
                    }
                    if (isCopperBased(product) && lastTreatmentUsedCopper) isRuleViolated = true;
                } else if (product.type === 'insecticide') {
                    if (cropType === CropType.Tomato && i < 6 && product.controls.mites && !(product.controls.aphids || product.controls.thrips || product.controls.whiteflies)) {
                        isRuleViolated = true;
                    }
                }
                if(isRuleViolated) continue;
                
                let newTargets = 0;
                let penalty = 0;
                
                if (product.type === 'fungicide') {
                    for (const target of ALL_FUNGICIDE_TARGETS) {
                        if (product.controls[target as keyof Fungicide['controls']]) {
                            if (!coveredTargets.has(target)) {
                                newTargets++;
                            } else if (target === 'phytophthora') {
                                penalty += 10;
                            }
                        }
                    }
                } else { // It's an insecticide
                    for (const target of ALL_INSECTICIDE_TARGETS) {
                        if (product.controls[target as keyof Insecticide['controls']]) {
                            if (!coveredTargets.has(target)) {
                                newTargets++;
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
                currentMix.push(bestProduct);
                bestProduct.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
                
                if (bestProduct.type === 'fungicide') {
                    ALL_FUNGICIDE_TARGETS.forEach(target => {
                        if (bestProduct.controls[target as keyof Fungicide['controls']]) {
                            coveredTargets.add(target);
                        }
                    });
                } else if (bestProduct.type === 'insecticide') {
                    ALL_INSECTICIDE_TARGETS.forEach(target => {
                        if (bestProduct.controls[target as keyof Insecticide['controls']]) {
                            coveredTargets.add(target);
                        }
                    });
                }
            } else {
                break;
            }
        }
        
        // Rule: If bacteriosis is not covered, try to add Serenada or Kazumin
        if (!coveredTargets.has('bacteriosis') && currentMix.length < 4) {
            const bacteriosisProducts = ['Серенада', 'Казумін 2Л'];
            const bacteriosisCandidate = availableFungicides.find(p => 
                bacteriosisProducts.includes(p.productName) &&
                !currentMix.some(m => m.productName === p.productName) &&
                !p.activeIngredient.split('+').some(ai => currentActiveIngredients.has(ai.trim().toLowerCase())) &&
                (productUsage[p.productName] || 0) < 2 &&
                !lastTreatmentProducts.includes(p.productName)
            );

            if (bacteriosisCandidate) {
                currentMix.push(bacteriosisCandidate);
                bacteriosisCandidate.activeIngredient.split('+').forEach(ai => currentActiveIngredients.add(ai.trim().toLowerCase()));
                ALL_FUNGICIDE_TARGETS.forEach(target => {
                    if (bacteriosisCandidate.controls[target]) {
                        coveredTargets.add(target);
                    }
                });
            }
        }


        // Finalize treatment
        const allPossibleTargets = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS].filter(t => t !== 'rootRots');
        const uncoveredTargets = allPossibleTargets.filter(t => !coveredTargets.has(t));
        
        currentMix.forEach(p => {
            productUsage[p.productName] = (productUsage[p.productName] || 0) + 1;
        });

        lastTreatmentProducts = currentMix.map(p => p.productName);
        lastTreatmentUsedCopper = currentMix.some(p => p.type === 'fungicide' && isCopperBased(p));

        plan.push({
            treatmentNumber: i,
            products: currentMix,
            uncoveredTargets,
        });
    }

    return plan;
};
