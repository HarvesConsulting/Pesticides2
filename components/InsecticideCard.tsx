import React from 'react';
import { Insecticide, PlotType, SystemicType } from '../types';
import { TranslationKey, useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';

interface InsecticideCardProps {
  insecticide: Insecticide;
  plotType: PlotType;
}

const CheckIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-green-500" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
);

const XIcon = () => (
     <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-red-400" viewBox="0 0 20 20" fill="currentColor">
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
  const subHeading = isUkrainian
    ? insecticide.activeIngredient
    : insecticide.productName;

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
  
  const systemicTypeInfo: { [key in SystemicType]: { className: string } } = {
    'системний': { className: 'bg-amber-100 text-amber-800' },
    'контактний': { className: 'bg-sky-100 text-sky-800' },
    'системно-контактний': { className: 'bg-indigo-100 text-indigo-800' },
    'шлунковий': { className: 'bg-rose-100 text-rose-800' },
    'гормональний': { className: 'bg-fuchsia-100 text-fuchsia-800' },
    'грунтовий': { className: 'bg-orange-100 text-orange-800' },
  };


  return (
    <div className="bg-white p-4 rounded-lg shadow-md border border-gray-200 transition-shadow hover:shadow-lg">
      <div className="flex flex-col sm:flex-row sm:gap-6">
        {/* --- Left Column --- */}
        <div className="flex-1 mb-4 sm:mb-0">
          <h4 className="text-lg font-bold text-gray-800">{displayName}</h4>
          {subHeading && (
            <p className="text-sm text-gray-500 italic mb-3">{subHeading}</p>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm mt-3">
            {rate && (
                <div className="flex items-center gap-2">
                    <span className="font-semibold text-gray-600">{t('rate')}:</span>
                    <span className="text-gray-800 font-bold">{localizedRate}</span>
                </div>
            )}
             {insecticide.systemicType && systemicTypeInfo[insecticide.systemicType] && (
                <span className={`px-2 py-1 text-xs font-semibold rounded-full ${systemicTypeInfo[insecticide.systemicType].className}`}>
                    {t(systemicTypeToTranslationKey[insecticide.systemicType])}
                </span>
            )}
            {insecticide.applicationType === 'soil' && (
                <span className="px-2 py-1 text-xs font-semibold rounded-full bg-orange-100 text-orange-800">
                    {t('soil')}
                </span>
            )}
          </div>
        </div>

        {/* --- Right Column --- */}
        <div className="sm:w-1/3 sm:border-l sm:pl-6">
          <p className="text-sm font-semibold text-gray-600 mb-2">{t('controls')}:</p>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1 text-sm">
            {controls.map(control => (
              <div key={control.label} className="flex items-center">
                {control.controlled ? <CheckIcon /> : <XIcon />}
                <span className="ml-2 text-gray-700">{control.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default InsecticideCard;