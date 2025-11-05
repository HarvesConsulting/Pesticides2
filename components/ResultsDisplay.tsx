import React, { useState, useMemo } from 'react';
import { ProblemType, CropType, PlotType, SavedPlan, Plan } from '../types';
import { cropData } from '../data/cropData';
import HerbicideCard from './HerbicideCard';
import FungicideCard from './FungicideCard';
import InsecticideCard from './InsecticideCard';
import IntegratedSystemTable from './IntegratedSystemTable';
import FilterControls, { FilterOption } from './FilterControls';
import { calculateAmountForArea } from '../services/calculationService';

interface ResultsDisplayProps {
  problemType: ProblemType;
  cropType: CropType;
  plotType: PlotType;
  integratedSystemPlan?: Plan[] | null;
  onSavePlan: (plan: Omit<SavedPlan, 'id'>) => void;
  savedPlansCount: number;
  onShowConsolidated: () => void;
  onOpenReplacementModal: (treatmentIndex: number, productIndexToReplace: number | null) => void;
}

const fungicideControlLabels: Record<string, string> = {
  bacteriosis: 'Бактеріози',
  phytophthora: 'Фітофтора/Пероноспороз',
  rots: 'Гнилі',
  rootRots: 'Кореневі гнилі',
};

const insecticideControlLabels: Record<string, string> = {
  aphids: 'Тлі',
  thrips: 'Трипси',
  whiteflies: 'Білокрилка',
  mites: 'Кліщі',
  lepidoptera: 'Лускокрилі',
  coleoptera: 'Твердокрилі',
};

const ResultsDisplay: React.FC<ResultsDisplayProps> = ({ 
  problemType, 
  cropType, 
  plotType, 
  integratedSystemPlan,
  onSavePlan,
  savedPlansCount,
  onShowConsolidated,
  onOpenReplacementModal,
}) => {
  const [fungicideFilters, setFungicideFilters] = useState<Record<string, boolean>>({});
  const [insecticideFilters, setInsecticideFilters] = useState<Record<string, boolean>>({});
  const [area, setArea] = useState('');

  const data = cropData[cropType];

  const fungicides = useMemo(() => data.fungicides.filter(f => plotType === 'home' ? f.rateHome : f.rateField), [data.fungicides, plotType]);
  const insecticides = useMemo(() => data.insecticides.filter(i => plotType === 'home' ? i.rateHome : i.rateField), [data.insecticides, plotType]);

  const fungicideOptions: FilterOption[] = useMemo(() => {
    if (problemType !== ProblemType.Diseases) return [];
    const availableOptions = new Set<string>();
    fungicides.forEach(f => {
      Object.entries(f.controls).forEach(([key, value]) => {
        if (value && fungicideControlLabels[key]) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: fungicideControlLabels[key] }));
  }, [fungicides, problemType]);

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
        if (value && insecticideControlLabels[key]) {
          availableOptions.add(key);
        }
      });
    });
    return Array.from(availableOptions).map(key => ({ key, label: insecticideControlLabels[key] }));
  }, [insecticides, problemType]);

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
      switch(problemType) {
          case ProblemType.Weeds: return `Рекомендовані Гербіциди: ${cropType}`;
          case ProblemType.Diseases: return `Рекомендовані Фунгіциди: ${cropType}`;
          case ProblemType.Pests: return `Рекомендовані Інсектициди: ${cropType}`;
          case ProblemType.Integrated: return `Інтегрована Система Захисту: ${cropType}`;
          default: return "Результати";
      }
  };

  const areaUnit: 'соток' | 'га' = plotType === 'home' ? 'соток' : 'га';
  const numericArea = parseFloat(area.replace(',', '.'));

  const generateTxtContent = (): string => {
    if (!integratedSystemPlan || !numericArea || numericArea <= 0) return '';
    let content = `СИСТЕМА ЗАХИСТУ\n`;
    content += `Культура: ${cropType}\n`;
    content += `Тип ділянки: ${plotType === 'home' ? 'Присадибна' : 'Поле'}\n`;
    content += `Площа: ${numericArea} ${areaUnit}\n\n`;
    content += `--------------------------------------------------\n\n`;
    
    integratedSystemPlan.forEach(treatment => {
      content += `Обробка №${treatment.treatmentNumber}\n`;
      content += `  Препарати:\n`;
      treatment.products.forEach(p => {
        const rate = plotType === 'home' ? p.rateHome : p.rateField;
        const amount = calculateAmountForArea(rate || '', numericArea, plotType);
        content += `    - ${p.productName} (${p.activeIngredient})\n`;
        content += `      Норма: ${rate}\n`;
        content += `      Кількість на площу: ${amount}\n`;
      });
      content += `\n`;
    });

    return content;
  };

  const handleSave = () => {
    if (!integratedSystemPlan || !numericArea || numericArea <= 0) return;

    const planData: Omit<SavedPlan, 'id'> = {
        cropType,
        plotType,
        area: numericArea,
        areaUnit,
        plan: integratedSystemPlan,
    };
    onSavePlan(planData);

    const content = generateTxtContent();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `plan_${cropType}_${numericArea}${areaUnit}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };


  const renderContent = () => {
    switch (problemType) {
      case ProblemType.Weeds:
        return data.herbicides.length > 0 ? (
          <div className="space-y-4">
            {data.herbicides.map((h, index) => <HerbicideCard key={index} herbicide={h} />)}
          </div>
        ) : (
          <p className="text-center text-gray-500 py-4">Дані по гербіцидах для цієї культури відсутні.</p>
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
               <p className="text-center text-gray-500 py-4">Не знайдено препаратів за обраними фільтрами.</p>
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
               <p className="text-center text-gray-500 py-4">Не знайдено препаратів за обраними фільтрами.</p>
             )}
          </>
        );
      case ProblemType.Integrated:
        return integratedSystemPlan ? (
          <>
            <div className="my-6 p-4 bg-gray-50 rounded-lg border flex flex-col sm:flex-row items-center gap-4 flex-wrap justify-between">
              <div className="flex items-center gap-2">
                <label htmlFor="area-input" className="font-semibold text-gray-700 whitespace-nowrap">
                  Площа ({areaUnit}):
                </label>
                <input
                  id="area-input"
                  type="number"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-green-500 focus:border-green-500 sm:text-sm w-32"
                  placeholder={`e.g., ${plotType === 'home' ? '5' : '10'}`}
                  min="0"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleSave}
                  disabled={!numericArea || numericArea <= 0}
                  className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed"
                >
                  Зберегти (.txt)
                </button>
                {savedPlansCount > 0 && (
                  <button 
                    onClick={onShowConsolidated} 
                    className="px-4 py-2 bg-blue-500 text-white font-semibold rounded-lg hover:bg-blue-600 transition-colors"
                  >
                    Збережені ({savedPlansCount})
                  </button>
                )}
              </div>
            </div>
            <p className="text-left text-gray-600 mb-4 text-sm">
              <strong>Примітка:</strong> інтервал між обробками в середньому 7–10 днів.
            </p>
            <IntegratedSystemTable 
              plan={integratedSystemPlan} 
              plotType={plotType} 
              area={numericArea > 0 ? numericArea : undefined}
              onOpenReplacementModal={onOpenReplacementModal}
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
