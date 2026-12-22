import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { MenuIcon } from './icons/MenuIcon';

interface LandingPageProps {
  onStartBuilder: () => void;
  onOpenSystemsAnalytics: () => void;
  onOpenWeeklySchedules: () => void;
  onOpenStockDb: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenPriceDb: () => void;
  onOpenProductDb: () => void;
  onOpenPestsDb: () => void;
  onOpenDiseasesDb: () => void;
  onOpenWeedsDb: () => void;
  onOpenThreatsDb: () => void;
  onOpenStateRegistryDb: () => void;
  onOpenEuRegistryDb: () => void;
  savedPlansCount?: number;
  operationalPlansCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  stockPositionsCount?: number;
  totalCatalogProductsCount?: number;
  customProductsCount?: number;
  pestsDbCount?: number;
  diseasesDbCount?: number;
  weedsDbCount?: number;
  threatsDbCount?: number;
  stateRegistryCount?: number;
  euRegistryCount?: number;
}

const LandingPage: React.FC<LandingPageProps> = ({
  onStartBuilder,
  onOpenSystemsAnalytics,
  onOpenWeeklySchedules,
  onOpenStockDb,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenProductDb,
  onOpenPestsDb,
  onOpenDiseasesDb,
  onOpenWeedsDb,
  onOpenThreatsDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  savedPlansCount = 0,
  operationalPlansCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  stockPositionsCount = 0,
  totalCatalogProductsCount = 0,
  customProductsCount = 0,
  pestsDbCount = 0,
  diseasesDbCount = 0,
  weedsDbCount = 0,
  threatsDbCount = 0,
  stateRegistryCount = 13360,
  euRegistryCount = 1486,
}) => {
  const { t, language } = useTranslation();
  const [isDbMenuOpen, setIsDbMenuOpen] = useState(false);
  const dbMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDbMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dbMenuRef.current && !dbMenuRef.current.contains(event.target as Node)) {
        setIsDbMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbMenuOpen]);

  const databaseItems = [
    {
      id: 'stock',
      title: t('stockDbBlockTitle'),
      meta: t('stockDbCountBadge', { count: stockPositionsCount }),
      onClick: onOpenStockDb,
    },
    {
      id: 'compatibility',
      title: t('compatDbBlockTitle'),
      meta: t('compatRulesCountBadge', { count: compatibilityRulesCount }),
      onClick: onOpenCompatibilityDb,
    },
    {
      id: 'price',
      title: t('priceDbBlockTitle'),
      meta: t('priceDbPricedBadge', { priced: pricedProductsCount, total: totalCatalogProductsCount }),
      onClick: onOpenPriceDb,
    },
    {
      id: 'products',
      title: t('productDbBlockTitle'),
      meta: t('productDbCountBadge', { total: totalCatalogProductsCount, custom: customProductsCount }),
      onClick: onOpenProductDb,
    },
    {
      id: 'threats',
      title: t('threatsDbBlockTitle'),
      meta: t('threatsDbCountBadge', { count: threatsDbCount }),
      onClick: onOpenThreatsDb,
    },
    {
      id: 'diseases',
      title: t('diseasesDbBlockTitle'),
      meta: t('diseasesDbCountBadge', { count: diseasesDbCount }),
      onClick: onOpenDiseasesDb,
    },
    {
      id: 'pests',
      title: t('pestsDbBlockTitle'),
      meta: t('pestsDbCountBadge', { count: pestsDbCount }),
      onClick: onOpenPestsDb,
    },
    {
      id: 'weeds',
      title: t('weedsDbBlockTitle'),
      meta: t('weedsDbCountBadge', { count: weedsDbCount }),
      onClick: onOpenWeedsDb,
    },
    {
      id: 'stateRegistry',
      title: t('stateRegistryDbBlockTitle'),
      meta: t('stateRegistryDbCountBadge', { count: stateRegistryCount }),
      onClick: onOpenStateRegistryDb,
    },
    {
      id: 'euRegistry',
      title: t('menuEuRegistryDb'),
      meta: t('euRegistryDbCountBadge', { count: euRegistryCount }),
      onClick: onOpenEuRegistryDb,
    },
  ];

  return (
    <div className="w-full">
      {/* Main Start Workspace */}
      <div className="agro-safe-x agro-landscape-compact-section max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-5">
        {/* 4 Main Action Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Build Protection System (Primary CTA) */}
          <button
            type="button"
            data-tour="landing-build-btn"
            onClick={onStartBuilder}
            className="agro-landscape-compact-card group text-left p-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 shadow-sm transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-700/80 text-white shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                </svg>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-bold text-white leading-snug">
                  {t('landingBtnBuildSystem')}
                </span>
                <span aria-hidden="true" className="text-emerald-100 group-hover:translate-x-0.5 transition-transform shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-emerald-50/90 leading-snug">
                {t('landingBtnBuildSystemDesc')}
              </p>
            </div>
          </button>

          {/* 2. Weekly Schedules */}
          <button
            type="button"
            onClick={onOpenWeeklySchedules}
            className="agro-landscape-compact-card group text-left p-5 rounded-xl bg-white dark:bg-[#11192b] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-[#152036] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-teal-500/15 text-teal-700 dark:text-teal-400 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                {t('savedSystemsCountLabel')}: {operationalPlansCount}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                  {t('landingBtnWeeklySchedules')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-snug">
                {t('landingBtnWeeklySchedulesDesc')}
              </p>
            </div>
          </button>

          {/* 3. Protection Systems Analytics */}
          <button
            type="button"
            onClick={onOpenSystemsAnalytics}
            className="agro-landscape-compact-card group text-left p-5 rounded-xl bg-white dark:bg-[#11192b] hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-[#152036] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-sky-500/15 text-slate-800 dark:text-sky-400 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                {savedPlansCount} {t('weeklyStatFields').toLowerCase()}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                  {t('landingBtnAnalytics')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-snug">
                {t('landingBtnAnalyticsDesc')}
              </p>
            </div>
          </button>

          {/* 4. Databases (Grouped Dropdown Button) */}
          <div ref={dbMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsDbMenuOpen((prev) => !prev)}
              aria-expanded={isDbMenuOpen}
              aria-haspopup="menu"
              className={`agro-landscape-compact-card w-full h-full text-left p-5 rounded-xl border transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 ${
                isDbMenuOpen
                  ? 'bg-slate-50 dark:bg-[#152036] border-emerald-500 shadow-sm'
                  : 'bg-white dark:bg-[#11192b] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/60 dark:hover:bg-[#152036]'
              }`}
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0">
                  <MenuIcon className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                  {databaseItems.length} {t('databasesMenuTitle').toLowerCase()}
                </span>
              </div>
              <div className="mt-4 w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                    {t('databasesMenuTitle')}
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-150 ${
                      isDbMenuOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-snug">
                  {t('landingBtnDatabasesDesc')}
                </p>
              </div>
            </button>

            {isDbMenuOpen && (
              <div
                role="menu"
                aria-label={t('databasesMenuTitle')}
                className="agro-modal-panel absolute right-0 top-full mt-2 z-30 w-full min-w-[260px] rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/90 shadow-lg p-1.5 space-y-1 max-h-[60dvh] overflow-y-auto"
              >
                {databaseItems.map((db) => (
                  <button
                    key={db.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsDbMenuOpen(false);
                      db.onClick();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-[#19243b] text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {db.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {db.meta}
                      </div>
                    </div>
                    <span aria-hidden="true" className="text-slate-400 text-sm shrink-0">
                      →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Companion App Banner: Frai Nutrition Calculator */}
        <div className="pt-2">
          <div className="rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-800 hover:border-emerald-300/90 dark:hover:border-emerald-500/50 transition-colors p-5 sm:p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sm:gap-6">
            <div className="flex items-start gap-4 min-w-0">
              <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M9 7h6m-6 4h6m-6 4h4M6 3h12a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <span>{language === 'uk' ? 'Супутній додаток' : 'Companion App'}</span>
                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {language === 'uk' ? 'Живлення овочевих культур' : 'Vegetable Crop Nutrition'}
                  </span>
                </div>
                <h2 className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                  {language === 'uk'
                    ? 'Калькулятор системи живлення овочевих культур Frai'
                    : 'Frai Vegetable Crop Nutrition System Calculator'}
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                  {language === 'uk'
                    ? 'Розраховуйте збалансовані норми добрив, схеми фертигації та позакореневих підживлень овочевих культур у єдиному зручному інструменті.'
                    : 'Calculate balanced fertilizer rates, fertigation programs, and foliar feeding schedules for vegetable crops in one dedicated tool.'}
                </p>
              </div>
            </div>

            <div className="flex items-center shrink-0">
              <a
                href="https://fertilizer-calculator-swart.vercel.app"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
              >
                <span>{language === 'uk' ? 'Відкрити Frai' : 'Open Frai'}</span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                  />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LandingPage;