import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AppSection, UserProfile } from '../types';
import { MenuIcon } from './icons/MenuIcon';
import LanguageSwitcher from './LanguageSwitcher';
import { useTranslation } from '../contexts/LanguageContext';

interface HeaderProps {
  activeSection: AppSection;
  canGoBack?: boolean;
  canGoForward?: boolean;
  savedPlansCount?: number;
  stockPositionsCount?: number;
  compatibilityRulesCount?: number;
  pricedProductsCount?: number;
  totalCatalogProductsCount?: number;
  userProfile?: UserProfile | null;
  firebaseUser?: User | null;
  onBackClick?: () => void;
  onForwardClick?: () => void;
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
  onOpenProfile: () => void;
  onLogout: () => void;
  onMenuClick: () => void;
}

const DATABASE_SECTIONS: AppSection[] = ['stockDb', 'compatibilityDb', 'priceDb', 'productDb'];

const Header: React.FC<HeaderProps> = ({
  activeSection,
  canGoBack = false,
  canGoForward = false,
  savedPlansCount = 0,
  stockPositionsCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  userProfile = null,
  firebaseUser = null,
  onBackClick,
  onForwardClick,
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
  onOpenProfile,
  onLogout,
  onMenuClick,
}) => {
  const { t } = useTranslation();
  const [isDbDropdownOpen, setIsDbDropdownOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dbDropdownRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [userProfile?.photoURL, firebaseUser?.photoURL]);

  useEffect(() => {
    if (!isDbDropdownOpen && !isProfileMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dbDropdownRef.current && !dbDropdownRef.current.contains(event.target as Node)) {
        setIsDbDropdownOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbDropdownOpen(false);
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbDropdownOpen, isProfileMenuOpen]);

  const profileName =
    userProfile?.displayName ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    'Агроном';
  const profileEmail = userProfile?.email || firebaseUser?.email || '';
  const profilePhoto = !avatarFailed
    ? userProfile?.photoURL || firebaseUser?.photoURL || ''
    : '';
  const profileInitials = profileName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase() || 'A';

  const isInDatabase = DATABASE_SECTIONS.includes(activeSection);
  const isInSchedules = activeSection === 'operational' || activeSection === 'weeklySchedules';

  const navLinkCls = (isActive: boolean) =>
    `inline-flex items-center h-16 px-0.5 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
      isActive
        ? 'border-emerald-600 text-slate-900 font-semibold'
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
      <div className="w-full px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 lg:gap-6">
        {/* Zone 1: History Back/Forward + Brand Badge + Title */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBackClick}
              disabled={!canGoBack}
              aria-label={t('back')}
              title={t('back')}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onForwardClick}
              disabled={!canGoForward}
              aria-label={t('forward')}
              title={t('forward')}
              className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            onClick={onHomeClick}
            title={t('headerTitle')}
            className="flex items-center gap-2.5 min-h-[40px] min-w-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0 group-hover:bg-emerald-700 transition-colors">
              <svg
                className="w-5 h-5"
                viewBox="0 0 24 24"
                fill="currentColor"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
              </svg>
            </span>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors truncate max-w-[160px] sm:max-w-[230px] xl:max-w-[260px]">
              {t('headerTitle')}
            </span>
          </button>
        </div>

        {/* Zone 2: Primary Desktop Section Navigation */}
        <nav
          aria-label={t('navGroupMain')}
          className="hidden lg:flex items-center gap-5 xl:gap-6"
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

        {/* Zone 3: Quick Saved Systems + Language (+ Mobile Drawer Toggle) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSavedPlans}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <span>{t('navSaved')}</span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="text-slate-900 font-semibold">{savedPlansCount}</span>
          </button>

          <LanguageSwitcher />

          {/* User Profile Menu */}
          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileMenuOpen((prev) => !prev)}
              aria-expanded={isProfileMenuOpen}
              aria-haspopup="menu"
              aria-label={t('profileModalTitle')}
              title={profileEmail ? `${profileName} (${profileEmail})` : profileName}
              className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              {profilePhoto ? (
                <img
                  src={profilePhoto}
                  alt={profileName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-6 h-6 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                  {profileInitials}
                </span>
              )}
              <span className="hidden sm:inline text-sm font-medium text-slate-800 max-w-[120px] xl:max-w-[160px] truncate">
                {profileName}
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
                  isProfileMenuOpen ? 'rotate-180 text-emerald-700' : ''
                }`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2.2"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {isProfileMenuOpen && (
              <div
                role="menu"
                aria-label={t('profileModalTitle')}
                className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 z-50"
              >
                <div className="px-3 py-2.5 border-b border-slate-100 mb-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {profileName}
                  </div>
                  {profileEmail && (
                    <div className="text-xs text-slate-500 truncate mt-0.5">{profileEmail}</div>
                  )}
                  {userProfile?.farmName && (
                    <div className="text-xs text-emerald-700 font-medium truncate mt-1">
                      {userProfile.farmName}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    onOpenProfile();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-slate-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                  <span>{t('profileMenuMyProfile')}</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsProfileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>{t('profileMenuSignOut')}</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors"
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