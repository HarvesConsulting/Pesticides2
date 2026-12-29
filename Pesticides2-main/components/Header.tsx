import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import { AppSection, FarmProfile, UserProfile } from '../types';
import { ActiveBuilderDraftInfo } from './CollectiveAgronomistPage';
import { OnboardingGuideMode } from './OnboardingGuideOverlay';
import { MenuIcon } from './icons/MenuIcon';
import LanguageSwitcher from './LanguageSwitcher';
import { useTranslation } from '../contexts/LanguageContext';

interface HeaderProps {
  activeSection: AppSection;
  canGoBack?: boolean;
  canGoForward?: boolean;
  savedPlansCount?: number;
  fieldsCount?: number;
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
  farmProfiles?: FarmProfile[];
  activeFarmProfile?: FarmProfile | null;
  onSelectFarmProfile?: (farmId: string) => void;
  onRenameFarmProfile?: (farm: FarmProfile, newName: string) => Promise<void>;
  onOpenFarmManager?: () => void;
  userProfile?: UserProfile | null;
  firebaseUser?: User | null;
  isCloudAuthenticated?: boolean;
  isGoogleSigningIn?: boolean;
  onBackClick?: () => void;
  onForwardClick?: () => void;
  onHomeClick: () => void;
  onOpenFields?: () => void;
  onOpenCrops: () => void;
  onOpenBuilder: () => void;
  onOpenSchedules: () => void;
  onOpenAnalytics: () => void;
  onOpenTemplates: () => void;
  onOpenSavedPlans: () => void;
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
  onOpenChat: () => void;
  showChatIntroBeacon?: boolean;
  onOpenAbout: () => void;
  onSignInGoogle: () => Promise<User | null>;
  onOpenProfile: () => void;
  onLogout: () => void;
  onMenuClick: () => void;
  isLandscapeMode?: boolean;
  onToggleLandscapeMode?: () => void;
  isDarkMode?: boolean;
  onToggleThemeMode?: () => void;
  activeBuilderDraft?: ActiveBuilderDraftInfo | null;
  onStartOnboardingGuide?: (mode: OnboardingGuideMode) => void;
  isAdmin?: boolean;
  adminUniqueUsersCount?: number | null;
  adminActiveUsers30dCount?: number | null;
  isLoadingAdminStats?: boolean;
  adminStatsError?: string | null;
  onRefreshAdminStats?: () => void;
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

const Header: React.FC<HeaderProps> = ({
  activeSection,
  canGoBack = false,
  canGoForward = false,
  savedPlansCount = 0,
  fieldsCount = 0,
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
  farmProfiles = [],
  activeFarmProfile = null,
  onSelectFarmProfile,
  onRenameFarmProfile,
  onOpenFarmManager,
  userProfile = null,
  firebaseUser = null,
  isCloudAuthenticated = false,
  isGoogleSigningIn = false,
  onBackClick,
  onForwardClick,
  onHomeClick,
  onOpenFields,
  onOpenCrops,
  onOpenBuilder,
  onOpenSchedules,
  onOpenAnalytics,
  onOpenTemplates,
  onOpenSavedPlans,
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
  onOpenChat,
  showChatIntroBeacon = false,
  onOpenAbout,
  onSignInGoogle,
  onOpenProfile,
  onLogout,
  onMenuClick,
  isLandscapeMode = false,
  onToggleLandscapeMode,
  isDarkMode = false,
  onToggleThemeMode,
  activeBuilderDraft = null,
  onStartOnboardingGuide,
  isAdmin = false,
  adminUniqueUsersCount = null,
  adminActiveUsers30dCount = null,
  isLoadingAdminStats = false,
  adminStatsError = null,
  onRefreshAdminStats,
}) => {
  const { t, language } = useTranslation();
  const [isDbDropdownOpen, setIsDbDropdownOpen] = useState(false);
  const [isFarmMenuOpen, setIsFarmMenuOpen] = useState(false);
  const [renamingFarmId, setRenamingFarmId] = useState<string | null>(null);
  const [renameFarmValue, setRenameFarmValue] = useState('');
  const [isRenamingFarm, setIsRenamingFarm] = useState(false);
  const [renameFarmError, setRenameFarmError] = useState<string | null>(null);
  const [isGuideMenuOpen, setIsGuideMenuOpen] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [desktopFarmPos, setDesktopFarmPos] = useState<{ top: number; left: number } | null>(null);
  const [dbDropdownPos, setDbDropdownPos] = useState<{ top: number; left: number } | null>(null);
  const [chatBeaconPos, setChatBeaconPos] = useState<{ top: number; left: number } | null>(null);
  const navScrollRef = useRef<HTMLElement | null>(null);
  const dbDropdownRef = useRef<HTMLDivElement | null>(null);
  const dbDropdownPortalRef = useRef<HTMLDivElement | null>(null);
  const dbDropdownCloseTimerRef = useRef<number | null>(null);
  const desktopFarmMenuRef = useRef<HTMLDivElement | null>(null);
  const desktopFarmPortalRef = useRef<HTMLDivElement | null>(null);
  const mobileFarmMenuRef = useRef<HTMLDivElement | null>(null);
  const chatButtonWrapRef = useRef<HTMLDivElement | null>(null);
  const guideMenuRef = useRef<HTMLDivElement | null>(null);

  const computePortalMenuPos = useCallback(
    (triggerEl: HTMLElement | null, menuWidth: number): { top: number; left: number } | null => {
      if (!triggerEl) return null;
      const rect = triggerEl.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return null;
      const navEl = navScrollRef.current;
      if (navEl) {
        const navRect = navEl.getBoundingClientRect();
        if (rect.right <= navRect.left + 4 || rect.left >= navRect.right - 4) {
          return null;
        }
      }
      const margin = 12;
      const maxLeft = Math.max(margin, window.innerWidth - menuWidth - margin);
      const left = Math.min(Math.max(margin, rect.left), maxLeft);
      return { top: rect.bottom, left };
    },
    []
  );

  const updateNavScrollState = useCallback(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const maxScrollLeft = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 2);
    setCanScrollRight(maxScrollLeft - el.scrollLeft > 2);
  }, []);

  const updateFloatingPositions = useCallback(() => {
    if (isFarmMenuOpen) {
      setDesktopFarmPos(computePortalMenuPos(desktopFarmMenuRef.current, 320));
    }
    if (isDbDropdownOpen) {
      setDbDropdownPos(computePortalMenuPos(dbDropdownRef.current, 288));
    }
    if (showChatIntroBeacon && chatButtonWrapRef.current) {
      const rect = chatButtonWrapRef.current.getBoundingClientRect();
      const navEl = navScrollRef.current;
      if (rect.width > 0 && rect.height > 0 && navEl) {
        const navRect = navEl.getBoundingClientRect();
        if (rect.right > navRect.left + 8 && rect.left < navRect.right - 8) {
          setChatBeaconPos({ top: rect.top + 3, left: rect.left + rect.width / 2 });
        } else {
          setChatBeaconPos(null);
        }
      } else {
        setChatBeaconPos(null);
      }
    }
  }, [computePortalMenuPos, isDbDropdownOpen, isFarmMenuOpen, showChatIntroBeacon]);

  const scrollNavBy = useCallback((direction: 'left' | 'right') => {
    const el = navScrollRef.current;
    if (!el) return;
    const step = Math.max(180, Math.round(el.clientWidth * 0.6));
    el.scrollBy({
      left: direction === 'left' ? -step : step,
      behavior: 'smooth',
    });
  }, []);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;

    updateNavScrollState();

    const handleScroll = () => {
      updateNavScrollState();
      updateFloatingPositions();
    };

    const handleWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(event.deltaY) > Math.abs(event.deltaX) && event.deltaY !== 0) {
        event.preventDefault();
        el.scrollLeft += event.deltaY;
      }
    };

    el.addEventListener('scroll', handleScroll, { passive: true });
    el.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('resize', handleScroll);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(handleScroll);
      resizeObserver.observe(el);
    }

    return () => {
      el.removeEventListener('scroll', handleScroll);
      el.removeEventListener('wheel', handleWheel);
      window.removeEventListener('resize', handleScroll);
      resizeObserver?.disconnect();
    };
  }, [
    updateNavScrollState,
    updateFloatingPositions,
    language,
    activeFarmProfile?.farmName,
    fieldsCount,
    savedPlansCount,
    activeSection,
    onOpenFields,
  ]);

  useEffect(() => {
    const el = navScrollRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-active-nav="true"]');
    if (!activeEl) return;
    const elRect = el.getBoundingClientRect();
    const itemRect = activeEl.getBoundingClientRect();
    const edgePadding = 40;
    if (itemRect.left < elRect.left + edgePadding) {
      el.scrollBy({ left: itemRect.left - elRect.left - edgePadding, behavior: 'smooth' });
    } else if (itemRect.right > elRect.right - edgePadding) {
      el.scrollBy({ left: itemRect.right - elRect.right + edgePadding, behavior: 'smooth' });
    }
  }, [activeSection]);

  useEffect(() => {
    if (!isFarmMenuOpen && !isDbDropdownOpen && !showChatIntroBeacon) {
      setDesktopFarmPos(null);
      setDbDropdownPos(null);
      setChatBeaconPos(null);
      return;
    }
    updateFloatingPositions();
    const handleViewportChange = () => updateFloatingPositions();
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);
    return () => {
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isFarmMenuOpen, isDbDropdownOpen, showChatIntroBeacon, updateFloatingPositions]);

  const openDbDropdownOnHover = () => {
    if (dbDropdownCloseTimerRef.current !== null) {
      window.clearTimeout(dbDropdownCloseTimerRef.current);
      dbDropdownCloseTimerRef.current = null;
    }
    setDbDropdownPos(computePortalMenuPos(dbDropdownRef.current, 288));
    setIsDbDropdownOpen(true);
  };

  const closeDbDropdownWithDelay = () => {
    if (dbDropdownCloseTimerRef.current !== null) {
      window.clearTimeout(dbDropdownCloseTimerRef.current);
    }
    dbDropdownCloseTimerRef.current = window.setTimeout(() => {
      setIsDbDropdownOpen(false);
      dbDropdownCloseTimerRef.current = null;
    }, 140);
  };

  useEffect(() => {
    return () => {
      if (dbDropdownCloseTimerRef.current !== null) {
        window.clearTimeout(dbDropdownCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isDbDropdownOpen && !isFarmMenuOpen && !isGuideMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedInsideDb =
        (dbDropdownRef.current && dbDropdownRef.current.contains(target)) ||
        (dbDropdownPortalRef.current && dbDropdownPortalRef.current.contains(target));
      if (!clickedInsideDb) {
        setIsDbDropdownOpen(false);
      }
      const clickedInsideFarmMenu =
        (desktopFarmMenuRef.current && desktopFarmMenuRef.current.contains(target)) ||
        (desktopFarmPortalRef.current && desktopFarmPortalRef.current.contains(target)) ||
        (mobileFarmMenuRef.current && mobileFarmMenuRef.current.contains(target));
      if (!clickedInsideFarmMenu) {
        setIsFarmMenuOpen(false);
      }
      if (guideMenuRef.current && !guideMenuRef.current.contains(target)) {
        setIsGuideMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsDbDropdownOpen(false);
        setIsFarmMenuOpen(false);
        setIsGuideMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isDbDropdownOpen, isFarmMenuOpen, isGuideMenuOpen]);

  useEffect(() => {
    if (!isFarmMenuOpen) {
      setRenamingFarmId(null);
      setRenameFarmValue('');
      setRenameFarmError(null);
    }
  }, [isFarmMenuOpen]);

  const startRenamingFarm = (farm: FarmProfile) => {
    setRenamingFarmId(farm.id);
    setRenameFarmValue(farm.farmName);
    setRenameFarmError(null);
  };

  const cancelRenamingFarm = () => {
    setRenamingFarmId(null);
    setRenameFarmValue('');
    setRenameFarmError(null);
  };

  const submitRenameFarm = async (farm: FarmProfile) => {
    const trimmed = renameFarmValue.trim();
    if (!trimmed) {
      setRenameFarmError(
        language === 'uk' ? 'Введіть назву господарства' : 'Enter a farm name'
      );
      return;
    }
    if (trimmed === farm.farmName.trim()) {
      cancelRenamingFarm();
      return;
    }
    if (!onRenameFarmProfile) {
      cancelRenamingFarm();
      return;
    }
    setIsRenamingFarm(true);
    setRenameFarmError(null);
    try {
      await onRenameFarmProfile(farm, trimmed);
      cancelRenamingFarm();
    } catch (error) {
      console.error('Failed to rename farm profile:', error);
      setRenameFarmError(
        language === 'uk'
          ? 'Не вдалося зберегти назву. Спробуйте ще раз.'
          : 'Could not save the name. Please try again.'
      );
    } finally {
      setIsRenamingFarm(false);
    }
  };

  const farmListForMenu =
    farmProfiles.length > 0
      ? farmProfiles
      : activeFarmProfile
        ? [activeFarmProfile]
        : [];

  const renderFarmDropdownContent = () => (
    <>
      <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          {t('farmProfilesTitle')}
        </span>
        <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
          {farmListForMenu.length}
        </span>
      </div>

      <div className="max-h-64 overflow-y-auto space-y-1">
        {farmListForMenu.map((farm) => {
          const isActive = activeFarmProfile?.id === farm.id;
          const isEditingThis = renamingFarmId === farm.id;

          if (isEditingThis) {
            return (
              <div
                key={farm.id}
                className="px-2 py-2 rounded-lg bg-slate-50 dark:bg-[#0e1526] border border-emerald-300 dark:border-emerald-500/50 space-y-1.5"
              >
                <input
                  type="text"
                  autoFocus
                  value={renameFarmValue}
                  onChange={(e) => {
                    setRenameFarmValue(e.target.value);
                    if (renameFarmError) setRenameFarmError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      void submitRenameFarm(farm);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      cancelRenamingFarm();
                    }
                  }}
                  maxLength={100}
                  disabled={isRenamingFarm}
                  placeholder={
                    language === 'uk' ? 'Назва господарства' : 'Farm name'
                  }
                  className="w-full px-2.5 py-1.5 text-sm rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#162033] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {renameFarmError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {renameFarmError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={cancelRenamingFarm}
                    disabled={isRenamingFarm}
                    className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700/60 transition-colors"
                  >
                    {language === 'uk' ? 'Скасувати' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void submitRenameFarm(farm)}
                    disabled={isRenamingFarm}
                    className="px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 transition-colors"
                  >
                    {isRenamingFarm
                      ? language === 'uk'
                        ? 'Збереження...'
                        : 'Saving...'
                      : language === 'uk'
                        ? 'Зберегти'
                        : 'Save'}
                  </button>
                </div>
              </div>
            );
          }

          return (
            <div
              key={farm.id}
              className={`group flex items-center gap-1 rounded-lg transition-colors ${
                isActive
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsFarmMenuOpen(false);
                  onSelectFarmProfile?.(farm.id);
                }}
                className={`flex-1 min-w-0 flex items-center justify-between gap-2 pl-3 pr-1.5 py-2 rounded-lg text-left text-sm ${
                  isActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate">{farm.farmName}</div>
                  {(farm.region || typeof farm.totalAreaHa === 'number') && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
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
                    className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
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

              {onRenameFarmProfile && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    startRenamingFarm(farm);
                  }}
                  title={
                    language === 'uk'
                      ? 'Змінити назву господарства'
                      : 'Rename farm'
                  }
                  aria-label={
                    language === 'uk'
                      ? `Змінити назву ${farm.farmName}`
                      : `Rename ${farm.farmName}`
                  }
                  className="mr-1.5 inline-flex items-center justify-center w-7 h-7 rounded-md text-slate-400 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-500/20 transition-colors shrink-0"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
                    />
                  </svg>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {onOpenFarmManager && (
        <>
          <div className="my-1 border-t border-slate-100 dark:border-slate-800" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setIsFarmMenuOpen(false);
              onOpenFarmManager();
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[38px] rounded-lg text-left text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 transition-colors"
          >
            <span>{t('farmSwitcherManage')}</span>
            <span aria-hidden="true">+</span>
          </button>
        </>
      )}
    </>
  );

  const isInDatabase = DATABASE_SECTIONS.includes(activeSection);
  const isInSchedules = activeSection === 'operational' || activeSection === 'weeklySchedules';

  const navTabCls = (isActive: boolean) =>
    `inline-flex items-center h-11 px-0.5 text-[13.5px] whitespace-nowrap shrink-0 border-b-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
      isActive
        ? 'border-emerald-700 dark:border-emerald-400 text-emerald-900 dark:text-emerald-300 font-semibold'
        : 'border-transparent text-slate-700 dark:text-slate-300 hover:text-emerald-950 dark:hover:text-white font-medium'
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
      id: 'threatsDb',
      label: t('menuThreatsDb'),
      count: threatsDbCount,
      onClick: onOpenThreatsDb,
    },
    {
      id: 'diseasesDb',
      label: t('menuDiseasesDb'),
      count: diseasesDbCount,
      onClick: onOpenDiseasesDb,
    },
    {
      id: 'pestsDb',
      label: t('menuPestsDb'),
      count: pestsDbCount,
      onClick: onOpenPestsDb,
    },
    {
      id: 'weedsDb',
      label: t('menuWeedsDb'),
      count: weedsDbCount,
      onClick: onOpenWeedsDb,
    },
    {
      id: 'stateRegistryDb',
      label: t('menuStateRegistryDb'),
      count: stateRegistryCount,
      onClick: onOpenStateRegistryDb,
    },
    {
      id: 'euRegistryDb',
      label: t('menuEuRegistryDb'),
      count: euRegistryCount,
      onClick: onOpenEuRegistryDb,
    },
  ];

  return (
    <>
      <header className="w-full bg-emerald-100/95 dark:bg-[#0d1f1c]/95 backdrop-blur-md sticky top-0 z-40 transition-colors">
        {/* ROW 1: Brand + Global Actions */}
        <div className="border-b border-emerald-200/80 dark:border-emerald-900/60">
          <div className="agro-app-header-bar max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 h-13 sm:h-14 flex items-center justify-between gap-2 sm:gap-4">
            {/* Left: History + Shield Mark + Full Title */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onBackClick}
                  disabled={!canGoBack}
                  aria-label={t('back')}
                  title={t('back')}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white disabled:text-slate-300 dark:disabled:text-slate-600 disabled:bg-white dark:disabled:bg-[#121a2b] disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
                  className={`${
                    canGoForward ? 'inline-flex' : 'hidden sm:inline-flex'
                  } items-center justify-center w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white disabled:text-slate-300 dark:disabled:text-slate-600 disabled:bg-white dark:disabled:bg-[#121a2b] disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600`}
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
                className="flex items-center gap-2.5 min-h-[36px] min-w-0 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-lg"
              >
                <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0 group-hover:bg-emerald-700 transition-colors">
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
                <span className="text-sm sm:text-base lg:text-[17px] font-bold tracking-tight text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors truncate">
                  {t('headerTitle')}
                </span>
              </button>
            </div>

            {/* Right: Admin Users | Settings (includes Cloud) | Theme Toggle | Language (+ Mobile Menu) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={onRefreshAdminStats}
                  title={
                    adminStatsError
                      ? adminStatsError
                      : language === 'uk'
                        ? `Профілів у спільній БД: ${
                            adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                          }${
                            adminActiveUsers30dCount !== null
                              ? ` · Вхід за 30 днів: ${adminActiveUsers30dCount}`
                              : ''
                          } (відкрити статистику)`
                        : `Profiles in shared DB: ${
                            adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                          }${
                            adminActiveUsers30dCount !== null
                              ? ` · Profile login (30d): ${adminActiveUsers30dCount}`
                              : ''
                          } (open statistics)`
                  }
                  aria-label={
                    language === 'uk'
                      ? `Профілів у спільній БД: ${
                          adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                        }`
                      : `Profiles in shared DB: ${
                          adminUniqueUsersCount !== null ? adminUniqueUsersCount : '—'
                        }`
                  }
                  className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/60 dark:bg-emerald-500/10 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 tabular-nums disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 ${
                      isLoadingAdminStats ? 'animate-pulse' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                  </svg>
                  <span className="hidden xl:inline text-slate-600 dark:text-slate-300">
                    {language === 'uk' ? 'Користувачі' : 'Users'}
                  </span>
                  <span className="hidden xl:inline text-slate-300 dark:text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    {isLoadingAdminStats && adminUniqueUsersCount === null
                      ? '…'
                      : adminUniqueUsersCount !== null
                        ? adminUniqueUsersCount.toLocaleString(language === 'uk' ? 'uk-UA' : 'en-US')
                        : '—'}
                  </span>
                </button>
              )}

              {!isCloudAuthenticated && (
                <button
                  type="button"
                  onClick={() => void onSignInGoogle()}
                  disabled={isGoogleSigningIn}
                  className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 disabled:opacity-60 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                >
                  {isGoogleSigningIn ? (
                    <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin shrink-0" />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-white flex items-center justify-center shrink-0">
                      <svg className="w-3 h-3" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 01-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0012 24z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.29 14.29A7.22 7.22 0 014.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 000 12c0 1.94.46 3.77 1.29 5.39l4-3.1z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 001.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                        />
                      </svg>
                    </span>
                  )}
                  <span className="md:hidden">
                    {isGoogleSigningIn
                      ? language === 'uk'
                        ? 'Вхід…'
                        : 'Signing in…'
                      : language === 'uk'
                        ? 'Увійти'
                        : 'Sign in'}
                  </span>
                  <span className="hidden md:inline">
                    {isGoogleSigningIn
                      ? language === 'uk'
                        ? 'Вхід…'
                        : 'Signing in…'
                      : language === 'uk'
                        ? 'Увійти через Google'
                        : 'Sign in with Google'}
                  </span>
                </button>
              )}

              {/* Settings Button (opens Profile, Cloud & Workspace settings) */}
              <button
                type="button"
                onClick={onOpenProfile}
                title={t('headerSettingsLabel')}
                aria-label={t('headerSettingsLabel')}
                className="inline-flex items-center gap-1.5 h-8 sm:h-9 px-2 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] hover:bg-slate-50 dark:hover:bg-[#1e2a42] text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
                  />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span className="hidden sm:inline">{t('headerSettingsLabel')}</span>
              </button>

              {/* Night / Light Theme Toggle (matching Frai placement directly left of LanguageSwitcher) */}
              {onToggleThemeMode && (
                <button
                  type="button"
                  onClick={onToggleThemeMode}
                  aria-pressed={isDarkMode}
                  aria-label={
                    isDarkMode
                      ? language === 'uk'
                        ? 'Увімкнути світлий режим'
                        : 'Switch to light mode'
                      : language === 'uk'
                        ? 'Увімкнути нічний режим'
                        : 'Switch to dark mode'
                  }
                  title={
                    isDarkMode
                      ? language === 'uk'
                        ? 'Увімкнути світлий режим'
                        : 'Switch to light mode'
                      : language === 'uk'
                        ? 'Увімкнути нічний режим'
                        : 'Switch to dark mode'
                  }
                  className={`inline-flex items-center justify-center h-8 w-8 sm:h-9 sm:w-9 rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isDarkMode
                      ? 'border-slate-700/80 bg-[#162033] text-amber-300 hover:bg-[#1e2a42] hover:text-amber-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  {isDarkMode ? (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                  ) : (
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
                      />
                    </svg>
                  )}
                </button>
              )}

              <LanguageSwitcher />

              {onToggleLandscapeMode && (
                <button
                  type="button"
                  onClick={onToggleLandscapeMode}
                  aria-pressed={isLandscapeMode}
                  aria-label={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
                  title={isLandscapeMode ? t('landscapeModeExit') : t('landscapeModeEnable')}
                  className={`md:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                    isLandscapeMode
                      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white'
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
                onClick={onOpenChat}
                aria-label={t('menuChat')}
                title={t('menuChat')}
                className={`md:hidden relative inline-flex items-center justify-center h-8 w-8 rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                  activeSection === 'chat'
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : showChatIntroBeacon
                      ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/80 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                      : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {showChatIntroBeacon && (
                  <span
                    className="agro-chat-beacon-ring pointer-events-none absolute inset-0 rounded-lg border-2 border-emerald-500"
                    aria-hidden="true"
                  />
                )}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-4 h-4 shrink-0"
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
              </button>

              <button
                type="button"
                onClick={onMenuClick}
                className="md:hidden inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#162033] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1e2a42] hover:text-slate-900 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors shrink-0"
                aria-label={t('openMenu')}
              >
                <MenuIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* ROW 2: Primary Section Navigation Tabs (Desktop & Tablet) */}
        <div className="hidden md:block border-b border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/95 dark:bg-[#0b1917]/95">
          <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
            <div className="relative flex-1 min-w-0 flex items-center">
              {canScrollLeft && (
                <div className="pointer-events-none absolute left-0 top-0 bottom-0 z-10 flex items-center pr-6 bg-gradient-to-r from-emerald-50 via-emerald-50/95 to-transparent dark:from-[#0b1917] dark:via-[#0b1917]/95">
                  <button
                    type="button"
                    onClick={() => scrollNavBy('left')}
                    aria-label={language === 'uk' ? 'Прокрутити меню ліворуч' : 'Scroll menu left'}
                    title={language === 'uk' ? 'Прокрутити меню ліворуч' : 'Scroll menu left'}
                    className="pointer-events-auto inline-flex items-center justify-center w-7 h-7 rounded-md border border-emerald-200/90 dark:border-emerald-800/80 bg-white/95 dark:bg-[#132623] text-slate-600 dark:text-slate-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60 hover:text-emerald-900 dark:hover:text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                </div>
              )}

              <nav
                ref={navScrollRef}
                aria-label={t('navGroupMain')}
                className="agro-nav-scroll flex items-center gap-3 lg:gap-4 xl:gap-5 w-full min-w-0 overflow-x-auto"
              >
                <button
                  type="button"
                  onClick={onHomeClick}
                  className={navTabCls(activeSection === 'landing')}
                  aria-current={activeSection === 'landing' ? 'page' : undefined}
                  data-active-nav={activeSection === 'landing' ? 'true' : undefined}
                >
                  {t('menuHome')}
                </button>

                {(activeFarmProfile || onOpenFarmManager) && (
                  <div ref={desktopFarmMenuRef} className="relative shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setDesktopFarmPos(computePortalMenuPos(desktopFarmMenuRef.current, 320));
                        setIsFarmMenuOpen((prev) => !prev);
                      }}
                      aria-expanded={isFarmMenuOpen}
                      aria-haspopup="menu"
                      title={`${t('farmSwitcherLabel')}: ${activeFarmProfile?.farmName || t('farmSwitcherLabel')}`}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                        isFarmMenuOpen
                          ? 'border-emerald-400 dark:border-emerald-500/45 bg-white dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200'
                          : 'border-emerald-200/90 dark:border-emerald-800/70 bg-white/90 dark:bg-[#132623] hover:bg-white dark:hover:bg-[#19322d] hover:border-emerald-300 dark:hover:border-emerald-700 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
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
                      <span className="font-semibold text-slate-900 dark:text-slate-100 max-w-[130px] lg:max-w-[175px] truncate">
                        {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                      </span>
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                          isFarmMenuOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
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
                  </div>
                )}
                {onOpenFields && (
                  <button
                    type="button"
                    onClick={onOpenFields}
                    title={`${language === 'uk' ? 'Паспорти полів' : 'Field Passports'} · ${fieldsCount}`}
                    aria-current={activeSection === 'fields' ? 'page' : undefined}
                    data-active-nav={activeSection === 'fields' ? 'true' : undefined}
                    className={`${navTabCls(activeSection === 'fields')} gap-1.5 tabular-nums`}
                  >
                    <span>{language === 'uk' ? 'Поля' : 'Fields'}</span>
                    {fieldsCount > 0 && (
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {fieldsCount}
                      </span>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCrops}
                  className={navTabCls(activeSection === 'crops')}
                  aria-current={activeSection === 'crops' ? 'page' : undefined}
                  data-active-nav={activeSection === 'crops' ? 'true' : undefined}
                >
                  {language === 'uk' ? 'Культури' : 'Crops'}
                </button>
                <button
                  type="button"
                  onClick={onOpenBuilder}
                  className={`${navTabCls(activeSection === 'builder')} gap-1.5`}
                  aria-current={activeSection === 'builder' ? 'page' : undefined}
                  data-active-nav={activeSection === 'builder' ? 'true' : undefined}
                  title={
                    activeBuilderDraft && activeSection !== 'builder'
                      ? t('activeDraftTabTooltip', { crop: t(activeBuilderDraft.cropType) })
                      : undefined
                  }
                >
                  <span>{t('navBuilder')}</span>
                  {activeBuilderDraft && activeSection !== 'builder' && (
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        activeBuilderDraft.isUnsaved ? 'bg-amber-500' : 'bg-emerald-500'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenSchedules}
                  className={navTabCls(isInSchedules)}
                  aria-current={isInSchedules ? 'page' : undefined}
                  data-active-nav={isInSchedules ? 'true' : undefined}
                >
                  {t('navSchedules')}
                </button>
                <button
                  type="button"
                  onClick={onOpenAnalytics}
                  className={navTabCls(activeSection === 'systemsAnalytics')}
                  aria-current={activeSection === 'systemsAnalytics' ? 'page' : undefined}
                  data-active-nav={activeSection === 'systemsAnalytics' ? 'true' : undefined}
                >
                  {t('navAnalytics')}
                </button>
                <button
                  type="button"
                  onClick={onOpenTemplates}
                  className={navTabCls(activeSection === 'templates')}
                  aria-current={activeSection === 'templates' ? 'page' : undefined}
                  data-active-nav={activeSection === 'templates' ? 'true' : undefined}
                >
                  {t('landingBtnTemplates')}
                </button>
                <button
                  type="button"
                  onClick={onOpenSavedPlans}
                  title={`${t('navSaved')} · ${savedPlansCount}`}
                  aria-label={`${t('navSaved')} (${savedPlansCount})`}
                  aria-current={activeSection === 'savedSystems' ? 'page' : undefined}
                  data-active-nav={activeSection === 'savedSystems' ? 'true' : undefined}
                  className={`${navTabCls(activeSection === 'savedSystems')} gap-1.5 tabular-nums`}
                >
                  <span>{t('navSaved')}</span>
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {savedPlansCount}
                  </span>
                </button>

                <div
                  ref={dbDropdownRef}
                  className="relative shrink-0"
                  onMouseEnter={openDbDropdownOnHover}
                  onMouseLeave={closeDbDropdownWithDelay}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setDbDropdownPos(computePortalMenuPos(dbDropdownRef.current, 288));
                      setIsDbDropdownOpen((prev) => !prev);
                    }}
                    aria-expanded={isDbDropdownOpen}
                    aria-haspopup="menu"
                    data-active-nav={isInDatabase ? 'true' : undefined}
                    className={`${navTabCls(isInDatabase)} gap-1.5`}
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
                </div>

                <div ref={chatButtonWrapRef} className="relative shrink-0 flex items-center">
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className={`${navTabCls(activeSection === 'chat')} gap-1.5 ${
                      showChatIntroBeacon && activeSection !== 'chat' ? 'text-emerald-700 font-semibold' : ''
                    }`}
                    aria-current={activeSection === 'chat' ? 'page' : undefined}
                    data-active-nav={activeSection === 'chat' ? 'true' : undefined}
                  >
                    <span>{t('menuChat')}</span>
                    {showChatIntroBeacon && (
                      <span className="relative inline-flex w-2 h-2 shrink-0" aria-hidden="true">
                        <span className="agro-chat-beacon-ring absolute inset-0 rounded-full bg-emerald-500" />
                        <span className="relative inline-flex rounded-full w-2 h-2 bg-emerald-600" />
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenAbout}
                  className={navTabCls(activeSection === 'about')}
                  aria-current={activeSection === 'about' ? 'page' : undefined}
                  data-active-nav={activeSection === 'about' ? 'true' : undefined}
                >
                  {t('menuAbout')}
                </button>
              </nav>

              {canScrollRight && (
                <div className="pointer-events-none absolute right-0 top-0 bottom-0 z-10 flex items-center pl-6 bg-gradient-to-l from-emerald-50 via-emerald-50/95 to-transparent dark:from-[#0b1917] dark:via-[#0b1917]/95">
                  <button
                    type="button"
                    onClick={() => scrollNavBy('right')}
                    aria-label={language === 'uk' ? 'Прокрутити меню праворуч' : 'Scroll menu right'}
                    title={language === 'uk' ? 'Прокрутити меню праворуч' : 'Scroll menu right'}
                    className="pointer-events-auto inline-flex items-center justify-center w-7 h-7 rounded-md border border-emerald-200/90 dark:border-emerald-800/80 bg-white/95 dark:bg-[#132623] text-slate-600 dark:text-slate-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/60 hover:text-emerald-900 dark:hover:text-white shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                  >
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      className="w-3.5 h-3.5"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
            {onStartOnboardingGuide && (
              <div ref={guideMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsGuideMenuOpen((prev) => !prev)}
                  aria-expanded={isGuideMenuOpen}
                  aria-haspopup="menu"
                  title={
                    language === 'uk'
                      ? 'Інтерактивні гіди по роботі з програмою'
                      : 'Interactive walkthrough guides'
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/70 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-3.5 h-3.5 shrink-0"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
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
                  <span>{language === 'uk' ? 'Гід' : 'Guide'}</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`w-3 h-3 shrink-0 transition-transform ${
                      isGuideMenuOpen ? 'rotate-180' : ''
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {isGuideMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-1.5 w-72 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl py-1.5 z-50"
                  >
                    <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      {language === 'uk' ? 'Оберіть інтерактивний гід' : 'Choose interactive guide'}
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('creation');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        activeSection === 'landing' || activeSection === 'builder'
                          ? 'bg-emerald-50/40 dark:bg-emerald-500/10'
                          : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk'
                          ? 'Створення системи та конструктор'
                          : 'System creation & builder'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Покроковий запуск, таблиця обробок, перевірки'
                          : 'Wizard, spray table, checks & saving'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('schedules');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        isInSchedules ? 'bg-emerald-50/40 dark:bg-emerald-500/10' : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk' ? 'Тижневі графіки' : 'Weekly Schedules'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Оперативний календар, позапланові, PDF та факт'
                          : 'Calendar, interim sprays, PDF export & actuals'}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setIsGuideMenuOpen(false);
                        onStartOnboardingGuide('templates');
                      }}
                      className={`w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-500/15 transition-colors flex flex-col gap-0.5 cursor-pointer ${
                        activeSection === 'templates' ? 'bg-emerald-50/40 dark:bg-emerald-500/10' : ''
                      }`}
                    >
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {language === 'uk' ? 'Шаблони систем захисту' : 'Protection Templates'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {language === 'uk'
                          ? 'Фільтри, перегляд схем і застосування до поля'
                          : 'Filtering, previewing & applying templates'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ROW 3: Mobile-only Inline Farm Selector (on md+ it lives in the top menu right after Home) */}
      {(activeFarmProfile || onOpenFarmManager) && (
        <div className="md:hidden w-full bg-emerald-50/95 dark:bg-[#0b1917] border-b border-emerald-200/90 dark:border-emerald-900/70 relative z-30 transition-colors">
          <div className="max-w-7xl mx-auto w-full px-3 sm:px-6 h-9 sm:h-10 flex items-center gap-2">
            <div ref={mobileFarmMenuRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsFarmMenuOpen((prev) => !prev)}
                aria-expanded={isFarmMenuOpen}
                aria-haspopup="menu"
                title={`${t('farmSwitcherLabel')}: ${activeFarmProfile?.farmName || t('farmSwitcherLabel')}`}
                className="inline-flex items-center gap-1.5 h-8 px-1.5 -ml-1.5 rounded-md hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 text-xs sm:text-[13px] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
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
                <span className="text-slate-500 dark:text-slate-400 font-medium">
                  {t('farmSwitcherLabel')}:
                </span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 max-w-[155px] sm:max-w-[200px] truncate">
                  {activeFarmProfile?.farmName || t('farmSwitcherLabel')}
                </span>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 shrink-0 ${
                    isFarmMenuOpen ? 'rotate-180 text-emerald-700 dark:text-emerald-400' : ''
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
                  className="fixed left-3 right-3 top-24 sm:absolute sm:left-0 sm:right-auto sm:top-full mt-1.5 sm:w-80 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5 z-50"
                >
                  {renderFarmDropdownContent()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Portaled Desktop Farm Switcher Dropdown (escapes horizontal scroll overflow) */}
      {isFarmMenuOpen &&
        desktopFarmPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={desktopFarmPortalRef}
            role="menu"
            aria-label={t('farmProfilesTitle')}
            style={{ top: desktopFarmPos.top + 6, left: desktopFarmPos.left }}
            className="fixed w-80 rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5 z-50"
          >
            {renderFarmDropdownContent()}
          </div>,
          document.body
        )}

      {/* Portaled Desktop Databases Dropdown (escapes horizontal scroll overflow) */}
      {isDbDropdownOpen &&
        dbDropdownPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={dbDropdownPortalRef}
            onMouseEnter={openDbDropdownOnHover}
            onMouseLeave={closeDbDropdownWithDelay}
            style={{ top: dbDropdownPos.top, left: dbDropdownPos.left }}
            className="fixed pt-1.5 w-72 z-50"
          >
            <div
              role="menu"
              aria-label={t('databasesMenuTitle')}
              className="rounded-xl bg-white dark:bg-[#11192b] border border-slate-200 dark:border-slate-700/80 shadow-lg dark:shadow-2xl p-1.5"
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
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[40px] rounded-lg text-left text-sm transition-colors ${
                      active
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 font-medium'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}

      {/* Portaled Floating Chat Beacon (escapes horizontal scroll overflow) */}
      {showChatIntroBeacon &&
        chatBeaconPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            style={{ top: chatBeaconPos.top, left: chatBeaconPos.left }}
            className="hidden md:block fixed z-50 pointer-events-none"
          >
            <button
              type="button"
              onClick={onOpenChat}
              aria-label={
                language === 'uk'
                  ? 'Відкрити спільний чат агрономів'
                  : 'Open Agronomist Community Chat'
              }
              className="pointer-events-auto agro-chat-beacon-float absolute bottom-0 left-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shadow-md whitespace-nowrap cursor-pointer transition-colors"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-3 h-3 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2.3"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                />
              </svg>
              <span>{language === 'uk' ? 'Запитати колег' : 'Ask peers'}</span>
              <span
                className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-x-[5px] border-x-transparent border-t-[5px] border-t-emerald-600"
                aria-hidden="true"
              />
            </button>
          </div>,
          document.body
        )}
    </>
  );
};

export default Header;