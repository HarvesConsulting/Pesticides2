import React, { useEffect, useState } from 'react';
import { CropType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import { LeafIcon, SparklesIcon } from './icons';

interface IntegratedPlanLoaderProps {
  cropType: CropType | null;
  period: number;
  isPreCare?: boolean;
  isAdamaOnly?: boolean;
  isUaLawOnly?: boolean;
  isEuLawOnly?: boolean;
}

const IntegratedPlanLoader: React.FC<IntegratedPlanLoaderProps> = ({
  cropType,
  period,
  isPreCare = false,
  isAdamaOnly = false,
  isUaLawOnly = false,
  isEuLawOnly = false,
}) => {
  const { t, language } = useTranslation();
  const [activeStep, setActiveStep] = useState(0);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const progressTimer = window.setTimeout(() => setProgress(35), 120);
    const step1Timer = window.setTimeout(() => {
      setActiveStep(1);
      setProgress(60);
    }, 420);
    const step2Timer = window.setTimeout(() => {
      setActiveStep(2);
      setProgress(84);
    }, 860);
    const step3Timer = window.setTimeout(() => {
      setActiveStep(3);
      setProgress(96);
    }, 1280);

    return () => {
      window.clearTimeout(progressTimer);
      window.clearTimeout(step1Timer);
      window.clearTimeout(step2Timer);
      window.clearTimeout(step3Timer);
    };
  }, []);

  const steps = [
    t('creatingStepProducts'),
    t('creatingStepResistance'),
    t('creatingStepCompatibility'),
    t('creatingStepSchedule'),
  ];

  const daysSuffix = language === 'uk' ? 'дн.' : 'd';

  return (
    <div
      className="max-w-lg mx-auto my-8 bg-white rounded-2xl shadow-lg border border-green-100 p-7 sm:p-8 animate-fade-in"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center text-center">
        <div className="relative w-20 h-20 mb-5 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-green-100 animate-ping opacity-40" />
          <div className="absolute inset-0 rounded-full border-4 border-green-100 border-t-green-600 animate-spin" />
          <div className="relative w-14 h-14 rounded-full bg-green-50 border border-green-200 flex items-center justify-center shadow-inner">
            <LeafIcon className="h-7 w-7 text-green-600 animate-pulse" />
          </div>
        </div>

        <h3 className="text-xl font-bold text-gray-800 flex items-center justify-center gap-2">
          <SparklesIcon className="h-5 w-5 text-green-600 flex-shrink-0" />
          <span>{t('creatingSystemTitle')}</span>
        </h3>
        <p className="text-sm text-gray-500 mt-1.5">{t('creatingSystemSubtitle')}</p>

        {cropType && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-md bg-gray-100 text-gray-700 border border-gray-200">
              {t(cropType)} • {period} {daysSuffix}
            </span>
            {isPreCare && (
              <span className="px-2.5 py-1 rounded-md bg-green-100 text-green-800 border border-green-200 inline-flex items-center gap-1">
                <LeafIcon className="h-3.5 w-3.5" />
                {t('preCareBadge')}
              </span>
            )}
            {isAdamaOnly && (
              <span className="px-2.5 py-1 rounded-md bg-blue-100 text-blue-800 border border-blue-200 whitespace-nowrap shrink-0">
                Adama
              </span>
            )}
            {isUaLawOnly && (
              <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-200 whitespace-nowrap shrink-0">
                {t('uaLawOnlyBadge')}
              </span>
            )}
            {isEuLawOnly && (
              <span className="px-2.5 py-1 rounded-md bg-indigo-100 text-indigo-900 border border-indigo-200 whitespace-nowrap shrink-0">
                {t('euLawOnlyBadge')}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="mt-6">
        <div className="flex items-center justify-between text-xs font-semibold text-gray-500 mb-1.5">
          <span>{steps[activeStep]}</span>
          <span className="text-green-700 tabular-nums">{progress}%</span>
        </div>
        <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden border border-gray-200">
          <div
            className="h-full bg-gradient-to-r from-green-500 to-emerald-600 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <ul className="mt-6 space-y-2.5">
        {steps.map((label, index) => {
          const isCompleted = index < activeStep;
          const isActive = index === activeStep;
          return (
            <li
              key={label}
              className={`flex items-center gap-3 text-sm transition-colors duration-300 ${
                isCompleted
                  ? 'text-green-700 font-medium'
                  : isActive
                    ? 'text-gray-900 font-semibold'
                    : 'text-gray-400'
              }`}
            >
              <span className="w-5 h-5 flex items-center justify-center flex-shrink-0">
                {isCompleted ? (
                  <svg className="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : isActive ? (
                  <span className="w-3 h-3 rounded-full bg-green-500 animate-pulse ring-4 ring-green-100" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                )}
              </span>
              <span>{label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default IntegratedPlanLoader;
