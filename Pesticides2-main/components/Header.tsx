import React, { useEffect, useRef, useState } from 'react';
import { AppSection } from '../types';
import { MenuIcon } from './icons/MenuIcon';
import LanguageSwitcher from './LanguageSwitcher';
import { useTranslation } from '../contexts/LanguageContext';

interface HeaderProps {
  activeSection: AppSection;
  savedPlansCount?: number;
  stockPositionsCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  totalCatalogProductsCount?: number;
  onHomeClick: () => void;
  onOpenBuilder: () => void;
  onOpenSchedules: () => void;
  onOpenAnalytics: () => void;
  onOpenTemplates: () => void;
  onOpenSavedPlans: () => void;
  onOpenStockDb: () => void;
  onOpenCompatibilityDb: () => void;
  onOpenPriceDb: () => void;
  onOpenProductDb: () => void;
  onMenuClick: () => void;
}

const DATABASE_SECTIONS: AppSection[] = ['stockDb', 'compatibilityDb', 'priceDb', 'productDb'];

const Header: React.FC<HeaderProps> = ({
  activeSection,
  savedPlansCount = 0,
  stockPositionsCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  onHomeClick,
  onOpenBuilder,
  onOpenSchedules,
  onOpenAnalytics,
  onOpenTemplates,
  onOpenSavedPlans,
  onOpenStockDb,
  onOpenCompatibilityDb,
  onOpenPriceDb,
  onOpenProductDb,
  onMenuClick,
}) => {
  const { t } = useTranslation();
  const [isDbDropdownOpen, setIsDbDropdownOpen] = useState(false);
  const dbDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isDbDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dbDropdownRef.current && !dbDropdownRef.current.contains(event.target as Node)) {
        setIsDbDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbDropdownOpen]);

  const isInDatabase = DATABASE_SECTIONS.includes(activeSection);
  const isInSchedules = activeSection === 'operational' || activeSection === 'weeklySchedules';

  const navLinkCls = (isActive: boolean) =>
    `inline-flex items-center min-h-[40px] px-1 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-t ${
      isActive
        ? 'border-emerald-600 text-emerald-700 font-semibold'
        : 'border-transparent text-slate-600 hover:text-slate-900 font-medium'
    }`;

  const dbItems: Array<{
    id: AppSection;
    label: string;
    count: number;
    onClick: () => void;
  }> = [
    { id: 'stockDb', label: t('menuStockDb'), count: stockPositionsCount, onClick: onOpenStockDb },
    {
      id: 'compatibilityDb',
      label: t('menuCompatibilityDb'),
      count: compatibilityRulesCount,
      onClick: onOpenCompatibilityDb,
    },
    { id: 'priceDb', label: t('menuPriceDb'), count: pricedProductsCount, onClick: onOpenPriceDb },
    {
      id: 'productDb',
      label: t('menuProductDb'),
      count: totalCatalogProductsCount,
      onClick: onOpenProductDb,
    },
  ];

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40">
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={onHomeClick}
          className="flex items-center gap-2.5 min-h-[40px] text-left group whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
        >
          <svg
            className="w-7 h-7 text-emerald-600 group-hover:scale-105 transition-transform duration-200 shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
          </svg>
          <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors whitespace-nowrap">
            {t('headerTitle')}
          </span>
        </button>

        {/* Zone 2: Primary Desktop Section Navigation */}
        <nav
          aria-label={t('navGroupMain')}
          className="hidden xl:flex items-center gap-6"
        >
          <button
            type="button"
            onClick={onHomeClick}
            className={navLinkCls(activeSection === 'landing')}
            aria-current={activeSection === 'landing' ? 'page' : undefined}
          >
            {t('menuHome')}
          </button>
          <button
            type="button"
            onClick={onOpenBuilder}
            className={navLinkCls(activeSection === 'builder')}
            aria-current={activeSection === 'builder' ? 'page' : undefined}
          >
            {t('navBuilder')}
          </button>
          <button
            type="button"
            onClick={onOpenSchedules}
            className={navLinkCls(isInSchedules)}
            aria-current={isInSchedules ? 'page' : undefined}
          >
            {t('navSchedules')}
          </button>
          <button
            type="button"
            onClick={onOpenAnalytics}
            className={navLinkCls(activeSection === 'systemsAnalytics')}
            aria-current={activeSection === 'systemsAnalytics' ? 'page' : undefined}
          >
            {t('navAnalytics')}
          </button>
          <button
            type="button"
            onClick={onOpenTemplates}
            className={navLinkCls(activeSection === 'templates')}
            aria-current={activeSection === 'templates' ? 'page' : undefined}
          >
            {t('landingBtnTemplates')}
          </button>

          <div ref={dbDropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setIsDbDropdownOpen((prev) => !prev)}
              aria-expanded={isDbDropdownOpen}
              aria-haspopup="menu"
              className={`${navLinkCls(isInDatabase)} gap-1`}
            >
              <span>{t('databasesMenuTitle')}</span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isDbDropdownOpen ? 'rotate-180 text-emerald-700' : 'text-slate-400'
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {isDbDropdownOpen && (
              <div
                role="menu"
                aria-label={t('databasesMenuTitle')}
                className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 z-50"
              >
                {dbItems.map((item) => {
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsDbDropdownOpen(false);
                        item.onClick();
                      }}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[42px] rounded-lg text-left text-sm transition-colors ${
                        active
                          ? 'bg-emerald-50 text-emerald-800 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="text-xs text-slate-500 tabular-nums shrink-0">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Quick Saved Systems + Language + Full Drawer Menu */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSavedPlans}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <span>{t('navSaved')}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-blue-700 font-bold">{savedPlansCount}</span>
          </button>

          <LanguageSwitcher />

          <button
            type="button"
            onClick={onMenuClick}
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] p-2 rounded-lg text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors"
            aria-label={t('openMenu')}
          >
            <MenuIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
};

export default Header;