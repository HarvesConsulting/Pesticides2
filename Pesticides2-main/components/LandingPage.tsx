import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { MenuIcon } from './icons/MenuIcon';

interface LandingPageProps {
  onStartBuilder: () => void;
  onOpenSavedPlans: () => void;
  onOpenSystemsAnalytics: () => void;
  onOpenTemplates: () => void;
  onOpenWeeklySchedules: () => void;
  onOpenStockDb: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenPriceDb: () => void;
  onOpenProductDb: () => void;
  onOpenStateRegistryDb: () => void;
  onOpenEuRegistryDb: () => void;
  savedPlansCount?: number;
  operationalPlansCount?: number;
  templatesCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  stockPositionsCount?: number;
  totalCatalogProductsCount?: number;
  customProductsCount?: number;
  stateRegistryCount?: number;
  euRegistryCount?: number;
}

const LandingPage: React.FC<LandingPageProps> = ({
  onStartBuilder,
  onOpenSavedPlans,
  onOpenSystemsAnalytics,
  onOpenTemplates,
  onOpenWeeklySchedules,
  onOpenStockDb,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenProductDb,
  onOpenStateRegistryDb,
  onOpenEuRegistryDb,
  savedPlansCount = 0,
  operationalPlansCount = 0,
  templatesCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  stockPositionsCount = 0,
  totalCatalogProductsCount = 0,
  customProductsCount = 0,
  stateRegistryCount = 13360,
  euRegistryCount = 1486,
}) => {
  const { t } = useTranslation();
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
      <div className="agro-safe-x agro-landscape-compact-section max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20">
        {/* 6 Main Action Buttons */}
        <div className="agro-landscape-grid-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {/* 1. Build Protection System (Primary CTA) */}
          <button
            type="button"
            onClick={onStartBuilder}
            className="agro-landscape-compact-card group text-left p-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700 shadow-sm transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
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
                <span className="text-base font-bold text-white whitespace-nowrap truncate">
                  {t('landingBtnBuildSystem')}
                </span>
                <span aria-hidden="true" className="text-emerald-100 group-hover:translate-x-0.5 transition-transform shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-sm text-emerald-50/90 leading-snug">
                {t('landingBtnBuildSystemDesc')}
              </p>
            </div>
          </button>

          {/* 2. Weekly Schedules */}
          <button
            type="button"
            onClick={onOpenWeeklySchedules}
            className="agro-landscape-compact-card group text-left p-6 rounded-xl bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-900 border border-slate-200 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-lg bg-slate-100 text-teal-700 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                {t('savedSystemsCountLabel')}: {operationalPlansCount}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900 whitespace-nowrap truncate">
                  {t('landingBtnWeeklySchedules')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                {t('landingBtnWeeklySchedulesDesc')}
              </p>
            </div>
          </button>

          {/* 3. Saved Protection Systems */}
          <button
            type="button"
            onClick={onOpenSavedPlans}
            className="agro-landscape-compact-card group text-left p-6 rounded-xl bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-900 border border-slate-200 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-lg bg-slate-100 text-blue-700 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                {t('savedSystemsCountLabel')}: {savedPlansCount}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900 whitespace-nowrap truncate">
                  {t('landingBtnSavedSystems')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                {t('landingBtnSavedSystemsDesc')}
              </p>
            </div>
          </button>

          {/* 4. Protection Systems Analytics */}
          <button
            type="button"
            onClick={onOpenSystemsAnalytics}
            className="agro-landscape-compact-card group text-left p-6 rounded-xl bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-900 border border-slate-200 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-lg bg-slate-100 text-slate-800 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                {savedPlansCount} {t('weeklyStatFields').toLowerCase()}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900 whitespace-nowrap truncate">
                  {t('landingBtnAnalytics')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                {t('landingBtnAnalyticsDesc')}
              </p>
            </div>
          </button>

          {/* 5. Templates */}
          <button
            type="button"
            onClick={onOpenTemplates}
            className="agro-landscape-compact-card group text-left p-6 rounded-xl bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-900 border border-slate-200 transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="p-2.5 rounded-lg bg-slate-100 text-violet-700 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.9">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
              </div>
              <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                {t('templatesCountBadge', { count: templatesCount })}
              </span>
            </div>
            <div className="mt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-slate-900 whitespace-nowrap truncate">
                  {t('landingBtnTemplates')}
                </span>
                <span aria-hidden="true" className="text-slate-400 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all shrink-0">
                  →
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                {t('landingBtnTemplatesDesc')}
              </p>
            </div>
          </button>

          {/* 6. Databases (Grouped Sandwich Dropdown Button) */}
          <div ref={dbMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsDbMenuOpen((prev) => !prev)}
              aria-expanded={isDbMenuOpen}
              aria-haspopup="menu"
              className={`agro-landscape-compact-card w-full h-full text-left p-6 rounded-xl border transition-all duration-150 flex flex-col justify-between min-h-[156px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 ${
                isDbMenuOpen
                  ? 'bg-slate-50 border-emerald-500 shadow-sm'
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
              }`}
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div className="p-2.5 rounded-lg bg-slate-100 text-emerald-700 shrink-0">
                  <MenuIcon className="w-5 h-5" />
                </div>
                <span className="text-xs font-medium text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                  {databaseItems.length} {t('databasesMenuTitle').toLowerCase()}
                </span>
              </div>
              <div className="mt-4 w-full">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-semibold text-slate-900 whitespace-nowrap truncate">
                    {t('databasesMenuTitle')}
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                      isDbMenuOpen ? 'rotate-180 text-emerald-700' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
                <p className="mt-1.5 text-sm text-slate-600 leading-snug">
                  {t('landingBtnDatabasesDesc')}
                </p>
              </div>
            </button>

            {isDbMenuOpen && (
              <div
                role="menu"
                aria-label={t('databasesMenuTitle')}
                className="agro-modal-panel absolute left-0 right-0 top-full mt-2 z-30 rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 space-y-1 max-h-[60dvh] overflow-y-auto"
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
                    className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg hover:bg-slate-50 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 min-h-[44px]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 truncate">
                        {db.title}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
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
      </div>
    </div>
  );
};

export default LandingPage;