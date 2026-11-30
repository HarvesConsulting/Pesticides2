import React, { useEffect, useState } from 'react';
import { CloseIcon, ConstructorIcon, LogoutIcon } from './icons';
import { HomeIcon } from './icons/HomeIcon';
import { BuildIcon } from './icons/BuildIcon';
import { InfoIcon } from './icons/InfoIcon';
import { MenuIcon } from './icons/MenuIcon';
import { useTranslation } from '../contexts/LanguageContext';
import { CalendarIcon } from './icons/CalendarIcon';
import { CalculatorIcon } from './icons/CalculatorIcon';
import { ForecastIcon } from './icons/ForecastIcon';
import { SmartIrrigationIcon } from './icons/SmartIrrigationIcon';
import { QuestionIcon } from './icons/QuestionIcon';
import { HeartIcon } from './icons/HeartIcon';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (page: 'landing' | 'builder') => void;
  onOpenSavedPlans?: () => void;
  onOpenSystemsAnalytics?: () => void;
  savedPlansCount?: number;
  operationalPlansCount?: number;
  onOpenBaseLevel?: () => void;
  onOpenOperationalLevel?: () => void;
  onOpenTemplates?: () => void;
  onOpenCompatibilityDb?: () => void;
  onOpenPriceDb?: () => void;
  onOpenStockDb?: () => void;
  onOpenProductDb?: () => void;
  onShowAbout: () => void;
  onShowHelp: () => void;
  onShowSupport: () => void;
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, onNavigate, onOpenSavedPlans, onOpenSystemsAnalytics, savedPlansCount = 0, operationalPlansCount = 0, onOpenBaseLevel, onOpenOperationalLevel, onOpenTemplates, onOpenCompatibilityDb, onOpenPriceDb, onOpenStockDb, onOpenProductDb, onShowAbout, onShowHelp, onShowSupport, onLogout }) => {
  const { t } = useTranslation();
  const [isDbGroupOpen, setIsDbGroupOpen] = useState(false);

  // Lock body scroll when sidebar is open to prevent background scrolling
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  const handleNavigation = (page: 'landing' | 'builder') => {
    onNavigate(page);
    onClose();
  };

  const handleOpenSavedPlans = () => {
    if (onOpenSavedPlans) {
      onOpenSavedPlans();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenSystemsAnalytics = () => {
    if (onOpenSystemsAnalytics) {
      onOpenSystemsAnalytics();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenTemplates = () => {
    if (onOpenTemplates) {
      onOpenTemplates();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenCompatibilityDb = () => {
    if (onOpenCompatibilityDb) {
      onOpenCompatibilityDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenPriceDb = () => {
    if (onOpenPriceDb) {
      onOpenPriceDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenStockDb = () => {
    if (onOpenStockDb) {
      onOpenStockDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenProductDb = () => {
    if (onOpenProductDb) {
      onOpenProductDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleShowAbout = () => {
    onShowAbout();
    onClose();
  };

  const handleShowHelp = () => {
    onShowHelp();
    onClose();
  };
  
  const handleShowSupport = () => {
    onShowSupport();
    onClose();
  };

  const handleSowingCalendarClick = () => {
    window.open('https://sowing-calendar-ouio.vercel.app/', '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleFertilizerCalculatorClick = () => {
    window.open('https://fertilizer-calculator-swart.vercel.app/', '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleDiseaseForecastingClick = () => {
    window.open('https://tomato-disease-forecaster.vercel.app/', '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleSmartIrrigationClick = () => {
    window.open('https://smart-irrigation-gules.vercel.app/', '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleLogout = () => {
    onLogout();
    onClose();
  };

  const handleIrrigationConstructorClick = () => {
    window.open('https://drip-craft-lime.vercel.app/', '_blank', 'noopener,noreferrer');
    onClose();
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black bg-opacity-60 z-50 transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 right-0 h-full w-72 bg-white shadow-xl z-50 transform transition-transform duration-300 ease-in-out flex flex-col ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
      >
        <div className="p-4 flex justify-between items-center border-b shrink-0">
          <h2 className="font-bold text-lg text-gray-800">{t('menu')}</h2>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-gray-100"
            aria-label={t('close')}
          >
            <CloseIcon className="w-6 h-6 text-gray-600" />
          </button>
        </div>
        <nav className="p-4 flex-grow overflow-y-auto">
          <ul>
            <li className="mb-2">
              <button
                onClick={() => handleNavigation('landing')}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-home"
              >
                <HomeIcon />
                <span className="font-semibold">{t('menuHome')}</span>
                <span id="tooltip-home" role="tooltip" className="tooltip font-normal">
                  {t('tooltipHome')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={() => {
                  if (onOpenBaseLevel) onOpenBaseLevel();
                  else onNavigate('builder');
                  onClose();
                }}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-base-level"
              >
                <BuildIcon />
                <span className="font-semibold text-left">{t('menuBaseLevel')}</span>
                <span id="tooltip-base-level" role="tooltip" className="tooltip font-normal">
                  {t('tooltipBaseLevel')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={() => {
                  if (onOpenOperationalLevel) onOpenOperationalLevel();
                  else onNavigate('builder');
                  onClose();
                }}
                className="w-full flex items-center justify-between p-3 rounded-lg text-gray-700 hover:bg-teal-50 hover:text-teal-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-operational-level"
              >
                <span className="flex items-center min-w-0">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-gray-500 group-hover:text-teal-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                  <span className="font-semibold text-left">{t('menuOperationalLevel')}</span>
                </span>
                {operationalPlansCount > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-xs font-bold tabular-nums shrink-0">
                    {operationalPlansCount}
                  </span>
                )}
                <span id="tooltip-operational-level" role="tooltip" className="tooltip font-normal">
                  {t('tooltipOperationalLevel')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleOpenSavedPlans}
                className="w-full flex items-center justify-between p-3 rounded-lg text-gray-700 hover:bg-blue-50 hover:text-blue-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-saved-systems"
              >
                <span className="flex items-center min-w-0">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-gray-500 group-hover:text-blue-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                  </svg>
                  <span className="font-semibold text-left">{t('menuSavedSystems')}</span>
                </span>
                {savedPlansCount > 0 && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-bold tabular-nums shrink-0">
                    {savedPlansCount}
                  </span>
                )}
                <span id="tooltip-saved-systems" role="tooltip" className="tooltip font-normal">
                  {t('tooltipSavedSystems')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleOpenSystemsAnalytics}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-slate-100 hover:text-slate-900 transition-colors group has-tooltip"
                aria-describedby="tooltip-systems-analytics"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-gray-500 group-hover:text-slate-900 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
                <span className="font-semibold text-left">{t('menuSystemsAnalytics')}</span>
                <span id="tooltip-systems-analytics" role="tooltip" className="tooltip font-normal">
                  {t('tooltipSystemsAnalytics')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleOpenTemplates}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-violet-50 hover:text-violet-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-templates"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-gray-500 group-hover:text-violet-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
                <span className="font-semibold text-left">{t('menuTemplates')}</span>
                <span id="tooltip-templates" role="tooltip" className="tooltip font-normal">
                  {t('tooltipTemplates')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                type="button"
                onClick={() => setIsDbGroupOpen((prev) => !prev)}
                aria-expanded={isDbGroupOpen}
                className="w-full flex items-center justify-between p-3 rounded-lg text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-databases-group"
              >
                <span className="flex items-center min-w-0">
                  <MenuIcon className="h-5 w-5 mr-3 text-gray-500 group-hover:text-emerald-600 transition-colors shrink-0" />
                  <span className="font-semibold text-left">{t('databasesMenuTitle')}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0 ml-2">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-xs font-bold tabular-nums">
                    4
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`h-4 w-4 text-gray-400 transition-transform duration-200 ${
                      isDbGroupOpen ? 'rotate-180 text-emerald-600' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </span>
                <span id="tooltip-databases-group" role="tooltip" className="tooltip font-normal">
                  {t('tooltipDatabasesMenu')}
                </span>
              </button>
              {isDbGroupOpen && (
                <ul className="mt-1 ml-3 pl-3 border-l-2 border-emerald-100 space-y-1">
                  <li>
                    <button
                      onClick={handleOpenCompatibilityDb}
                      className="w-full flex items-center p-2.5 rounded-lg text-sm text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 transition-colors group"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2.5 text-gray-500 group-hover:text-indigo-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                      </svg>
                      <span className="font-semibold text-left">{t('menuCompatibilityDb')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={handleOpenPriceDb}
                      className="w-full flex items-center p-2.5 rounded-lg text-sm text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors group"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2.5 text-gray-500 group-hover:text-emerald-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      <span className="font-semibold text-left">{t('menuPriceDb')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={handleOpenStockDb}
                      className="w-full flex items-center p-2.5 rounded-lg text-sm text-gray-700 hover:bg-cyan-50 hover:text-cyan-800 transition-colors group"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2.5 text-gray-500 group-hover:text-cyan-700 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                      </svg>
                      <span className="font-semibold text-left">{t('menuStockDb')}</span>
                    </button>
                  </li>
                  <li>
                    <button
                      onClick={handleOpenProductDb}
                      className="w-full flex items-center p-2.5 rounded-lg text-sm text-gray-700 hover:bg-lime-50 hover:text-lime-700 transition-colors group"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2.5 text-gray-500 group-hover:text-lime-600 transition-colors shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
                      </svg>
                      <span className="font-semibold text-left">{t('menuProductDb')}</span>
                    </button>
                  </li>
                </ul>
              )}
            </li>
            <li className="mb-2">
              <button
                onClick={handleFertilizerCalculatorClick}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-fertilizer"
              >
                <CalculatorIcon />
                <span className="font-semibold">{t('menuFertilizerCalculator')}</span>
                <span id="tooltip-fertilizer" role="tooltip" className="tooltip font-normal">
                  {t('tooltipFertilizerCalculator')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleDiseaseForecastingClick}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-forecasting"
              >
                <ForecastIcon />
                <span className="font-semibold">{t('menuDiseaseForecasting')}</span>
                <span id="tooltip-forecasting" role="tooltip" className="tooltip font-normal">
                  {t('tooltipDiseaseForecasting')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleSmartIrrigationClick}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-irrigation"
              >
                <SmartIrrigationIcon />
                <span className="font-semibold">{t('menuSmartIrrigation')}</span>
                <span id="tooltip-irrigation" role="tooltip" className="tooltip font-normal">
                  {t('tooltipSmartIrrigation')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleIrrigationConstructorClick}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-constructor"
              >
                <ConstructorIcon className="h-5 w-5 mr-3 text-gray-500 group-hover:text-green-600 transition-colors" />
                <span className="font-semibold">{t('menuIrrigationConstructor')}</span>
                <span id="tooltip-constructor" role="tooltip" className="tooltip font-normal">
                  {t('tooltipIrrigationConstructor')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleSowingCalendarClick}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-calendar"
              >
                <CalendarIcon />
                <span className="font-semibold">{t('menuSowingCalendar')}</span>
                <span id="tooltip-calendar" role="tooltip" className="tooltip font-normal">
                  {t('tooltipSowingCalendar')}
                </span>
              </button>
            </li>
            <li className="mt-4 pt-4 border-t">
              <button
                onClick={handleShowHelp}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-help"
              >
                <QuestionIcon />
                <span className="font-semibold">{t('menuAsk')}</span>
                <span id="tooltip-help" role="tooltip" className="tooltip font-normal">
                  {t('tooltipAsk')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleShowSupport}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-support"
              >
                <HeartIcon />
                <span className="font-semibold">{t('menuSupportDeveloper')}</span>
                 <span id="tooltip-support" role="tooltip" className="tooltip font-normal">
                  {t('tooltipSupportDeveloper')}
                </span>
              </button>
            </li>
            <li className="mb-2">
              <button
                onClick={handleShowAbout}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-about"
              >
                <InfoIcon />
                <span className="font-semibold">{t('menuAbout')}</span>
                <span id="tooltip-about" role="tooltip" className="tooltip font-normal">
                  {t('tooltipAbout')}
                </span>
              </button>
            </li>
            <li className="mt-auto pt-4 border-t">
              <button
                onClick={handleLogout}
                className="w-full flex items-center p-3 rounded-lg text-red-600 hover:bg-red-50 transition-colors group"
              >
                <LogoutIcon className="w-5 h-5 mr-3" />
                <span className="font-semibold">Вийти</span>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </>
  );
};

export default Sidebar;