
import React, { useState, useMemo, useEffect } from 'react';
import { CropType, ProblemType, PlotType, SavedPlan, Plan, Product, Fungicide, Insecticide, ProductListModalData, TankMixCompatibilityDatabase } from '../types';
import { generateLocalProtectionPlan, isAdamaProduct } from '../services/planService';
import { cropData } from '../data/cropData';
import CropSelector from './CropSelector';
import ProblemSelector from './ProblemSelector';
import PlotTypeSelector from './PlotTypeSelector';
import ResultsDisplay from './ResultsDisplay';
import BackButton from './BackButton';
import IntegratedSystemModal from './IntegratedSystemModal';
import ProductReplacementModal from './ProductReplacementModal';
import { SparklesIcon } from './icons';
import { useTranslation } from '../contexts/LanguageContext';
import ProductListModal from './ProductListModal';
import WeeklySchedulesView from './WeeklySchedulesView';
import CompatibilityDatabaseView from './CompatibilityDatabaseView';
import { SaveCompatibilityRuleInput } from '../services/compatibilityDbService';
import { ParsedCompatibilityCsvRule } from '../data/activeIngredientRules';
import { getEffectiveCompatibilityRules } from '../services/compatibilityService';
import { User } from 'firebase/auth';

type Step = 'plot' | 'crop' | 'problem' | 'results' | 'weeklySchedules' | 'compatibilityDb';

interface ReplacementContext {
  treatmentIndex: number;
  productIndexToReplace: number | null;
}

interface CollectiveAgronomistPageProps {
  onBackToLanding: () => void;
  onSavePlan: (plan: Omit<SavedPlan, 'id'>) => Promise<void> | void;
  savedPlans: SavedPlan[];
  onImportMultiplePlans: (plans: SavedPlan[]) => void;
  onShowConsolidated: () => void;
  loadPlanRequest: SavedPlan | null;
  onLoadPlanHandled: () => void;
  onLoadPlan: (plan: SavedPlan) => void;
  onDeletePlan: (planId: string) => Promise<void> | void;
  firebaseUser: User | null;
  isDbLoading: boolean;
  dbError: string | null;
  onSignInGoogle: () => Promise<User | null>;
  compatibilityDb: TankMixCompatibilityDatabase;
  isCompatLoading: boolean;
  compatError: string | null;
  onSaveCompatibilityRule: (input: SaveCompatibilityRuleInput) => Promise<void>;
  onSeedFormulationMatrix: (overwriteExisting?: boolean) => Promise<number>;
  onSeedActiveIngredientRules: (overwriteExisting?: boolean) => Promise<number>;
  onImportActiveIngredientCsv: (rules: ParsedCompatibilityCsvRule[]) => Promise<number>;
  onDeleteCompatibilityRule: (ruleId: string) => Promise<void>;
  onSaveProductFormulation: (productName: string, formulation: string) => Promise<void>;
  onDeleteProductFormulation: (mappingId: string) => Promise<void>;
  requestedSection?: 'compatibilityDb' | 'weeklySchedules' | null;
  onRequestedSectionHandled?: () => void;
}

