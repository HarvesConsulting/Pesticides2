import React, { useState, useEffect, useMemo } from 'react';
import { CropType, ProblemType, PlotType, SavedPlan, Plan, Product, Fungicide, Insecticide } from '../types';
import { generateLocalProtectionPlan } from '../services/planService';
import { cropData } from '../data/cropData';
import CropSelector from './CropSelector';
import ProblemSelector from './ProblemSelector';
import PlotTypeSelector from './PlotTypeSelector';
import ResultsDisplay from './ResultsDisplay';
import BackButton from './BackButton';
import IntegratedSystemModal from './IntegratedSystemModal';
import ProductReplacementModal from './ProductReplacementModal';
import { SparklesIcon } from './icons';

type Step = 'plot' | 'crop' | 'problem' | 'results';

interface ReplacementContext {
  treatmentIndex: number;
  productIndexToReplace: number | null; // null for adding new
}

interface CollectiveAgronomistPageProps {
  onBackToLanding: () => void;
  initialState?: {
    crop: CropType;
    problem: ProblemType;
  };
  onSavePlan: (plan: Omit<SavedPlan, 'id'>) => void;
  savedPlansCount: number;
  onShowConsolidated: () => void;
}

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots', 'rootRots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const ALL_POSSIBLE_FOLIAR_TARGETS = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS].filter(t => t !== 'rootRots');


