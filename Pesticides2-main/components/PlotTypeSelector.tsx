import React from 'react';
import { PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import CollapsibleInfo from './CollapsibleInfo';

const GardenIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-11 h-11 sm:w-14 sm:h-14 mb-3 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
);

const FieldIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-11 h-11 sm:w-14 sm:h-14 mb-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 18.5h18" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.5v-6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 01-3-3V9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 003-3V9" />
    </svg>
);

interface PlotTypeSelectorProps {
  onSelectPlotType: (plotType: PlotType) => void;
}

const PlotTypeSelector: React.FC<PlotTypeSelectorProps> = ({
  onSelectPlotType,
}) => {
  const { t } = useTranslation();

  return (
    <div className="agro-landscape-compact-section flex flex-col items-center justify-center py-4 animate-fade-in w-full">
        <h2 className="agro-landscape-compact-title text-xl md:text-2xl font-bold text-gray-800 mb-8 text-center">{t('plotSelectorTitle')}</h2>
        <div
            data-tour="builder-plot-cards"
            className="agro-landscape-grid-2 grid grid-cols-2 gap-4 sm:gap-6 w-full max-w-lg mx-auto"
        >
            <div
                onClick={() => onSelectPlotType('home')}
                className="agro-landscape-compact-card relative z-10 hover:z-30 focus-within:z-30 p-4 sm:p-6 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out hover:-translate-y-1 hover:border-green-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group aspect-square w-full cursor-pointer"
            >
                <div className="transition-transform duration-300 group-hover:scale-110"><GardenIcon /></div>
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    <button
                        type="button"
                        onClick={() => onSelectPlotType('home')}
                        className="text-base sm:text-xl font-bold text-gray-800 leading-snug focus:outline-none"
                    >
                        {t('plotHomeTitle')}
                    </button>
                    <CollapsibleInfo variant="inline" align="center" contentClassName="text-xs">
                        <p>{t('plotHomeDesc')}</p>
                    </CollapsibleInfo>
                </div>
            </div>
            <div
                onClick={() => onSelectPlotType('field')}
                className="agro-landscape-compact-card relative z-10 hover:z-30 focus-within:z-30 p-4 sm:p-6 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group aspect-square w-full cursor-pointer"
            >
                <div className="transition-transform duration-300 group-hover:scale-110"><FieldIcon /></div>
                <div className="inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    <button
                        type="button"
                        onClick={() => onSelectPlotType('field')}
                        className="text-base sm:text-xl font-bold text-gray-800 leading-snug focus:outline-none"
                    >
                        {t('plotFieldTitle')}
                    </button>
                    <CollapsibleInfo variant="inline" align="center" contentClassName="text-xs">
                        <p>{t('plotFieldDesc')}</p>
                    </CollapsibleInfo>
                </div>
            </div>
        </div>
    </div>
  );
};

export default PlotTypeSelector;