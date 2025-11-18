import React from 'react';
import { Fungicide, PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';

interface FungicideCardProps {
  fungicide: Fungicide;
  plotType: PlotType;
}

const CheckIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-green-500" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
);

const XIcon = () => (
     <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-red-400" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
);


const FungicideCard: React.FC<FungicideCardProps> = ({ fungicide, plotType }) => {
  const { language, t } = useTranslation();
  const isUkrainian = language === 'uk';

  const displayName = isUkrainian
    ? fungicide.productName
    : (fungicide.activeIngredientEN || fungicide.activeIngredient);
  const subHeading = isUkrainian ? fungicide.activeIngredient : '';


  const controls = [
    { label: t('bacteriosis'), controlled: fungicide.controls.bacteriosis },
    { label: t('phytophthora'), controlled: fungicide.controls.phytophthora },
    { label: t('rots'), controlled: fungicide.controls.rots },
    { label: t('rootRots'), controlled: fungicide.controls.rootRots },
  ];

  const rate = plotType === 'home' ? fungicide.rateHome : fungicide.rateField;
  const localizedRate = localizeRate(rate, language);
  
  const categoryInfo: { [key in 1 | 2 | 3]: { label: string; className: string } } = {
    1: { label: t('contact'), className: 'bg-sky-100 text-sky-800' },
    2: { label: t('systemic'), className: 'bg-amber-100 text-amber-800' },
    3: { label: t('biological'), className: 'bg-emerald-100 text-emerald-800' },
  };

  return (
    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 transition-shadow hover:shadow-md">
      <div className="flex flex-col sm:flex-row sm:gap-4">
        {/* --- Left Column --- */}
        <div className="flex-1 mb-2 sm:mb-0">
          <h4 className="text-base font-bold text-gray-800">{displayName}</h4>
          {subHeading && (
            <p className="text-xs text-gray-500 italic mb-2">{subHeading}</p>
          )}
          
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs mt-1">
            {isUkrainian && rate && (
              <div className="flex items-center gap-1">
                <span className="font-semibold text-gray-600">{t('rate')}:</span>
                <span className="text-gray-800 font-bold">{localizedRate}</span>
              </div>
            )}
            <div className="flex items-center gap-1">
              <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${categoryInfo[fungicide.category].className}`}>
                {categoryInfo[fungicide.category].label}
              </span>
              {fungicide.applicationType === 'soil' && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-orange-100 text-orange-800">
                  {t('soil')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* --- Right Column --- */}
        <div className="sm:w-1/3 sm:border-l sm:pl-4">
          <p className="text-xs font-semibold text-gray-600 mb-1">{t('controls')}:</p>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-2 gap-y-0.5 text-xs">
            {controls.map(control => (
              <div key={control.label} className="flex items-center">
                {control.controlled ? <CheckIcon /> : <XIcon />}
                <span className="ml-1 text-gray-700">{control.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default FungicideCard;