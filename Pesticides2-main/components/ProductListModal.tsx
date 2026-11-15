import React, { useState, useMemo } from 'react';
import { Herbicide, Fungicide, Insecticide, ProductListModalData, TankMixCompatibilityDatabase } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { FilterOption } from './FilterControls';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { getFormulationLabel, getProductFormulation } from '../services/compatibilityService';

interface ProductListModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  data: ProductListModalData[];
  compatibilityDb?: TankMixCompatibilityDatabase;
}

const ProductListModal: React.FC<ProductListModalProps> = ({ isOpen, onClose, title, data, compatibilityDb }) => {
  const { t, language } = useTranslation();
  const [activeFilters, setActiveFilters] = useState<Record<string, boolean>>({});

  const filterOptions: FilterOption[] = [
    { key: 'phytophthora', label: t('phytophthora') },
    { key: 'rots', label: t('rots') },
    { key: 'bacteriosis', label: t('bacteriosis') },
    { key: 'rootRots', label: t('rootRots') },
    { key: 'suckingPests', label: t('suckingPests') },
    { key: 'whiteflies', label: t('whiteflies') },
    { key: 'mites', label: t('mites') },
    { key: 'lepidoptera', label: t('lepidoptera') },
    { key: 'coleoptera', label: t('coleoptera') },
  ];

  const fungicideFilterOptions = filterOptions.filter(o => ['phytophthora', 'rots', 'bacteriosis', 'rootRots'].includes(o.key));
  const insecticideFilterOptions = filterOptions.filter(o => ['suckingPests', 'whiteflies', 'mites', 'lepidoptera', 'coleoptera'].includes(o.key));


  const handleFilterChange = (key: string) => {
    setActiveFilters(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredData = useMemo(() => {
    const activeFilterKeys = Object.keys(activeFilters).filter(key => activeFilters[key]);
    if (activeFilterKeys.length === 0) {
      return data;
    }
  
    return data.map(cropData => {
        const filteredFungicides = cropData.fungicides.filter(p => 
            activeFilterKeys.some(key => {
                switch (key) {
                    case 'phytophthora': return p.controls.phytophthora;
                    case 'rots': return p.controls.rots;
                    case 'bacteriosis': return p.controls.bacteriosis;
                    case 'rootRots': return p.controls.rootRots;
                    default: return false;
                }
            })
        );
  
        const filteredInsecticides = cropData.insecticides.filter(p => 
            activeFilterKeys.some(key => {
                switch (key) {
                    case 'suckingPests': return p.controls.aphids || p.controls.thrips;
                    case 'whiteflies': return p.controls.whiteflies;
                    case 'mites': return p.controls.mites;
                    case 'lepidoptera': return p.controls.lepidoptera;
                    case 'coleoptera': return p.controls.coleoptera;
                    default: return false;
                }
            })
        );
        
        const hasActiveFungicideFilters = activeFilterKeys.some(k => fungicideFilterOptions.map(f=>f.key).includes(k));
        const hasActiveInsecticideFilters = activeFilterKeys.some(k => insecticideFilterOptions.map(f=>f.key).includes(k));
  
        return {
            ...cropData,
            herbicides: [],
            fungicides: hasActiveInsecticideFilters && !hasActiveFungicideFilters ? [] : filteredFungicides,
            insecticides: hasActiveFungicideFilters && !hasActiveInsecticideFilters ? [] : filteredInsecticides,
        };
    }).filter(cropData => cropData.fungicides.length > 0 || cropData.insecticides.length > 0);
  }, [data, activeFilters]);

  if (!isOpen) return null;

  const convertRateToPerLiter = (rate: string | null | undefined): string => {
    if (!rate) return '-';
    
    const match10L = rate.match(/([\d,.]+)\s*(г|мл)\s*\/\s*10л/i);
    if (match10L) {
      const valueStr = match10L[1].replace(',', '.');
      const value = parseFloat(valueStr);
      const unit = match10L[2];
      
      if (!isNaN(value)) {
        const perLiterValue = value / 10;
        return `${perLiterValue.toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 3 })} ${unit}/1л`;
      }
    }
    
    return rate;
  };

  const generateTxtContent = (): string => {
    let content = `${title.toUpperCase()}\n\n`;
    content += "========================================\n\n";

    filteredData.forEach(cropData => {
        if (cropData.fungicides.length === 0 && cropData.insecticides.length === 0 && cropData.herbicides.length === 0) return;

        content += `--- ${t(cropData.cropName as any)} ---\n\n`;

        if (cropData.herbicides.length > 0) {
            content += `${t('herbicides')}:\n`;
            cropData.herbicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Herbicide) => {
                const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                content += `  - ${p.productName}${form ? ` [${form}]` : ''} (${getManufacturer(p.productName)}) (${p.activeIngredient})\n`;
                content += `    Норма: ${p.applicationInfo}\n`;
            });
            content += `\n`;
        }

        if (cropData.fungicides.length > 0) {
            content += `${t('fungicides')}:\n`;
            cropData.fungicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Fungicide) => {
                const res = getProductResistanceSummary({ ...p, type: 'fungicide' });
                const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                content += `  - ${p.productName}${form ? ` [${form}]` : ''} (${getManufacturer(p.productName)})${res.displayBadge ? ` [${res.displayBadge}]` : ''} (${p.activeIngredient})\n`;
                content += `    Норма (дім): ${convertRateToPerLiter(p.rateHome)}\n`;
                content += `    Норма (поле): ${p.rateField || '-'}\n`;
            });
            content += `\n`;
        }

        if (cropData.insecticides.length > 0) {
            content += `${t('insecticides')}:\n`;
            cropData.insecticides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).forEach((p: Insecticide) => {
                const res = getProductResistanceSummary({ ...p, type: 'insecticide' });
                const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                content += `  - ${p.productName}${form ? ` [${form}]` : ''} (${getManufacturer(p.productName)})${res.displayBadge ? ` [${res.displayBadge}]` : ''} (${p.activeIngredient})\n`;
                content += `    Норма (дім): ${convertRateToPerLiter(p.rateHome)}\n`;
                content += `    Норма (поле): ${p.rateField || '-'}\n`;
            });
            content += `\n`;
        }
    });

    return content;
  };
  
  const handleSave = () => {
    const content = generateTxtContent();
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const fileName = title.replace(/ /g, '_').toLowerCase();
    link.download = `${fileName}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 z-50 flex justify-center items-center p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-lg shadow-xl w-full max-w-4xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
        style={{ height: '90vh' }}
      >
        <div className="flex justify-between items-center p-4 border-b">
          <h2 className="text-xl font-bold text-gray-800">{title}</h2>
          <div className="flex items-center gap-4">
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-lg hover:bg-blue-700 transition-colors"
            >
              {t('saveList')}
            </button>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100" aria-label={t('close')}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        
        <div className="p-4 border-b">
            <h4 className="font-semibold text-gray-700 mb-3">{t('filterByAction')}</h4>
            <div className="space-y-3">
                {fungicideFilterOptions.length > 0 && (
                    <div>
                        <p className="text-sm font-medium text-blue-800 mb-2">{t('fungicides')}</p>
                        <div className="flex flex-wrap gap-2">
                            {fungicideFilterOptions.map((option) => (
                                <button
                                    key={option.key}
                                    onClick={() => handleFilterChange(option.key)}
                                    className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${activeFilters[option.key] ? 'bg-blue-600 text-white shadow' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {insecticideFilterOptions.length > 0 && (
                    <div>
                        <p className="text-sm font-medium text-red-800 mb-2">{t('insecticides')}</p>
                        <div className="flex flex-wrap gap-2">
                            {insecticideFilterOptions.map((option) => (
                                <button
                                    key={option.key}
                                    onClick={() => handleFilterChange(option.key)}
                                    className={`px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${activeFilters[option.key] ? 'bg-red-600 text-white shadow' : 'bg-gray-200 text-gray-700 hover:bg-gray-300'}`}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>


        <div className="flex-grow p-4 overflow-y-auto bg-gray-50 space-y-6">
            {filteredData.length > 0 ? (
                filteredData.map(cropData => (
                    <div key={cropData.cropName}>
                        <h3 className="text-xl font-bold text-green-700 mb-3 border-b-2 pb-2">{t(cropData.cropName as any)}</h3>
                        
                        {cropData.herbicides.length > 0 && (
                            <div className="mb-4">
                                <h4 className="font-semibold text-lg text-yellow-800 mb-2">{t('herbicides')}</h4>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    {cropData.herbicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Herbicide, idx: number) => {
                                        const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                                        return (
                                            <li key={`${p.productName}-${idx}`}>
                                                <strong>{p.productName}</strong> <span className="text-[10px] text-blue-600 font-bold uppercase ml-1">({getManufacturer(p.productName)})</span>{form && <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200" title={getFormulationLabel(form, language)}>{form}</span>} ({p.activeIngredient}) - <i>{p.applicationInfo}</i>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        )}
                        {cropData.fungicides.length > 0 && (
                            <div className="mb-4">
                                <h4 className="font-semibold text-lg text-blue-800 mb-2">{t('fungicides')}</h4>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    {cropData.fungicides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Fungicide, idx: number) => {
                                        const res = getProductResistanceSummary({ ...p, type: 'fungicide' });
                                        const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                                        return (
                                            <li key={`${p.productName}-${idx}`}>
                                                <strong>{p.productName}</strong> <span className="text-[10px] text-blue-600 font-bold uppercase ml-1">({getManufacturer(p.productName)})</span>{form && <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200" title={getFormulationLabel(form, language)}>{form}</span>}{res.displayBadge && res.system && <ResistanceClassBadge system={res.system} codes={res.codes} label={res.displayBadge} className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-indigo-100 text-indigo-800 border border-indigo-200 hover:bg-indigo-200" />} ({p.activeIngredient}) - <i>Дім: {convertRateToPerLiter(p.rateHome)}, Поле: {p.rateField || '-'}</i>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        )}
                        {cropData.insecticides.length > 0 && (
                            <div>
                                <h4 className="font-semibold text-lg text-red-800 mb-2">{t('insecticides')}</h4>
                                <ul className="list-disc list-inside space-y-1 text-sm">
                                    {cropData.insecticides.slice().sort((a, b) => a.productName.localeCompare(b.productName)).map((p: Insecticide, idx: number) => {
                                        const res = getProductResistanceSummary({ ...p, type: 'insecticide' });
                                        const form = getProductFormulation(p.productName, compatibilityDb, p.formulation);
                                        return (
                                            <li key={`${p.productName}-${idx}`}>
                                                <strong>{p.productName}</strong> <span className="text-[10px] text-blue-600 font-bold uppercase ml-1">({getManufacturer(p.productName)})</span>{form && <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200" title={getFormulationLabel(form, language)}>{form}</span>}{res.displayBadge && res.system && <ResistanceClassBadge system={res.system} codes={res.codes} label={res.displayBadge} className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-100 text-rose-800 border border-rose-200 hover:bg-rose-200" />} ({p.activeIngredient}) - <i>Дім: {convertRateToPerLiter(p.rateHome)}, Поле: {p.rateField || '-'}</i>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        )}
                         {cropData.fungicides.length === 0 && cropData.insecticides.length === 0 && cropData.herbicides.length === 0 && (
                            <p className="text-center text-gray-500">{t('noFilteredProducts')}</p>
                         )}
                    </div>
                ))
            ) : (
                <p className="text-center text-gray-500 py-8">{t('noFilteredProducts')}</p>
            )}
        </div>

      </div>
    </div>
  );
};

export default ProductListModal;