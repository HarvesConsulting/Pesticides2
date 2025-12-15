
import React, { useState, useMemo } from 'react';
import { ProblemType, CropType, PlotType, SavedPlan, Plan } from '../types';
import { cropData } from '../data/cropData';
import HerbicideCard from './HerbicideCard';
import FungicideCard from './FungicideCard';
import InsecticideCard from './InsecticideCard';
import IntegratedSystemTable from './IntegratedSystemTable';
import FilterControls, { FilterOption } from './FilterControls';
import { calculateAmountForArea } from '../services/calculationService';
import { useTranslation } from '../contexts/LanguageContext';
import { CheckCircleIcon } from './icons';

interface ResultsDisplayProps {
  problemType: ProblemType;
  cropType: CropType;
  plotType: PlotType;
  integratedSystemPlan?: Plan[] | null;
  onSavePlan: (plan: Omit<SavedPlan, 'id'>) => void;
  savedPlansCount: number;
  onShowConsolidated: () => void;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
  onDeleteProduct: (treatmentIndex: number, productIndex: number) => void;
  onAddTreatment: () => void;
  onDeleteTreatment: (treatmentIndex: number) => void;
  onUpdateProductRate: (treatmentIndex: number, productIndex: number, newRate: string) => void;
}

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ 
  problemType, 
  cropType, 
  plotType, 
  integratedSystemPlan,
  onSavePlan,
  savedPlansCount,
  onShowConsolidated,
  onOpenReplacementModal,
  onDeleteProduct,
  onAddTreatment,
  onDeleteTreatment,
  onUpdateProductRate
}) => {
  const [isPlanSaved, setIsPlanSaved] = useState(false);
  const [fungicideFilters, setFungicideFilters] = useState<Record<string, boolean>>({});
  const [insecticideFilters, setInsecticideFilters] = useState<Record<string, boolean>>({});
  const [area, setArea] = useState('');
  const [sowingDate, setSowingDate] = useState('');
  const [fieldName, setFieldName] = useState('');
  const { t, language } = useTranslation();

  const data = cropData[cropType];

  const fungicides = useMemo(() => data.fungicides, [data.fungicides]);
  const insecticides = useMemo(() => data.insecticides, [data.insecticides]);
  
  const fungicideControlKeys: (keyof typeof fungicideControlLabels)[] = ['bacteriosis', 'phytophthora', 'rots', 'rootRots'];
  const insecticideControlKeys: (keyof typeof insecticideControlLabels)[] = ['aphids', 'thrips', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'];
  
  const fungicideControlLabels = {
    bacteriosis: t('bacteriosis'),
    phytophthora: t('phytophthora'),
    rots: t('rots'),
    rootRots: t('rootRots'),
  };
  
  const insecticideControlLabels = {
    aphids: t('aphids'),
    thrips: t('thrips'),
    whiteflies: t('whiteflies'),
    mites: t('mites'),
    lepidoptera: t('lepidoptera'),
    coleoptera: t('coleoptera'),
  };

  const fungicideOptions: FilterOption[] = useMemo(() => {
    if (problemType !== ProblemType.Diseases) return [];
    const availableOptions = new Set<string>();
    fungicides.forEach(f => {
      Object.entries(f.controls).forEach(([key, value]) => {
        if (value && fungicideControlKeys.includes(key as any)) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: fungicideControlLabels[key as keyof typeof fungicideControlLabels] }));
  }, [fungicides, problemType, t]);

  const filteredFungicides = useMemo(() => {
    const activeFilters = Object.keys(fungicideFilters).filter(key => fungicideFilters[key]);
    if (activeFilters.length === 0) {
      return fungicides;
    }
    return fungicides.filter(f => {
      return activeFilters.some(filterKey => f.controls[filterKey as keyof typeof f.controls]);
    });
  }, [fungicides, fungicideFilters]);

  const insecticideOptions: FilterOption[] = useMemo(() => {
    if (problemType !== ProblemType.Pests) return [];
    const availableOptions = new Set<string>();
    insecticides.forEach(i => {
      Object.entries(i.controls).forEach(([key, value]) => {
        if (value && insecticideControlKeys.includes(key as any)) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: insecticideControlLabels[key as keyof typeof insecticideControlLabels] }));
  }, [insecticides, problemType, t]);

  const filteredInsecticides = useMemo(() => {
    const activeFilters = Object.keys(insecticideFilters).filter(key => insecticideFilters[key]);
    if (activeFilters.length === 0) {
      return insecticides;
    }
    return insecticides.filter(i => {
      return activeFilters.some(filterKey => i.controls[filterKey as keyof typeof i.controls]);
    });
  }, [insecticides, insecticideFilters]);

  const handleFungicideFilterChange = (key: string) => {
    setFungicideFilters(prev => ({...prev, [key]: !prev[key]}));
  };
  
  const handleInsecticideFilterChange = (key: string) => {
    setInsecticideFilters(prev => ({...prev, [key]: !prev[key]}));
  };
  
  const getTitle = () => {
      const cropName = t(cropType);
      switch(problemType) {
          case ProblemType.Weeds: return `${t('resultsHerbicides')} ${cropName}`;
          case ProblemType.Diseases: return `${t('resultsFungicides')} ${cropName}`;
          case ProblemType.Pests: return `${t('resultsPestcides')} ${cropName}`;
          case ProblemType.Integrated: return `${t('resultsIntegrated')} ${cropName}`;
          default: return "Результати";
      }
  };

  const areaUnit: 'соток' | 'га' = plotType === 'home' ? 'соток' : 'га';
  const numericArea = parseFloat(area.replace(',', '.'));

  const handleSave = () => {
    if (!integratedSystemPlan || !numericArea || numericArea <= 0 || isPlanSaved) return;

    const planData: Omit<SavedPlan, 'id'> = {
        cropType,
        plotType,
        area: numericArea,
        areaUnit,
        plan: integratedSystemPlan,
        sowingDate: sowingDate || undefined,
        fieldName: fieldName || undefined,
    };
    onSavePlan(planData);
    setIsPlanSaved(true);
    setTimeout(() => setIsPlanSaved(false), 2000);
  };

  const renderContent = () => {
    switch (problemType) {
      case ProblemType.Weeds:
        return data.herbicides.length > 0 ? (
          <div className="space-y-4">
            {data.herbicides.map((h, index) => <HerbicideCard key={index} herbicide={h} />)}
          </div>
        ) : (
          <p className="text-center text-gray-500 py-4">{t('noDataForCrop')}</p>
        );
      case ProblemType.Diseases:
        return (
          <>
            <FilterControls options={fungicideOptions} activeFilters={fungicideFilters} onFilterChange={handleFungicideFilterChange} />
            {filteredFungicides.length > 0 ? (
              <div className="space-y-4">
                {filteredFungicides.map((f, index) => <FungicideCard key={index} fungicide={f} plotType={plotType} />)}
              </div>
             ) : (
               <p className="text-center text-gray-500 py-4">{t('noFilteredProducts')}</p>
             )}
          </>
        );
      case ProblemType.Pests:
        return (
          <>
            <FilterControls options={insecticideOptions} activeFilters={insecticideFilters} onFilterChange={handleInsecticideFilterChange} />
             {filteredInsecticides.length > 0 ? (
              <div className="space-y-4">
                {filteredInsecticides.map((i, index) => <InsecticideCard key={index} insecticide={i} plotType={plotType} />)}
              </div>
             ) : (
               <p className="text-center text-gray-500 py-4">{t('noFilteredProducts')}</p>
             )}
          </>
        );
      case ProblemType.Integrated:
        return integratedSystemPlan ? (
          <>
            {language === 'uk' && (
              <div className="my-6 p-4 bg-gray-50 rounded-lg border flex flex-col sm:flex-row items-center gap-4 flex-wrap justify-between">
                <div className="flex items-center gap-2">
                  {savedPlansCount > 0 && (
                    <button 
                      onClick={onShowConsolidated} 
                      className="px-4 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition-colors"
                    >
                      {t('savedPlansButton')} ({savedPlansCount})
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-4 border-t sm:border-t-0 sm:border-l pt-4 sm:pt-0 sm:pl-4 flex-wrap">
                   <div className="flex items-center gap-2">
                       <label htmlFor="field-name-input" className="font-semibold text-gray-700 whitespace-nowrap">
                           {t('fieldNameLabel')}:
                       </label>
                       <input
                           id="field-name-input"
                           type="text"
                           value={fieldName}
                           onChange={(e) => setFieldName(e.target.value)}
                           className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-32"
                           placeholder={t('fieldNamePlaceholder')}
                       />
                   </div>
                   <div className="flex items-center gap-2">
                      <label htmlFor="sowing-date-input" className="font-semibold text-gray-700 whitespace-nowrap">
                          {t('sowingDateLabel')}:
                      </label>
                      <input
                          id="sowing-date-input"
                          type="date"
                          value={sowingDate}
                          onChange={(e) => setSowingDate(e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm"
                          placeholder={t('sowingDatePlaceholder')}
                      />
                   </div>
                   <div className="flex items-center gap-2">
                       <label htmlFor="area-input" className="font-semibold text-gray-700 whitespace-nowrap">
                        {t('areaLabel')} ({areaUnit}):
                      </label>
                      <input
                        id="area-input"
                        type="number"
                        value={area}
                        onChange={(e) => setArea(e.target.value)}
                        className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-24"
                        placeholder={`e.g., ${plotType === 'home' ? '5' : '10'}`}
                        min="0"
                      />
                    </div>
                  <button
                    onClick={handleSave}
                    disabled={!numericArea || numericArea <= 0 || isPlanSaved}
                    className={`px-4 py-2 font-semibold rounded-lg transition-colors flex items-center justify-center ${
                      isPlanSaved 
                        ? 'bg-teal-500 text-white cursor-default' 
                        : 'bg-green-600 text-white hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed'
                    }`}
                  >
                    {isPlanSaved ? (
                        <>
                            <CheckCircleIcon className="w-5 h-5 mr-2"/>
                            {t('savedButtonText')} 
                        </>
                    ) : (
                        t('saveForAreaButton')
                    )}
                  </button>
                </div>
              </div>
            )}
            {language === 'uk' && (
              <p className="text-left text-gray-600 mb-4 text-sm">
                <strong>{t('footerNoteTitle')}</strong> {t('noteInterval')}
              </p>
            )}
            <IntegratedSystemTable 
              plan={integratedSystemPlan} 
              plotType={plotType}
              cropType={cropType} 
              area={language === 'uk' && numericArea > 0 ? numericArea : undefined}
              onOpenReplacementModal={onOpenReplacementModal}
              onDeleteProduct={onDeleteProduct}
              sowingDate={sowingDate}
              onAddTreatment={onAddTreatment}
              onDeleteTreatment={onDeleteTreatment}
              onUpdateProductRate={onUpdateProductRate}
            />
          </>
        ) : (
            <p className="text-center text-gray-500 py-4">План не згенеровано. Спробуйте ще раз.</p>
        );
      default:
        return null;
    }
  }

  return (
    <div className="mt-8 animate-fade-in">
        <h3 className="text-2xl font-bold text-left text-gray-700 mb-6 pb-2 border-b-2 border-green-200">{getTitle()}</h3>
        {renderContent()}
    </div>
  );
};

export default ResultsDisplay;
