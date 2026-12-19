import React from 'react';
import { Fungicide, PlotType, TankMixCompatibilityDatabase } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { localizeRate } from '../services/calculationService';
import { getManufacturer } from '../data/manufacturers';
import { getProductResistanceSummary } from '../services/resistanceService';
import ResistanceClassBadge from './ResistanceClassBadge';
import { getFormulationLabel, getProductFormulation } from '../services/compatibilityService';
import CollapsibleInfo from './CollapsibleInfo';
import { ROT_DISEASE_DEFINITIONS, getEffectiveFungicideRotDetails } from '../data/fungicideRotDetails';
import {
  getEffectiveSoilApplicationProfile,
  getSoilCapabilityLabel,
  getSoilCapabilityShortLabel,
  getSoilMethodLabel,
  supportsSoilApplication,
} from '../data/soilApplicationDetails';

interface FungicideCardProps {
  fungicide: Fungicide;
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


const FungicideCard: React.FC<FungicideCardProps> = ({ fungicide, plotType, compatibilityDb }) => {
  const { language, t } = useTranslation();
  const isUkrainian = language === 'uk';

  const displayName = isUkrainian
    ? fungicide.productName
    : (fungicide.activeIngredientEN || fungicide.activeIngredient);
  const subHeading = isUkrainian ? fungicide.activeIngredient : '';
  const manufacturer = getManufacturer(fungicide.productName);
  const formulation = getProductFormulation(fungicide.productName, compatibilityDb, fungicide.formulation);
  const formulationFull = formulation ? getFormulationLabel(formulation, language) : '';
  const resistance = getProductResistanceSummary({ ...fungicide, type: 'fungicide' });
  const groupDescription = resistance.codes
    .map((c) => (isUkrainian ? c.groupNameUK : c.groupNameEN))
    .join(' + ');

  const effectiveRotDetails = getEffectiveFungicideRotDetails(
    fungicide.productName,
    fungicide.rotDetails
  );
  const activeRotDefs = ROT_DISEASE_DEFINITIONS.filter((def) =>
    Boolean(effectiveRotDetails[def.key])
  );
  const soilProfile = getEffectiveSoilApplicationProfile({
    productName: fungicide.productName,
    productType: 'fungicide',
    applicationType: fungicide.applicationType,
    soilApplication: fungicide.soilApplication,
  });
  const soilSupported = supportsSoilApplication(soilProfile);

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
    <div className="bg-white p-4 rounded-lg shadow-md border border-gray-200 transition-shadow hover:shadow-lg">
      <div className="flex flex-col sm:flex-row sm:gap-6">
        {/* --- Left Column --- */}
        <div className="flex-1 mb-4 sm:mb-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-lg font-bold text-gray-800 leading-tight">{displayName}</h4>
            {resistance.displayBadge && resistance.system && (
              <ResistanceClassBadge
                system={resistance.system}
                codes={resistance.codes}
                label={resistance.displayBadge}
                className="px-2 py-0.5 text-xs font-bold rounded bg-indigo-100 text-indigo-800 border border-indigo-200 hover:bg-indigo-200"
              />
            )}
          </div>
          <div className="text-[10px] text-blue-600 font-bold uppercase tracking-wider mt-0.5">{manufacturer}</div>
          {subHeading && (
            <p className="text-sm text-gray-500 italic mb-1">{subHeading}</p>
          )}
          
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm mt-2">
            {isUkrainian && rate && (
              <div className="flex items-center gap-2">
                <span className="font-semibold text-gray-600">{t('rate')}:</span>
                <span className="text-gray-800 font-bold text-base">{localizedRate}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border border-transparent ${categoryInfo[fungicide.category].className}`}>
                {categoryInfo[fungicide.category].label}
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
              {groupDescription && <p className="text-indigo-700 font-medium">{groupDescription}</p>}
              {formulationFull && <p>{t('formulationLabel')}: {formulationFull}</p>}
            </CollapsibleInfo>
          )}
        </div>

        {/* --- Right Column --- */}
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

      {/* --- Detailed Rot & Foliar Disease Breakdown --- */}
      <div className="mt-3.5 pt-3 border-t border-gray-100">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
            {isUkrainian
              ? 'Деталізація дії проти гнилей та плямистостей'
              : 'Rot & Foliar Disease Breakdown'}
          </p>
          <span className="text-[11px] font-semibold text-gray-400 tabular-nums">
            {activeRotDefs.length}/{ROT_DISEASE_DEFINITIONS.length}
          </span>
        </div>
        {activeRotDefs.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {activeRotDefs.map((def) => (
              <span
                key={def.key}
                title={def.latin}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-200 bg-emerald-50/70 text-emerald-900 text-xs font-medium whitespace-nowrap"
              >
                <span className="text-emerald-600 font-bold">✓</span>
                <span>{isUkrainian ? def.uk : def.en}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-gray-400 italic">
            {fungicide.controls.rots
              ? isUkrainian
                ? 'Види гнилей ще не деталізовано — можна заповнити вручну в «Базі даних обраних препаратів».'
                : 'Specific rot diseases not set yet — can be edited manually in Selected Products Database.'
              : isUkrainian
                ? 'Не спеціалізується на листових гнилях (уточнення доступне в «Базі даних обраних препаратів»).'
                : 'Not targeted at foliar rots (can be adjusted in Selected Products Database).'}
          </p>
        )}
      </div>

      {/* --- Soil Application Details --- */}
      {(soilSupported || soilProfile.soilNote) && (
        <div className="mt-3 pt-3 border-t border-gray-100">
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

export default FungicideCard;