const CollectiveAgronomistPage: React.FC<CollectiveAgronomistPageProps> = ({ 
  onBackToLanding, 
  initialState,
  onSavePlan,
  savedPlansCount,
  onShowConsolidated 
}) => {
  const [step, setStep] = useState<Step>('plot');
  const [selectedCrop, setSelectedCrop] = useState<CropType | null>(initialState?.crop || null);
  const [selectedProblem, setSelectedProblem] = useState<ProblemType | null>(initialState?.problem || null);
  const [selectedPlotType, setSelectedPlotType] = useState<PlotType | null>(null);

  const [integratedPlan, setIntegratedPlan] = useState<Plan[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isIntegratedModalOpen, setIsIntegratedModalOpen] = useState(false);
  
  const [isReplacementModalOpen, setIsReplacementModalOpen] = useState(false);
  const [replacementContext, setReplacementContext] = useState<ReplacementContext | null>(null);

  useEffect(() => {
    if (initialState?.crop && initialState?.problem) {
      setSelectedCrop(initialState.crop);
      setSelectedProblem(initialState.problem);
      setStep('plot');
    }
  }, [initialState]);

  const availableProducts = useMemo((): Product[] => {
    if (!selectedCrop || !selectedPlotType) return [];
    const crop = cropData[selectedCrop];
    const fungicides: Product[] = crop.fungicides
      .filter(f => (selectedPlotType === 'home' ? f.rateHome : f.rateField))
      .map(f => ({ ...f, type: 'fungicide' }));
    const insecticides: Product[] = crop.insecticides
      .filter(i => (selectedPlotType === 'home' ? i.rateHome : i.rateField))
      .map(i => ({ ...i, type: 'insecticide' }));
    return [...fungicides, ...insecticides];
  }, [selectedCrop, selectedPlotType]);

  const handleGenerateIntegratedPlan = (period: number) => {
    setIsIntegratedModalOpen(false);
    if (selectedCrop && selectedPlotType && selectedProblem) {
      setIsLoading(true);
      setError(null);
      setIntegratedPlan(null);
      
      setTimeout(() => {
        const result = generateLocalProtectionPlan(selectedCrop, selectedPlotType, period);
        if (result.length === 0) {
          setError("Не вдалося створити план. Можливо, для цієї культури недостатньо даних по препаратах.");
        } else {
          setIntegratedPlan(result);
        }
        setIsLoading(false);
        setStep('results');
      }, 500);
    }
  };
  
  const handleSelectProblem = (problem: ProblemType) => {
    setSelectedProblem(problem);
    if (problem === ProblemType.Integrated) {
      if (selectedCrop && selectedPlotType) {
        setIsIntegratedModalOpen(true);
      }
    } else {
      setStep('results');
    }
  };

  const handleSelectPlotType = (plotType: PlotType) => {
    setSelectedPlotType(plotType);
    if (selectedCrop && selectedProblem) {
      handleSelectProblem(selectedProblem);
    } else {
      setStep('crop');
    }
  };

  const handleSelectCrop = (crop: CropType) => {
    setSelectedCrop(crop);
    setStep('problem');
  };
  
  const handleOpenReplacementModal = (treatmentIndex: number, productIndexToReplace: number | null) => {
    setReplacementContext({ treatmentIndex, productIndexToReplace });
    setIsReplacementModalOpen(true);
  };

  const handleUpdatePlan = (newProduct: Product) => {
    if (!integratedPlan || !replacementContext) return;

    const { treatmentIndex, productIndexToReplace } = replacementContext;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(integratedPlan));
    const treatment = newPlan[treatmentIndex];
    
    // 1. Update the products array
    if (productIndexToReplace !== null) { // Replace
      treatment.products[productIndexToReplace] = newProduct;
    } else { // Add
      treatment.products.push(newProduct);
    }

    // 2. Recalculate covered targets for the updated mix
    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
        const controls = product.controls as Record<string, boolean>;
        Object.keys(controls).forEach(target => {
            if (controls[target]) {
                coveredTargets.add(target);
            }
        });
    });

    // 3. Recalculate uncovered targets
    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(target => !coveredTargets.has(target));

    // 4. Update state
    setIntegratedPlan(newPlan);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
  };


  const handleBack = () => {
    setError(null);
    switch (step) {
      case 'results':
        if (initialState) {
          onBackToLanding();
        } else {
            setIntegratedPlan(null);
            setStep('problem');
        }
        break;
      case 'problem':
        setStep('crop');
        break;
      case 'crop':
        setStep('plot');
        break;
      case 'plot':
        onBackToLanding();
        break;
      default:
        onBackToLanding();
    }
  };

  const handleNewCalculation = () => {
    setStep('plot');
    setSelectedCrop(null);
    setSelectedProblem(null);
    setSelectedPlotType(null);
    setIntegratedPlan(null);
    setError(null);
  };

  const renderStep = () => {
    switch (step) {
      case 'plot':
        return <PlotTypeSelector onSelectPlotType={handleSelectPlotType} />;
      case 'crop':
        return <CropSelector selectedCrop={selectedCrop} onSelectCrop={handleSelectCrop} />;
      case 'problem':
        return selectedCrop && <ProblemSelector selectedCrop={selectedCrop} onSelectProblem={handleSelectProblem} />;
      case 'results':
        if (isLoading) {
          return (
            <div className="text-center p-8 flex flex-col items-center justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mb-4"></div>
              <p className="text-gray-600 text-lg flex items-center">
                <SparklesIcon className="h-6 w-6 mr-2 text-green-500" />
                Складаємо для вас систему захисту...
              </p>
            </div>
          );
        }
        if (error) {
          return <p className="text-center text-red-500 p-8">{error}</p>;
        }
        if (selectedCrop && selectedProblem && selectedPlotType) {
          return (
            <ResultsDisplay 
              cropType={selectedCrop} 
              problemType={selectedProblem}
              plotType={selectedPlotType}
              integratedSystemPlan={integratedPlan}
              onSavePlan={onSavePlan}
              savedPlansCount={savedPlansCount}
              onShowConsolidated={onShowConsolidated}
              onOpenReplacementModal={handleOpenReplacementModal}
            />
          );
        }
        return null;
      default:
        return null;
    }
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="flex items-center gap-4 mb-6">
        {step === 'plot' ? (
            <BackButton onClick={handleBack} />
        ) : (
            <button
                onClick={handleBack}
                className="inline-flex items-center gap-2 bg-gray-200 text-gray-800 hover:bg-gray-300 font-semibold transition-colors px-4 py-2 rounded-lg shadow-sm"
                aria-label="Повернутись назад"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>Назад</span>
            </button>
        )}
        {step !== 'plot' && (
           <button
             onClick={handleNewCalculation}
             className="inline-flex items-center gap-2 text-white bg-green-600 hover:bg-green-700 font-semibold transition-colors px-4 py-2 rounded-lg shadow-sm"
             aria-label="Новий розрахунок"
           >
             <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
             </svg>
             <span>Новий розрахунок</span>
           </button>
        )}
      </div>
      {renderStep()}
      <IntegratedSystemModal
        isOpen={isIntegratedModalOpen}
        onClose={() => setIsIntegratedModalOpen(false)}
        onSubmit={handleGenerateIntegratedPlan}
      />
      {replacementContext && integratedPlan && (
        <ProductReplacementModal
          isOpen={isReplacementModalOpen}
          onClose={() => setIsReplacementModalOpen(false)}
          onSave={handleUpdatePlan}
          allAvailableProducts={availableProducts}
          currentProductsInMix={integratedPlan[replacementContext.treatmentIndex].products}
          isAdding={replacementContext.productIndexToReplace === null}
        />
      )}
    </div>
  );
};

export default CollectiveAgronomistPage;