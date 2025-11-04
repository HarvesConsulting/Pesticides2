import React, { useState, useEffect } from 'react';
import { CropType, ProblemType, PlotType } from '../types';
import { generateLocalProtectionPlan, Plan } from '../services/planService';
import CropSelector from './CropSelector';
import ProblemSelector from './ProblemSelector';
import PlotTypeSelector from './PlotTypeSelector';
import ResultsDisplay from './ResultsDisplay';
import BackButton from './BackButton';
import IntegratedSystemModal from './IntegratedSystemModal';
import { SparklesIcon } from './icons';

type Step = 'plot' | 'crop' | 'problem' | 'results';

interface CollectiveAgronomistPageProps {
  onBackToLanding: () => void;
  initialState?: {
    crop: CropType;
    problem: ProblemType;
  };
}

const CollectiveAgronomistPage: React.FC<CollectiveAgronomistPageProps> = ({ onBackToLanding, initialState }) => {
  const [step, setStep] = useState<Step>('plot');
  const [selectedCrop, setSelectedCrop] = useState<CropType | null>(initialState?.crop || null);
  const [selectedProblem, setSelectedProblem] = useState<ProblemType | null>(initialState?.problem || null);
  const [selectedPlotType, setSelectedPlotType] = useState<PlotType | null>(null);

  const [integratedPlan, setIntegratedPlan] = useState<Plan[] | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isIntegratedModalOpen, setIsIntegratedModalOpen] = useState(false);

  useEffect(() => {
    if (initialState?.crop && initialState?.problem) {
      setSelectedCrop(initialState.crop);
      setSelectedProblem(initialState.problem);
      setStep('plot');
    }
  }, [initialState]);

  const handleGenerateIntegratedPlan = (period: number) => {
    setIsIntegratedModalOpen(false);
    if (selectedCrop && selectedPlotType && selectedProblem) {
      setIsLoading(true);
      setError(null);
      setIntegratedPlan(null);
      
      // Artificial delay to show loading spinner
      setTimeout(() => {
        const result = generateLocalProtectionPlan(selectedCrop, selectedPlotType, period);
        if (result.length === 0) {
          setError("Не вдалося створити план. Можливо, для цієї культури недостатньо даних по препаратах.");
        } else {
          setIntegratedPlan(result);
        }
        setIsLoading(false);
        setStep('results');
      }, 500); // 0.5 second delay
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
      <BackButton onClick={handleBack} />
      {renderStep()}
      <IntegratedSystemModal
        isOpen={isIntegratedModalOpen}
        onClose={() => setIsIntegratedModalOpen(false)}
        onSubmit={handleGenerateIntegratedPlan}
      />
    </div>
  );
};

export default CollectiveAgronomistPage;