const ALL_FUNGICIDE_TARGETS: (keyof Fungicide['controls'])[] = ['bacteriosis', 'phytophthora', 'rots', 'rootRots'];
const ALL_INSECTICIDE_TARGETS: (keyof Insecticide['controls'])[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
const ALL_POSSIBLE_FOLIAR_TARGETS = [...ALL_FUNGICIDE_TARGETS, ...ALL_INSECTICIDE_TARGETS].filter(t => t !== 'rootRots');


const CollectiveAgronomistPage: React.FC<CollectiveAgronomistPageProps> = ({ 
  onBackToLanding, 
  onSavePlan,
  savedPlans,
  onImportMultiplePlans,
  onShowConsolidated,
  loadPlanRequest,
  onLoadPlanHandled,
  onLoadPlan,
  onDeletePlan,
  firebaseUser,
  isDbLoading,
  dbError,
  onSignInGoogle,
  compatibilityDb,
  isCompatLoading,
  compatError,
  onSaveCompatibilityRule,
  onSeedFormulationMatrix,
  onSeedActiveIngredientRules,
  onImportActiveIngredientCsv,
  onDeleteCompatibilityRule,
  onSaveProductFormulation,
  onDeleteProductFormulation,
  requestedSection,
  onRequestedSectionHandled
}) => {
  const [step, setStep] = useState<Step>('plot');
  const [selectedCrop, setSelectedCrop] = useState<CropType | null>(null);
  const [selectedProblem, setSelectedProblem] = useState<ProblemType | null>(null);
  const [selectedPlotType, setSelectedPlotType] = useState<PlotType | null>(null);
  const [area, setAreaState] = useState('');
  const [sowingDate, setSowingDateState] = useState('');
  const [fieldName, setFieldNameState] = useState('');
  const [hybridName, setHybridNameState] = useState('');

  const [integratedPlan, setIntegratedPlan] = useState<Plan[] | null>(null);
  const [growingPeriod, setGrowingPeriod] = useState<number>(90);
  const [isPreCare, setIsPreCare] = useState(false);
  const [isAdamaOnly, setIsAdamaOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isIntegratedModalOpen, setIsIntegratedModalOpen] = useState(false);
  
  const [isReplacementModalOpen, setIsReplacementModalOpen] = useState(false);
  const [replacementContext, setReplacementContext] = useState<ReplacementContext | null>(null);
  
  const [isProductListModalOpen, setIsProductListModalOpen] = useState(false);
  const [productListModalData, setProductListModalData] = useState<ProductListModalData[]>([]);
  const [productListModalTitle, setProductListModalTitle] = useState('');

  const { t } = useTranslation();

  const estimatePeriodFromPlan = (plan: Plan[]): number => {
    const foliar = (plan || []).filter(t => t.treatmentNumber > 0);
    if (foliar.length === 0) return 90;
    const sumIntervals = foliar.reduce((acc, t) => acc + (t.interval || 7), 0);
    return Math.max(21, 20 + sumIntervals);
  };

  // Robust loading from SavedPlan request
  React.useEffect(() => {
    if (loadPlanRequest) {
      setIsLoading(false);
      setError(null);
      
      setSelectedCrop(loadPlanRequest.cropType);
      setSelectedPlotType(loadPlanRequest.plotType);
      setSelectedProblem(ProblemType.Integrated);
      setIntegratedPlan(loadPlanRequest.plan);
      setGrowingPeriod(loadPlanRequest.period || estimatePeriodFromPlan(loadPlanRequest.plan));
      setIsPreCare(!!loadPlanRequest.isPreCare);
      setIsAdamaOnly(!!loadPlanRequest.isAdamaOnly);
      setAreaState(loadPlanRequest.area ? loadPlanRequest.area.toString() : '');
      setSowingDateState(loadPlanRequest.sowingDate || '');
      setFieldNameState(loadPlanRequest.fieldName || '');
      setHybridNameState(loadPlanRequest.hybridName || '');
      
      setStep('results');
      onLoadPlanHandled();
    }
  }, [loadPlanRequest, onLoadPlanHandled]);

  useEffect(() => {
    if (requestedSection) {
      setStep(requestedSection);
      onRequestedSectionHandled?.();
    }
  }, [requestedSection, onRequestedSectionHandled]);

  const availableProducts = useMemo((): Product[] => {
    if (!selectedCrop) return [];
    const crop = cropData[selectedCrop];

    const fungicides: Product[] = crop.fungicides
      .filter(f => !isAdamaOnly || isAdamaProduct(f.productName))
      .map(f => ({ ...f, type: 'fungicide' as 'fungicide' }));
    const insecticides: Product[] = crop.insecticides
      .filter(i => !isAdamaOnly || isAdamaProduct(i.productName))
      .map(i => ({ ...i, type: 'insecticide' as 'insecticide' }));
    const herbicides: Product[] = crop.herbicides
      .filter(h => !isAdamaOnly || isAdamaProduct(h.productName))
      .map(h => ({ 
        ...h, 
        type: 'herbicide' as 'herbicide',
        rateHome: h.applicationInfo,
        rateField: h.applicationInfo,
        controls: { bacteriosis: false, phytophthora: false, rots: false, rootRots: false }
      }));
    const all = [...fungicides, ...insecticides, ...herbicides];
    const seen = new Set<string>();
    return all.filter(p => {
      if (seen.has(p.productName)) return false;
      seen.add(p.productName);
      return true;
    });
  }, [selectedCrop, isAdamaOnly]);

  const handleGenerateIntegratedPlan = (period: number, isPreCareVal: boolean, isAdamaOnlyVal: boolean) => {
    setIsIntegratedModalOpen(false);
    if (selectedCrop && selectedPlotType && selectedProblem) {
      setIsLoading(true);
      setError(null);
      setIntegratedPlan(null);
      setGrowingPeriod(period);
      setIsPreCare(isPreCareVal);
      setIsAdamaOnly(isAdamaOnlyVal);
      
      setTimeout(() => {
        const result = generateLocalProtectionPlan(
          selectedCrop,
          selectedPlotType,
          period,
          isPreCareVal,
          isAdamaOnlyVal,
          undefined,
          compatibilityDb
        );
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
    setStep('crop');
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
    if (!treatment) return;
    
    if (productIndexToReplace !== null) {
      treatment.products[productIndexToReplace] = newProduct;
    } else {
      treatment.products = treatment.products || [];
      treatment.products.push(newProduct);
    }

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
        const controls = product.controls as Record<string, boolean>;
        if (controls) {
            Object.keys(controls).forEach(target => {
                if (controls[target]) {
                    coveredTargets.add(target);
                }
            });
        }
    });

    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(target => !coveredTargets.has(target));

    setIntegratedPlan(newPlan);
    setIsReplacementModalOpen(false);
    setReplacementContext(null);
  };

  const handleUpdateProductRate = (treatmentIndex: number, productIndex: number, newRate: string) => {
    if (!integratedPlan || !selectedPlotType) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(integratedPlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment || !treatment.products) return;
    const product = treatment.products[productIndex];
    if (!product) return;
    
    if (selectedPlotType === 'home') {
        product.rateHome = newRate;
    } else {
        product.rateField = newRate;
    }

    setIntegratedPlan(newPlan);
  };

  const handleUpdateTreatmentInterval = (treatmentIndex: number, newInterval: number) => {
    setIntegratedPlan(prev => {
      if (!prev) return prev;
      const newPlan = [...prev];
      newPlan[treatmentIndex] = { ...newPlan[treatmentIndex], interval: newInterval };
      return newPlan;
    });
  };

  const handleUpdateAllTreatmentIntervals = (newInterval: number) => {
    if (!selectedCrop || !selectedPlotType) {
      setIntegratedPlan(prev => {
        if (!prev) return prev;
        return prev.map(item =>
          item.treatmentNumber > 0 ? { ...item, interval: newInterval } : item
        );
      });
      return;
    }

    setIntegratedPlan(prev => {
      if (!prev) return prev;
      const regenerated = generateLocalProtectionPlan(
        selectedCrop,
        selectedPlotType,
        growingPeriod,
        isPreCare,
        isAdamaOnly,
        newInterval,
        compatibilityDb
      );
      if (regenerated.length === 0) {
        return prev.map(item =>
          item.treatmentNumber > 0 ? { ...item, interval: newInterval } : item
        );
      }

      // Preserve any manually added herbicide/soil-insecticide stages (-2, -3, -4)
      const manualExtraStages = prev.filter(item => [-2, -3, -4].includes(item.treatmentNumber));
      const merged = [...regenerated, ...manualExtraStages];
      merged.sort((a, b) => {
        const order = { '-1': 1, '-2': 2, '-4': 3, '-3': 4, '0': 5 };
        const valA = a.treatmentNumber <= 0 ? (order[a.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + a.treatmentNumber;
        const valB = b.treatmentNumber <= 0 ? (order[b.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + b.treatmentNumber;
        return valA - valB;
      });
      return merged;
    });
  };

  const handleDeleteProduct = (treatmentIndex: number, productIndex: number) => {
    if (!integratedPlan) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(integratedPlan));
    const treatment = newPlan[treatmentIndex];
    if (!treatment || !treatment.products) return;
    
    treatment.products.splice(productIndex, 1);

    const coveredTargets = new Set<string>();
    treatment.products.forEach((product: Product) => {
        const controls = product.controls as Record<string, boolean>;
        if (controls) {
            Object.keys(controls).forEach(target => {
                if (controls[target]) {
                    coveredTargets.add(target);
                }
            });
        }
    });

    treatment.uncoveredTargets = ALL_POSSIBLE_FOLIAR_TARGETS.filter(target => !coveredTargets.has(target));

    setIntegratedPlan(newPlan);
  };

  const handleDeleteTreatment = (treatmentIndex: number) => {
    if (!integratedPlan) return;

    const newPlan: Plan[] = JSON.parse(JSON.stringify(integratedPlan));
    newPlan.splice(treatmentIndex, 1);
    
    // Correct renumbering logic: skip stages like seedling (-1) or fertigation (0) or herbicides (-2, -3) or soil insecticide (-4)
    let foliarCounter = 1;
    const renumberedPlan = newPlan.map((treatment) => {
        if (treatment.treatmentNumber <= 0) {
            return treatment; 
        } else {
            return {
                ...treatment,
                treatmentNumber: foliarCounter++ 
            };
        }
    });
    setIntegratedPlan(renumberedPlan);
  };

  const handleAddTreatment = (type: 'foliar' | 'soilHerbicide' | 'postHerbicide' | 'soilInsecticide' = 'foliar') => {
    if (!integratedPlan) return;
    const newPlan: Plan[] = JSON.parse(JSON.stringify(integratedPlan));
    
    let treatmentNumber = 1;
    let interval = 7;

    if (type === 'foliar') {
        const foliarTreatments = newPlan.filter(t => t.treatmentNumber > 0);
        treatmentNumber = foliarTreatments.length > 0 
            ? Math.max(...foliarTreatments.map(t => t.treatmentNumber)) + 1 
            : 1;
    } else if (type === 'soilHerbicide') {
        treatmentNumber = -2;
        interval = 0;
    } else if (type === 'postHerbicide') {
        treatmentNumber = -3;
        interval = 0;
    } else if (type === 'soilInsecticide') {
        treatmentNumber = -4;
        interval = 0;
    }

    newPlan.push({
        treatmentNumber: treatmentNumber,
        products: [],
        uncoveredTargets: ALL_POSSIBLE_FOLIAR_TARGETS,
        interval: interval
    });
    
    // Sort to keep logical order: seedling (-1), soil herbicide (-2), soil insecticide (-4), post herbicide (-3), fertigation (0), foliar (1..N)
    newPlan.sort((a, b) => {
        const order = { '-1': 1, '-2': 2, '-4': 3, '-3': 4, '0': 5 };
        const valA = a.treatmentNumber <= 0 ? (order[a.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + a.treatmentNumber;
        const valB = b.treatmentNumber <= 0 ? (order[b.treatmentNumber.toString() as keyof typeof order] || 6) : 7 + b.treatmentNumber;
        return valA - valB;
    });

    setIntegratedPlan(newPlan);
  };

  const handleShowAllProducts = () => {
    const allData = Object.entries(cropData).map(([cropName, data]) => {
      const filteredFungicides = data.fungicides.filter(f => !isAdamaOnly || isAdamaProduct(f.productName));
      const filteredInsecticides = data.insecticides.filter(i => !isAdamaOnly || isAdamaProduct(i.productName));
      const filteredHerbicides = data.herbicides.filter(h => !isAdamaOnly || isAdamaProduct(h.productName));
      
      return {
        cropName,
        ...data,
        fungicides: filteredFungicides,
        insecticides: filteredInsecticides,
        herbicides: filteredHerbicides
      };
    }).filter(d => d.fungicides.length > 0 || d.insecticides.length > 0 || d.herbicides.length > 0);
    
    setProductListModalData(allData);
    setProductListModalTitle(isAdamaOnly ? `Adama: ${t('allProducts')}` : t('allProducts'));
    setIsProductListModalOpen(true);
  };

  const handleShowCropProducts = () => {
    if (!selectedCrop) return;
    const data = cropData[selectedCrop];
    const filteredFungicides = data.fungicides.filter(f => !isAdamaOnly || isAdamaProduct(f.productName));
    const filteredInsecticides = data.insecticides.filter(i => !isAdamaOnly || isAdamaProduct(i.productName));
    const filteredHerbicides = data.herbicides.filter(h => !isAdamaOnly || isAdamaProduct(h.productName));

    const cropProducts = [{
      cropName: t(selectedCrop),
      ...data,
      fungicides: filteredFungicides,
      insecticides: filteredInsecticides,
      herbicides: filteredHerbicides
    }];
    setProductListModalData(cropProducts);
    setProductListModalTitle(isAdamaOnly ? `Adama: ${t('productsForCrop', { crop: t(selectedCrop) })}` : t('productsForCrop', { crop: t(selectedCrop) }));
    setIsProductListModalOpen(true);
  };

  const handleBack = () => {
    setError(null);
    switch (step) {
      case 'weeklySchedules':
      case 'compatibilityDb':
        setStep('plot');
        break;
      case 'results':
        setIntegratedPlan(null);
        setStep('problem');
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
    setGrowingPeriod(90);
    setIsPreCare(false);
    setIsAdamaOnly(false);
    setAreaState('');
    setSowingDateState('');
    setFieldNameState('');
    setHybridNameState('');
    setError(null);
  };

  const handleImportPlanFromFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target?.result as string);
        const planToLoad = Array.isArray(importedData) ? importedData[0] : importedData;
        
        if (planToLoad && planToLoad.plan && planToLoad.cropType) {
           // If we are at the 'problem' step, we already have a selected crop, so we check for mismatch
           if (step === 'problem' && selectedCrop && planToLoad.cropType !== selectedCrop) {
               alert(t('importCropMismatch', { 
                   fileCrop: t(planToLoad.cropType), 
                   selectedCrop: t(selectedCrop) 
               }));
               return;
           }

           setSelectedCrop(planToLoad.cropType);
           setSelectedPlotType(planToLoad.plotType);
           setSelectedProblem(ProblemType.Integrated);
           setIntegratedPlan(planToLoad.plan);
           setGrowingPeriod(planToLoad.period || estimatePeriodFromPlan(planToLoad.plan));
           setIsPreCare(!!planToLoad.isPreCare);
           setIsAdamaOnly(!!planToLoad.isAdamaOnly);
           setAreaState(planToLoad.area ? planToLoad.area.toString() : '');
           setSowingDateState(planToLoad.sowingDate || '');
           setFieldNameState(planToLoad.fieldName || '');
           setHybridNameState(planToLoad.hybridName || '');
           setStep('results');
        } else {
            alert(t('importError'));
        }
      } catch (err) { alert(t('importError')); }
    };
    reader.readAsText(file);
  };

  const renderStep = () => {
    switch (step) {
      case 'plot':
        return (
          <div className="animate-fade-in flex flex-col items-center">
            <PlotTypeSelector
              onSelectPlotType={handleSelectPlotType}
              onOpenWeeklySchedules={() => setStep('weeklySchedules')}
              onOpenCompatibilityDb={() => setStep('compatibilityDb')}
              savedPlansCount={savedPlans.length}
              compatibilityRulesCount={getEffectiveCompatibilityRules(compatibilityDb).length}
            />
          </div>
        );
      case 'weeklySchedules':
        return (
          <WeeklySchedulesView
            savedPlans={savedPlans}
            firebaseUser={firebaseUser}
            isDbLoading={isDbLoading}
            dbError={dbError}
            onSignInGoogle={onSignInGoogle}
            onLoadPlan={onLoadPlan}
            onDeletePlan={onDeletePlan}
            onCreateNewPlan={() => setStep('plot')}
          />
        );
      case 'compatibilityDb':
        return (
          <CompatibilityDatabaseView
            compatibilityDb={compatibilityDb}
            firebaseUser={firebaseUser}
            isLoading={isCompatLoading}
            dbError={compatError}
            onSignInGoogle={onSignInGoogle}
            onSaveRule={onSaveCompatibilityRule}
            onSeedFormulationMatrix={onSeedFormulationMatrix}
            onSeedActiveIngredientRules={onSeedActiveIngredientRules}
            onImportActiveIngredientCsv={onImportActiveIngredientCsv}
            onDeleteRule={onDeleteCompatibilityRule}
            onSaveProductFormulation={onSaveProductFormulation}
            onDeleteProductFormulation={onDeleteProductFormulation}
          />
        );
      case 'crop':
        return (
            <CropSelector 
                selectedCrop={selectedCrop} 
                onSelectCrop={handleSelectCrop} 
                onShowAllProducts={handleShowAllProducts} 
                onImportFromFile={handleImportPlanFromFile}
            />
        );
      case 'problem':
        return selectedCrop && (
            <ProblemSelector 
                selectedCrop={selectedCrop} 
                onSelectProblem={handleSelectProblem} 
                onShowCropProducts={handleShowCropProducts} 
                onImportFromFile={handleImportPlanFromFile}
            />
        );
      case 'results':
        if (isLoading) {
          return (
            <div className="text-center p-12 flex flex-col items-center justify-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mb-4"></div>
              <p className="text-gray-600 text-lg flex items-center">
                <SparklesIcon className="h-6 w-6 mr-2 text-green-500" />
                Складаємо для вас систему захисту...
              </p>
            </div>
          );
        }
        if (error) {
          return <p className="text-center text-red-500 p-4 text-lg">{error}</p>;
        }
        if (selectedCrop && selectedProblem && selectedPlotType) {
          return (
            <ResultsDisplay 
              cropType={selectedCrop} 
              problemType={selectedProblem}
              plotType={selectedPlotType}
              integratedSystemPlan={integratedPlan}
              onSavePlan={onSavePlan}
              allSavedPlans={savedPlans}
              onShowConsolidated={onShowConsolidated}
              onOpenWeeklySchedules={() => setStep('weeklySchedules')}
              compatibilityDb={compatibilityDb}
              onOpenCompatibilityDb={() => setStep('compatibilityDb')}
              onOpenReplacementModal={handleOpenReplacementModal}
              onDeleteProduct={handleDeleteProduct}
              onAddTreatment={handleAddTreatment}
              onDeleteTreatment={handleDeleteTreatment}
              onUpdateProductRate={handleUpdateProductRate}
              onUpdateTreatmentInterval={handleUpdateTreatmentInterval}
              onUpdateAllTreatmentIntervals={handleUpdateAllTreatmentIntervals}
              growingPeriod={growingPeriod}
              isPreCare={isPreCare}
              isAdamaOnly={isAdamaOnly}
              initialArea={area}
              initialSowingDate={sowingDate}
              initialFieldName={fieldName}
              initialHybridName={hybridName}
            />
          );
        }
        return null;
      default:
        return null;
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-5xl">
      <div className="flex items-center gap-4 mb-6">
        {step === 'plot' ? (
            <BackButton onClick={handleBack} />
        ) : (
            <button
                onClick={handleBack}
                className="inline-flex items-center gap-2 bg-gray-100 text-gray-700 hover:bg-gray-200 font-semibold transition-colors px-4 py-2 rounded-lg shadow-sm text-sm"
                aria-label={t('back')}
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
                <span>{t('back')}</span>
            </button>
        )}
        {step !== 'plot' && (
           <button
             onClick={handleNewCalculation}
             className="inline-flex items-center gap-2 text-white bg-green-600 hover:bg-green-700 font-semibold transition-colors px-4 py-2 rounded-lg shadow-sm text-sm"
             aria-label={t('newCalculation')}
           >
             <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
             </svg>
             <span>{t('newCalculation')}</span>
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
          currentProductsInMix={(integratedPlan[replacementContext.treatmentIndex]?.products || []).filter(
            (_, idx) => idx !== replacementContext.productIndexToReplace
          )}
          adjacentProducts={[
            ...(integratedPlan[replacementContext.treatmentIndex - 1]?.products || []),
            ...(integratedPlan[replacementContext.treatmentIndex + 1]?.products || []),
          ]}
          compatibilityDb={compatibilityDb}
          isAdding={replacementContext.productIndexToReplace === null}
        />
      )}
      <ProductListModal 
        isOpen={isProductListModalOpen}
        onClose={() => setIsProductListModalOpen(false)}
        title={productListModalTitle}
        data={productListModalData}
        compatibilityDb={compatibilityDb}
      />
    </div>
  );
};

export default CollectiveAgronomistPage;
