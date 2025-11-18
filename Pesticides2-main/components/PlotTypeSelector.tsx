import React from 'react';
import { PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

const GardenIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mb-3 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
);

const FieldIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mb-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 18.5h18" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.5v-6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 01-3-3V9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 003-3V9" />
    </svg>
);

interface PlotTypeSelectorProps {
  onSelectPlotType: (plotType: PlotType) => void;
}


const PlotTypeSelector: React.FC<PlotTypeSelectorProps> = ({ onSelectPlotType }) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center p-4 animate-fade-in">
        <h2 className="text-xl md:text-2xl font-bold text-gray-800 mb-8 text-center">{t('plotSelectorTitle')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
            <button
                onClick={() => onSelectPlotType('home')}
                className="p-8 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out transform hover:-translate-y-1 hover:border-green-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group h-48"
            >
                <div className="transition-transform duration-300 group-hover:scale-110"><GardenIcon /></div>
                <span className="text-xl font-bold text-gray-800 mb-2">{t('plotHomeTitle')}</span>
                <p className="text-gray-500 text-sm">{t('plotHomeDesc')}</p>
            </button>
            <button
                onClick={() => onSelectPlotType('field')}
                className="p-8 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out transform hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group h-48"
            >
                 <div className="transition-transform duration-300 group-hover:scale-110"><FieldIcon /></div>
                <span className="text-xl font-bold text-gray-800 mb-2">{t('plotFieldTitle')}</span>
                <p className="text-gray-500 text-sm">{t('plotFieldDesc')}</p>
            </button>
        </div>
    </div>
  );
};

export default PlotTypeSelector;