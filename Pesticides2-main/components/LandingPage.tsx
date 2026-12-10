import React from 'react';
import {
  OperationalPlan,
  ProcurementRequest,
  ProductStockEntry,
  SavedPlan,
  TankMixCompatibilityDatabase,
} from '../types';
import { useTranslation } from '../contexts/LanguageContext';
import HomeOperationalPulse from './HomeOperationalPulse';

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
  operationalPlans?: OperationalPlan[];
  savedPlans?: SavedPlan[];
  productStock?: ProductStockEntry[];
  procurementRequests?: ProcurementRequest[];
  compatibilityDb?: TankMixCompatibilityDatabase;
}

const LandingPage: React.FC<LandingPageProps> = ({
  onStartBuilder,
  onOpenSystemsAnalytics,
  onOpenWeeklySchedules,
  onOpenStockDb,
  savedPlansCount = 0,
  operationalPlansCount = 0,
  operationalPlans = [],
  savedPlans = [],
  productStock = [],
  procurementRequests = [],
  compatibilityDb,
}) => {
  const { t } = useTranslation();

  return (
    <div className="w-full">
      {/* Main Start Workspace */}
      <div className="agro-safe-x agro-landscape-compact-section max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 pb-20 space-y-5">
        {/* 3 Main Action Cards */}
        <div className="agro-landscape-grid-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {/* 1. Build Protection System (Primary CTA) */}
          <button
            type="button"
            data-tour="landing-build-btn"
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

          {/* 3. Protection Systems Analytics */}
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
        </div>

        {/* Upcoming 7-Day Operational Pulse */}
        {compatibilityDb && (
          <HomeOperationalPulse
            operationalPlans={operationalPlans}
            savedPlans={savedPlans}
            productStock={productStock}
            procurementRequests={procurementRequests}
            compatibilityDb={compatibilityDb}
            onOpenSchedules={onOpenWeeklySchedules}
            onOpenStockDb={onOpenStockDb}
          />
        )}
      </div>
    </div>
  );
};

export default LandingPage;