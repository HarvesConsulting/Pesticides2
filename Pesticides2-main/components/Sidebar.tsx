import React, { useEffect } from 'react';
import { CloseIcon, ConstructorIcon, LogoutIcon } from './icons';
import { HomeIcon } from './icons/HomeIcon';
import { BuildIcon } from './icons/BuildIcon';
import { InfoIcon } from './icons/InfoIcon';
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
  onShowAbout: () => void;
  onShowHelp: () => void;
  onShowSupport: () => void;
  onLogout: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, onNavigate, onShowAbout, onShowHelp, onShowSupport, onLogout }) => {
  const { t } = useTranslation();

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
                onClick={() => handleNavigation('builder')}
                className="w-full flex items-center p-3 rounded-lg text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group has-tooltip"
                aria-describedby="tooltip-builder"
              >
                <BuildIcon />
                <span className="font-semibold">{t('menuBuilder')}</span>
                <span id="tooltip-builder" role="tooltip" className="tooltip font-normal">
                  {t('tooltipBuilder')}
                </span>
              </button>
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