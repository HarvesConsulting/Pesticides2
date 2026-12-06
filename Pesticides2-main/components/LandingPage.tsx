import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from '../contexts/LanguageContext';
import { MenuIcon } from './icons/MenuIcon';

interface TopProductItem {
  name: string;
  activeIngredientEN: string;
  categoryLabel: string;
  categoryTone: string;
  url?: string;
}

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
  savedPlansCount?: number;
  operationalPlansCount?: number;
  templatesCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  stockPositionsCount?: number;
  totalCatalogProductsCount?: number;
  customProductsCount?: number;
  stateRegistryCount?: number;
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
  savedPlansCount = 0,
  operationalPlansCount = 0,
  templatesCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  stockPositionsCount = 0,
  totalCatalogProductsCount = 0,
  customProductsCount = 0,
  stateRegistryCount = 13360,
}) => {
  const { t, language } = useTranslation();
  const [isTickerPaused, setIsTickerPaused] = useState(false);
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

  const topProducts: TopProductItem[] = [
    { name: 'Зорвек Інкантія', activeIngredientEN: 'oxathiapiprolin + famoxadone', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700' },
    { name: 'Ридоміл Голд Р', activeIngredientEN: 'metalaxyl-m + copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700' },
    { name: 'Сігнум', activeIngredientEN: 'boscalid + pyraclostrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700' },
    { name: 'Квадріс', activeIngredientEN: 'azoxystrobin', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700' },
    { name: 'Медян Екстра', activeIngredientEN: 'copper oxychloride', categoryLabel: t('landingCatFungicidesTop'), categoryTone: 'text-blue-700' },

    { name: 'Белт', activeIngredientEN: 'flubendiamide', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700' },
    { name: 'Радіант', activeIngredientEN: 'spinetoram', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700' },
    { name: 'Проклейм', activeIngredientEN: 'emamectin benzoate', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700' },
    { name: 'Мовенто', activeIngredientEN: 'spirotetramat', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700' },
    { name: 'Кораген', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatInsecticidesTop'), categoryTone: 'text-rose-700' },

    { name: 'Зенкор', activeIngredientEN: 'metribuzin', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700' },
    { name: 'Тітус', activeIngredientEN: 'rimsulfuron', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700' },
    { name: 'Челендж', activeIngredientEN: 'aclonifen', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700' },
    { name: 'Фузілад Форте', activeIngredientEN: 'fluazifop-P-butyl', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700' },
    { name: 'Гезагард', activeIngredientEN: 'prometryn', categoryLabel: t('landingCatHerbicidesTop'), categoryTone: 'text-amber-700' },

    { name: 'Камбаліо® Смарт', activeIngredientEN: 'fluxapyroxad + pyraclostrobin', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700', url: 'https://www.cropscience.bayer.ua/Products/Fungicides/KambalioSmart' },
    { name: 'Акваті', activeIngredientEN: 'prosulfocarb', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700', url: 'https://www.syngenta.ua/akvati-800-ec-ke-novynka-vid-synhenta' },
    { name: 'Ріджбек', activeIngredientEN: 'isocycloseram', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700', url: 'https://www.corteva.com.ua/products-and-solutions/crop-protection/ridgeback.html' },
    { name: 'Вантакор', activeIngredientEN: 'chlorantraniliprole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700', url: 'https://fmc.com/ua/uk/products/insecticides/vantacor/' },
    { name: 'Міравіс® Нео', activeIngredientEN: 'azoxystrobin + pydiflumetofen + propiconazole', categoryLabel: t('landingCatNewTop'), categoryTone: 'text-violet-700', url: 'https://www.syngenta.ua/sites/g/files/kgtney1466/files/media/document/2023/12/22/%D0%BA%D0%B0%D1%82%D0%B0%D0%BB%D0%BE%D0%B3_%D0%BD%D0%BE%D0%B2%D0%B8%D0%BD%D0%BE%D0%BA_%D0%BA.pdf' },
  ];

  const handleFindPrice = (product: TopProductItem) => {
    if (product.url) {
      window.open(product.url, '_blank', 'noopener,noreferrer');
    } else {
      const query = encodeURIComponent(`${product.name} ціна купити`);
      window.open(`https://www.google.com/search?q=${query}`, '_blank', 'noopener,noreferrer');
    }
  };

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
  ];

  const renderTickerSet = (keyPrefix: string) =>
    topProducts.map((product) => {
      const displayName = language === 'uk' ? product.name : product.activeIngredientEN;
      return (
        <button
          key={`${keyPrefix}-${product.name}`}
          type="button"
          onClick={() => handleFindPrice(product)}
          title={`${product.categoryLabel}: ${displayName} — ${t('findPrice')}`}
          className="inline-flex items-center gap-2 px-4 py-1 text-sm text-slate-700 hover:text-emerald-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          <span className={`text-xs font-semibold ${product.categoryTone}`}>
            {product.categoryLabel}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="font-semibold text-slate-900 hover:text-emerald-700">{displayName}</span>
          <span className="text-xs text-slate-400">↗</span>
          <span aria-hidden="true" className="ml-3 text-slate-200">|</span>
        </button>
      );
    });

  return (
    <div className="w-full">
      {/* Running TOP Products Ticker */}
      <section
        aria-label={t('landingTopProductsLabel')}
        className="w-full bg-white border-b border-slate-200"
      >
        <div className="flex items-center">
          <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-r border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
            {t('landingTopProductsLabel')}
          </div>

          <div className="marquee-container flex-1 min-w-0 overflow-hidden py-1.5">
            <div className={`marquee-track items-center ${isTickerPaused ? 'is-paused' : ''}`}>
              <div className="flex items-center">{renderTickerSet('a')}</div>
              <div className="flex items-center" aria-hidden="true">{renderTickerSet('b')}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsTickerPaused((prev) => !prev)}
            aria-pressed={isTickerPaused}
            aria-label={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
            title={isTickerPaused ? t('landingTickerPlay') : t('landingTickerPause')}
            className="px-3.5 py-2.5 border-l border-slate-200 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 min-h-[40px]"
          >
            {isTickerPaused ? '▶' : '❚❚'}
          </button>
        </div>
      </section>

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