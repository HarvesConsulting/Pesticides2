import React from 'react';
import { Insecticide, PlotType, SystemicType } from '../types';
import { TranslationKey, useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';
import { LeafIcon } from './icons';

interface InsecticideCardProps {
  insecticide: Insecticide;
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

// FIX: Map SystemicType to valid TranslationKey to avoid type errors.
const systemicTypeToTranslationKey: Record<SystemicType, TranslationKey> = {
  'системний': 'systemic',
  'контактний': 'contact',
  'системно-контактний': 'системно-контактний',
  'шлунковий': 'шлунковий',
  'гормональний': 'гормональний',
  'грунтовий': 'грунтовий',
};

const InsecticideCard: React.FC<InsecticideCardProps> = ({ insecticide, plotType }) => {
  const { language, t } = useTranslation();
  const isUkrainian = language === 'uk';

  const displayName = isUkrainian
    ? insecticide.productName
    : (insecticide.activeIngredientEN || insecticide.activeIngredient);
  const subHeading = isUkrainian ? insecticide.activeIngredient : '';

  const controls = [
    { label: t('aphids'), controlled: insecticide.controls.aphids },
    { label: t('thrips'), controlled: insecticide.controls.thrips },
    { label: t('whiteflies'), controlled: insecticide.controls.whiteflies },
    { label: t('mites'), controlled: insecticide.controls.mites },
    { label: t('lepidoptera'), controlled: insecticide.controls.lepidoptera },
    { label: t('coleoptera'), controlled: insecticide.controls.coleoptera },
  ];

  const rate = plotType === 'home' ? insecticide.rateHome : insecticide.rateField;
  const localizedRate = localizeRate(rate, language);
  
  const systemicTypeInfo: { [key in SystemicType]: { label: string; className: string } } = {
    'системний': { label: t('systemic'), className: 'bg-purple-100 text-purple-800' },
    'контактний': { label: t('contact'), className: 'bg-blue-100 text-blue-800' },
    'системно-контактний': { label: t('системно-контактний'), className: 'bg-indigo-100 text-indigo-800' },
    'шлунковий': { label: t('шлунковий'), className: 'bg-orange-100 text-orange-800' },
    'гормональний': { label: t('гормональний'), className: 'bg-pink-100 text-pink-800' },
    'грунтовий': { label: t('грунтовий'), className: 'bg-amber-100 text-amber-800' },
  };

  const stKey = insecticide.systemicType || 'контактний';
  const typeInfo = systemicTypeInfo[stKey];

  return (
    <div className="bg-white p-3 rounded-lg shadow-sm border border-gray-200 transition-shadow hover:shadow-md relative overflow-hidden">
       {insecticide.preCare && (
        <div className="absolute top-0 right-0 bg-green-100 text-green-800 text-[10px] font-bold px-2 py-0.5 rounded-bl-lg border-l border-b border-green-200 flex items-center shadow-sm z-10">
          <LeafIcon className="h-3 w-3 mr-1" />
          {t('preCareBadge')}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:gap-4">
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
              <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded-full ${typeInfo.className}`}>
                {typeInfo.label}
              </span>
               {insecticide.applicationType === 'soil' && (
                <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-orange-100 text-orange-800">
                  {t('soil')}
                </span>
              )}
            </div>
          </div>
        </div>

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

export default InsecticideCard;