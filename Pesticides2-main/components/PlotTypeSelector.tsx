import React from 'react';
import { PlotType } from '../types';
import { useTranslation } from '../contexts/LanguageContext';

const GardenIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mb-3 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
    </svg>
);

const FieldIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 mb-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 18.5h18" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.5v-6" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 01-3-3V9" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 12.5a3 3 0 003-3V9" />
    </svg>
);

const CalendarScheduleIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
);

const FlaskCompatibilityIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
    </svg>
);

const TemplateBookmarkIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-violet-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
    </svg>
);

const PriceDatabaseIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-emerald-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const ProductCatalogIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-lime-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
    </svg>
);

const SavedSystemsFolderIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
    </svg>
);

const AnalyticsChartIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8 text-slate-700" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.75">
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
);

interface PlotTypeSelectorProps {
  onSelectPlotType: (plotType: PlotType) => void;
  onOpenSavedPlans: () => void;
  onOpenSystemsAnalytics: () => void;
  onOpenWeeklySchedules: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenTemplates: () => void;
  onOpenPriceDb: () => void;
  onOpenProductDb: () => void;
  savedPlansCount?: number;
  compatibilityRulesCount?: number;
  templatesCount?: number;
  pricedProductsCount?: number;
  totalCatalogProductsCount?: number;
  customProductsCount?: number;
}


const PlotTypeSelector: React.FC<PlotTypeSelectorProps> = ({
  onSelectPlotType,
  onOpenSavedPlans,
  onOpenSystemsAnalytics,
  onOpenWeeklySchedules,
  onOpenCompatibilityDb,
  onOpenTemplates,
  onOpenPriceDb,
  onOpenProductDb,
  savedPlansCount = 0,
  compatibilityRulesCount = 0,
  templatesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  customProductsCount = 0,
}) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col items-center justify-center p-4 animate-fade-in w-full">
        <h2 className="text-xl md:text-2xl font-bold text-gray-800 mb-8 text-center">{t('plotSelectorTitle')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-2xl">
            <button
                onClick={() => onSelectPlotType('home')}
                className="p-8 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out transform hover:-translate-y-1 hover:border-green-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group h-48"
            >
                <div className="transition-transform duration-300 group-hover:scale-110"><GardenIcon /></div>
                <span className="text-xl font-bold text-gray-800 mb-2">{t('plotHomeTitle')}</span>
                <p className="text-gray-500 text-sm">{t('plotHomeDesc')}</p>
            </button>
            <button
                onClick={() => onSelectPlotType('field')}
                className="p-8 rounded-xl shadow-md border-2 transition-all duration-200 ease-in-out transform hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg bg-white flex flex-col items-center justify-center text-center group h-48"
            >
                 <div className="transition-transform duration-300 group-hover:scale-110"><FieldIcon /></div>
                <span className="text-xl font-bold text-gray-800 mb-2">{t('plotFieldTitle')}</span>
                <p className="text-gray-500 text-sm">{t('plotFieldDesc')}</p>
            </button>
        </div>

        {/* Separate block for Saved Protection Systems */}
        <div className="w-full max-w-2xl mt-8 p-6 rounded-2xl bg-gradient-to-br from-blue-50 via-white to-sky-50 border-2 border-blue-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-blue-100/80 border border-blue-200 flex-shrink-0">
                        <SavedSystemsFolderIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('savedSystemsBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-xs font-bold border border-blue-200 tabular-nums">
                                {t('savedSystemsCountLabel')}: {savedPlansCount}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('savedSystemsBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenSavedPlans}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('savedSystemsOpenBtn')}
                </button>
            </div>
        </div>

        {/* Separate block for Systems Analytics (Products, Quantities & Cost) */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-emerald-50/60 border-2 border-slate-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 flex-shrink-0">
                        <AnalyticsChartIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('analyticsBlockTitle')}
                            </h3>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('analyticsBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenSystemsAnalytics}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('analyticsOpenBtn')}
                </button>
            </div>
        </div>

        {/* Separate block for Weekly Spray Schedules */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-teal-50 via-white to-emerald-50 border-2 border-teal-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-teal-100/80 border border-teal-200 flex-shrink-0">
                        <CalendarScheduleIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('weeklySchedulesBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-teal-100 text-teal-800 text-xs font-bold border border-teal-200">
                                {t('savedSystemsCountLabel')}: {savedPlansCount}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('weeklySchedulesBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenWeeklySchedules}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('weeklySchedulesButton')}
                </button>
            </div>
        </div>

        {/* Separate block for Tank-Mix Compatibility Database */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-indigo-50 via-white to-violet-50 border-2 border-indigo-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-indigo-100/80 border border-indigo-200 flex-shrink-0">
                        <FlaskCompatibilityIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('compatDbBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-xs font-bold border border-indigo-200">
                                {t('compatRulesCountBadge', { count: compatibilityRulesCount })}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('compatDbBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenCompatibilityDb}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('compatDbButton')}
                </button>
            </div>
        </div>

        {/* Separate block for Protection System Templates */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-violet-50 via-white to-purple-50 border-2 border-violet-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-violet-100/80 border border-violet-200 flex-shrink-0">
                        <TemplateBookmarkIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('templatesBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 text-xs font-bold border border-violet-200">
                                {t('templatesCountBadge', { count: templatesCount })}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('templatesBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('openTemplatesBtn')}
                </button>
            </div>
        </div>

        {/* Separate block for Price Database & Store Monitoring */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-emerald-50 via-white to-green-50 border-2 border-emerald-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-emerald-100/80 border border-emerald-200 flex-shrink-0">
                        <PriceDatabaseIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('priceDbBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold border border-emerald-200 tabular-nums">
                                {t('priceDbPricedBadge', { priced: pricedProductsCount, total: totalCatalogProductsCount })}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('priceDbBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenPriceDb}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('priceDbOpenBtn')}
                </button>
            </div>
        </div>

        {/* Separate block for All Pesticides Database & Vegetable Product Parsing */}
        <div className="w-full max-w-2xl mt-4 p-6 rounded-2xl bg-gradient-to-br from-lime-50 via-white to-emerald-50 border-2 border-lime-200 shadow-sm">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-5">
                <div className="flex items-start gap-4 text-center sm:text-left flex-col sm:flex-row items-center sm:items-start">
                    <div className="p-3 rounded-xl bg-lime-100/80 border border-lime-200 flex-shrink-0">
                        <ProductCatalogIcon />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mb-1">
                            <h3 className="text-base font-bold text-gray-800">
                                {t('productDbBlockTitle')}
                            </h3>
                            <span className="px-2 py-0.5 rounded-md bg-lime-100 text-lime-800 text-xs font-bold border border-lime-200 tabular-nums">
                                {t('productDbCountBadge', { total: totalCatalogProductsCount, custom: customProductsCount })}
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            {t('productDbBlockDesc')}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onOpenProductDb}
                    className="w-full sm:w-auto px-5 py-3 rounded-xl bg-lime-600 hover:bg-lime-700 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap flex-shrink-0"
                >
                    {t('productDbOpenBtn')}
                </button>
            </div>
        </div>
    </div>
  );
};

export default PlotTypeSelector;