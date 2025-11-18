import React, { useState } from 'react';
import { Herbicide } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';

interface HerbicideCardProps {
  herbicide: Herbicide;
}

const ChevronDownIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
);

const HerbicideCard: React.FC<HerbicideCardProps> = ({ herbicide }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { language, t } = useTranslation();
  
  const isUkrainian = language === 'uk';
  const displayName = isUkrainian
    ? herbicide.productName
    : (herbicide.activeIngredientEN || herbicide.activeIngredient);
  const subHeading = isUkrainian ? herbicide.activeIngredient : '';
    
  const hasSpectrum = herbicide.spectrum.sensitive.length > 0 || herbicide.spectrum.moderatelySensitive.length > 0 || herbicide.spectrum.resistant.length > 0;

  const localizedAppInfo = localizeRate(herbicide.applicationInfo, language);

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-3 sm:p-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center">
            <div>
                <h4 className="text-lg font-bold text-green-800">{displayName}</h4>
                {subHeading && (
                  <p className="text-sm text-gray-600">{subHeading}</p>
                )}
                <div className="mt-1 flex items-center space-x-3 text-xs">
                    <span className={`px-2 py-0.5 rounded-full text-white ${herbicide.applicationTime === 'до' ? 'bg-blue-500' : 'bg-orange-500'}`}>
                        {herbicide.applicationTime === 'до' ? t('preEmergence') : t('postEmergence')}
                    </span>
                    <span className="text-gray-500">{t('uaRegistration')} <span className={`font-semibold ${herbicide.registrationUA === '+' ? 'text-green-600' : 'text-red-500'}`}>{herbicide.registrationUA}</span></span>
                </div>
            </div>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="mt-2 sm:mt-0 flex items-center justify-center p-1.5 rounded-full hover:bg-gray-100 transition-colors"
                aria-expanded={isOpen}
            >
                <span className="mr-1 text-gray-600 text-xs">{t('details')}</span>
                <div className={`transform transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                    <ChevronDownIcon />
                </div>
            </button>
        </div>
      </div>
      {isOpen && (
        <div className="px-3 sm:px-4 pb-4 pt-2 border-t border-gray-200 bg-gray-50 animate-fade-in-down">
          <p className="text-gray-700 mb-3 text-sm">{herbicide.description}</p>
          
          {hasSpectrum && (
              <div className="mb-3">
                  <h5 className="font-semibold text-gray-800 mb-1 text-sm">{t('herbicideEffect')}</h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {herbicide.spectrum.sensitive.length > 0 && <div><h6 className="font-medium text-green-700">{t('sensitive')}</h6><ul className="list-disc list-inside text-gray-600"> {herbicide.spectrum.sensitive.map(s => <li key={s}>{s}</li>)} </ul></div>}
                      {herbicide.spectrum.moderatelySensitive.length > 0 && <div><h6 className="font-medium text-yellow-700">{t('moderatelySensitive')}</h6><ul className="list-disc list-inside text-gray-600"> {herbicide.spectrum.moderatelySensitive.map(s => <li key={s}>{s}</li>)} </ul></div>}
                      {herbicide.spectrum.resistant.length > 0 && <div><h6 className="font-medium text-red-700">{t('resistant')}</h6><ul className="list-disc list-inside text-gray-600"> {herbicide.spectrum.resistant.map(s => <li key={s}>{s}</li>)} </ul></div>}
                  </div>
              </div>
          )}

          {isUkrainian && (
            <div>
              <h5 className="font-semibold text-gray-800 mb-1 text-sm">{t('herbicideAppInfo')}</h5>
              <p className="text-gray-700 text-xs">{localizedAppInfo}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HerbicideCard;