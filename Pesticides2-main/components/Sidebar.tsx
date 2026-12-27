import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { AppSection, FarmProfile, UserProfile } from '../types';
import { ActiveBuilderDraftInfo } from './CollectiveAgronomistPage';
import { OnboardingGuideMode } from './OnboardingGuideOverlay';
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
  activeSection?: AppSection;
  farmProfiles?: FarmProfile[];
  activeFarmProfile?: FarmProfile | null;
  onSelectFarmProfile?: (farmId: string) => void;
  onOpenFarmManager?: () => void;
  userProfile?: UserProfile | null;
  firebaseUser?: User | null;
  isCloudAuthenticated?: boolean;
  onClose: () => void;
  onNavigate: (page: 'landing' | 'builder') => void;
  onOpenFields?: () => void;
  onOpenCrops?: () => void;
  onOpenSavedPlans?: () => void;
  onOpenSystemsAnalytics?: () => void;
  fieldsCount?: number;
  savedPlansCount?: number;
  operationalPlansCount?: number;
  templatesCount?: number;
  stockPositionsCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  totalCatalogProductsCount?: number;
  pestsDbCount?: number;
  diseasesDbCount?: number;
  weedsDbCount?: number;
  threatsDbCount?: number;
  stateRegistryCount?: number;
  euRegistryCount?: number;
  onOpenBaseLevel?: () => void;
  onOpenOperationalLevel?: () => void;
  onOpenTemplates?: () => void;
  onOpenCompatibilityDb?: () => void;
  onOpenPriceDb?: () => void;
  onOpenStockDb?: () => void;
  onOpenProductDb?: () => void;
  onOpenPestsDb?: () => void;
  onOpenDiseasesDb?: () => void;
  onOpenWeedsDb?: () => void;
  onOpenThreatsDb?: () => void;
  onOpenStateRegistryDb?: () => void;
  onOpenEuRegistryDb?: () => void;
  onOpenChat?: () => void;
  showChatIntroBeacon?: boolean;
  onShowAbout: () => void;
  onShowHelp: () => void;
  onShowSupport: () => void;
  onSignInGoogle?: () => Promise<unknown>;
  onOpenProfile?: () => void;
  onLogout: () => void;
  isLandscapeMode?: boolean;
  onToggleLandscapeMode?: () => void;
  isDarkMode?: boolean;
  onToggleThemeMode?: () => void;
  activeBuilderDraft?: ActiveBuilderDraftInfo | null;
  onStartOnboardingGuide?: (mode: OnboardingGuideMode) => void;
}

const DATABASE_SECTIONS: AppSection[] = [
  'stockDb',
  'compatibilityDb',
  'priceDb',
  'productDb',
  'pestsDb',
  'diseasesDb',
  'weedsDb',
  'threatsDb',
  'stateRegistryDb',
  'euRegistryDb',
];

