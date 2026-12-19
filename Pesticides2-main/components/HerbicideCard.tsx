import React, { useState } from 'react';
import { Herbicide, TankMixCompatibilityDatabase } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';
import { getManufacturer } from '../data/manufacturers';
import { getFormulationLabel, getProductFormulation } from '../services/compatibilityService';
import {
  getEffectiveSoilApplicationProfile,
  getSoilCapabilityLabel,
  getSoilCapabilityShortLabel,
  getSoilMethodLabel,
  supportsSoilApplication,
} from '../data/soilApplicationDetails';

interface HerbicideCardProps {
  herbicide: Herbicide;
  compatibilityDb?: TankMixCompatibilityDatabase;
}

const ChevronDownIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
);

const HerbicideCard: React.FC<HerbicideCardProps> = ({ herbicide, compatibilityDb }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { language, t } = useTranslation();
  
  const isUkrainian = language === 'uk';
  const displayName = isUkrainian
    ? herbicide.productName
    : (herbicide.activeIngredientEN || herbicide.activeIngredient);
  const subHeading = isUkrainian ? herbicide.activeIngredient : '';
  const manufacturer = getManufacturer(herbicide.productName);
  const formulation = getProductFormulation(herbicide.productName, compatibilityDb, herbicide.formulation);
  const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
    
  const hasSpectrum = herbicide.spectrum.sensitive.length > 0 || herbicide.spectrum.moderatelySensitive.length > 0 || herbicide.spectrum.resistant.length > 0;

  const localizedAppInfo = localizeRate(herbicide.applicationInfo, language);
  const soilProfile = getEffectiveSoilApplicationProfile({
    productName: herbicide.productName,
    productType: 'herbicide',
    applicationTime: herbicide.applicationTime,
    soilApplication: herbicide.soilApplication,
  });
  const soilSupported = supportsSoilApplication(soilProfile);

  return (
    <div className="bg-white rounded-lg shadow-md border border-gray-200 overflow-hidden transition-shadow hover:shadow-lg">
      <div className="p-4">
        <div className="flex flex-col sm:flex-row justify-between sm:items-center">
            <div>
                <h4 className="text-lg font-bold text-green-800 leading-tight">{displayName}</h4>
                <div className="text-[10px] text-blue-600 font-bold uppercase tracking-wider mt-0.5">{manufacturer}</div>
                {subHeading && (
                  <p className="text-sm text-gray-600 mt-1">{subHeading}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                    <span className={`px-2.5 py-0.5 rounded-full text-white font-medium text-xs ${herbicide.applicationTime === 'до' ? 'bg-blue-500' : herbicide.applicationTime === 'до/після' ? 'bg-indigo-500' : 'bg-orange-500'}`}>
                        {herbicide.applicationTime === 'до'
                          ? t('preEmergence')
                          : herbicide.applicationTime === 'до/після'
                            ? (isUkrainian ? 'До / після сходів' : 'Pre / Post-emergence')
                            : t('postEmergence')}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                        soilProfile.capability === 'soil_only'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : soilProfile.capability === 'dual'
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                      title={getSoilCapabilityLabel(soilProfile.capability, language)}
                    >
                      {getSoilCapabilityShortLabel(soilProfile.capability, language)}
                    </span>
                    {formulation && (
                      <span
                        className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-800 border border-slate-200"
                        title={formulationFull}
                      >
                        {t('formulationLabel')}: <span className="font-bold">{formulation}</span>
                      </span>
                    )}
                    <span className="text-gray-500">{t('uaRegistration')} <span className={`font-semibold ${herbicide.registrationUA === '+' ? 'text-green-600' : 'text-red-500'}`}>{herbicide.registrationUA}</span></span>
                </div>
            </div>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="mt-3 sm:mt-0 inline-flex items-center justify-center px-3 py-1.5 rounded-md border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-green-500"
                aria-expanded={isOpen}
            >
                <span className="mr-1.5 text-gray-700 text-xs font-semibold">
                  {isOpen ? t('collapseAction') : t('expandAction')}
                </span>
                <div className={`transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
                    <ChevronDownIcon />
                </div>
            </button>
        </div>
      </div>
      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50 animate-fade-in-down">
          <p className="text-gray-700 mb-4 text-sm leading-relaxed">{herbicide.description}</p>
          
          {hasSpectrum && (
              <div className="mb-4">
                  <h5 className="font-bold text-gray-800 mb-2 text-sm uppercase tracking-wide">{t('herbicideEffect')}</h5>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                      {herbicide.spectrum.sensitive.length > 0 && <div className="bg-green-50 p-3 rounded-md border border-green-100"><h6 className="font-bold text-green-800 mb-1">{t('sensitive')}</h6><ul className="list-disc list-inside text-gray-700 text-xs"> {herbicide.spectrum.sensitive.map(s => <li key={s}>{s}</li>)} </ul></div>}
                      {herbicide.spectrum.moderatelySensitive.length > 0 && <div className="bg-yellow-50 p-3 rounded-md border border-yellow-100"><h6 className="font-bold text-yellow-800 mb-1">{t('moderatelySensitive')}</h6><ul className="list-disc list-inside text-gray-700 text-xs"> {herbicide.spectrum.moderatelySensitive.map(s => <li key={s}>{s}</li>)} </ul></div>}
                      {herbicide.spectrum.resistant.length > 0 && <div className="bg-red-50 p-3 rounded-md border border-red-100"><h6 className="font-bold text-red-800 mb-1">{t('resistant')}</h6><ul className="list-disc list-inside text-gray-700 text-xs"> {herbicide.spectrum.resistant.map(s => <li key={s}>{s}</li>)} </ul></div>}
                  </div>
              </div>
          )}

          {(soilSupported || soilProfile.soilNote) && (
            <div className="bg-amber-50/70 p-3 rounded-md border border-amber-200 mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <h5 className="font-bold text-amber-900 text-xs uppercase tracking-wider">
                  {isUkrainian ? 'Ґрунтове внесення' : 'Soil Application'}
                </h5>
                <span className="text-xs font-semibold text-amber-800">
                  {getSoilCapabilityLabel(soilProfile.capability, language)}
                </span>
              </div>
              {soilSupported && soilProfile.methods && soilProfile.methods.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-1.5">
                  {soilProfile.methods.map((methodKey) => (
                    <span
                      key={methodKey}
                      className="inline-flex items-center px-2 py-0.5 rounded border border-amber-300 bg-white text-amber-900 text-xs font-medium"
                    >
                      {getSoilMethodLabel(methodKey, language)}
                    </span>
                  ))}
                </div>
              )}
              {soilSupported && soilProfile.soilRate && (
                <p className="text-xs text-gray-800 tabular-nums">
                  <span className="font-semibold text-gray-700">
                    {isUkrainian ? 'Норма у ґрунт:' : 'Soil rate:'}
                  </span>{' '}
                  {soilProfile.soilRate}
                </p>
              )}
              {soilProfile.soilNote && (
                <p className="text-xs text-gray-700 mt-1 leading-relaxed">{soilProfile.soilNote}</p>
              )}
            </div>
          )}

          {isUkrainian && (
            <div className="bg-white p-3 rounded-md border border-gray-200">
              <h5 className="font-bold text-gray-800 mb-1 text-sm">{t('herbicideAppInfo')}</h5>
              <p className="text-gray-700 text-sm leading-relaxed">{localizedAppInfo}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HerbicideCard;