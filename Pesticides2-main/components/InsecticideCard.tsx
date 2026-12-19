import React from 'react';
import { Insecticide, PlotType, SystemicType, TankMixCompatibilityDatabase } from '../types';
import { TranslationKey, useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';
import { LeafIcon } from './icons';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { getFormulationLabel, getProductFormulation } from '../services/compatibilityService';
import CollapsibleInfo from './CollapsibleInfo';
import {
  getEffectiveSoilApplicationProfile,
  getSoilCapabilityLabel,
  getSoilCapabilityShortLabel,
  getSoilMethodLabel,
  supportsSoilApplication,
} from '../data/soilApplicationDetails';

interface InsecticideCardProps {
  insecticide: Insecticide;
  plotType: PlotType;
  compatibilityDb?: TankMixCompatibilityDatabase;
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

const InsecticideCard: React.FC<InsecticideCardProps> = ({ insecticide, plotType, compatibilityDb }) => {
  const { language, t } = useTranslation();
  const isUkrainian = language === 'uk';

  const displayName = isUkrainian
    ? insecticide.productName
    : (insecticide.activeIngredientEN || insecticide.activeIngredient);
  const subHeading = isUkrainian ? insecticide.activeIngredient : '';
  const manufacturer = getManufacturer(insecticide.productName);
  const formulation = getProductFormulation(insecticide.productName, compatibilityDb, insecticide.formulation);
  const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
  const resistance = getProductResistanceSummary({ ...insecticide, type: 'insecticide' });
  const groupDescription = resistance.codes
    .map((c) => (isUkrainian ? c.groupNameUK : c.groupNameEN))
    .join(' + ');

  const soilProfile = getEffectiveSoilApplicationProfile({
    productName: insecticide.productName,
    productType: 'insecticide',
    applicationType: insecticide.applicationType,
    soilApplication: insecticide.soilApplication,
  });
  const soilSupported = supportsSoilApplication(soilProfile);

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
    <div className="bg-white p-4 rounded-lg shadow-md border border-gray-200 transition-shadow hover:shadow-lg relative overflow-hidden">
       {insecticide.preCare && (
        <div className="absolute top-0 right-0 bg-green-100 text-green-800 text-xs font-bold px-2 py-1 rounded-bl-md border-l border-b border-green-200 flex items-center z-10 shadow-sm">
          <LeafIcon className="h-3.5 w-3.5 mr-1" />
          {t('preCareBadge')}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:gap-6">
        <div className="flex-1 mb-4 sm:mb-0">
          <div className="pr-16"> {/* Added padding-right to avoid overlap with badge */}
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-lg font-bold text-gray-800 leading-tight">{displayName}</h4>
              {resistance.displayBadge && resistance.system && (
                <ResistanceClassBadge
                  system={resistance.system}
                  codes={resistance.codes}
                  label={resistance.displayBadge}
                  className="px-2 py-0.5 text-xs font-bold rounded bg-rose-100 text-rose-800 border border-rose-200 hover:bg-rose-200"
                />
              )}
            </div>
            <div className="text-[10px] text-blue-600 font-bold uppercase tracking-wider mt-0.5">{manufacturer}</div>
            {subHeading && (
              <p className="text-sm text-gray-500 italic mb-1">{subHeading}</p>
            )}
          </div>
          
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm mt-2">
             {isUkrainian && rate && (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-gray-600">{t('rate')}:</span>
                <span className="text-gray-800 font-bold text-base">{localizedRate}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border border-transparent ${typeInfo.className}`}>
                {typeInfo.label}
              </span>
              {formulation && (
                <span
                  className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-800 border border-slate-200"
                  title={formulationFull}
                >
                  {t('formulationLabel')}: <span className="font-bold">{formulation}</span>
                </span>
              )}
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
            </div>
          </div>
          {(groupDescription || formulationFull) && (
            <CollapsibleInfo variant="inline" className="mt-2.5" contentClassName="text-xs text-gray-600 space-y-1">
              {groupDescription && <p className="text-rose-700 font-medium">{groupDescription}</p>}
              {formulationFull && <p>{t('formulationLabel')}: {formulationFull}</p>}
            </CollapsibleInfo>
          )}
        </div>

        <div className="sm:w-1/3 sm:border-l sm:pl-6 sm:border-gray-100">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{t('controls')}:</p>
          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1 text-sm">
            {controls.map(control => (
              <div key={control.label} className="flex items-center">
                {control.controlled ? <CheckIcon /> : <XIcon />}
                <span className="ml-2 text-gray-700 truncate">{control.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* --- Soil Application Details --- */}
      {(soilSupported || soilProfile.soilNote) && (
        <div className="mt-3.5 pt-3 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
              {isUkrainian ? 'Ґрунтове внесення' : 'Soil Application'}
            </p>
            <span className="text-[11px] font-semibold text-gray-500">
              {getSoilCapabilityLabel(soilProfile.capability, language)}
            </span>
          </div>
          {soilSupported && soilProfile.methods && soilProfile.methods.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {soilProfile.methods.map((methodKey) => (
                <span
                  key={methodKey}
                  className="inline-flex items-center px-2 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-900 text-xs font-medium"
                >
                  {getSoilMethodLabel(methodKey, language)}
                </span>
              ))}
            </div>
          )}
          {soilSupported && soilProfile.soilRate && (
            <p className="text-xs text-gray-700 tabular-nums">
              <span className="font-semibold text-gray-600">
                {isUkrainian ? 'Норма у ґрунт:' : 'Soil rate:'}
              </span>{' '}
              {soilProfile.soilRate}
            </p>
          )}
          {soilProfile.soilNote && (
            <p className="text-xs text-gray-600 mt-1 leading-snug">{soilProfile.soilNote}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default InsecticideCard;