const Sidebar: React.FC<SidebarProps> = ({
  isOpen,
  activeSection = 'landing' as AppSection,
  farmProfiles = [],
  activeFarmProfile = null,
  onSelectFarmProfile,
  onOpenFarmManager,
  userProfile = null,
  firebaseUser = null,
  isCloudAuthenticated = false,
  onClose,
  onNavigate,
  onOpenFields,
  onOpenCrops,
  onOpenSavedPlans,
  onOpenSystemsAnalytics,
  fieldsCount = 0,
  savedPlansCount = 0,
  operationalPlansCount = 0,
  templatesCount = 0,
  stockPositionsCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  pestsDbCount = 0,
  diseasesDbCount = 0,
  weedsDbCount = 0,
  threatsDbCount = 0,
  stateRegistryCount = 13360,
  euRegistryCount = 1486,
  onOpenBaseLevel,
  onOpenOperationalLevel,
  onOpenTemplates,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenStockDb,
  onOpenProductDb,
  onOpenPestsDb,
  onOpenDiseasesDb,
  onOpenWeedsDb,
  onOpenThreatsDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  onOpenChat,
  showChatIntroBeacon = false,
  onShowAbout,
  onShowHelp,
  onShowSupport,
  onSignInGoogle,
  onOpenProfile,
  onLogout,
  isLandscapeMode = false,
  onToggleLandscapeMode,
  isDarkMode = false,
  onToggleThemeMode,
  activeBuilderDraft = null,
  onStartOnboardingGuide,
}) => {
  const { t, language } = useTranslation();
  const isInDatabase = DATABASE_SECTIONS.includes(activeSection);
  const [isDbGroupOpen, setIsDbGroupOpen] = useState(isInDatabase);
  const [isGuidesGroupOpen, setIsGuidesGroupOpen] = useState(false);

  useEffect(() => {
    if (isInDatabase) {
      setIsDbGroupOpen(true);
    }
  }, [isInDatabase]);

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

  const handleOpenPestsDb = () => {
    if (onOpenPestsDb) {
      onOpenPestsDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenDiseasesDb = () => {
    if (onOpenDiseasesDb) {
      onOpenDiseasesDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenWeedsDb = () => {
    if (onOpenWeedsDb) {
      onOpenWeedsDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenThreatsDb = () => {
    if (onOpenThreatsDb) {
      onOpenThreatsDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenStateRegistryDb = () => {
    if (onOpenStateRegistryDb) {
      onOpenStateRegistryDb();
    } else {
      onNavigate('builder');
    }
    onClose();
  };

  const handleOpenEuRegistryDb = () => {
    if (onOpenEuRegistryDb) {
      onOpenEuRegistryDb();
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

  const handleLogout = () => {
    onLogout();
    onClose();
  };

  const itemCls = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[42px] rounded-lg text-sm transition-colors group ${
      isActive
        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold'
        : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900 border border-transparent font-medium'
    }`;

  const subItemCls = (isActive: boolean) =>
    `w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] rounded-lg text-sm transition-colors group ${
      isActive
        ? 'bg-emerald-50 text-emerald-800 font-semibold'
        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
    }`;

  return (
    <>
      <div
        className={`fixed inset-0 bg-black/50 z-50 transition-opacity duration-200 ${
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className={`fixed top-0 right-0 h-full w-80 max-w-[90vw] bg-white shadow-xl z-50 transform transition-transform duration-200 ease-out flex flex-col ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        role="dialog"
        aria-modal="true"
        aria-label={t('menu')}
      >
        <div className="px-4 py-3.5 flex justify-between items-center border-b border-slate-200 shrink-0">
          <h2 className="font-bold text-base text-slate-900">{t('menu')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg hover:bg-slate-100 text-slate-600"
            aria-label={t('close')}
          >
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-4 flex-grow overflow-y-auto space-y-5">
          {(activeFarmProfile || onOpenFarmManager) && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-emerald-700">
                    {t('farmSwitcherLabel')}
                  </div>
                  <div className="text-sm font-bold text-slate-900 truncate">
                    {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                  </div>
                  {(activeFarmProfile?.region || typeof activeFarmProfile?.totalAreaHa === 'number') && (
                    <div className="text-[11px] text-slate-600 truncate">
                      {[
                        activeFarmProfile?.region,
                        typeof activeFarmProfile?.totalAreaHa === 'number'
                          ? `${activeFarmProfile.totalAreaHa} га`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  )}
                </div>
                {onOpenFarmManager && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFarmManager();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100 text-[11px] font-semibold text-emerald-800 shrink-0 transition-colors"
                  >
                    {t('farmContextChangeBtn')}
                  </button>
                )}
              </div>

              {farmProfiles.length > 1 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {farmProfiles.map((farm) => {
                    const isActive = activeFarmProfile?.id === farm.id;
                    return (
                      <button
                        key={farm.id}
                        type="button"
                        onClick={() => {
                          onSelectFarmProfile?.(farm.id);
                          onClose();
                        }}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium truncate max-w-[140px] transition-colors ${
                          isActive
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'bg-white border border-emerald-200/80 text-slate-700 hover:bg-emerald-100/70'
                        }`}
                      >
                        {farm.farmName}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Group 1: Program Sections */}
          <div>
            <div className="px-3 mb-1.5 text-xs font-semibold text-slate-400">
              {t('navGroupMain')}
            </div>
            <ul className="space-y-1">
              <li>
                <button
                  type="button"
                  onClick={() => handleNavigation('landing')}
                  className={itemCls(activeSection === 'landing')}
                >
                  <span className="flex items-center min-w-0">
                    <HomeIcon />
                    <span className="truncate">{t('menuHome')}</span>
                  </span>
                </button>
              </li>
              {onOpenCrops && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCrops();
                      onClose();
                    }}
                    className={itemCls(activeSection === 'crops')}
                    aria-current={activeSection === 'crops' ? 'page' : undefined}
                  >
                    <span className="flex items-center min-w-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 mr-3 text-slate-500 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"
                        />
                      </svg>
                      <span className="truncate text-left">
                        {language === 'uk' ? 'Культури' : 'Crops'}
                      </span>
                    </span>
                  </button>
                </li>
              )}
              {onOpenFields && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFields();
                      onClose();
                    }}
                    className={itemCls(activeSection === 'fields')}
                    aria-current={activeSection === 'fields' ? 'page' : undefined}
                  >
                    <span className="flex items-center min-w-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 mr-3 text-slate-500 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                      </svg>
                      <span className="truncate text-left">
                        {language === 'uk' ? 'Паспорти полів' : 'Field Passports'}
                      </span>
                    </span>
                    {fieldsCount > 0 && (
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums shrink-0">
                        {fieldsCount}
                      </span>
                    )}
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenBaseLevel) onOpenBaseLevel();
                    else onNavigate('builder');
                    onClose();
                  }}
                  className={itemCls(activeSection === 'builder')}
                >
                  <span className="flex items-center min-w-0">
                    <BuildIcon />
                    <span className="truncate text-left">{t('landingBtnBuildSystem')}</span>
                  </span>
                  {activeBuilderDraft && activeSection !== 'builder' && (
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                        activeBuilderDraft.isUnsaved ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          activeBuilderDraft.isUnsaved ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {activeBuilderDraft.isUnsaved
                          ? t('activeDraftNotSavedLabel')
                          : t('activeDraftSavedLabel')}
                      </span>
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenOperationalLevel) onOpenOperationalLevel();
                    else onNavigate('builder');
                    onClose();
                  }}
                  className={itemCls(
                    activeSection === 'operational' || activeSection === 'weeklySchedules'
                  )}
                >
                  <span className="flex items-center min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                    </svg>
                    <span className="truncate text-left">{t('landingBtnWeeklySchedules')}</span>
                  </span>
                  {operationalPlansCount > 0 && (
                    <span className="text-xs font-semibold text-teal-700 tabular-nums shrink-0">
                      {operationalPlansCount}
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleOpenSystemsAnalytics}
                  className={itemCls(activeSection === 'systemsAnalytics')}
                >
                  <span className="flex items-center min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                    </svg>
                    <span className="truncate text-left">{t('menuSystemsAnalytics')}</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleOpenTemplates}
                  className={itemCls(activeSection === 'templates')}
                >
                  <span className="flex items-center min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                    </svg>
                    <span className="truncate text-left">{t('menuTemplates')}</span>
                  </span>
                  {templatesCount > 0 && (
                    <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                      {templatesCount}
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleOpenSavedPlans}
                  className={itemCls(activeSection === 'savedSystems')}
                >
                  <span className="flex items-center min-w-0">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                    </svg>
                    <span className="truncate text-left">{t('menuSavedSystems')}</span>
                  </span>
                  {savedPlansCount > 0 && (
                    <span className="text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                      {savedPlansCount}
                    </span>
                  )}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setIsDbGroupOpen((prev) => !prev)}
                  aria-expanded={isDbGroupOpen}
                  className={itemCls(isInDatabase && !isDbGroupOpen)}
                >
                  <span className="flex items-center min-w-0">
                    <MenuIcon className="h-5 w-5 mr-3 text-slate-500 shrink-0" />
                    <span className="truncate text-left">{t('databasesMenuTitle')}</span>
                  </span>
                  <span className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-semibold text-slate-500 tabular-nums">6</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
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
                </button>
                {isDbGroupOpen && (
                  <ul className="mt-1 pl-4 space-y-0.5">
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenStockDb}
                        className={subItemCls(activeSection === 'stockDb')}
                      >
                        <span className="truncate text-left">{t('menuStockDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {stockPositionsCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenCompatibilityDb}
                        className={subItemCls(activeSection === 'compatibilityDb')}
                      >
                        <span className="truncate text-left">{t('menuCompatibilityDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {compatibilityRulesCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenPriceDb}
                        className={subItemCls(activeSection === 'priceDb')}
                      >
                        <span className="truncate text-left">{t('menuPriceDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {pricedProductsCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenProductDb}
                        className={subItemCls(activeSection === 'productDb')}
                      >
                        <span className="truncate text-left">{t('menuProductDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {totalCatalogProductsCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenThreatsDb}
                        className={subItemCls(activeSection === 'threatsDb')}
                      >
                        <span className="truncate text-left">{t('menuThreatsDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {threatsDbCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenDiseasesDb}
                        className={subItemCls(activeSection === 'diseasesDb')}
                      >
                        <span className="truncate text-left">{t('menuDiseasesDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {diseasesDbCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenPestsDb}
                        className={subItemCls(activeSection === 'pestsDb')}
                      >
                        <span className="truncate text-left">{t('menuPestsDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {pestsDbCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenWeedsDb}
                        className={subItemCls(activeSection === 'weedsDb')}
                      >
                        <span className="truncate text-left">{t('menuWeedsDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {weedsDbCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenStateRegistryDb}
                        className={subItemCls(activeSection === 'stateRegistryDb')}
                      >
                        <span className="truncate text-left">{t('menuStateRegistryDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {stateRegistryCount}
                        </span>
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={handleOpenEuRegistryDb}
                        className={subItemCls(activeSection === 'euRegistryDb')}
                      >
                        <span className="truncate text-left">{t('menuEuRegistryDb')}</span>
                        <span className="text-xs text-slate-400 tabular-nums shrink-0">
                          {euRegistryCount}
                        </span>
                      </button>
                    </li>
                  </ul>
                )}
              </li>
              {onOpenChat && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChat();
                      onClose();
                    }}
                    className={itemCls(activeSection === 'chat')}
                    aria-current={activeSection === 'chat' ? 'page' : undefined}
                  >
                    <span className="flex items-center min-w-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 mr-3 text-slate-500 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                        />
                      </svg>
                      <span className="truncate text-left">{t('menuChat')}</span>
                    </span>
                    {showChatIntroBeacon && (
                      <span className="text-[11px] font-semibold text-emerald-700 shrink-0">
                        {language === 'uk' ? 'Нове' : 'New'}
                      </span>
                    )}
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Group 2: External Agro Services */}
          <div className="pt-4 border-t border-slate-100">
            <div className="px-3 mb-1.5 text-xs font-semibold text-slate-400">
              {t('navGroupTools')}
            </div>
            <ul className="space-y-1">
              <li>
                <a
                  href="https://fertilizer-calculator-swart.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={itemCls(false)}
                >
                  <span className="flex items-center min-w-0">
                    <CalculatorIcon />
                    <span className="truncate">{t('menuFertilizerCalculator')}</span>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://tomato-disease-forecaster.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={itemCls(false)}
                >
                  <span className="flex items-center min-w-0">
                    <ForecastIcon />
                    <span className="truncate">{t('menuDiseaseForecasting')}</span>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://smart-irrigation-gules.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={itemCls(false)}
                >
                  <span className="flex items-center min-w-0">
                    <SmartIrrigationIcon />
                    <span className="truncate">{t('menuSmartIrrigation')}</span>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://drip-craft-lime.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={itemCls(false)}
                >
                  <span className="flex items-center min-w-0">
                    <ConstructorIcon className="h-5 w-5 mr-3 text-slate-500 shrink-0" />
                    <span className="truncate">{t('menuIrrigationConstructor')}</span>
                  </span>
                </a>
              </li>
              <li>
                <a
                  href="https://sowing-calendar-ouio.vercel.app/"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className={itemCls(false)}
                >
                  <span className="flex items-center min-w-0">
                    <CalendarIcon />
                    <span className="truncate">{t('menuSowingCalendar')}</span>
                  </span>
                </a>
              </li>
            </ul>
          </div>

          {/* Group 3: Help & Account */}
          <div className="pt-4 border-t border-slate-100">
            <div className="px-3 mb-1.5 text-xs font-semibold text-slate-400">
              {t('navGroupHelp')}
            </div>
            <ul className="space-y-1">
              {onStartOnboardingGuide && (
                <li>
                  <button
                    type="button"
                    onClick={() => setIsGuidesGroupOpen((prev) => !prev)}
                    aria-expanded={isGuidesGroupOpen}
                    className={itemCls(false)}
                  >
                    <span className="flex items-center min-w-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 mr-3 text-emerald-600 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <span className="truncate font-semibold text-emerald-800">
                        {language === 'uk' ? 'Інтерактивні гіди' : 'Interactive Guides'}
                      </span>
                    </span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className={`h-4 w-4 text-slate-400 shrink-0 transition-transform ${
                        isGuidesGroupOpen ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  {isGuidesGroupOpen && (
                    <div className="mt-1 ml-8 pl-2 border-l border-emerald-200 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          onStartOnboardingGuide('creation');
                          onClose();
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                      >
                        {language === 'uk'
                          ? 'Створення системи та конструктор'
                          : 'System creation & builder'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onStartOnboardingGuide('schedules');
                          onClose();
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                      >
                        {language === 'uk' ? 'Тижневі графіки' : 'Weekly Schedules'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onStartOnboardingGuide('templates');
                          onClose();
                        }}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 transition-colors"
                      >
                        {language === 'uk' ? 'Шаблони систем захисту' : 'Protection Templates'}
                      </button>
                    </div>
                  )}
                </li>
              )}
              <li>
                <button type="button" onClick={handleShowHelp} className={itemCls(false)}>
                  <span className="flex items-center min-w-0">
                    <QuestionIcon />
                    <span className="truncate">{t('menuAsk')}</span>
                  </span>
                </button>
              </li>
              <li>
                <button type="button" onClick={handleShowSupport} className={itemCls(false)}>
                  <span className="flex items-center min-w-0">
                    <HeartIcon />
                    <span className="truncate">{t('menuSupportDeveloper')}</span>
                  </span>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleShowAbout}
                  className={itemCls(activeSection === 'about')}
                  aria-current={activeSection === 'about' ? 'page' : undefined}
                >
                  <span className="flex items-center min-w-0">
                    <InfoIcon />
                    <span className="truncate">{t('menuAbout')}</span>
                  </span>
                </button>
              </li>
              {onToggleLandscapeMode && (
                <li className="lg:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleLandscapeMode();
                      onClose();
                    }}
                    aria-pressed={isLandscapeMode}
                    className={itemCls(isLandscapeMode)}
                  >
                    <span className="flex items-center min-w-0">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-5 w-5 mr-3 text-slate-500 shrink-0"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zm14 5h.01"
                        />
                      </svg>
                      <span className="truncate text-left">{t('landscapeModeSidebarDesc')}</span>
                    </span>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        isLandscapeMode ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {isLandscapeMode ? t('landscapeModeActiveShort') : t('landscapeModeShort')}
                    </span>
                  </button>
                </li>
              )}
              {onToggleThemeMode && (
                <li>
                  <button
                    type="button"
                    onClick={onToggleThemeMode}
                    aria-pressed={isDarkMode}
                    className={itemCls(isDarkMode)}
                  >
                    <span className="flex items-center min-w-0">
                      {isDarkMode ? (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-amber-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m12.728 0l-.707-.707M6.343 6.343l-.707-.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                      ) : (
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                        </svg>
                      )}
                      <span className="truncate text-left">
                        {language === 'uk' ? 'Нічний режим' : 'Dark mode'}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        isDarkMode ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {isDarkMode
                        ? (language === 'uk' ? 'Увімк.' : 'On')
                        : (language === 'uk' ? 'Вимк.' : 'Off')}
                    </span>
                  </button>
                </li>
              )}
              {onOpenProfile && (
                <li className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenProfile();
                      onClose();
                    }}
                    className={itemCls(false)}
                  >
                    <span className="flex items-center min-w-0">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-3 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                      <span className="truncate text-left">
                        {userProfile?.displayName ||
                          firebaseUser?.displayName ||
                          firebaseUser?.email ||
                          t('profileMenuMyProfile')}
                      </span>
                    </span>
                    <span className="text-xs text-slate-400 shrink-0">
                      {t('profileMenuMyProfile')}
                    </span>
                  </button>
                </li>
              )}
              <li className="pt-1">
                {isCloudAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <LogoutIcon className="w-5 h-5 mr-3 shrink-0" />
                    <span>{t('profileMenuSignOut')}</span>
                  </button>
                ) : (
                  onSignInGoogle && (
                    <button
                      type="button"
                      onClick={() => {
                        void onSignInGoogle().catch(() => {});
                        onClose();
                      }}
                      className="w-full flex items-center px-3 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                    >
                      <svg className="w-5 h-5 mr-3 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                        <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                        <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                        <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
                      </svg>
                      <span>{t('headerSignInGoogleFull')}</span>
                    </button>
                  )
                )}
              </li>
            </ul>
          </div>
        </nav>
      </div>
    </>
  );
};

export default Sidebar;