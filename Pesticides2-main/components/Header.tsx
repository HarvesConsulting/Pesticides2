import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { AppSection, FarmProfile, UserProfile } from '../types';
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
  stateRegistryCount?: number;
  farmProfiles?: FarmProfile[];
  activeFarmProfile?: FarmProfile | null;
  onSelectFarmProfile?: (farmId: string) => void;
  onOpenFarmManager?: () => void;
  userProfile?: UserProfile | null;
  firebaseUser?: User | null;
  isCloudAuthenticated?: boolean;
  isGoogleSigningIn?: boolean;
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
  onOpenStateRegistryDb: () => void;
  onSignInGoogle: () => Promise<User | null>;
  onOpenProfile: () => void;
  onLogout: () => void;
  onMenuClick: () => void;
  isLandscapeMode?: boolean;
  onToggleLandscapeMode?: () => void;
}

const DATABASE_SECTIONS: AppSection[] = [
  'stockDb',
  'compatibilityDb',
  'priceDb',
  'productDb',
  'stateRegistryDb',
];

const Header: React.FC<HeaderProps> = ({
  activeSection,
  canGoBack = false,
  canGoForward = false,
  savedPlansCount = 0,
  stockPositionsCount = 0,
  compatibilityRulesCount = 0,
  pricedProductsCount = 0,
  totalCatalogProductsCount = 0,
  stateRegistryCount = 13360,
  farmProfiles = [],
  activeFarmProfile = null,
  onSelectFarmProfile,
  onOpenFarmManager,
  userProfile = null,
  firebaseUser = null,
  isCloudAuthenticated = false,
  isGoogleSigningIn = false,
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
  onOpenStateRegistryDb,
  onSignInGoogle,
  onOpenProfile,
  onLogout,
  onMenuClick,
  isLandscapeMode = false,
  onToggleLandscapeMode,
}) => {
  const { t } = useTranslation();
  const [isDbDropdownOpen, setIsDbDropdownOpen] = useState(false);
  const [isFarmMenuOpen, setIsFarmMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const dbDropdownRef = useRef<HTMLDivElement | null>(null);
  const farmMenuRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [userProfile?.photoURL, firebaseUser?.photoURL]);

  useEffect(() => {
    if (!isDbDropdownOpen && !isFarmMenuOpen && !isProfileMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (dbDropdownRef.current && !dbDropdownRef.current.contains(event.target as Node)) {
        setIsDbDropdownOpen(false);
      }
      if (farmMenuRef.current && !farmMenuRef.current.contains(event.target as Node)) {
        setIsFarmMenuOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setIsProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbDropdownOpen(false);
        setIsFarmMenuOpen(false);
        setIsProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbDropdownOpen, isFarmMenuOpen, isProfileMenuOpen]);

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
    `inline-flex items-center h-16 px-0.5 text-xs xl:text-[13px] 2xl:text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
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
    {
      id: 'stateRegistryDb',
      label: t('menuStateRegistryDb'),
      count: stateRegistryCount,
      onClick: onOpenStateRegistryDb,
    },
  ];

  return (
    <header className="w-full bg-white/95 backdrop-blur-md border-b border-slate-200 sticky top-0 z-40">
      <div className="agro-app-header-bar w-full px-2.5 sm:px-4 xl:px-6 2xl:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 xl:gap-4">
        {/* Zone 1: History Back/Forward + Brand Badge + Title */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-1 lg:flex-initial min-w-0">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onBackClick}
              disabled={!canGoBack}
              aria-label={t('back')}
              title={t('back')}
              className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onForwardClick}
              disabled={!canGoForward}
              aria-label={t('forward')}
              title={t('forward')}
              className={`${
                canGoForward ? 'inline-flex' : 'hidden sm:inline-flex'
              } items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 disabled:text-slate-300 disabled:bg-white disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 sm:w-4 sm:h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          <button
            type="button"
            onClick={onHomeClick}
            title={t('headerTitle')}
            className="flex items-center gap-2 min-h-[36px] min-w-0 flex-1 lg:flex-initial text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
          >
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0 group-hover:bg-emerald-700 transition-colors">
              <svg
                className="w-4 h-4 sm:w-5 sm:h-5"
                viewBox="0 0 24 24"
                fill="currentColor"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3" />
              </svg>
            </span>
            <span className="text-xs sm:text-sm 2xl:text-base font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition-colors truncate min-w-0 lg:max-w-[115px] xl:max-w-[155px] 2xl:max-w-[205px]">
              {t('headerTitle')}
            </span>
          </button>
        </div>

        {/* Zone 2: Primary Desktop Section Navigation */}
        <nav
          aria-label={t('navGroupMain')}
          className="hidden lg:flex items-center gap-2.5 xl:gap-3.5 2xl:gap-4 shrink-0"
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

        {/* Zone 3: Active Farm Switcher + Quick Saved Systems + Language (+ Mobile Drawer Toggle) */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          {(activeFarmProfile || onOpenFarmManager) && (
            <div ref={farmMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsFarmMenuOpen((prev) => !prev)}
                aria-expanded={isFarmMenuOpen}
                aria-haspopup="menu"
                title={`${t('farmSwitcherLabel')}: ${activeFarmProfile?.farmName || t('farmSwitcherLabel')}`}
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-8 w-8 sm:w-auto sm:h-9 sm:px-2.5 rounded-lg border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 text-emerald-900 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3.5 h-3.5 text-emerald-700 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"
                  />
                </svg>
                <span className="hidden sm:inline max-w-[92px] xl:max-w-[120px] 2xl:max-w-[145px] truncate font-semibold">
                  {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`hidden sm:block w-3 h-3 text-emerald-700 transition-transform duration-150 shrink-0 ${
                    isFarmMenuOpen ? 'rotate-180' : ''
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </button>

              {isFarmMenuOpen && (
                <div
                  role="menu"
                  aria-label={t('farmProfilesTitle')}
                  className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full mt-2 sm:w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 z-50"
                >
                  <div className="px-3 py-2 border-b border-slate-100 mb-1 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-500">
                      {t('farmProfilesTitle')}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                      {farmProfiles.length}
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto space-y-0.5">
                    {farmProfiles.map((farm) => {
                      const isActive = activeFarmProfile?.id === farm.id;
                      return (
                        <button
                          key={farm.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setIsFarmMenuOpen(false);
                            onSelectFarmProfile?.(farm.id);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-sm transition-colors ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-900 font-semibold'
                              : 'text-slate-700 hover:bg-slate-50 font-medium'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate">{farm.farmName}</div>
                            {(farm.region || typeof farm.totalAreaHa === 'number') && (
                              <div className="text-[11px] text-slate-500 truncate">
                                {[
                                  farm.region,
                                  typeof farm.totalAreaHa === 'number' ? `${farm.totalAreaHa} га` : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            )}
                          </div>
                          {isActive && (
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              className="w-4 h-4 text-emerald-600 shrink-0"
                              viewBox="0 0 20 20"
                              fill="currentColor"
                            >
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {onOpenFarmManager && (
                    <>
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setIsFarmMenuOpen(false);
                          onOpenFarmManager();
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] rounded-lg text-left text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                      >
                        <span>{t('farmSwitcherManage')}</span>
                        <span aria-hidden="true">+</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenSavedPlans}
            title={`${t('navSaved')} · ${savedPlansCount}`}
            aria-label={`${t('navSaved')} (${savedPlansCount})`}
            aria-current={activeSection === 'savedSystems' ? 'page' : undefined}
            className={`inline-flex items-center gap-1 sm:gap-1.5 h-8 sm:h-9 px-1.5 sm:px-2 xl:px-2.5 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
              activeSection === 'savedSystems'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 font-semibold'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className={`w-3.5 h-3.5 md:hidden lg:inline xl:hidden shrink-0 ${activeSection === 'savedSystems' ? 'text-emerald-700' : 'text-slate-500'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            <span className="hidden md:inline lg:hidden xl:inline">{t('navSaved')}</span>
            <span className={`hidden md:inline lg:hidden xl:inline ${activeSection === 'savedSystems' ? 'text-emerald-300' : 'text-slate-300'}`} aria-hidden="true">·</span>
            <span className={`font-semibold ${activeSection === 'savedSystems' ? 'text-emerald-900' : 'text-slate-900'}`}>{savedPlansCount}</span>
          </button>

          <LanguageSwitcher />

          {!isCloudAuthenticated && (
            <button
              type="button"
              onClick={() => void onSignInGoogle().catch(() => {})}
              disabled={isGoogleSigningIn}
              title={t('headerSignInGoogleFull')}
              aria-label={t('headerSignInGoogleFull')}
              className="hidden sm:inline-flex items-center justify-center gap-1.5 h-9 w-9 2xl:w-auto 2xl:px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
              </svg>
              <span className="hidden 2xl:inline">
                {isGoogleSigningIn ? t('authSigningIn') : t('headerSignInGoogleShort')}
              </span>
            </button>
          )}

          {/* User Profile Menu */}
          <div ref={profileMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIsProfileMenuOpen((prev) => !prev)}
              aria-expanded={isProfileMenuOpen}
              aria-haspopup="menu"
              aria-label={t('profileModalTitle')}
              title={profileEmail ? `${profileName} (${profileEmail})` : profileName}
              className="inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:h-9 sm:pl-1.5 sm:pr-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
                <span
                  className={`w-6 h-6 rounded-full text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 ${
                    isCloudAuthenticated ? 'bg-emerald-600' : 'bg-slate-600'
                  }`}
                >
                  {profileInitials}
                </span>
              )}
              <span className="hidden 2xl:inline text-sm font-medium text-slate-800 max-w-[115px] truncate">
                {profileName}
              </span>
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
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
                className="fixed left-3 right-3 top-14 sm:absolute sm:left-auto sm:right-0 sm:top-full mt-2 sm:w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-1.5 z-50"
              >
                <div className="px-3 py-2.5 border-b border-slate-100 mb-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {profileName}
                  </div>
                  {isCloudAuthenticated && profileEmail ? (
                    <div className="text-xs text-slate-500 truncate mt-0.5">{profileEmail}</div>
                  ) : (
                    <div className="text-xs text-slate-500 mt-0.5">{t('profileLocalModeBadge')}</div>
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

                {isCloudAuthenticated ? (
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
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsProfileMenuOpen(false);
                      void onSignInGoogle().catch(() => {});
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
                      <path fill="#34A853" d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.04v3.14C3.05 21.19 7.21 24 12 24z" />
                      <path fill="#FBBC05" d="M5.03 14.04c-.25-.74-.39-1.54-.39-2.36 0-.82.14-1.62.39-2.36V6.18H1.04C.38 7.5 0 8.99 0 10.68s.38 3.18 1.04 4.5l3.99-1.14z" />
                      <path fill="#EA4335" d="M12 4.75c1.79 0 3.41.62 4.68 1.83l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.81 1.04 6.82l3.99 3.14c.98-2.94 3.73-5.21 6.97-5.21z" />
                    </svg>
                    <span>{t('headerSignInGoogleFull')}</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {onToggleLandscapeMode && (
            <button
              type="button"
              onClick={onToggleLandscapeMode}
              aria-pressed={isLandscapeMode}
              aria-label={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
              title={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
              className={`lg:hidden inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isLandscapeMode
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-4 h-4 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                {isLandscapeMode ? (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7 3h10a2 2 0 012 2v14a2 2 0 01-2 2H7a2 2 0 01-2-2V5a2 2 0 012-2zm5 14h.01"
                  />
                ) : (
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2zm14 5h.01"
                  />
                )}
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors shrink-0"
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